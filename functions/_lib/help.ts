/** Phần dùng chung của /api/help. */
import { requireAuth, UnauthorizedError } from './auth';
import { GameDataUnavailableError } from './gamedata';
import { errorResponse } from './http';
import type { ProfileRow } from './profile';

export const MAX_REQUESTS = 10;
export const MAX_HELPERS = 20;
export const MAX_REQUEST_NOTE = 200;

export interface HelpRequestRow {
  id: string;
  owner_id: string;
  note: string;
  created_at: number;
}

export function findRequest(db: D1Database, id: unknown): Promise<HelpRequestRow | null> {
  return db.prepare('SELECT * FROM help_requests WHERE id = ?1').bind(String(id)).first<HelpRequestRow>();
}

export const notFound = (): Response => errorResponse('Không tìm thấy phiếu nhờ này', 404);

/** Chỉ cho người đã đăng nhập: chưa đăng nhập → 401, chưa nạp dữ liệu game → 503. */
export function authRoute<E extends { DB: D1Database }>(
  handler: (context: Parameters<PagesFunction<E>>[0], me: ProfileRow) => Promise<Response>,
): PagesFunction<E> {
  return async (context) => {
    try {
      return await handler(context, await requireAuth(context.request, context.env));
    } catch (err) {
      if (err instanceof UnauthorizedError) return errorResponse(err.message, 401);
      if (err instanceof GameDataUnavailableError) return errorResponse(err.message, 503);
      throw err;
    }
  };
}
