/** DELETE /api/help/:id/builds/:helperId — chủ phiếu hoặc chính người ghép xoá một bộ đội. */
import { authRoute, findRequest, notFound } from '../../../../_lib/help';
import { errorResponse, json } from '../../../../_lib/http';

interface Env {
  DB: D1Database;
}

export const onRequestDelete = authRoute<Env>(async ({ env, params }, me) => {
  const help = await findRequest(env.DB, params.id);
  if (!help) return notFound();
  const helperId = String(params.helperId);
  if (me.id !== help.owner_id && me.id !== helperId) {
    return errorResponse('Bạn không xoá được bộ đội của người khác', 403);
  }
  await env.DB.prepare('DELETE FROM help_builds WHERE request_id = ?1 AND helper_id = ?2')
    .bind(help.id, helperId)
    .run();
  return json({ ok: true });
});
