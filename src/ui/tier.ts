/** Thứ tự hạng: T0 < T0.5+ < T0.5 < T0.5- < T1 …; hạng không đọc được đứng cuối. */
export function tierRank(tier: string): number {
  const m = /^T(\d+(?:\.\d+)?)([+-]?)/.exec(tier)
  if (!m) return Infinity
  return Number(m[1]) + (m[2] === '+' ? -0.01 : m[2] === '-' ? 0.01 : 0)
}
