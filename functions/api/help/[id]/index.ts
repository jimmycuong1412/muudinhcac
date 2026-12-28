/**
 * /api/help/:id
 *  - GET    → phiếu, kho người nhờ (chiều THIẾU) và các bộ đội. Chủ phiếu thấy mọi bộ,
 *             người khác chỉ thấy bộ của mình.
 *  - DELETE → chủ phiếu xoá phiếu (bộ đội xoá theo, link hết tác dụng).
 */
import { getValidIds } from '../../../_lib/gamedata';
import { authRoute, findRequest, notFound } from '../../../_lib/help';
import { errorResponse, json } from '../../../_lib/http';
import { ownedToMissing, parseIds } from '../../../_lib/inventory';

interface Env {
  DB: D1Database;
}

interface BuildRow {
  helper_id: string;
  helper_name: string;
  teams: string;
  updated_at: number;
}

export const onRequestGet = authRoute<Env>(async ({ env, params }, me) => {
  const help = await findRequest(env.DB, params.id);
  if (!help) return notFound();
  const owner = await env.DB.prepare('SELECT name, owned_generals, owned_tactics FROM profiles WHERE id = ?1')
    .bind(help.owner_id)
    .first<{ name: string; owned_generals: string; owned_tactics: string }>();
  if (!owner) return notFound();

  const isOwner = help.owner_id === me.id;
  const ids = await getValidIds(env.DB);
  const res = await env.DB.prepare(
    `SELECT b.helper_id, p.name AS helper_name, b.teams, b.updated_at
       FROM help_builds b JOIN profiles p ON p.id = b.helper_id
      WHERE b.request_id = ?1 AND (?2 = 1 OR b.helper_id = ?3)
      ORDER BY b.updated_at DESC`,
  )
    .bind(help.id, isOwner ? 1 : 0, me.id)
    .all<BuildRow>();

  return json({
    request: { id: help.id, note: help.note, createdAt: help.created_at, ownerName: owner.name, isOwner },
    inventory: {
      generals: ownedToMissing(ids.generals, parseIds(owner.owned_generals)),
      tactics: ownedToMissing(ids.tactics, parseIds(owner.owned_tactics)),
    },
    builds: (res.results ?? []).map((b) => ({
      helperId: b.helper_id,
      helperName: b.helper_name,
      isSelf: b.helper_id === me.id,
      updatedAt: b.updated_at,
      teams: JSON.parse(b.teams) as unknown,
    })),
  });
});

export const onRequestDelete = authRoute<Env>(async ({ env, params }, me) => {
  const help = await findRequest(env.DB, params.id);
  if (!help) return notFound();
  if (help.owner_id !== me.id) return errorResponse('Chỉ người tạo phiếu mới xoá được', 403);
  await env.DB.prepare('DELETE FROM help_requests WHERE id = ?1').bind(help.id).run();
  return json({ ok: true });
});
