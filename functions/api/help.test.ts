/**
 * /api/help: phiếu nhờ ghép đội và bộ đội người giúp lưu.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import * as list from './help/index';
import * as one from './help/[id]/index';
import * as build from './help/[id]/build';
import * as oneBuild from './help/[id]/builds/[helperId]';
import { onRequestPost as createProfileHandler } from './profiles';
import { clearGameData, seedGameData, SOURCE } from '../_lib/test-seed-gamedata';
import { emptyTeam, type HelpTeam } from '../../src/engine/helpTeams';

const db = env.DB;
type Handler = PagesFunction<{ DB: D1Database }>;

function call(handler: Handler, request: Request, params: Record<string, string> = {}): Promise<Response> {
  const ctx = { request, params, env: { DB: db } } as unknown as Parameters<Handler>[0];
  return Promise.resolve(handler(ctx));
}

const req = (method: string, token: string | null, body?: unknown) =>
  new Request('http://x/api/help', {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function person(name: string): Promise<string> {
  const res = await call(
    createProfileHandler,
    new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name, pin: '1234' }) }),
  );
  return ((await res.json()) as { token: string }).token;
}

async function ask(token: string, note = 'cần đội S2'): Promise<string> {
  const res = await call(list.onRequestPost, req('POST', token, { note }));
  return ((await res.json()) as { id: string }).id;
}

interface View {
  request: { id: string; note: string; ownerName: string; isOwner: boolean };
  inventory: { generals: string[]; tactics: string[] };
  builds: { helperId: string; helperName: string; isSelf: boolean; teams: HelpTeam[] }[];
}

const view = async (token: string, id: string) =>
  (await (await call(one.onRequestGet, req('GET', token), { id })).json()) as View;
const save = (token: string, id: string, teams: unknown) =>
  call(build.onRequestPut, req('PUT', token, { teams }), { id });

const generals = (SOURCE.generals as { id: string }[]).map((g) => g.id);
const tactics = (SOURCE.tactics as { id: string; isSelfOnly?: boolean }[]).filter((t) => !t.isSelfOnly);

const teamOf = (generalId: string, note = ''): HelpTeam => {
  const t = emptyTeam();
  t.members[0] = { generalId, tactics: [tactics[0].id, null] };
  t.note = note;
  return t;
};

let lan: string;
let binh: string;
let chi: string;

beforeEach(async () => {
  await clearGameData(db);
  await db.exec('DELETE FROM help_builds');
  await db.exec('DELETE FROM help_requests');
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
  await seedGameData(db, 1000);
  [lan, binh, chi] = [await person('Lan'), await person('Bình'), await person('Chi')];
});

describe('phiếu nhờ', () => {
  it('khách → 401 ở mọi API', async () => {
    const id = await ask(lan);
    const calls = [
      call(list.onRequestGet, req('GET', null)),
      call(list.onRequestPost, req('POST', null, { note: '' })),
      call(one.onRequestGet, req('GET', null), { id }),
      call(one.onRequestDelete, req('DELETE', null), { id }),
      save('token-bia', id, [teamOf(generals[0])]),
      call(oneBuild.onRequestDelete, req('DELETE', null), { id, helperId: 'x' }),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(401);
  });

  it('tạo, liệt kê (chỉ phiếu của mình) và giới hạn lời nhắn, số phiếu', async () => {
    const id = await ask(lan, '  đội đi S2  ');
    const mine = (await (await call(list.onRequestGet, req('GET', lan))).json()) as {
      requests: { id: string; note: string; builds: number }[];
    };
    expect(mine.requests).toMatchObject([{ id, note: 'đội đi S2', builds: 0 }]);
    expect(await (await call(list.onRequestGet, req('GET', binh))).json()).toEqual({ requests: [] });

    expect((await call(list.onRequestPost, req('POST', lan, { note: 'a'.repeat(201) }))).status).toBe(400);
    for (let i = 1; i < 10; i++) await ask(lan);
    expect((await call(list.onRequestPost, req('POST', lan, { note: '' }))).status).toBe(409);
  });

  it('phiếu lạ → 404; chỉ chủ phiếu xoá được', async () => {
    const id = await ask(lan);
    expect((await call(one.onRequestGet, req('GET', lan), { id: 'khong-co' })).status).toBe(404);
    expect((await save(binh, 'khong-co', [teamOf(generals[0])])).status).toBe(404);
    expect((await call(one.onRequestDelete, req('DELETE', binh), { id })).status).toBe(403);
    expect((await call(one.onRequestDelete, req('DELETE', lan), { id })).status).toBe(200);
    expect((await call(one.onRequestGet, req('GET', lan), { id })).status).toBe(404);
  });
});

describe('bộ đội ghép giúp', () => {
  it('người giúp thấy kho người nhờ, lưu rồi sửa được bộ của mình (kèm ghi chú)', async () => {
    const id = await ask(lan);
    await db
      .prepare(`UPDATE profiles SET owned_generals = (SELECT json_group_array(id) FROM generals WHERE id <> ?1) WHERE name = 'Lan'`)
      .bind(generals[1])
      .run();

    const before = await view(binh, id);
    expect(before.request).toMatchObject({ ownerName: 'Lan', isOwner: false, note: 'cần đội S2' });
    expect(before.inventory.generals).toEqual([generals[1]]);
    expect(before.builds).toEqual([]);

    expect((await save(binh, id, [teamOf(generals[0], 'cộng tốc trước')])).status).toBe(200);
    expect((await save(binh, id, [teamOf(generals[0], 'sửa lại')])).status).toBe(200);
    const after = await view(binh, id);
    expect(after.builds).toMatchObject([{ helperName: 'Bình', isSelf: true, teams: [{ note: 'sửa lại' }] }]);
  });

  it('chủ phiếu thấy mọi bộ; người giúp chỉ thấy bộ của mình', async () => {
    const id = await ask(lan);
    await save(binh, id, [teamOf(generals[0])]);
    await save(chi, id, [teamOf(generals[1])]);
    expect((await view(lan, id)).builds.map((b) => b.helperName).sort()).toEqual(['Bình', 'Chi']);
    expect((await view(chi, id)).builds.map((b) => b.helperName)).toEqual(['Chi']);
  });

  it('không nhận thứ người nhờ không có, dùng trùng, hay chủ phiếu tự ghép', async () => {
    const id = await ask(lan);
    await db.exec(`UPDATE profiles SET owned_generals = '[]' WHERE name = 'Lan'`);
    const res = await save(binh, id, [teamOf(generals[0])]);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch('không có');

    await db.exec(`UPDATE profiles SET owned_generals = (SELECT json_group_array(id) FROM generals) WHERE name = 'Lan'`);
    expect((await save(binh, id, [teamOf(generals[0]), teamOf(generals[0])])).status).toBe(400);
    expect((await save(binh, id, 'xin chào')).status).toBe(400);
    expect((await save(lan, id, [teamOf(generals[0])])).status).toBe(403);
    expect((await view(lan, id)).builds).toEqual([]);
  });

  it('xoá bộ: chủ phiếu hoặc chính người ghép, người khác thì không', async () => {
    const id = await ask(lan);
    await save(binh, id, [teamOf(generals[0])]);
    await save(chi, id, [teamOf(generals[1])]);
    const [first, second] = (await view(lan, id)).builds;
    const del = (token: string, helperId: string) =>
      call(oneBuild.onRequestDelete, req('DELETE', token), { id, helperId });
    const tokenOf: Record<string, string> = { 'Bình': binh, Chi: chi };

    expect((await del(tokenOf[second.helperName], first.helperId)).status).toBe(403);
    expect((await del(tokenOf[first.helperName], first.helperId)).status).toBe(200);
    expect((await del(lan, second.helperId)).status).toBe(200);
    expect((await view(lan, id)).builds).toEqual([]);
  });

  it('tối đa 20 người giúp; người đã lưu vẫn sửa được', async () => {
    const id = await ask(lan);
    await save(binh, id, [teamOf(generals[0])]);
    await db.batch(
      Array.from({ length: 19 }, (_, i) =>
        db.prepare(
          `INSERT INTO profiles (id, name, name_key, pin_salt, pin_hash, created_at, updated_at) VALUES ('p${i}', 'p${i}', 'p${i}', '', '', 0, 0)`,
        ),
      ),
    );
    await db.batch(
      Array.from({ length: 19 }, (_, i) =>
        db.prepare(`INSERT INTO help_builds (request_id, helper_id, teams, updated_at) VALUES (?1, 'p${i}', '[]', 0)`).bind(id),
      ),
    );
    expect((await save(chi, id, [teamOf(generals[1])])).status).toBe(409);
    expect((await save(binh, id, [teamOf(generals[1])])).status).toBe(200);
  });

  it('xoá tài khoản thì phiếu và bộ đội liên quan cũng mất', async () => {
    const id = await ask(lan);
    await save(binh, id, [teamOf(generals[0])]);
    await db.exec(`DELETE FROM profiles WHERE name = 'Bình'`);
    expect((await view(lan, id)).builds).toEqual([]);
    await db.exec(`DELETE FROM profiles WHERE name = 'Lan'`);
    const rows = await db.prepare('SELECT COUNT(*) AS n FROM help_requests').first<{ n: number }>();
    expect(rows?.n).toBe(0);
  });
});
