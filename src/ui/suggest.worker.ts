/// <reference lib="webworker" />
import { suggestTeamSets } from '../engine/suggest'
import { gameData, gameConfig } from './data'
import type { Team } from '../engine/team'
import type { TeamSet } from '../engine/teamset'

/* ===========================================================================
 * Web Worker gợi ý bộ đội hình (spec §9). Chạy `suggestTeamSets` (có thể chậm)
 * ngoài luồng chính để giao diện KHÔNG đơ.
 *
 * Giao thức tin nhắn:
 *   Vào  (main → worker): SuggestRequest
 *     { id, inventory, k, locked?, timeBudgetMs? }
 *     - `inventory`: danh sách id tướng KHẢ DỤNG (đã đổi chiều MISSING→AVAILABLE
 *        ở tầng gọi, đã lọc theo mùa). Worker KHÔNG tự đổi chiều.
 *     - Dữ liệu game + config lấy từ bó sẵn (`./data`), KHÔNG truyền qua
 *       postMessage (tránh phải tuần tự hoá Map `byId`).
 *   Ra   (worker → main): SuggestResponse
 *     - thành công: { id, ok: true, result }
 *     - lỗi:        { id, ok: false, error }
 *
 * Worker THUẦN: chỉ import engine + dữ liệu, không chạm store/React.
 * ======================================================================== */

export interface SuggestRequest {
  /** Mã khớp yêu cầu↔phản hồi (bỏ qua phản hồi cũ khi người dùng bấm lại). */
  id: number
  /** Id tướng KHẢ DỤNG (owned, đã lọc mùa). */
  inventory: string[]
  k: number
  locked?: Team[]
  timeBudgetMs?: number
}

export interface SuggestOk {
  id: number
  ok: true
  result: {
    best: TeamSet
    alternatives: TeamSet[]
    leftover: string[]
    maxTeams: number
    approximate: boolean
  }
}

export interface SuggestErr {
  id: number
  ok: false
  error: string
}

export type SuggestResponse = SuggestOk | SuggestErr

const ctx = self as unknown as DedicatedWorkerGlobalScope

ctx.onmessage = (ev: MessageEvent<SuggestRequest>) => {
  const req = ev.data
  try {
    const result = suggestTeamSets(req.inventory, req.k, gameData, gameConfig, {
      locked: req.locked,
      timeBudgetMs: req.timeBudgetMs,
    })
    const res: SuggestOk = { id: req.id, ok: true, result }
    ctx.postMessage(res)
  } catch (e) {
    const res: SuggestErr = {
      id: req.id,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    }
    ctx.postMessage(res)
  }
}
