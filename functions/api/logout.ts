/**
 * POST /api/logout — xoá phiên hiện tại (mục 8).
 * Lấy token từ header Authorization: Bearer, xoá dòng sessions tương ứng.
 * Luôn trả 200 (idempotent) — không tiết lộ token có tồn tại hay không.
 */
import { deleteSessionByToken, readBearerToken } from '../_lib/auth';
import { json } from '../_lib/http';

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const token = readBearerToken(request);
  if (token) {
    await deleteSessionByToken(env.DB, token);
  }
  return json({ ok: true });
};
