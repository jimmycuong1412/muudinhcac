/**
 * POST /api/profiles — tạo profile mới { name, pin } → trả token (mục 8).
 *
 * Validation (mục 8): tên 2–24 ký tự, pin đúng 4 chữ số → 400 nếu sai.
 * Trùng tên (name_key) → 409. Thành công → tạo phiên, trả { token }.
 * KHÔNG log pin/token.
 */
import { createProfile, DuplicateNameError } from '../_lib/profile';
import { createSession } from '../_lib/auth';
import { errorResponse, isValidDisplayName, isValidPin, json, readJson } from '../_lib/http';

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readJson<{ name?: unknown; pin?: unknown }>(request);
  if (!body) return errorResponse('Body JSON không hợp lệ', 400);

  if (!isValidDisplayName(body.name)) {
    return errorResponse('Tên phải dài 2–24 ký tự', 400);
  }
  if (!isValidPin(body.pin)) {
    return errorResponse('Mã PIN phải gồm đúng 4 chữ số', 400);
  }

  const displayName = (body.name as string).trim();
  const pin = body.pin as string;

  try {
    const profile = await createProfile(env.DB, { displayName, pin });
    const token = await createSession(env.DB, profile.id);
    return json({ token, name: profile.name }, 201);
  } catch (err) {
    if (err instanceof DuplicateNameError) {
      return errorResponse('Tên đã có người dùng', 409);
    }
    throw err;
  }
};
