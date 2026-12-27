/** POST /api/admin/profiles/:id/unlock — gỡ khoá do nhập sai PIN. */
import { findTarget } from '../../../../_lib/admin-profiles';
import { adminRoute, json } from '../../../../_lib/http';
import { resetFailedAttempts } from '../../../../_lib/profile';

interface Env {
  DB: D1Database;
}

export const onRequestPost = adminRoute<Env>(async ({ env, params }) => {
  const target = await findTarget(env.DB, String(params.id));
  if (target instanceof Response) return target;
  await resetFailedAttempts(env.DB, target.id);
  return json({ ok: true });
});
