/** PUT /api/help/:id/build — người giúp lưu (hoặc ghi đè) bộ đội CỦA MÌNH trên phiếu này. */
import { checkTeams } from '../../../../src/engine/helpTeams';
import { getValidIds } from '../../../_lib/gamedata';
import { authRoute, findRequest, MAX_HELPERS, notFound } from '../../../_lib/help';
import { errorResponse, json, readJson } from '../../../_lib/http';
import { parseIds } from '../../../_lib/inventory';

interface Env {
  DB: D1Database;
}

export const onRequestPut = authRoute<Env>(async ({ request, env, params }, me) => {
  const help = await findRequest(env.DB, params.id);
  if (!help) return notFound();
  if (help.owner_id === me.id) return errorResponse('Bạn không tự ghép trên phiếu của mình', 403);

  const owner = await env.DB.prepare('SELECT owned_generals, owned_tactics FROM profiles WHERE id = ?1')
    .bind(help.owner_id)
    .first<{ owned_generals: string; owned_tactics: string }>();
  if (!owner) return notFound();

  // Được chọn = người nhờ đang có VÀ còn trong dữ liệu game.
  const ids = await getValidIds(env.DB);
  const body = await readJson<{ teams?: unknown }>(request);
  const checked = checkTeams(body?.teams, {
    generals: new Set(parseIds(owner.owned_generals).filter((id) => ids.generals.has(id))),
    tactics: new Set(parseIds(owner.owned_tactics).filter((id) => ids.tactics.has(id))),
    formations: ids.formations,
  });
  if ('error' in checked) return errorResponse(checked.error, 400);

  const others = await env.DB.prepare('SELECT COUNT(*) AS n FROM help_builds WHERE request_id = ?1 AND helper_id <> ?2')
    .bind(help.id, me.id)
    .first<{ n: number }>();
  if ((others?.n ?? 0) >= MAX_HELPERS) return errorResponse(`Phiếu này đã đủ ${MAX_HELPERS} người giúp`, 409);

  await env.DB.prepare(
    `INSERT INTO help_builds (request_id, helper_id, teams, updated_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (request_id, helper_id) DO UPDATE SET teams = ?3, updated_at = ?4`,
  )
    .bind(help.id, me.id, JSON.stringify(checked.teams), Date.now())
    .run();
  return json({ ok: true });
});
