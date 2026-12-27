/** DELETE /api/admin/profiles/:id — xoá profile (phiên đăng nhập bị xoá theo). */
import { findUnprotected } from '../../../../_lib/admin-profiles';
import { adminRoute, json } from '../../../../_lib/http';
import { deleteProfile } from '../../../../_lib/profile';

interface Env {
  DB: D1Database;
}

export const onRequestDelete = adminRoute<Env>(async ({ env, params }, admin) => {
  const target = await findUnprotected(env.DB, String(params.id), admin);
  if (target instanceof Response) return target;
  await deleteProfile(env.DB, target.id);
  return json({ ok: true });
});
