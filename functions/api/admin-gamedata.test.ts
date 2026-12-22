/**
 * PUT/DELETE /api/admin/gamedata/:kind/:id (chỉ admin) + validate tham chiếu.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import { onRequestDelete, onRequestPut } from './admin/gamedata/[kind]/[id]';
import { onRequestGet as gamedataGet } from './gamedata';
import { onRequestPost as createProfileHandler } from './profiles';
import { gameDataVersion, readAllGameData } from '../_lib/gamedata-store';
import { checkPut } from '../_lib/gamedata-write';
import { clearGameData, seedGameData, SOURCE } from '../_lib/test-seed-gamedata';
import lineups from '../../data/lineups.json';

const db = env.DB;

function call(
  handler: PagesFunction<{ DB: D1Database }>,
  request: Request,
  params: Record<string, string> = {},
): Promise<Response> {
  const ctx = { request, params, env: { DB: db } } as unknown as Parameters<typeof handler>[0];
  return Promise.resolve(handler(ctx));
}

async function createToken(admin: boolean): Promise<string> {
  const res = await call(
    createProfileHandler,
    new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name: 'Chu', pin: '1234' }) }),
  );
  const { token } = (await res.json()) as { token: string };
  if (admin) await db.exec('UPDATE profiles SET is_admin = 1');
  return token;
}

function send(method: 'PUT' | 'DELETE', token: string | null, kind: string, id: string, body?: unknown) {
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const request = new Request(`http://x/api/admin/gamedata/${kind}/${id}`, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return call(method === 'PUT' ? onRequestPut : onRequestDelete, request, { kind, id });
}

type Obj = Record<string, any> & { id: string };

async function list(key: 'generals' | 'tactics' | 'bonds' | 'formations' | 'metaTeams' | 'metaTeamSets') {
  return (await readAllGameData(db))[key] as Obj[];
}

const errorOf = async (res: Response) => ((await res.json()) as { error: string }).error;

const general = SOURCE.generals[0] as Obj;
const stub = (id: string): Obj => ({ ...general, id, selfTacticId: '', bondIds: [], needsReview: true });

// Mốc seed ở quá khứ, giống thực tế (ghi của admin luôn sau lúc seed).
const SEEDED_AT = 1000;

beforeEach(async () => {
  await clearGameData(db);
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
  await seedGameData(db, SEEDED_AT);
});

describe('quyền và đầu vào', () => {
  it('không đăng nhập → 401, không phải admin → 403, không ghi gì', async () => {
    const token = await createToken(false);
    for (const method of ['PUT', 'DELETE'] as const) {
      const body = method === 'PUT' ? stub('moi') : undefined;
      expect((await send(method, null, 'generals', 'moi', body)).status).toBe(401);
      expect((await send(method, token, 'generals', 'moi', body)).status).toBe(403);
    }
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
    expect((await list('generals')).length).toBe(SOURCE.generals.length);
  });

  it('kind lạ → 400 (kể cả tên bảng khác trong D1)', async () => {
    const token = await createToken(true);
    for (const kind of ['profiles', 'lineups', 'metaTeams', 'gamedata_meta']) {
      expect((await send('PUT', token, kind, 'a', { id: 'a' })).status, kind).toBe(400);
      expect((await send('DELETE', token, kind, 'a')).status, kind).toBe(400);
    }
  });

  it('body không phải object hoặc id lệch URL → 400', async () => {
    const token = await createToken(true);
    for (const body of ['khong-phai-json', [], 'null', { id: 'khac' }, {}]) {
      expect((await send('PUT', token, 'generals', 'moi', body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
  });
});

describe('PUT', () => {
  it('general hợp lệ → lưu, đọc lại khớp, giữ vị trí, version tăng', async () => {
    const token = await createToken(true);
    const changed = { ...general, nameVi: "Tên mới '; --", season: 2 };
    const res = await send('PUT', token, 'generals', general.id, changed);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(changed);
    expect((await list('generals'))[0]).toEqual(changed);
    expect((await list('generals')).length).toBe(SOURCE.generals.length);
    expect(await gameDataVersion(db)).toBeGreaterThan(SEEDED_AT);
    const row = await db.prepare('SELECT season FROM generals WHERE id = ?1').bind(general.id).first();
    expect(row).toEqual({ season: 2 });
  });

  it('bản ghi mới nằm cuối danh sách', async () => {
    const token = await createToken(true);
    expect((await send('PUT', token, 'generals', 'zz-moi', stub('zz-moi'))).status).toBe(200);
    expect((await send('PUT', token, 'generals', 'aa-moi', stub('aa-moi'))).status).toBe(200);
    expect((await list('generals')).slice(-2).map((g) => g.id)).toEqual(['zz-moi', 'aa-moi']);
  });

  it.each(['bonds', 'formations'] as const)('sửa %s không đổi thứ tự', async (kind) => {
    const token = await createToken(true);
    const before = await list(kind);
    expect((await send('PUT', token, kind, before[0].id, { ...before[0], nameVi: 'Sửa' })).status).toBe(200);
    expect((await list(kind)).map((x) => x.id)).toEqual(before.map((x) => x.id));
  });

  it.each([
    ['meta_teams', 'metaTeams'],
    ['meta_team_sets', 'metaTeamSets'],
    ['tactics', 'tactics'],
  ] as const)('%s hợp lệ → 200', async (kind, key) => {
    const token = await createToken(true);
    const item = { ...(await list(key))[0], note: 'ghi chú' };
    expect((await send('PUT', token, kind, item.id, item)).status).toBe(200);
    expect((await list(key))[0]).toEqual(item);
  });

  it('meta_team 2 thành viên → 422, không ghi', async () => {
    const token = await createToken(true);
    const team = (await list('metaTeams'))[0];
    const res = await send('PUT', token, 'meta_teams', team.id, { ...team, members: team.members.slice(0, 2) });
    expect(res.status).toBe(422);
    expect(await errorOf(res)).toContain('cần đúng 3 tướng');
    expect((await list('metaTeams'))[0]).toEqual(team);
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
  });

  it('general trỏ selfTacticId không tồn tại và needsReview=false → 422', async () => {
    const token = await createToken(true);
    const bad = { ...general, selfTacticId: 'khong-co', needsReview: false };
    const res = await send('PUT', token, 'generals', general.id, bad);
    expect(res.status).toBe(422);
    expect(await errorOf(res)).toContain('khong-co');
    expect((await list('generals'))[0]).toEqual(general);
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
  });
});

describe('PUT: tham chiếu loadGameData không kiểm', () => {
  async function rejects(kind: 'meta_teams' | 'meta_team_sets', change: (item: any) => void, expected: string[]) {
    const token = await createToken(true);
    const key = kind === 'meta_teams' ? 'metaTeams' : 'metaTeamSets';
    const original = (await list(key))[0];
    const bad = structuredClone(original);
    change(bad);
    const res = await send('PUT', token, kind, bad.id, bad);
    expect(res.status).toBe(422);
    const error = await errorOf(res);
    for (const part of expected) expect(error).toContain(part);
    expect((await list(key))[0]).toEqual(original);
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
  }

  it.each(['tactic1', 'tactic2'])('meta_team %s.primaryId không tồn tại → 422', async (slot) => {
    await rejects('meta_teams', (t) => (t.members[1][slot].primaryId = 'khong-co'), [`${slot}.primaryId`, 'khong-co']);
  });

  it('meta_team alternateIds có id không tồn tại → 422', async () => {
    await rejects('meta_teams', (t) => (t.members[2].tactic2.alternateIds = ['khong-co']), [
      'tactic2.alternateIds',
      'khong-co',
    ]);
  });

  it('meta_team formation.primaryId không tồn tại → 422', async () => {
    await rejects('meta_teams', (t) => (t.formation.primaryId = 'khong-co'), ['formation.primaryId', 'khong-co']);
  });

  it('meta_team_set generalId không tồn tại → 422', async () => {
    await rejects('meta_team_sets', (s) => (s.teams[4].members[0].generalId = 'khong-co'), ['generalId', 'khong-co']);
  });

  it('tham chiếu null (chưa xác định) → 200', async () => {
    const token = await createToken(true);
    const team = structuredClone((await list('metaTeams'))[0]);
    team.formation.primaryId = null;
    team.members[0].generalId = null;
    team.members[0].tactic1.primaryId = null;
    expect((await send('PUT', token, 'meta_teams', team.id, team)).status).toBe(200);
    const set = structuredClone((await list('metaTeamSets'))[0]);
    set.teams[0].members[0].generalId = null;
    expect((await send('PUT', token, 'meta_team_sets', set.id, set)).status).toBe(200);
  });

  it('mọi đội meta và bộ đội đã seed đều lưu lại được', async () => {
    const data = await readAllGameData(db);
    for (const item of data.metaTeams as Obj[]) expect(checkPut(data, 'meta_teams', item), item.id).toBeNull();
    for (const item of data.metaTeamSets as Obj[]) expect(checkPut(data, 'meta_team_sets', item), item.id).toBeNull();
  });
});

describe('bản ghi sai cấu trúc không gây 500', () => {
  const nulls = [null, null, null, null, null];
  const fiveTeams = (first: unknown) => [first, ...(SOURCE.meta_team_sets as Obj[])[0].teams.slice(1)];

  it.each([
    ['teams toàn null', nulls],
    ['teams không phải mảng', 'abcde'],
    ['teams là object có length 5', { length: 5 }],
    ['1 đội thiếu members', fiveTeams({})],
    ['members không phải mảng', fiveTeams({ members: 'abc' })],
  ])('PUT meta_team_set %s → 422, không lưu', async (_label, teams) => {
    const token = await createToken(true);
    const original = (await list('metaTeamSets'))[0];
    const res = await send('PUT', token, 'meta_team_sets', original.id, { ...original, teams });
    expect(res.status).toBe(422);
    expect(await errorOf(res)).toContain('Dữ liệu không hợp lệ');
    expect((await list('metaTeamSets'))[0]).toEqual(original);
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
  });

  it.each([['abc'], [{ length: 3 }], [[null, null, null]]])('PUT meta_team members=%j → 422', async (members) => {
    const token = await createToken(true);
    const original = (await list('metaTeams'))[0];
    const res = await send('PUT', token, 'meta_teams', original.id, { ...original, members });
    expect(res.status).toBe(422);
    expect((await list('metaTeams'))[0]).toEqual(original);
  });

  async function insertRaw(table: string, data: Obj) {
    await db
      .prepare(`INSERT INTO ${table} (id, data, updated_at) VALUES (?1, ?2, ?3)`)
      .bind(data.id, JSON.stringify(data), SEEDED_AT)
      .run();
  }

  async function deleteUnrelated() {
    const token = await createToken(true);
    await send('PUT', token, 'generals', 'tam', stub('tam'));
    // Ghi thẳng D1 sau PUT: PUT giờ từ chối dữ liệu hỏng.
    return async () => (await send('DELETE', token, 'generals', 'tam')).status;
  }

  it.each([
    ['teams toàn null', nulls],
    ['teams không phải mảng', 'abcde'],
    ['members không phải mảng', fiveTeams({ members: 'abc' })],
  ])('đã lưu bộ đội có %s → DELETE bản ghi không liên quan vẫn 200', async (_label, teams) => {
    const run = await deleteUnrelated();
    await insertRaw('meta_team_sets', { id: 'hong', teams });
    expect(await run()).toBe(200);
  });

  // loadGameData không nạp được các bản này nên DELETE bị chặn (422), nhưng không 500.
  it.each([
    ['meta_team_sets', { id: 'hong', teams: null }],
    ['meta_teams', { id: 'hong', members: null }],
    ['meta_teams', { id: 'hong', members: [null, null, null] }],
  ])('đã lưu %s hỏng %j → DELETE trả 422, không 500', async (table, data) => {
    const run = await deleteUnrelated();
    await insertRaw(table, data);
    expect(await run()).toBe(422);
  });
});

describe('DELETE', () => {
  it('tactic chỉ được meta_team dùng → 422 đang được dùng, không xoá', async () => {
    const token = await createToken(true);
    const taken = new Set([
      ...SOURCE.generals.map((g) => g.selfTacticId),
      ...lineups.flatMap((l: any) => l.loadout?.tacticIds ?? []),
    ]);
    const id = (SOURCE.meta_teams as Obj[])
      .flatMap((t) => t.members.flatMap((m: any) => [m.tactic1.primaryId, m.tactic2.primaryId]))
      .find((x): x is string => typeof x === 'string' && !taken.has(x))!;
    expect(id).toBeDefined();
    const res = await send('DELETE', token, 'tactics', id);
    expect(res.status).toBe(422);
    expect(await errorOf(res)).toContain('đang được dùng');
    expect((await list('tactics')).some((t) => t.id === id)).toBe(true);
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
  });

  it('formation được meta_team dùng → 422', async () => {
    const token = await createToken(true);
    const id = (SOURCE.meta_teams as Obj[]).map((t) => t.formation.primaryId).find(Boolean) as string;
    expect((await send('DELETE', token, 'formations', id)).status).toBe(422);
  });

  it('general đang nằm trong meta_team_set / bond / lineup → 422', async () => {
    const token = await createToken(true);
    const used = [
      (SOURCE.meta_team_sets as Obj[])[0].teams[0].members.find((m: any) => m.generalId).generalId,
      (SOURCE.bonds as Obj[])[0].memberIds[0],
      (lineups as any[])[0].generalIds[0],
    ];
    for (const id of used) {
      const res = await send('DELETE', token, 'generals', id);
      expect(res.status, id).toBe(422);
      expect(await errorOf(res)).toContain('đang được dùng');
    }
    expect((await list('generals')).length).toBe(SOURCE.generals.length);
  });

  it('general stub không ai dùng → OK', async () => {
    const token = await createToken(true);
    await send('PUT', token, 'generals', 'tam', stub('tam'));
    expect((await send('DELETE', token, 'generals', 'tam')).status).toBe(200);
    expect((await list('generals')).some((g) => g.id === 'tam')).toBe(false);
  });

  it('id không tồn tại → 404, version không đổi', async () => {
    const token = await createToken(true);
    expect((await send('DELETE', token, 'generals', 'khong-co')).status).toBe(404);
    expect(await gameDataVersion(db)).toBe(SEEDED_AT);
  });

  it('xoá bản ghi CŨ (không phải mới nhất) → version tăng, ETag cũ nhận 200', async () => {
    const token = await createToken(true);
    await send('PUT', token, 'generals', 'cu', stub('cu'));
    await send('PUT', token, 'generals', 'moi-hon', stub('moi-hon'));
    const before = await gameDataVersion(db);
    const get = (etag?: string) =>
      call(gamedataGet, new Request('http://x/api/gamedata', { headers: etag ? { 'If-None-Match': etag } : {} }));
    const etag = (await get()).headers.get('etag')!;
    expect((await get(etag)).status).toBe(304);

    expect((await send('DELETE', token, 'generals', 'cu')).status).toBe(200);

    expect(await gameDataVersion(db)).toBeGreaterThan(before);
    const res = await get(etag);
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).not.toBe(etag);
  });

  it('version vẫn tăng khi updated_at trong bảng lớn hơn đồng hồ máy chủ', async () => {
    const token = await createToken(true);
    await send('PUT', token, 'generals', 'tam', stub('tam'));
    const future = Date.now() + 10_000_000;
    await db.prepare('UPDATE bonds SET updated_at = ?1').bind(future).run();
    expect((await send('DELETE', token, 'generals', 'tam')).status).toBe(200);
    expect(await gameDataVersion(db)).toBeGreaterThan(future);
  });
});
