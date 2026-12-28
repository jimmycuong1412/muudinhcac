/**
 * GET /api/members: người đã đăng nhập xem kho của nhau, chỉ đọc.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import * as route from './members/index';
import { onRequestPost as createProfileHandler } from './profiles';
import { clearGameData, seedGameData, SOURCE } from '../_lib/test-seed-gamedata';

const db = env.DB;
type Handler = PagesFunction<{ DB: D1Database }>;

function call(handler: Handler, request: Request): Promise<Response> {
  const ctx = { request, params: {}, env: { DB: db } } as unknown as Parameters<Handler>[0];
  return Promise.resolve(handler(ctx));
}

const get = (token: string | null) =>
  call(
    route.onRequestGet,
    new Request('http://x/api/members', { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
  );

async function person(name: string): Promise<string> {
  const res = await call(
    createProfileHandler,
    new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name, pin: '1234' }) }),
  );
  return ((await res.json()) as { token: string }).token;
}

interface Member {
  id: string;
  name: string;
  isSelf: boolean;
  inventory: { generals: string[]; tactics: string[] };
}

beforeEach(async () => {
  await clearGameData(db);
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
  await seedGameData(db, 1000);
});

describe('GET /api/members', () => {
  it('khách → 401', async () => {
    await person('Lan');
    expect((await get(null)).status).toBe(401);
    expect((await get('token-bia')).status).toBe(401);
  });

  it('thấy mọi người, kho theo chiều thiếu, đánh dấu chính mình', async () => {
    const lan = await person('Lan');
    await person('Ánh');
    const general = (SOURCE.generals[0] as { id: string }).id;
    // Chiến pháp tự mang không nằm trong kho, nên lấy một cái học được.
    const tactic = (SOURCE.tactics as { id: string; isSelfOnly?: boolean }[]).find((t) => !t.isSelfOnly)!.id;
    await db
      .prepare(
        `UPDATE profiles SET
           owned_generals = (SELECT json_group_array(id) FROM generals WHERE id <> ?1),
           owned_tactics = (SELECT json_group_array(id) FROM tactics WHERE id <> ?2)
         WHERE name = 'Ánh'`,
      )
      .bind(general, tactic)
      .run();

    const { members } = (await (await get(lan)).json()) as { members: Member[] };
    expect(members.map((m) => m.name)).toEqual(['Ánh', 'Lan']);
    expect(members[0].inventory).toEqual({ generals: [general], tactics: [tactic] });
    expect(members[1].inventory).toEqual({ generals: [], tactics: [] });
    expect(members.map((m) => m.isSelf)).toEqual([false, true]);
  });

  it('chỉ trả đúng các trường cần xem, không có PIN, khoá hay quyền', async () => {
    const lan = await person('Lan');
    await db.exec('UPDATE profiles SET is_admin = 1, failed_count = 3');
    const { members } = (await (await get(lan)).json()) as { members: Member[] };
    expect(Object.keys(members[0]).sort()).toEqual(['id', 'inventory', 'isSelf', 'name']);
  });

  it('chỉ có đọc: không có handler ghi', () => {
    expect(Object.keys(route)).toEqual(['onRequestGet']);
  });
});
