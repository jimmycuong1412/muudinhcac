/**
 * /api/me/inventory
 *  - GET → kho hiện tại theo chiều THIẾU (missing): { generals, tactics }.
 *  - PUT → lưu kho. Payload là id THIẾU (missing); server quy đổi sang SỞ HỮU
 *          để lưu D1. Id rác (không có trong dữ liệu game) bị LOẠI (mục 8).
 *
 * Chỉ sửa kho của CHÍNH chủ phiên (requireAuth). Không có phiên → 401.
 */
import { updateInventory, type ProfileRow } from '../../_lib/profile';
import { requireAuth, UnauthorizedError } from '../../_lib/auth';
import { missingToOwned, ownedToMissing } from '../../_lib/inventory';
import { GENERAL_IDS, TACTIC_IDS } from '../../_lib/gamedata';
import { asStringArray, errorResponse, json, readJson } from '../../_lib/http';

interface Env {
  DB: D1Database;
}

function ownedFromProfile(profile: ProfileRow): { generals: string[]; tactics: string[] } {
  const g = safeParse(profile.owned_generals);
  const t = safeParse(profile.owned_tactics);
  return { generals: g, tactics: t };
}

function safeParse(value: string): string[] {
  try {
    const arr = JSON.parse(value);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const profile = await requireAuth(request, env);
    const owned = ownedFromProfile(profile);
    return json({
      generals: ownedToMissing(GENERAL_IDS, owned.generals),
      tactics: ownedToMissing(TACTIC_IDS, owned.tactics),
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    throw err;
  }
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const profile = await requireAuth(request, env);

    const body = await readJson<{ generals?: unknown; tactics?: unknown }>(request);
    if (!body) return errorResponse('Body JSON không hợp lệ', 400);

    const missingGenerals = asStringArray(body.generals);
    const missingTactics = asStringArray(body.tactics);
    if (missingGenerals == null || missingTactics == null) {
      return errorResponse('generals và tactics phải là mảng chuỗi id', 400);
    }

    // Quy đổi THIẾU → SỞ HỮU. missingToOwned chỉ sinh id có trong allIds,
    // nên id rác trong payload tự động bị LOẠI (mục 8).
    const ownedGenerals = missingToOwned(GENERAL_IDS, missingGenerals);
    const ownedTactics = missingToOwned(TACTIC_IDS, missingTactics);

    await updateInventory(env.DB, profile.id, ownedGenerals, ownedTactics);

    // Trả lại trạng thái đã lưu theo chiều THIẾU để UI đồng bộ.
    return json({
      generals: ownedToMissing(GENERAL_IDS, ownedGenerals),
      tactics: ownedToMissing(TACTIC_IDS, ownedTactics),
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    throw err;
  }
};
