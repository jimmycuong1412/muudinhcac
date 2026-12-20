/**
 * POST /api/me/pin — đổi passkey { oldPin, newPin } (mục 8).
 *
 * Bắt buộc có phiên hợp lệ (requireAuth) VÀ nhập đúng pin cũ. Sinh salt mới +
 * băm pin mới, lưu lại. Validation: newPin đúng 4 chữ số → 400 nếu sai.
 * Sai pin cũ → 401 (không đổi gì). KHÔNG log pin.
 *
 * Chỉ đổi pin của CHÍNH chủ phiên — id lấy từ phiên, không tin client.
 */
import { updatePin } from '../../_lib/profile';
import { requireAuth, UnauthorizedError } from '../../_lib/auth';
import { generateSalt, hashPin, toHex, verifyPin } from '../../_lib/crypto';
import { errorResponse, isValidPin, json, readJson } from '../../_lib/http';

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const profile = await requireAuth(request, env);

    const body = await readJson<{ oldPin?: unknown; newPin?: unknown }>(request);
    if (!body) return errorResponse('Body JSON không hợp lệ', 400);

    if (!isValidPin(body.newPin)) {
      return errorResponse('Mã PIN mới phải gồm đúng 4 chữ số', 400);
    }
    // oldPin cũng phải đúng dạng để verify (không thì chắc chắn sai).
    if (typeof body.oldPin !== 'string') {
      return errorResponse('Thiếu mã PIN hiện tại', 400);
    }

    const okOld = await verifyPin(body.oldPin, profile.pin_salt, profile.pin_hash);
    if (!okOld) {
      return errorResponse('Mã PIN hiện tại không đúng', 401);
    }

    const salt = generateSalt();
    const saltHex = toHex(salt);
    const newHash = await hashPin(body.newPin, salt);
    await updatePin(env.DB, profile.id, saltHex, newHash);

    return json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    throw err;
  }
};
