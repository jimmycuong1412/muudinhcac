/**
 * /api/admin/profiles: danh sách, đặt PIN, mở khoá, cấp/gỡ admin, xoá + các quy tắc bảo vệ.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import { onRequestPost as createProfileHandler } from './profiles';
import { onRequestPost as loginHandler } from './login';
import { onRequestGet as listHandler } from './admin/profiles/index';
import { onRequestDelete as deleteHandler } from './admin/profiles/[id]/index';
import { onRequestPost as pinHandler } from './admin/profiles/[id]/pin';
import { onRequestPost as unlockHandler } from './admin/profiles/[id]/unlock';
import { onRequestPost as adminHandler } from './admin/profiles/[id]/admin';

const db = env.DB;
type Handler = PagesFunction<{ DB: D1Database }>;

function call(handler: Handler, request: Request, params: Record<string, string> = {}): Promise<Response> {
  const ctx = { request, params, env: { DB: db } } as unknown as Parameters<Handler>[0];
  return Promise.resolve(handler(ctx));
}

function req(method: string, token: string | null, body?: unknown): Request {
  return new Request('http://x/api/admin/profiles', {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

interface Person {
  id: string;
  token: string;
}

async function person(name: string, flags: { admin?: boolean; owner?: boolean } = {}): Promise<Person> {
  const res = await call(
    createProfileHandler,
    new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name, pin: '1234' }) }),
  );
  const { token } = (await res.json()) as { token: string };
  const row = await db.prepare('SELECT id FROM profiles WHERE name = ?1').bind(name).first<{ id: string }>();
  await db
    .prepare('UPDATE profiles SET is_admin = ?2, is_owner = ?3 WHERE id = ?1')
    .bind(row!.id, flags.admin || flags.owner ? 1 : 0, flags.owner ? 1 : 0)
    .run();
  return { id: row!.id, token };
}

const login = (name: string, pin: string) =>
  call(loginHandler, new Request('http://x/api/login', { method: 'POST', body: JSON.stringify({ name, pin }) }));

type Item = Record<string, unknown> & { id: string; name: string };
const list = async (token: string) =>
  ((await (await call(listHandler, req('GET', token))).json()) as { profiles: Item[] }).profiles;

const row = (id: string) => db.prepare('SELECT * FROM profiles WHERE id = ?1').bind(id).first<any>();
const sessions = async (id: string) =>
  (await db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE profile_id = ?1').bind(id).first<{ n: number }>())!.n;
const lock = (id: string) =>
  db.prepare('UPDATE profiles SET failed_count = 5, locked_until = ?2 WHERE id = ?1').bind(id, Date.now() + 60_000).run();

let owner: Person;
let helper: Person;
let member: Person;

beforeEach(async () => {
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
  owner = await person('Chủ', { owner: true });
  helper = await person('Phó', { admin: true });
  member = await person('Lan');
});

const actions = (): [string, Handler, string, unknown][] => [
  ['pin', pinHandler, 'POST', { pin: '9999' }],
  ['unlock', unlockHandler, 'POST', {}],
  ['admin', adminHandler, 'POST', { isAdmin: true }],
  ['delete', deleteHandler, 'DELETE', undefined],
];

describe('quyền', () => {
  it('khách → 401, thành viên thường → 403, không đổi gì', async () => {
    await lock(member.id);
    const before = await row(member.id);
    expect((await call(listHandler, req('GET', null))).status).toBe(401);
    expect((await call(listHandler, req('GET', member.token))).status).toBe(403);
    for (const [name, handler, method, body] of actions()) {
      const params = { id: member.id };
      expect((await call(handler, req(method, null, body), params)).status, name).toBe(401);
      expect((await call(handler, req(method, member.token, body), params)).status, name).toBe(403);
    }
    expect(await row(member.id)).toEqual(before);
  });

  it('id không tồn tại → 404', async () => {
    for (const [name, handler, method, body] of actions()) {
      expect((await call(handler, req(method, owner.token, body), { id: 'khong-co' })).status, name).toBe(404);
    }
  });
});

describe('danh sách', () => {
  it('đủ thông tin, không lộ salt/hash', async () => {
    await db
      .prepare('UPDATE profiles SET owned_generals = ?2, owned_tactics = ?3 WHERE id = ?1')
      .bind(member.id, '["a","b"]', '["c"]')
      .run();
    await lock(member.id);
    const res = await call(listHandler, req('GET', helper.token));
    const text = await res.text();
    expect(text).not.toMatch(/pin_salt|pin_hash|token/i);
    const items = (JSON.parse(text) as { profiles: Item[] }).profiles;
    expect(items.map((p) => p.name).sort()).toEqual(['Chủ', 'Lan', 'Phó']);
    expect(items.find((p) => p.name === 'Lan')).toMatchObject({
      generals: 2,
      tactics: 1,
      locked: true,
      isAdmin: false,
      isOwner: false,
      isSelf: false,
    });
    expect(items.find((p) => p.name === 'Phó')).toMatchObject({ isAdmin: true, isSelf: true, locked: false });
    expect(items.find((p) => p.name === 'Chủ')).toMatchObject({ isAdmin: true, isOwner: true });
    expect(typeof items[0].createdAt).toBe('number');
    expect(typeof items[0].updatedAt).toBe('number');
  });
});

describe('thao tác', () => {
  it('đặt PIN: đăng nhập được bằng PIN mới, mọi phiên cũ mất, khoá được gỡ', async () => {
    await lock(member.id);
    const res = await call(pinHandler, req('POST', helper.token, { pin: '5678' }), { id: member.id });
    expect(res.status).toBe(200);
    expect(await sessions(member.id)).toBe(0);
    expect((await login('Lan', '1234')).status).toBe(401);
    expect((await login('Lan', '5678')).status).toBe(200);
  });

  it('đặt PIN không đúng 4 số hoặc body hỏng → 400, PIN giữ nguyên', async () => {
    for (const body of [{ pin: '12' }, { pin: 1234 }, {}, 'khong-phai-json']) {
      expect((await call(pinHandler, req('POST', owner.token, body), { id: member.id })).status).toBe(400);
    }
    expect((await login('Lan', '1234')).status).toBe(200);
  });

  it('mở khoá: xoá số lần sai và thời gian khoá', async () => {
    await lock(member.id);
    expect((await call(unlockHandler, req('POST', helper.token, {}), { id: member.id })).status).toBe(200);
    expect(await row(member.id)).toMatchObject({ failed_count: 0, locked_until: null });
  });

  it('cấp rồi gỡ admin; isAdmin không phải boolean → 400', async () => {
    const set = (isAdmin: unknown) => call(adminHandler, req('POST', owner.token, { isAdmin }), { id: member.id });
    expect((await set('yes')).status).toBe(400);
    expect((await set(true)).status).toBe(200);
    expect((await row(member.id)).is_admin).toBe(1);
    expect((await set(false)).status).toBe(200);
    expect((await row(member.id)).is_admin).toBe(0);
  });

  it('xoá: mất profile và phiên của người đó', async () => {
    expect((await call(deleteHandler, req('DELETE', helper.token), { id: member.id })).status).toBe(200);
    expect(await row(member.id)).toBeNull();
    expect(await sessions(member.id)).toBe(0);
    expect((await list(helper.token)).map((p) => p.name).sort()).toEqual(['Chủ', 'Phó']);
  });
});

describe('bảo vệ', () => {
  const guarded = () => actions().filter(([name]) => name !== 'unlock');

  it('admin khác không đặt PIN, gỡ quyền hay xoá được tài khoản chủ', async () => {
    const before = await row(owner.id);
    for (const [name, handler, method] of guarded()) {
      const body = name === 'pin' ? { pin: '9999' } : name === 'admin' ? { isAdmin: false } : undefined;
      expect((await call(handler, req(method, helper.token, body), { id: owner.id })).status, name).toBe(403);
    }
    expect(await row(owner.id)).toEqual(before);
    expect(await sessions(owner.id)).toBe(1);
  });

  it('không tự đặt PIN, tự gỡ quyền hay tự xoá', async () => {
    const before = await row(helper.id);
    for (const [name, handler, method] of guarded()) {
      const body = name === 'pin' ? { pin: '9999' } : name === 'admin' ? { isAdmin: false } : undefined;
      expect((await call(handler, req(method, helper.token, body), { id: helper.id })).status, name).toBe(403);
    }
    expect(await row(helper.id)).toEqual(before);
  });
});
