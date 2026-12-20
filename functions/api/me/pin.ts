/**
 * POST /api/me/pin — đổi passkey { oldPin, newPin } (mục 8).
 *
 * Bắt buộc có phiên hợp lệ (requireAuth) VÀ nhập đúng pin cũ.
 *
 * BẢO MẬT (fix round 1):
 *  - I1: kiểm oldPin phải qua ĐÚNG quy trình lockout như /api/login — nếu không,
 *    một token hợp lệ bị đánh cắp có thể dò hết 10.000 tổ hợp 4 số rồi đổi pin
 *    chiếm tài khoản mà không bao giờ chạm lockout. Thứ tự: isLocked→429 trước;
 *    reset-before-count khi cửa sổ khoá đã hết; recordFailedAttempt khi sai;
 *    resetFailedAttempts khi đúng.
 *  - I2: đổi pin thành công → thu hồi MỌI phiên khác của profile (giữ phiên hiện
 *    tại). Token cũ (có thể đã lộ) chết ngay thay vì sống tới 90 ngày.
 *
 * Validation: newPin đúng 4 chữ số → 400. KHÔNG log pin.
 * Chỉ đổi pin của CHÍNH chủ phiên — id lấy từ phiên, không tin client.
 */
import { isLocked, recordFailedAttempt, resetFailedAttempts, updatePin } from '../../_lib/profile';
import { hashToken, readBearerToken, requireAuth, revokeOtherSessions, UnauthorizedError } from '../../_lib/auth';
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
    if (typeof body.oldPin !== 'string') {
      return errorResponse('Thiếu mã PIN hiện tại', 400);
    }

    const now = Date.now();

    // (I1) Đang khoá → từ chối NGAY, không verify, không ghi nhận thêm.
    if (isLocked(profile, now)) {
      const remainingMs = (profile.locked_until ?? now) - now;
      return json(
        {
          error: 'Profile đang bị khoá do thử sai nhiều lần',
          locked: true,
          remainingMs: Math.max(0, remainingMs),
        },
        429,
      );
    }

    // (I1) Cửa sổ khoá đã hết nhưng failed_count còn → reset trước khi đếm mới.
    if (profile.locked_until != null && profile.locked_until <= now) {
      await resetFailedAttempts(env.DB, profile.id);
      profile.failed_count = 0;
      profile.locked_until = null;
    }

    // (I1) Kiểm oldPin như một lần "đăng nhập": sai thì tính vào lockout.
    const okOld = await verifyPin(body.oldPin, profile.pin_salt, profile.pin_hash);
    if (!okOld) {
      const after = await recordFailedAttempt(env.DB, profile.id);
      if (after.locked_until != null && after.locked_until > now) {
        const remainingMs = after.locked_until - now;
        return json(
          {
            error: 'Profile đang bị khoá do thử sai nhiều lần',
            locked: true,
            remainingMs: Math.max(0, remainingMs),
          },
          429,
        );
      }
      return errorResponse('Mã PIN hiện tại không đúng', 401);
    }

    // Đúng oldPin: reset bộ đếm, ghi pin mới.
    await resetFailedAttempts(env.DB, profile.id);
    const salt = generateSalt();
    const saltHex = toHex(salt);
    const newHash = await hashPin(body.newPin, salt);
    await updatePin(env.DB, profile.id, saltHex, newHash);

    // (I2) Thu hồi mọi phiên khác, giữ phiên hiện tại.
    const currentToken = readBearerToken(request);
    const keepHash = currentToken ? await hashToken(currentToken) : null;
    await revokeOtherSessions(env.DB, profile.id, keepHash);

    return json({ ok: true });
  } catch (err) {
    if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
    throw err;
  }
};
