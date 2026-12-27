import type { General } from '../engine/types'

/**
 * Tướng tạm ẩn khỏi trang Tướng và Kho (chưa có ảnh chân dung). Bỏ id khỏi đây để hiện lại.
 * Đội hình có nhắc tới các tướng này vẫn hiện bình thường.
 */
const HIDDEN_GENERAL_IDS: ReadonlySet<string> = new Set(['tao-chuong', 'tao-chan', 'tuan-du'])

export function visibleGenerals(generals: readonly General[]): General[] {
  return generals.filter((g) => !HIDDEN_GENERAL_IDS.has(g.id))
}
