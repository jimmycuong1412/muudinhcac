import { loadGameData } from '../engine/data'
import type { GameData } from '../engine/data'

/**
 * Nạp dữ liệu game từ API (D1). Lỗi mạng / non-2xx / dữ liệu hỏng đều NÉM —
 * cố ý không fallback sang dữ liệu gói sẵn, tránh hiển thị bản cũ mà không ai biết.
 */
export async function fetchGameData(): Promise<GameData> {
  // Timeout: request treo → NÉM (vào màn lỗi + Thử lại) thay vì kẹt "Đang tải…".
  const res = await fetch('/api/gamedata', { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`Không tải được dữ liệu game (${res.status})`)
  return loadGameData(await res.json())
}
