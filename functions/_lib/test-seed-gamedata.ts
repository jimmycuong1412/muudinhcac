// Tiện ích test: nạp TOÀN BỘ dữ liệu JSON trong data/ vào D1 test bằng đúng SQL của seed script.
import bonds from '../../data/bonds.json';
import formations from '../../data/formations.json';
import generals from '../../data/generals.json';
import metaTeamSets from '../../data/meta-team-sets.json';
import metaTeams from '../../data/meta-teams.json';
import tactics from '../../data/tactics.json';
// @ts-expect-error script .mjs thuần, không có khai báo kiểu
import { buildSeedStatements } from '../../scripts/seed-gamedata.mjs';

export const SOURCE = {
  generals,
  tactics,
  bonds,
  formations,
  meta_teams: metaTeams,
  meta_team_sets: metaTeamSets,
};

export async function seedGameData(db: D1Database, updatedAt: number): Promise<void> {
  const statements = buildSeedStatements(SOURCE, updatedAt) as string[];
  await db.batch(statements.map((sql) => db.prepare(sql)));
}

export async function clearGameData(db: D1Database): Promise<void> {
  await db.batch([...Object.keys(SOURCE), 'gamedata_meta'].map((table) => db.prepare(`DELETE FROM ${table}`)));
}
