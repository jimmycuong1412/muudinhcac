/** POST /api/admin/profiles/:id/admin { isAdmin } — cấp hoặc gỡ quyền admin. */
import { findTarget, findUnprotected } from '../../../../_lib/admin-profiles';
import { adminRoute, errorResponse, json, readJson } from '../../../../_lib/http';
import { setAdmin } from '../../../../_lib/profile';

interface Env {
  DB: D1Database;
}

export const onRequestPost = adminRoute<Env>(async ({ request, env, params }, admin) => {
  const id = String(params.id);
  const found = await findTarget(env.DB, id);
  if (found instanceof Response) return found;

  const body = await readJson<{ isAdmin?: unknown }>(request);
  if (!body || typeof body.isAdmin !== 'boolean') return errorResponse('Thiếu isAdmin (true/false)', 400);

  // Gỡ quyền mới cần chặn; cấp quyền cho người đang là chủ hay chính mình không đổi gì.
  const target = body.isAdmin ? found : await findUnprotected(env.DB, id, admin);
  if (target instanceof Response) return target;

  await setAdmin(env.DB, target.id, body.isAdmin);
  return json({ ok: true });
});
