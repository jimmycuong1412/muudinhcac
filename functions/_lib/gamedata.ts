/**
 * Tập id hợp lệ của dữ liệu game (tướng + chiến pháp), dùng để lọc id rác
 * khi lưu kho của profile (mục 8: "Id không có trong dữ liệu game thì bị loại").
 *
 * Đọc từ D1, cache trong bộ nhớ isolate theo gameDataVersion — chỉ nạp lại khi
 * version đổi.
 *
 * Kho chiến pháp của profile KHÔNG gồm chiến pháp tự mang (isSelfOnly=true) — xem
 * mục 8 và tactics.json (`owned_tactics` ... "không gồm chiến pháp tự mang").
 */
import { gameDataVersion, readAllGameData } from './gamedata-store';

interface GeneralLike {
  id: string;
}
interface TacticLike {
  id: string;
  isSelfOnly?: boolean;
}

export interface ValidIds {
  /** Tất cả id tướng có trong dữ liệu game. */
  generals: ReadonlySet<string>;
  /** Id chiến pháp HỌC ĐƯỢC (không gồm chiến pháp tự mang). */
  tactics: ReadonlySet<string>;
}

/** D1 chưa có dữ liệu game. */
export class GameDataUnavailableError extends Error {
  constructor() {
    super('Dữ liệu game chưa được nạp');
    this.name = 'GameDataUnavailableError';
  }
}

let cache: { version: number; ids: ValidIds } | null = null;

/**
 * Ném GameDataUnavailableError khi chưa seed: dùng tập rỗng để quy đổi kho sẽ
 * ghi đè kho của người dùng thành rỗng.
 */
export async function getValidIds(db: D1Database): Promise<ValidIds> {
  const version = await gameDataVersion(db);
  if (cache?.version === version) return cache.ids;

  const data = await readAllGameData(db);
  const generals = data.generals as GeneralLike[];
  const tactics = data.tactics as TacticLike[];
  if (generals.length === 0 || tactics.length === 0) throw new GameDataUnavailableError();

  const ids: ValidIds = {
    generals: new Set(generals.map((g) => g.id)),
    tactics: new Set(tactics.filter((t) => !t.isSelfOnly).map((t) => t.id)),
  };
  cache = { version, ids };
  return ids;
}
