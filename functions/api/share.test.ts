/**
 * /nho-ghep/<id>: link chia sẻ phiếu nhờ. Ứng dụng nhắn tin không đọc được phần sau dấu #,
 * nên link này là đường dẫn thật, có mô tả xem trước riêng rồi chuyển vào trang phiếu.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import * as list from './help/index';
import { onRequestGet as share } from '../nho-ghep/[id]';
import { onRequestPost as createProfileHandler } from './profiles';

const db = env.DB;
type Handler = PagesFunction<{ DB: D1Database }>;

function call(handler: Handler, request: Request, params: Record<string, string> = {}): Promise<Response> {
  const ctx = { request, params, env: { DB: db } } as unknown as Parameters<Handler>[0];
  return Promise.resolve(handler(ctx));
}

async function ask(name: string): Promise<string> {
  const made = await call(
    createProfileHandler,
    new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name, pin: '1234' }) }),
  );
  const { token } = (await made.json()) as { token: string };
  const res = await call(
    list.onRequestPost,
    new Request('http://x/api/help', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ note: '' }),
    }),
  );
  return ((await res.json()) as { id: string }).id;
}

const open = (id: string, query = '') =>
  call(share, new Request(`https://vidu.pages.dev/nho-ghep/${id}${query}`), { id });

beforeEach(async () => {
  await db.exec('DELETE FROM help_requests');
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
});

describe('GET /nho-ghep/:id', () => {
  it('tiêu đề xem trước mời giúp đúng người (Messenger chỉ hiện tiêu đề), không cần đăng nhập, rồi chuyển vào phiếu', async () => {
    const id = await ask('Lan Anh');
    const res = await open(id);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('<meta property="og:title" content="Hãy giúp Lan Anh ghép đội" />');
    expect(html).toContain('<meta property="og:description" content="Mưu Định Các – Đội hình meta Mưu Định Thiên Hạ" />');
    expect(html).toContain(`<meta property="og:url" content="https://vidu.pages.dev/nho-ghep/${id}" />`);
    // Facebook lấy og:url làm khoá nhớ đệm: giữ phần ?v=… để ép nó đọc lại được.
    const again = await (await open(id, '?v=4')).text();
    expect(again).toContain(`<meta property="og:url" content="https://vidu.pages.dev/nho-ghep/${id}?v=4" />`);
    expect(html).toContain('<meta property="og:image" content="https://vidu.pages.dev/og-v2.jpg" />');
    expect(html).toContain(`location.replace("/#/nho-ghep/${id}")`);
  });

  it('tên có ký tự HTML không chèn được thẻ vào trang', async () => {
    const id = await ask('x"><script>');
    const html = await (await open(id)).text();
    expect(html).not.toContain('"><script>');
    expect(html).toContain('x&quot;&gt;&lt;script&gt;');
  });

  it('phiếu không còn thì chuyển thẳng vào trang (báo lỗi ở đó)', async () => {
    const res = await open('khong-co');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/#/nho-ghep/khong-co');
  });
});
