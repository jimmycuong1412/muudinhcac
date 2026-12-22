/**
 * POST /api/admin/upload — chỉ admin. multipart: `file`, `kind` (generals|teams), `id`.
 * Lưu vào R2, trả { key, url: "img/r2/<key>" }. Upload lại cùng key thì ghi đè.
 */
import { adminRoute, errorResponse, json } from '../../_lib/http';
import { checkImageUpload } from '../../_lib/images';

interface Env {
  DB: D1Database;
  IMAGES: R2Bucket;
}

export const onRequestPost = adminRoute<Env>(async ({ request, env }) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse('Body phải là multipart/form-data', 400);
  }

  const file = form.get('file') as File | string | null;
  if (!file || typeof file === 'string') return errorResponse('Thiếu file ảnh', 400);

  const check = checkImageUpload(form.get('kind'), form.get('id'), file);
  if ('error' in check) return errorResponse(check.error, check.status);

  await env.IMAGES.put(check.key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  return json({ key: check.key, url: `img/r2/${check.key}` });
});
