/**
 * Kiểm tra trước khi admin ghi/xóa: ghép thay đổi vào toàn bộ dữ liệu rồi chạy
 * loadGameData — đúng bộ luật mà web dùng khi nạp, nên không lưu được dữ liệu làm web hỏng.
 */
import { loadGameData } from '../../src/engine/data';
import type { General, MetaTeam, MetaTeamSet, Bond } from '../../src/engine/types';
import { TABLES, type GameDataTable, type RawGameData } from './gamedata-store';

type Item = Record<string, unknown> & { id: string };

const keyOf = (table: GameDataTable) => TABLES.find((t) => t.table === table)!.key;

/** Bản ghi `id` của `table` trong `data`, nếu có. */
export function findEntity(data: RawGameData, table: GameDataTable, id: string): unknown {
  return (data[keyOf(table)] as Item[]).find((x) => x.id === id);
}

/** Lỗi của tập dữ liệu (thông báo tiếng Việt từ loadGameData), hoặc null nếu hợp lệ. */
function loadError(data: RawGameData): string | null {
  try {
    loadGameData(data);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

/**
 * Id không tồn tại mà bản ghi `obj` trỏ tới, ở những trường loadGameData KHÔNG kiểm.
 * null/thiếu = chưa xác định, được phép. Chỉ xét bản đang ghi.
 */
function missingRef(data: RawGameData, table: GameDataTable, obj: Item): string | null {
  const ids = (key: 'generals' | 'tactics' | 'formations') => new Set((data[key] as Item[]).map((x) => x.id));
  // [tên trường, giá trị (1 id hoặc mảng id), tập id hợp lệ]
  const refs: [string, unknown, Set<string>][] = [];

  if (table === 'meta_teams') {
    const team = obj as unknown as MetaTeam;
    const tactics = ids('tactics');
    refs.push(['formation.primaryId', team.formation?.primaryId, ids('formations')]);
    team.members.forEach((m, i) => {
      for (const slot of ['tactic1', 'tactic2'] as const) {
        refs.push([`members[${i}].${slot}.primaryId`, m[slot]?.primaryId, tactics]);
        refs.push([`members[${i}].${slot}.alternateIds`, m[slot]?.alternateIds, tactics]);
      }
    });
  }
  if (table === 'meta_team_sets') {
    const set = obj as unknown as MetaTeamSet;
    const generals = ids('generals');
    set.teams.forEach((t, i) => {
      t?.members?.forEach((m, j) => refs.push([`teams[${i}].members[${j}].generalId`, m?.generalId, generals]));
    });
  }

  for (const [field, value, valid] of refs) {
    for (const id of [value].flat()) {
      if (id !== null && id !== undefined && !valid.has(id as string)) {
        return `"${obj.id}": ${field} "${String(id)}" không tồn tại`;
      }
    }
  }
  return null;
}

/** Lỗi nếu ghi `obj` (thay bản cùng id, hoặc thêm vào cuối); null nếu ghi được. */
export function checkPut(data: RawGameData, table: GameDataTable, obj: Item): string | null {
  const key = keyOf(table);
  const items = data[key] as Item[];
  const next = items.some((x) => x.id === obj.id)
    ? items.map((x) => (x.id === obj.id ? obj : x))
    : [...items, obj];
  // loadGameData trước: nó đảm bảo members/teams là mảng đúng số lượng.
  const error = loadError({ ...data, [key]: next }) ?? missingRef(data, table, obj);
  return error === null ? null : `Dữ liệu không hợp lệ: ${error}`;
}

/**
 * Nơi đang dùng `id` mà loadGameData KHÔNG kiểm (chiến pháp/trận hình của đội meta,
 * tướng trong bộ đội meta, tham chiếu của tướng stub).
 */
function usedBy(data: RawGameData, table: GameDataTable, id: string): string | null {
  const generals = data.generals as General[];
  const metaTeams = data.metaTeams as MetaTeam[];
  if (table === 'tactics') {
    const g = generals.find((x) => x.selfTacticId === id);
    if (g) return `tướng "${g.id}"`;
    const mt = metaTeams.find((t) =>
      t.members.some((m) =>
        [m.tactic1, m.tactic2].some((c) => c?.primaryId === id || c?.alternateIds?.includes(id)),
      ),
    );
    if (mt) return `đội meta "${mt.id}"`;
  }
  if (table === 'formations') {
    const mt = metaTeams.find((t) => t.formation?.primaryId === id);
    if (mt) return `đội meta "${mt.id}"`;
  }
  if (table === 'bonds') {
    const g = generals.find((x) => x.bondIds?.includes(id));
    if (g) return `tướng "${g.id}"`;
  }
  if (table === 'generals') {
    const bond = (data.bonds as Bond[]).find((b) => b.memberIds.includes(id));
    if (bond) return `liên kết "${bond.id}"`;
    const mt = metaTeams.find((t) => t.members.some((m) => m.generalId === id));
    if (mt) return `đội meta "${mt.id}"`;
    const set = (data.metaTeamSets as MetaTeamSet[]).find((s) =>
      s.teams.some((t) => t.members?.some((m) => m.generalId === id)),
    );
    if (set) return `bộ đội meta "${set.id}"`;
  }
  return null;
}

/** Lỗi nếu xóa bản ghi `id`; null nếu xóa được. */
export function checkDelete(data: RawGameData, table: GameDataTable, id: string): string | null {
  const key = keyOf(table);
  const next = (data[key] as Item[]).filter((x) => x.id !== id);
  const user = usedBy(data, table, id);
  const error = user ? `${user} đang dùng "${id}"` : loadError({ ...data, [key]: next });
  return error === null ? null : `Không thể xóa, dữ liệu đang được dùng: ${error}`;
}
