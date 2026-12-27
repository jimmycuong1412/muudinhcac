/**
 * Phần dùng chung của /api/admin/profiles: tìm profile đích và các quy tắc bảo vệ.
 * Máy chủ là nơi chặn thật; giao diện chỉ ẩn nút.
 */
import { findById, type ProfileRow } from './profile';
import { errorResponse } from './http';

/** Profile đích, hoặc Response 404. */
export async function findTarget(db: D1Database, id: string): Promise<ProfileRow | Response> {
  return (await findById(db, id)) ?? errorResponse('Không tìm thấy profile', 404);
}

/**
 * Như findTarget, cho các thao tác làm mất quyền truy cập của người khác (đặt PIN, gỡ quyền, xoá):
 * tài khoản chủ và chính mình thì từ chối (403).
 */
export async function findUnprotected(db: D1Database, id: string, admin: ProfileRow): Promise<ProfileRow | Response> {
  const target = await findTarget(db, id);
  if (target instanceof Response) return target;
  if (target.is_owner === 1) return errorResponse('Không thể làm việc này với tài khoản chủ', 403);
  if (target.id === admin.id) return errorResponse('Không thể làm việc này với chính mình', 403);
  return target;
}
