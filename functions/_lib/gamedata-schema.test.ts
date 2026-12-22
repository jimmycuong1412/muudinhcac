import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

const db = env.DB;

async function columnsOf(table: string): Promise<string[]> {
  const res = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  return (res.results ?? []).map((r) => r.name);
}

describe('migration 0002: profiles.is_admin', () => {
  it('profiles có cột is_admin', async () => {
    const cols = await columnsOf('profiles');
    expect(cols).toContain('is_admin');
  });

  // Bảo mật: profile cũ (và mọi profile mới) KHÔNG được mặc định thành admin.
  it('is_admin là NOT NULL DEFAULT 0', async () => {
    const res = await db
      .prepare(`PRAGMA table_info(profiles)`)
      .all<{ name: string; notnull: number; dflt_value: string | null }>();
    const col = (res.results ?? []).find((r) => r.name === 'is_admin');
    expect(col).toBeDefined();
    expect(col!.notnull).toBe(1);
    expect(col!.dflt_value).toBe('0');
  });
});

describe('migration 0002: 6 bảng gamedata có đúng cột', () => {
  const expected: Record<string, string[]> = {
    generals: ['id', 'season', 'faction', 'needs_review', 'sort_index', 'data', 'updated_at'],
    tactics: ['id', 'season', 'is_self_only', 'needs_review', 'sort_index', 'data', 'updated_at'],
    meta_teams: ['id', 'season', 'tier', 'needs_review', 'sort_index', 'data', 'updated_at'],
    meta_team_sets: ['id', 'season', 'sort_index', 'data', 'updated_at'],
    formations: ['id', 'data', 'updated_at'],
    bonds: ['id', 'data', 'updated_at'],
  };

  for (const [table, cols] of Object.entries(expected)) {
    it(`bảng ${table} tồn tại với đúng cột`, async () => {
      const actual = await columnsOf(table);
      expect([...actual].sort()).toEqual([...cols].sort());
    });
  }

  it('id là PRIMARY KEY ở mọi bảng gamedata', async () => {
    for (const table of Object.keys(expected)) {
      const res = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string; pk: number }>();
      const pk = (res.results ?? []).filter((r) => r.pk > 0).map((r) => r.name);
      expect(pk).toEqual(['id']);
    }
  });
});

describe('migration 0002: ghi/đọc bảng generals', () => {
  it('insert 1 dòng generals rồi đọc lại khớp', async () => {
    const row = {
      id: 'test-general-1',
      season: 2,
      faction: 'Ngụy',
      needs_review: 0,
      sort_index: 5,
      data: JSON.stringify({ name: 'Tào Tháo', stars: 5 }),
      updated_at: 1_700_000_000_000,
    };
    await db
      .prepare(
        'INSERT INTO generals (id, season, faction, needs_review, sort_index, data, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(row.id, row.season, row.faction, row.needs_review, row.sort_index, row.data, row.updated_at)
      .run();

    const got = await db
      .prepare('SELECT id, season, faction, needs_review, sort_index, data, updated_at FROM generals WHERE id = ?')
      .bind(row.id)
      .first<typeof row>();

    expect(got).toEqual(row);
  });
});
