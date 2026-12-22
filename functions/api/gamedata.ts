/**
 * GET /api/gamedata → toàn bộ dữ liệu game (công khai, không cần đăng nhập).
 *
 * ETag = version (gameDataVersion); If-None-Match khớp → 304. `Cache-Control: no-cache`
 * buộc trình duyệt luôn hỏi lại, nên khách thấy thay đổi của admin ngay.
 * D1 lỗi / chưa migrate / chưa seed → 503 để UI báo lỗi và cho thử lại.
 */
import { gameDataVersion, readAllGameData } from '../_lib/gamedata-store';
import { errorResponse, json } from '../_lib/http';

interface Env {
  DB: D1Database;
}

/** So khớp yếu theo RFC 9110 (Cloudflare có thể đổi ETag thành W/ khi nén). */
function matches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(',').some((v) => v.trim().replace(/^W\//, '') === etag);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    // Đọc version TRƯỚC dữ liệu: nếu có ghi xen giữa thì ETag chỉ cũ hơn dữ liệu
    // (lần sau tải lại), không bao giờ gắn ETag mới cho dữ liệu cũ.
    const version = await gameDataVersion(env.DB);
    if (version === 0) return errorResponse('Dữ liệu game chưa được nạp', 503);

    const headers = { ETag: `"${version}"`, 'Cache-Control': 'no-cache' };
    if (matches(request.headers.get('If-None-Match'), headers.ETag)) {
      return new Response(null, { status: 304, headers });
    }

    const res = json(await readAllGameData(env.DB));
    for (const [name, value] of Object.entries(headers)) res.headers.set(name, value);
    return res;
  } catch (err) {
    console.error('GET /api/gamedata', err);
    return errorResponse('Không đọc được dữ liệu game', 503);
  }
};
