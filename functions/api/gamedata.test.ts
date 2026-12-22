/**
 * GET /api/gamedata + gamedata-store + tập id hợp lệ đọc từ D1.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import { onRequestGet } from './gamedata';
import { onRequestPost as createProfileHandler } from './profiles';
import { onRequestGet as meGet } from './me';
import { onRequestPut as inventoryPut } from './me/inventory';
import { gameDataVersion, readAllGameData } from '../_lib/gamedata-store';
import { getValidIds } from '../_lib/gamedata';
import { clearGameData, seedGameData, SOURCE } from '../_lib/test-seed-gamedata';
import lineups from '../../data/lineups.json';
import config from '../../data/config.json';
import { loadGameData } from '../../src/engine/data';

const db = env.DB;

function call(handler: PagesFunction<{ DB: D1Database }>, request: Request, database: D1Database = db): Promise<Response> {
  const ctx = { request, env: { DB: database } } as unknown as Parameters<typeof handler>[0];
  return Promise.resolve(handler(ctx));
}

function get(headers?: Record<string, string>): Promise<Response> {
  return call(onRequestGet, new Request('http://x/api/gamedata', { headers }));
}

// Mỗi lần seed dùng mốc lớn hơn lần trước (giống thực tế: thời gian chỉ tăng).
let clock = 1000;
const tick = () => (clock += 1000);

beforeEach(async () => {
  await clearGameData(db);
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
});

describe('gamedata-store', () => {
  it('version = 0 khi rỗng', async () => {
    expect(await gameDataVersion(db)).toBe(0);
  });

  it('version = MAX(updated_at) trên cả 6 bảng', async () => {
    for (const table of Object.keys(SOURCE)) {
      const at = tick();
      await db.prepare(`INSERT INTO ${table} (id, data, updated_at) VALUES (?1, '{}', ?2)`).bind('v', at).run();
      expect(await gameDataVersion(db), table).toBe(at);
    }
  });

  it('readAllGameData trả đúng dữ liệu gốc, giữ nguyên thứ tự', async () => {
    await seedGameData(db, tick());
    expect(await readAllGameData(db)).toEqual({
      generals: SOURCE.generals,
      tactics: SOURCE.tactics,
      bonds: SOURCE.bonds,
      formations: SOURCE.formations,
      metaTeams: SOURCE.meta_teams,
      metaTeamSets: SOURCE.meta_team_sets,
      lineups,
      config,
    });
  });

  it('seed chạy lại không nhân đôi bản ghi', async () => {
    await seedGameData(db, tick());
    await seedGameData(db, tick());
    const data = await readAllGameData(db);
    expect(data.generals.length).toBe(SOURCE.generals.length);
    expect(data.bonds.length).toBe(SOURCE.bonds.length);
  });
});

describe('GET /api/gamedata', () => {
  it('200 + object nạp được bằng loadGameData, ETag = version', async () => {
    const at = tick();
    await seedGameData(db, at);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('etag')).toBe(`"${at}"`);
    expect(res.headers.get('cache-control')).toBe('no-cache');
    const body = await res.json();
    expect(() => loadGameData(body)).not.toThrow();
  });

  it('If-None-Match khớp (kể cả dạng yếu W/) → 304 không body', async () => {
    await seedGameData(db, tick());
    const etag = (await get()).headers.get('etag')!;
    for (const value of [etag, `W/${etag}`, `"khac", ${etag}`]) {
      const res = await get({ 'If-None-Match': value });
      expect(res.status, value).toBe(304);
      expect(res.headers.get('etag')).toBe(etag);
      expect(await res.text()).toBe('');
    }
  });

  it('updated_at đổi → ETag đổi, If-None-Match cũ → 200', async () => {
    await seedGameData(db, tick());
    const old = (await get()).headers.get('etag')!;
    await db.prepare('UPDATE bonds SET updated_at = ?1').bind(tick()).run();
    const res = await get({ 'If-None-Match': old });
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).not.toBe(old);
  });

  it('D1 chưa seed → 503', async () => {
    expect((await get()).status).toBe(503);
  });

  it('D1 lỗi → 503', async () => {
    const broken = {
      prepare: () => {
        throw new Error('no such table');
      },
    } as unknown as D1Database;
    const res = await call(onRequestGet, new Request('http://x/api/gamedata'), broken);
    expect(res.status).toBe(503);
  });
});

describe('tập id hợp lệ từ D1', () => {
  it('tactics loại chiến pháp tự mang; nạp lại khi version đổi', async () => {
    await seedGameData(db, tick());
    const first = await getValidIds(db);
    expect(first.generals.size).toBe(SOURCE.generals.length);
    expect(first.tactics.size).toBe(SOURCE.tactics.filter((t) => !t.isSelfOnly).length);
    expect(await getValidIds(db)).toBe(first); // cùng version → dùng cache

    await db
      .prepare('INSERT INTO generals (id, data, updated_at) VALUES (?1, ?2, ?3)')
      .bind('tuong-moi', JSON.stringify({ id: 'tuong-moi' }), tick())
      .run();
    expect((await getValidIds(db)).generals.has('tuong-moi')).toBe(true);
  });

  // Tập id rỗng mà vẫn lưu thì sẽ XOÁ SẠCH kho của người dùng.
  it('D1 chưa seed → /me và PUT inventory trả 503, kho không bị ghi đè', async () => {
    const created = await call(
      createProfileHandler,
      new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name: 'Kho', pin: '1234' }) }),
    );
    const { token } = (await created.json()) as { token: string };
    await db.prepare(`UPDATE profiles SET owned_generals = '["giu-lai"]'`).run();
    const headers = { Authorization: `Bearer ${token}` };

    const put = await call(
      inventoryPut,
      new Request('http://x/api/me/inventory', { method: 'PUT', headers, body: '{"generals":[],"tactics":[]}' }),
    );
    expect(put.status).toBe(503);
    expect((await call(meGet, new Request('http://x/api/me', { headers }))).status).toBe(503);
    const row = await db.prepare('SELECT owned_generals FROM profiles').first<{ owned_generals: string }>();
    expect(row!.owned_generals).toBe('["giu-lai"]');
  });
});
