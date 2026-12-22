/**
 * /api/me
 *  - GET    → tên, kho tướng, kho chiến pháp, các bộ đội hình, cờ isAdmin của CHÍNH chủ phiên.
 *  - DELETE → xoá profile và mọi phiên của nó (FK ON DELETE CASCADE).
 *
 * Chỉ thao tác trên profile của chủ phiên (requireAuth trả profile.id) — KHÔNG
 * bao giờ tin id do client gửi. Không có phiên hợp lệ → 401.
 *
 * Kho trả cho UI theo chiều THIẾU (missing) — xem inventory.ts.
 */
import { deleteProfile, type ProfileRow } from '../_lib/profile';
import { requireAuth, UnauthorizedError } from '../_lib/auth';
import { ownedToMissing } from '../_lib/inventory';
import { GameDataUnavailableError, getValidIds, type ValidIds } from '../_lib/gamedata';
import { errorResponse, json } from '../_lib/http';

interface Env {
  DB: D1Database;
}

function parseIds(value: string): string[] {
  try {
    const arr = JSON.parse(value);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function meView(profile: ProfileRow, ids: ValidIds) {
  const ownedGenerals = parseIds(profile.owned_generals);
  const ownedTactics = parseIds(profile.owned_tactics);
  let teamSets: unknown = [];
  try {
    teamSets = JSON.parse(profile.team_sets);
  } catch {
    teamSets = [];
  }
  return {
    name: profile.name,
    // Chiều THIẾU: id người dùng KHÔNG sở hữu (mục 10: mặc định có hết).
    inventory: {
      generals: ownedToMissing(ids.generals, ownedGenerals),
      tactics: ownedToMissing(ids.tactics, ownedTactics),
    },
    teamSets,
    isAdmin: profile.is_admin === 1,
  };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const profile = await requireAuth(request, env);
    return json(meView(profile, await getValidIds(env.DB)));
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    if (err instanceof GameDataUnavailableError) return errorResponse(err.message, 503);
    throw err;
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const profile = await requireAuth(request, env);
    await deleteProfile(env.DB, profile.id);
    return json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    throw err;
  }
};
