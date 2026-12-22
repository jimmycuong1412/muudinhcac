/**
 * Kiểm tra ảnh upload và dựng key R2.
 * Key: `generals/<id>.<ext>` hoặc `teams/<id>.<ext>`.
 */

/** Giới hạn 2MB. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Kiểu cho phép → phần mở rộng trong key. */
const EXTENSIONS = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

const KINDS = ['generals', 'teams'];

/** id chỉ gồm chữ, số, `-`, `_` — không cho `/` hay `..` lọt vào key. */
const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,99}$/i;

export type ImageCheck = { key: string } | { error: string; status: 400 | 413 | 415 };

export function checkImageUpload(kind: unknown, id: unknown, file: { type: string; size: number }): ImageCheck {
  if (typeof kind !== 'string' || !KINDS.includes(kind)) return { error: 'kind không hợp lệ', status: 400 };
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return { error: 'id không hợp lệ', status: 400 };
  const ext = EXTENSIONS.get(file.type);
  if (!ext) return { error: 'Chỉ nhận ảnh jpg, png hoặc webp', status: 415 };
  if (file.size > MAX_IMAGE_BYTES) return { error: 'Ảnh vượt quá 2MB', status: 413 };
  return { key: `${kind}/${id}.${ext}` };
}
