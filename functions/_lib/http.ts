/**
 * Tiện ích HTTP dùng chung cho các endpoint profile.
 * Gồm: trả JSON, lỗi JSON, đọc body JSON an toàn, và kiểm tra đầu vào (mục 8).
 *
 * KHÔNG BAO GIỜ log pin hay token. Thông báo lỗi đăng nhập phải GIỐNG NHAU cho
 * "sai tên" và "sai pin" để không lộ danh sách tên (chống user enumeration).
 */
import { ForbiddenError, requireAdmin, UnauthorizedError } from './auth';
import type { ProfileRow } from './profile';

/** Thông báo lỗi đăng nhập DÙNG CHUNG cho sai-tên và sai-pin (mục 8). */
export const LOGIN_FAILED_MESSAGE = 'Tên hoặc mã PIN không đúng';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' } as const;

/** Trả về Response JSON với status cho trước. */
export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

/** Trả về Response lỗi dạng { error: message }. */
export function errorResponse(message: string, status: number, extra?: Record<string, unknown>): Response {
  return json({ error: message, ...(extra ?? {}) }, status);
}

/**
 * Bọc handler chỉ dành cho admin: gọi requireAdmin trước, rồi mới chạy handler.
 * Chưa đăng nhập → 401, không phải admin → 403 (không có middleware lỗi chung).
 */
export function adminRoute<E extends { DB: D1Database }>(
  handler: (context: Parameters<PagesFunction<E>>[0], admin: ProfileRow) => Response | Promise<Response>,
): PagesFunction<E> {
  return async (context) => {
    let admin: ProfileRow;
    try {
      admin = await requireAdmin(context.request, context.env);
    } catch (err) {
      if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
      if (err instanceof ForbiddenError) return errorResponse(err.message, 403);
      throw err;
    }
    return handler(context, admin);
  };
}

/** Đọc body JSON; trả null nếu không phải JSON hợp lệ (không ném). */
export async function readJson<T = unknown>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

/** true nếu tên hiển thị hợp lệ: 2–24 ký tự sau khi trim (mục 8). */
export function isValidDisplayName(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const len = name.trim().length;
  return len >= 2 && len <= 24;
}

/** true nếu pin đúng dạng 4 chữ số (mục 8). */
export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}

/** Kiểm tra mảng id (chuỗi) — giữ nguyên, chỉ xác nhận là mảng chuỗi. */
export function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  if (!value.every((x) => typeof x === 'string')) return null;
  return value as string[];
}
