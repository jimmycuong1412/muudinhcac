/**
 * POST /api/admin/upload (chỉ admin) + GET /img/r2/* (công khai).
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import { onRequestPost as uploadHandler } from './admin/upload';
import { onRequestGet as imageGet } from '../img/r2/[[path]]';
import { onRequestPost as createProfileHandler } from './profiles';
import { MAX_IMAGE_BYTES } from '../_lib/images';

type TestEnv = { DB: D1Database; IMAGES: R2Bucket };

function call(
  handler: PagesFunction<TestEnv>,
  request: Request,
  params: Record<string, string | string[]> = {},
): Promise<Response> {
  const ctx = { request, params, env: { DB: env.DB, IMAGES: env.IMAGES } } as unknown as Parameters<typeof handler>[0];
  return Promise.resolve(handler(ctx));
}

async function createToken(name: string, admin: boolean): Promise<string> {
  const res = await call(
    createProfileHandler as unknown as PagesFunction<TestEnv>,
    new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name, pin: '1234' }) }),
  );
  const { token } = (await res.json()) as { token: string };
  if (admin) await env.DB.exec('UPDATE profiles SET is_admin = 1');
  return token;
}

const BYTES = new Uint8Array([1, 2, 3, 4, 5]);

interface UploadOptions {
  token?: string;
  type?: string;
  bytes?: Uint8Array;
  kind?: string;
  id?: string;
}

function upload({ token, type = 'image/jpeg', bytes = BYTES, kind = 'generals', id = 'trieu-van' }: UploadOptions) {
  const form = new FormData();
  form.set('kind', kind);
  form.set('id', id);
  form.set('file', new File([bytes], 'anh', { type }));
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  return call(uploadHandler, new Request('http://x/api/admin/upload', { method: 'POST', headers, body: form }));
}

function getImage(key: string, headers?: Record<string, string>) {
  return call(imageGet, new Request(`http://x/img/r2/${key}`, { headers }), { path: key.split('/') });
}

const storedKeys = async () => (await env.IMAGES.list()).objects.map((o) => o.key);

beforeEach(async () => {
  await env.DB.exec('DELETE FROM sessions');
  await env.DB.exec('DELETE FROM profiles');
  const keys = await storedKeys();
  if (keys.length) await env.IMAGES.delete(keys);
});

describe('POST /api/admin/upload', () => {
  it('chưa đăng nhập → 401, không lưu gì', async () => {
    expect((await upload({})).status).toBe(401);
    expect((await upload({ token: 'sai' })).status).toBe(401);
    expect(await storedKeys()).toEqual([]);
  });

  it('đăng nhập nhưng không phải admin → 403, không lưu gì', async () => {
    const token = await createToken('Khach', false);
    expect((await upload({ token })).status).toBe(403);
    expect(await storedKeys()).toEqual([]);
  });

  it.each([
    ['image/jpeg', 'generals', 'jpg'],
    ['image/png', 'teams', 'png'],
    ['image/webp', 'generals', 'webp'],
  ])('admin + %s → 200, object nằm trong R2 đúng key', async (type, kind, ext) => {
    const token = await createToken('Chu', true);
    const res = await upload({ token, type, kind, id: 'doi-1' });
    expect(res.status).toBe(200);
    const key = `${kind}/doi-1.${ext}`;
    expect(await res.json()).toEqual({ key, url: `img/r2/${key}` });
    const object = await env.IMAGES.get(key);
    expect(object!.httpMetadata?.contentType).toBe(type);
    expect(new Uint8Array(await object!.arrayBuffer())).toEqual(BYTES);
  });

  it('đúng 2MB → 200; quá 2MB → 413', async () => {
    const token = await createToken('Chu', true);
    expect((await upload({ token, bytes: new Uint8Array(MAX_IMAGE_BYTES) })).status).toBe(200);
    const res = await upload({ token, id: 'qua-to', bytes: new Uint8Array(MAX_IMAGE_BYTES + 1) });
    expect(res.status).toBe(413);
    expect(await storedKeys()).toEqual(['generals/trieu-van.jpg']);
  });

  it('gif → 415', async () => {
    const token = await createToken('Chu', true);
    expect((await upload({ token, type: 'image/gif' })).status).toBe(415);
    expect(await storedKeys()).toEqual([]);
  });

  it('file 0 byte → 400, không lưu gì', async () => {
    const token = await createToken('Chu', true);
    expect((await upload({ token, bytes: new Uint8Array(0) })).status).toBe(400);
    expect(await storedKeys()).toEqual([]);
  });

  it('kind/id sai hoặc thiếu file → 400', async () => {
    const token = await createToken('Chu', true);
    expect((await upload({ token, kind: 'khac' })).status).toBe(400);
    for (const id of ['', '../x', 'a/b', 'Có dấu']) {
      expect((await upload({ token, id })).status, id).toBe(400);
    }
    const noForm = await call(
      uploadHandler,
      new Request('http://x/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: 'khong phai multipart',
      }),
    );
    expect(noForm.status).toBe(400);
    expect(await storedKeys()).toEqual([]);
  });
});

describe('GET /img/r2/*', () => {
  it('trả đúng bytes + content-type, không cần đăng nhập', async () => {
    await env.IMAGES.put('generals/a.png', BYTES, { httpMetadata: { contentType: 'image/png' } });
    const res = await getImage('generals/a.png');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES);
  });

  it('ETag khớp → 304; ghi đè ảnh → khách nhận bản mới ngay', async () => {
    await env.IMAGES.put('generals/a.jpg', BYTES);
    const first = await getImage('generals/a.jpg');
    await first.arrayBuffer();
    const etag = first.headers.get('etag')!;
    expect(first.headers.get('cache-control')).toBe('public, no-cache');
    for (const value of [etag, `W/${etag}`]) {
      expect((await getImage('generals/a.jpg', { 'If-None-Match': value })).status).toBe(304);
    }

    await env.IMAGES.put('generals/a.jpg', new Uint8Array([9]));
    const next = await getImage('generals/a.jpg', { 'If-None-Match': etag });
    expect(next.status).toBe(200);
    expect(new Uint8Array(await next.arrayBuffer())).toEqual(new Uint8Array([9]));
  });

  it('key không có → 404', async () => {
    expect((await getImage('generals/khong-co.jpg')).status).toBe(404);
  });

  it('key không hợp lệ (phe khác, đuôi lạ, traversal) → 404, không hỏi R2', async () => {
    // Dù có object tên lạ trong bucket, route vẫn từ chối vì key không khớp mẫu.
    await env.IMAGES.put('secret/data.bin', BYTES);
    for (const key of ['secret/data.bin', 'generals/a.gif', 'generals/a.jpg/../b', 'x/a.jpg']) {
      expect((await getImage(key)).status, key).toBe(404);
    }
  });
});
