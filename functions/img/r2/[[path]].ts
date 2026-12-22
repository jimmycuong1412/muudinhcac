/**
 * GET /img/r2/<key> — công khai, đọc ảnh từ R2 (bucket không bật public).
 *
 * Key cố định theo id nên upload lại sẽ ghi đè: trình duyệt được giữ bản cache
 * nhưng phải hỏi lại bằng ETag (304 nếu chưa đổi) để khách thấy ảnh mới ngay.
 */
import { errorResponse } from '../../_lib/http';
import { SERVE_KEY_PATTERN } from '../../_lib/images';

interface Env {
  IMAGES: R2Bucket;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const key = ([] as string[]).concat(params.path ?? []).join('/');
  // Chỉ phục vụ key ảnh generals|teams; key khác (hoặc quá dài) → 404 ngay,
  // không hỏi R2 (tránh lộ object khác, tránh 500 do key > 1024 byte).
  if (!SERVE_KEY_PATTERN.test(key)) return errorResponse('Không tìm thấy ảnh', 404);
  const object = await env.IMAGES.get(key);
  if (!object) return errorResponse('Không tìm thấy ảnh', 404);

  const headers = {
    'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
    'cache-control': 'public, no-cache',
    etag: object.httpEtag,
    'x-content-type-options': 'nosniff',
  };

  const known = request.headers.get('If-None-Match')?.split(',') ?? [];
  if (known.some((tag) => tag.trim().replace(/^W\//, '') === object.httpEtag)) {
    await object.body.cancel();
    return new Response(null, { status: 304, headers });
  }
  return new Response(object.body, { headers });
};
