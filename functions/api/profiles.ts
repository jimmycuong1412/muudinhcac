/**
 * POST /api/profiles — tạo profile mới { name } → trả token (mục 8).
 *
 * Không gửi pin thì dùng mã mặc định; trang sẽ nhắc người dùng đổi.
 * Validation (mục 8): tên 2–24 ký tự, pin (nếu gửi) đúng 4 chữ số → 400 nếu sai.
 * Trùng tên (name_key) → 409. Thành công → tạo phiên, trả { token }.
 * Tài khoản mới sở hữu sẵn tất cả (mục 10: kho "mặc định đã chọn hết").
 * Đã cấu hình Turnstile thì phải kèm captchaToken hợp lệ; GET cho biết khoá công khai.
 * KHÔNG log pin/token.
 */
import { createProfile, DEFAULT_PIN, DuplicateNameError } from '../_lib/profile';
import { createSession } from '../_lib/auth';
import { GameDataUnavailableError, getValidIds } from '../_lib/gamedata';
import { errorResponse, isValidDisplayName, isValidPin, json, readJson } from '../_lib/http';
import { captchaSiteKey, verifyCaptcha, type TurnstileEnv } from '../_lib/turnstile';

interface Env extends TurnstileEnv {
  DB: D1Database;
}

/** Kho ban đầu = mọi thứ đang có. Chưa nạp dữ liệu game thì vẫn cho tạo tài khoản, kho trống. */
async function startingInventory(db: D1Database) {
  try {
    const ids = await getValidIds(db);
    return { ownedGenerals: [...ids.generals], ownedTactics: [...ids.tactics] };
  } catch (err) {
    if (err instanceof GameDataUnavailableError) return {};
    throw err;
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) =>
  json({ turnstileSiteKey: captchaSiteKey(env) });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readJson<{ name?: unknown; pin?: unknown; captchaToken?: unknown }>(request);
  if (!body) return errorResponse('Body JSON không hợp lệ', 400);

  if (!isValidDisplayName(body.name)) {
    return errorResponse('Tên phải dài 2–24 ký tự', 400);
  }
  const requestedPin = body.pin === undefined ? DEFAULT_PIN : body.pin;
  if (!isValidPin(requestedPin)) {
    return errorResponse('Mã PIN phải gồm đúng 4 chữ số', 400);
  }

  if (captchaSiteKey(env)) {
    const token = body.captchaToken;
    const result =
      typeof token === 'string' && token
        ? await verifyCaptcha(env.TURNSTILE_SECRET_KEY!, token)
        : 'failed';
    if (result === 'failed') return errorResponse('Chưa xác nhận được captcha, thử lại', 400);
    if (result === 'unavailable') return errorResponse('Không kiểm tra được captcha, thử lại sau', 503);
  }

  const displayName = (body.name as string).trim();
  const pin = requestedPin as string;

  try {
    const inventory = await startingInventory(env.DB);
    const profile = await createProfile(env.DB, { displayName, pin, ...inventory });
    const token = await createSession(env.DB, profile.id);
    return json({ token, name: profile.name }, 201);
  } catch (err) {
    if (err instanceof DuplicateNameError) {
      return errorResponse('Tên đã có người dùng', 409);
    }
    throw err;
  }
};
