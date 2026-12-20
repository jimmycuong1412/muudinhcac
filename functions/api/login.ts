/**
 * POST /api/login — { name, pin } → trả token, hoặc lỗi / đang bị khoá (mục 8).
 *
 * THỨ TỰ XỬ LÝ KHOÁ (carry-over từ Task 14 review — bắt buộc):
 *  1. Tra profile theo name_key.
 *  2. Nếu profile đang bị khoá (isLocked) → TỪ CHỐI NGAY, KHÔNG verifyPin,
 *     KHÔNG resetFailedAttempts. Trả thời gian còn lại.
 *  3. Nếu từng bị khoá nhưng cửa sổ khoá ĐÃ HẾT (locked_until <= now) → reset
 *     failed_count về 0 TRƯỚC khi đếm lần thử mới. Nhờ vậy người đã hết khoá mà
 *     gõ sai 1 lần KHÔNG bị khoá lại tức thì — họ có lại đủ 5 lần.
 *  4. verifyPin: đúng → reset + cấp token; sai → recordFailedAttempt.
 *
 * CHỐNG ENUMERATION: "sai tên" và "sai pin" trả CÙNG message + CÙNG status (401).
 * Để đồng đều thời gian, vẫn băm pin một lần kể cả khi không có profile.
 * KHÔNG log pin/token.
 */
import { findByNameKey, isLocked, normalizeName, recordFailedAttempt, resetFailedAttempts } from '../_lib/profile';
import { verifyPin } from '../_lib/crypto';
import { createSession } from '../_lib/auth';
import { errorResponse, isValidPin, json, LOGIN_FAILED_MESSAGE, readJson } from '../_lib/http';

interface Env {
  DB: D1Database;
}

// Salt giả cố định để băm "đốt thời gian" khi không tìm thấy profile (cân bằng
// thời gian phản hồi giữa sai-tên và sai-pin). Không dùng để lưu gì.
const DUMMY_SALT_HEX = '00000000000000000000000000000000';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readJson<{ name?: unknown; pin?: unknown }>(request);
  if (!body) return errorResponse('Body JSON không hợp lệ', 400);

  // Đầu vào không đúng dạng → vẫn trả lỗi đăng nhập chung (không tiết lộ chi tiết).
  if (typeof body.name !== 'string' || !isValidPin(body.pin)) {
    // Đốt thời gian để đồng đều với nhánh có profile.
    await verifyPin(typeof body.pin === 'string' ? body.pin : '', DUMMY_SALT_HEX, 'x');
    return errorResponse(LOGIN_FAILED_MESSAGE, 401);
  }

  const pin = body.pin;
  const nameKey = normalizeName(body.name);
  const now = Date.now();
  const profile = await findByNameKey(env.DB, nameKey);

  if (!profile) {
    // Không có profile: băm giả để cân bằng thời gian, rồi trả lỗi CHUNG.
    await verifyPin(pin, DUMMY_SALT_HEX, 'x');
    return errorResponse(LOGIN_FAILED_MESSAGE, 401);
  }

  // (2) Đang khoá → từ chối ngay, KHÔNG verifyPin / KHÔNG reset.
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

  // (3) Cửa sổ khoá đã hết nhưng failed_count còn tồn → reset trước khi đếm mới,
  //     tránh "gõ sai 1 lần là khoá lại".
  if (profile.locked_until != null && profile.locked_until <= now) {
    await resetFailedAttempts(env.DB, profile.id);
    profile.failed_count = 0;
    profile.locked_until = null;
  }

  // (4) Kiểm pin.
  const ok = await verifyPin(pin, profile.pin_salt, profile.pin_hash);
  if (!ok) {
    await recordFailedAttempt(env.DB, profile.id);
    return errorResponse(LOGIN_FAILED_MESSAGE, 401);
  }

  // Đúng pin: reset bộ đếm, cấp phiên.
  await resetFailedAttempts(env.DB, profile.id);
  const token = await createSession(env.DB, profile.id, now);
  return json({ token, name: profile.name });
};
