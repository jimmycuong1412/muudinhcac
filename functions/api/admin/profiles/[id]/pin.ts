/**
 * POST /api/admin/profiles/:id/pin { pin } — đặt PIN mới cho người quên PIN.
 * Mọi phiên của người đó bị thu hồi và khoá được gỡ. KHÔNG log pin.
 */
import { findUnprotected } from '../../../../_lib/admin-profiles';
import { revokeOtherSessions } from '../../../../_lib/auth';
import { generateSalt, hashPin, toHex } from '../../../../_lib/crypto';
import { adminRoute, errorResponse, isValidPin, json, readJson } from '../../../../_lib/http';
import { resetFailedAttempts, updatePin } from '../../../../_lib/profile';

interface Env {
  DB: D1Database;
}

export const onRequestPost = adminRoute<Env>(async ({ request, env, params }, admin) => {
  const target = await findUnprotected(env.DB, String(params.id), admin);
  if (target instanceof Response) return target;

  const body = await readJson<{ pin?: unknown }>(request);
  if (!body || !isValidPin(body.pin)) return errorResponse('Mã PIN mới phải gồm đúng 4 chữ số', 400);

  const salt = generateSalt();
  await updatePin(env.DB, target.id, toHex(salt), await hashPin(body.pin, salt));
  await resetFailedAttempts(env.DB, target.id);
  await revokeOtherSessions(env.DB, target.id, null);
  return json({ ok: true });
});
