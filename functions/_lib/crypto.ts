/**
 * Băm passkey (mục 8 của thiết kế).
 *
 * Passkey 4 số CHỈ là khoá nhẹ, không phải bảo mật thật — 10.000 tổ hợp.
 * Chống dò bằng: PBKDF2-SHA256 100.000 vòng + khoá sau 5 lần sai (xem profile.ts).
 *
 * Dùng WebCrypto (crypto.subtle) có sẵn trong Cloudflare Workers và Node hiện đại.
 */

/** Số vòng PBKDF2 theo mục 8 (100.000). */
export const PBKDF2_ITERATIONS = 100_000;
/** Kích thước salt theo mục 8 (16 byte). */
export const SALT_BYTES = 16;
/** Độ dài hash sinh ra (bit). SHA-256 = 256 bit = 32 byte. */
const HASH_BITS = 256;

/** Sinh salt ngẫu nhiên 16 byte. */
export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(SALT_BYTES));
}

/** Chuyển byte → chuỗi hex. */
export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

/** Chuyển chuỗi hex → byte. */
export function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) throw new Error('Chuỗi hex không hợp lệ');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function saltToBytes(salt: Uint8Array | string): Uint8Array {
  return typeof salt === 'string' ? fromHex(salt) : salt;
}

/**
 * Băm passkey bằng PBKDF2-SHA256, 100.000 vòng.
 * @param pin  passkey 4 số (chuỗi).
 * @param salt salt 16 byte (Uint8Array) hoặc hex của nó.
 * @returns hash dạng hex (64 ký tự).
 */
export async function hashPin(pin: string, salt: Uint8Array | string): Promise<string> {
  const saltBytes = saltToBytes(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBytes as BufferSource,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    HASH_BITS,
  );
  return toHex(new Uint8Array(bits));
}

/**
 * So sánh hai hash theo thời gian không đổi (không rò rỉ vị trí byte khác nhau).
 */
function constantTimeEqual(a: string, b: string): boolean {
  // Độ dài khác nhau: vẫn chạy hết vòng để không rò rỉ qua thời gian,
  // nhưng kết quả chắc chắn false.
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

/**
 * Kiểm tra passkey: băm `pin` với `salt` rồi so (thời gian không đổi) với `hash` lưu sẵn.
 * @param salt salt lưu trong DB (Uint8Array hoặc hex).
 * @param hash hash hex lưu trong DB.
 */
export async function verifyPin(
  pin: string,
  salt: Uint8Array | string,
  hash: string,
): Promise<boolean> {
  const candidate = await hashPin(pin, salt);
  return constantTimeEqual(candidate, hash);
}
