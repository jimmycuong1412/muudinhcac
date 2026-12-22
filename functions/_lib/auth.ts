/**
 * Xác thực phiên cho API profile (mục 8).
 *
 * - Token phiên: 32 byte ngẫu nhiên, trao cho client dưới dạng hex.
 * - D1 CHỈ lưu SHA-256(token) (cột sessions.token_hash), không lưu token gốc.
 * - Client giữ token trong localStorage và gửi qua header `Authorization: Bearer <token>`
 *   (mục 8). Không dùng cookie, không đưa token vào URL/log.
 */
import { toHex } from './crypto';
import { findById, type ProfileRow } from './profile';

/** Phiên đăng nhập 90 ngày (mục 8/10: "nhớ phiên 90 ngày"). */
export const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Ném khi không có/không hợp lệ phiên — handler biến thành 401. */
export class UnauthorizedError extends Error {
  constructor(message = 'Chưa đăng nhập') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

/** Ném khi đã đăng nhập nhưng không phải admin — handler biến thành 403. */
export class ForbiddenError extends Error {
  constructor(message = 'Không có quyền') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** Sinh token phiên ngẫu nhiên 32 byte, trả hex (64 ký tự). */
export function generateSessionToken(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

/** Băm token bằng SHA-256, trả hex. Chỉ bản băm này được lưu/tra trong D1. */
export async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return toHex(new Uint8Array(digest));
}

/**
 * Tạo phiên mới cho một profile: sinh token, lưu SHA-256(token) + hạn.
 * Trả token GỐC để gửi cho client (chỉ lần này; server không giữ được nó).
 */
export async function createSession(
  db: D1Database,
  profileId: string,
  now: number = Date.now(),
): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = await hashToken(token);
  const expiresAt = now + SESSION_TTL_MS;
  await db
    .prepare(
      'INSERT INTO sessions (token_hash, profile_id, expires_at) VALUES (?1, ?2, ?3)',
    )
    .bind(tokenHash, profileId, expiresAt)
    .run();
  return token;
}

/** Đọc bearer token từ header Authorization. Trả null nếu không có/không đúng dạng. */
export function readBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? request.headers.get('authorization');
  if (!header) return null;
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return m ? m[1].trim() : null;
}

/**
 * Xác thực request → trả về ProfileRow của chủ phiên, hoặc ném UnauthorizedError.
 * Phiên hết hạn được coi như không hợp lệ (và dọn luôn khỏi D1).
 */
export async function requireAuth(
  request: Request,
  env: { DB: D1Database },
  now: number = Date.now(),
): Promise<ProfileRow> {
  const token = readBearerToken(request);
  if (!token) throw new UnauthorizedError();

  const tokenHash = await hashToken(token);
  const session = await env.DB
    .prepare('SELECT profile_id, expires_at FROM sessions WHERE token_hash = ?1')
    .bind(tokenHash)
    .first<{ profile_id: string; expires_at: number }>();

  if (!session) throw new UnauthorizedError();

  if (session.expires_at <= now) {
    // Phiên hết hạn: dọn và từ chối.
    await deleteSession(env.DB, tokenHash);
    throw new UnauthorizedError('Phiên đã hết hạn');
  }

  const profile = await findById(env.DB, session.profile_id);
  if (!profile) {
    // Profile đã bị xoá nhưng phiên còn sót (hiếm vì có ON DELETE CASCADE).
    await deleteSession(env.DB, tokenHash);
    throw new UnauthorizedError();
  }
  return profile;
}

/**
 * Như requireAuth, nhưng chỉ cho admin (profiles.is_admin = 1).
 * Ném UnauthorizedError nếu chưa đăng nhập, ForbiddenError nếu không phải admin.
 */
export async function requireAdmin(
  request: Request,
  env: { DB: D1Database },
  now: number = Date.now(),
): Promise<ProfileRow> {
  const profile = await requireAuth(request, env, now);
  if (profile.is_admin !== 1) throw new ForbiddenError();
  return profile;
}

/** Xoá một phiên theo token_hash (dùng cho logout và dọn phiên hỏng). */
export async function deleteSession(db: D1Database, tokenHash: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(tokenHash).run();
}

/** Xoá phiên ứng với token gốc (tiện cho logout handler). */
export async function deleteSessionByToken(db: D1Database, token: string): Promise<void> {
  await deleteSession(db, await hashToken(token));
}

/**
 * Thu hồi MỌI phiên của một profile TRỪ phiên đang giữ `keepTokenHash` (I2).
 * Dùng khi đổi passkey: token cũ (có thể đã lộ) phải chết ngay, nhưng phiên hiện
 * tại được giữ để người dùng không bị đá ra. Truyền keepTokenHash = null để xoá hết.
 */
export async function revokeOtherSessions(
  db: D1Database,
  profileId: string,
  keepTokenHash: string | null,
): Promise<void> {
  if (keepTokenHash == null) {
    await db.prepare('DELETE FROM sessions WHERE profile_id = ?1').bind(profileId).run();
    return;
  }
  await db
    .prepare('DELETE FROM sessions WHERE profile_id = ?1 AND token_hash != ?2')
    .bind(profileId, keepTokenHash)
    .run();
}
