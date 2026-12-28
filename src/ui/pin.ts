/** PIN của profile mới. Máy chủ giữ bản riêng ở functions/_lib/profile.ts. */
export const DEFAULT_PIN = '1234'

/** 4 số ngẫu nhiên, không bao giờ là PIN mặc định. */
export function randomPin(): string {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  const pin = String(n % 10_000).padStart(4, '0')
  return pin === DEFAULT_PIN ? randomPin() : pin
}
