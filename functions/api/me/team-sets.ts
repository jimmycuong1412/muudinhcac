/**
 * /api/me/team-sets
 *  - GET → các bộ đội hình đã lưu của chủ phiên.
 *  - PUT → lưu các bộ đội hình. Payload: { teamSets: <JSON bất kỳ, thường là mảng> }.
 *          Giới hạn kích thước (mục 8: ví dụ 64 KB) để chống lạm dụng.
 *
 * Chỉ thao tác trên profile của CHÍNH chủ phiên (requireAuth). Không có phiên → 401.
 * Server không áp đặt cấu trúc bộ đội hình (do engine/UI quản lý), chỉ lưu JSON.
 */
import { updateTeamSets } from '../../_lib/profile';
import { requireAuth, UnauthorizedError } from '../../_lib/auth';
import { errorResponse, json, readJson } from '../../_lib/http';

interface Env {
  DB: D1Database;
}

/** Giới hạn kích thước JSON các bộ đội hình (mục 8). */
export const TEAM_SETS_MAX_BYTES = 64 * 1024;

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return [];
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const profile = await requireAuth(request, env);
    return json({ teamSets: safeParse(profile.team_sets) });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    throw err;
  }
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const profile = await requireAuth(request, env);

    const body = await readJson<{ teamSets?: unknown }>(request);
    if (!body || !('teamSets' in body)) {
      return errorResponse('Thiếu trường teamSets', 400);
    }

    const serialized = JSON.stringify(body.teamSets ?? []);
    // Đo bằng byte UTF-8 thật, không phải độ dài ký tự.
    const byteLen = new TextEncoder().encode(serialized).length;
    if (byteLen > TEAM_SETS_MAX_BYTES) {
      return errorResponse(`Bộ đội hình quá lớn (tối đa ${TEAM_SETS_MAX_BYTES} byte)`, 413);
    }

    await updateTeamSets(env.DB, profile.id, serialized);
    return json({ teamSets: body.teamSets ?? [] });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    throw err;
  }
};
