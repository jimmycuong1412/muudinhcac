/**
 * GET /api/members — người đã đăng nhập xem kho của nhau. CHỈ ĐỌC: không có handler ghi.
 *
 * Chỉ trả id, tên và kho theo chiều THIẾU (missing) như /api/me/inventory.
 * Không bao giờ trả PIN, hash, token, trạng thái khoá hay quyền admin.
 */
import { requireAuth, UnauthorizedError } from '../../_lib/auth';
import { GameDataUnavailableError, getValidIds } from '../../_lib/gamedata';
import { errorResponse, json } from '../../_lib/http';
import { ownedToMissing, parseIds } from '../../_lib/inventory';

interface Env {
  DB: D1Database;
}

interface Row {
  id: string;
  name: string;
  owned_generals: string;
  owned_tactics: string;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const me = await requireAuth(request, env);
    const ids = await getValidIds(env.DB);
    const res = await env.DB.prepare(
      'SELECT id, name, owned_generals, owned_tactics FROM profiles ORDER BY name_key',
    ).all<Row>();
    const members = (res.results ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      isSelf: p.id === me.id,
      inventory: {
        generals: ownedToMissing(ids.generals, parseIds(p.owned_generals)),
        tactics: ownedToMissing(ids.tactics, parseIds(p.owned_tactics)),
      },
    }));
    return json({ members });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    if (err instanceof GameDataUnavailableError) return errorResponse(err.message, 503);
    throw err;
  }
};
