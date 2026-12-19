import type { Config, GameData, General, TroopType } from './types'
import type { Team, Slot } from './team'
import type { TeamSet } from './teamset'
import { scoreTeam } from './score'

/**
 * Gợi ý 1–5 đội không trùng tướng từ kho (mục 9).
 *
 * Thuật toán:
 *   1. Liệt kê mọi tổ hợp 3 tướng từ kho (sau khi loại tướng của đội `locked`).
 *   2. Chấm từng tổ hợp theo kiểu CHƯA TÍNH CHIẾN PHÁP (`ignoreTactics`).
 *   3. Giữ ~`suggestKeepTop` tổ hợp điểm cao nhất (sắp xếp xác định).
 *   4. Nhánh-cận (branch and bound) chọn `k` tổ hợp rời nhau, tối đa tổng điểm.
 *      Cận trên = tổng hiện có + tổng điểm cao nhất có thể của các tổ hợp còn lại
 *      vẫn tương thích (không đụng tướng đã dùng). Tie-break: ưu tiên bộ có đội
 *      yếu nhất mạnh hơn (so sánh dãy điểm tăng dần theo thứ tự từ điển ngược).
 *   5. Tôn trọng `suggestTimeBudgetMs` (Date.now()); hết giờ → trả tốt nhất đang
 *      có kèm `approximate: true`.
 */

const ALL_TROOPS: readonly TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']
const DEFAULT_KEEP_TOP = 2000
const DEFAULT_BUDGET_MS = 3000

/** Binh chủng chung lợi nhất cho cả 3 tướng (giống score.ts). */
function bestSharedTroopType(generals: General[]): TroopType {
  for (const tt of ALL_TROOPS) {
    if (generals.every((g) => g.troopTypes.includes(tt))) return tt
  }
  let best: TroopType = ALL_TROOPS[0]
  let bestCount = -1
  for (const tt of ALL_TROOPS) {
    const c = generals.filter((g) => g.troopTypes.includes(tt)).length
    if (c > bestCount) {
      bestCount = c
      best = tt
    }
  }
  return best
}

/** Dựng Team 3 tướng với binh chủng chung lợi nhất và trận hình mặc định. */
function buildTeam(generalIds: readonly [string, string, string], data: GameData): Team {
  const generals = generalIds.map((id) => data.byId.generals.get(id)!)
  const troopType = bestSharedTroopType(generals)
  const formationId = data.formations[0]?.id ?? ''
  const slot = (generalId: string, row: Slot['row']): Slot => ({
    generalId,
    row,
    tacticIds: [undefined, undefined],
  })
  return {
    formationId,
    troopType,
    slots: [
      slot(generalIds[0], 'front'),
      slot(generalIds[1], 'front'),
      slot(generalIds[2], 'back'),
    ],
  }
}

/** Một ứng viên tổ hợp 3 tướng đã chấm điểm, với bitmask vị trí tướng. */
interface Candidate {
  ids: [string, string, string]
  idxBits: bigint // bitmask các chỉ số tướng trong `pool`
  score: number
}

/** So sánh tie-break: bộ nào có đội yếu nhất mạnh hơn thì tốt hơn.
 *  Trả > 0 nếu `a` tốt hơn `b`, < 0 nếu kém hơn, 0 nếu bằng.
 *  So dãy điểm tăng dần theo thứ tự từ điển: điểm nhỏ nhất lớn hơn → tốt hơn. */
function compareWeakest(a: number[], b: number[]): number {
  const sa = [...a].sort((x, y) => x - y)
  const sb = [...b].sort((x, y) => x - y)
  for (let i = 0; i < Math.min(sa.length, sb.length); i++) {
    if (sa[i] !== sb[i]) return sa[i] - sb[i]
  }
  return 0
}

export function suggestTeamSets(
  inventory: string[],
  k: number,
  data: GameData,
  config: Config,
  opts?: { locked?: Team[]; timeBudgetMs?: number },
): { best: TeamSet; alternatives: TeamSet[]; leftover: string[]; maxTeams: number; approximate: boolean } {
  const startedAt = Date.now()
  const budgetMs = opts?.timeBudgetMs ?? config.suggestTimeBudgetMs ?? DEFAULT_BUDGET_MS
  const keepTop = config.suggestKeepTop ?? DEFAULT_KEEP_TOP
  const locked = opts?.locked ?? []

  // --- Kho khả dụng: id hợp lệ, không trùng, loại tướng của đội locked. ---
  const lockedIds = new Set<string>()
  for (const t of locked) for (const s of t.slots) lockedIds.add(s.generalId)

  const seen = new Set<string>()
  const pool: string[] = []
  for (const id of inventory) {
    if (lockedIds.has(id)) continue
    if (seen.has(id)) continue
    if (!data.byId.generals.has(id)) continue
    seen.add(id)
    pool.push(id)
  }
  // Xác định: sắp xếp pool theo id để thứ tự inventory không ảnh hưởng kết quả.
  pool.sort()

  // `k` là tổng số đội mong muốn, KỂ CẢ đội locked.
  // Số đội còn phải gợi ý thêm = k - số đội đã khoá, giới hạn bởi số tướng khả dụng.
  const wantSuggest = Math.max(0, k - locked.length)
  const needSuggest = Math.min(wantSuggest, Math.floor(pool.length / 3))
  const maxTeams = locked.length + needSuggest

  // Trống → trả locked (nếu có) làm best.
  if (needSuggest === 0) {
    const used = new Set(lockedIds)
    const leftover = pool.filter((id) => !used.has(id))
    return {
      best: { teams: [...locked] },
      alternatives: [],
      leftover,
      maxTeams,
      approximate: false,
    }
  }

  const n = pool.length
  const idxOf = new Map<string, number>()
  pool.forEach((id, i) => idxOf.set(id, i))

  // --- Bước 1–2: liệt kê & chấm mọi tổ hợp 3. ---
  // Dành ~70% ngân sách cho khâu liệt kê+chấm, chừa phần còn lại cho B&B.
  // Kho lớn (~150 tướng → ~550k tổ hợp) có thể không chấm hết trong ngân sách;
  // khi đó dừng sớm với số tổ hợp đã gom được và đánh dấu approximate.
  const enumBudget = startedAt + Math.max(0, Math.floor(budgetMs * 0.7))
  const candidates: Candidate[] = []
  let enumTimedOut = false
  let checkCounter = 0
  outer: for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        // kiểm tra ngân sách mỗi 4096 tổ hợp để không gọi Date.now() quá nhiều
        if ((checkCounter++ & 0xfff) === 0 && Date.now() > enumBudget) {
          enumTimedOut = true
          break outer
        }
        const ids: [string, string, string] = [pool[a], pool[b], pool[c]]
        const team = buildTeam(ids, data)
        const score = scoreTeam(team, data, config, { ignoreTactics: true }).total
        const idxBits = (1n << BigInt(a)) | (1n << BigInt(b)) | (1n << BigInt(c))
        candidates.push({ ids, idxBits, score })
      }
    }
  }

  // --- Bước 3: sắp xếp xác định (điểm giảm dần, rồi id tăng dần) & giữ top. ---
  candidates.sort((x, y) => {
    if (y.score !== x.score) return y.score - x.score
    const kx = x.ids.join(',')
    const ky = y.ids.join(',')
    return kx < ky ? -1 : kx > ky ? 1 : 0
  })
  const kept = candidates.slice(0, Math.max(keepTop, needSuggest))
  const m = kept.length

  // Tiền tố điểm cao nhất: vì đã sắp giảm dần, best còn lại từ vị trí i là kept[i].score.
  // Cận trên khi đã chọn `chosen` đội, đang xét từ index `start`:
  //   score tối đa của (needSuggest - chosen) đội tiếp theo không đụng `usedBits`.
  // Để cận chặt & nhanh: lấy tổng (needSuggest-chosen) tổ hợp tương thích điểm cao nhất
  // bằng cách quét tuyến tính từ `start` (kept đã giảm dần).
  function upperBound(start: number, usedBits: bigint, remain: number): number {
    if (remain === 0) return 0
    let sum = 0
    let cnt = 0
    for (let i = start; i < m && cnt < remain; i++) {
      if ((kept[i].idxBits & usedBits) === 0n) {
        sum += kept[i].score
        cnt++
      }
    }
    return sum
  }

  // --- Bước 4: branch and bound. Thu thập tối đa 3 lời giải tốt nhất (best + 2 alt). ---
  interface Solution {
    picks: number[] // chỉ số trong `kept`
    total: number
    scores: number[]
  }
  const solutions: Solution[] = []
  let bestTotal = -Infinity
  let timedOut = false

  /** Chèn một lời giải vào top-3, so bằng total rồi tie-break đội yếu nhất. */
  function consider(picks: number[], total: number, scores: number[]) {
    // tránh trùng y hệt tập tổ hợp
    const key = [...picks].sort((p, q) => p - q).join('|')
    for (const s of solutions) if ([...s.picks].sort((p, q) => p - q).join('|') === key) return
    solutions.push({ picks: [...picks], total, scores: [...scores] })
    solutions.sort((s1, s2) => {
      if (s2.total !== s1.total) return s2.total - s1.total
      const w = compareWeakest(s2.scores, s1.scores) // ngược: đội yếu mạnh hơn lên trước
      if (w !== 0) return w
      // ổn định: theo tập chỉ số
      const a = [...s1.picks].sort((p, q) => p - q).join('|')
      const b = [...s2.picks].sort((p, q) => p - q).join('|')
      return a < b ? -1 : a > b ? 1 : 0
    })
    if (solutions.length > 3) solutions.length = 3
    bestTotal = solutions[0].total
  }

  const curPicks: number[] = []
  const curScores: number[] = []

  function dfs(start: number, usedBits: bigint, chosen: number, acc: number) {
    if (timedOut) return
    if (chosen === needSuggest) {
      consider(curPicks, acc, curScores)
      return
    }
    // kiểm tra ngân sách thời gian định kỳ
    if (Date.now() - startedAt > budgetMs) {
      timedOut = true
      return
    }
    // cận trên: nếu kể cả tốt nhất còn lại cũng không vượt lời giải thứ 3 hiện có → cắt.
    const remain = needSuggest - chosen
    const ub = acc + upperBound(start, usedBits, remain)
    // nếu đã đủ 3 lời giải và cận ≤ lời giải tệ nhất trong top-3 → không thể cải thiện top-1,
    // nhưng vẫn cần cho alternatives; chỉ cắt khi không vượt được cả top-3 tệ nhất.
    const worstKeep = solutions.length >= 3 ? solutions[solutions.length - 1].total : -Infinity
    if (ub < worstKeep) return
    // không đủ tổ hợp tương thích để hoàn thành → cắt
    if (upperBoundCount(start, usedBits, remain) < remain) return

    for (let i = start; i < m; i++) {
      if (timedOut) return
      const cand = kept[i]
      if ((cand.idxBits & usedBits) !== 0n) continue
      curPicks.push(i)
      curScores.push(cand.score)
      dfs(i + 1, usedBits | cand.idxBits, chosen + 1, acc + cand.score)
      curPicks.pop()
      curScores.pop()
    }
  }

  /** Đếm số tổ hợp tương thích còn lại từ `start` (để cắt nhánh thiếu). */
  function upperBoundCount(start: number, usedBits: bigint, remain: number): number {
    let cnt = 0
    for (let i = start; i < m && cnt < remain; i++) {
      if ((kept[i].idxBits & usedBits) === 0n) cnt++
    }
    return cnt
  }

  // Hạt giống tham lam (greedy): chọn lần lượt tổ hợp điểm cao nhất còn rời nhau.
  // Cho một incumbent hợp lệ NGAY, nên nếu B&B hết giờ sớm thì best-so-far vẫn tốt.
  // B&B sau đó vẫn tìm ra lời giải tối ưu (greedy không chặn nhánh nào).
  {
    const picks: number[] = []
    let usedBits = 0n
    for (let i = 0; i < m && picks.length < needSuggest; i++) {
      if ((kept[i].idxBits & usedBits) === 0n) {
        picks.push(i)
        usedBits |= kept[i].idxBits
      }
    }
    if (picks.length === needSuggest) {
      const scores = picks.map((i) => kept[i].score)
      consider(picks, scores.reduce((s, v) => s + v, 0), scores)
    }
  }

  dfs(0, 0n, 0, 0)

  const approximate = timedOut || enumTimedOut

  function toTeamSet(sol: Solution): TeamSet {
    const teams = sol.picks.map((i) => buildTeam(kept[i].ids, data))
    return { teams: [...locked, ...teams] }
  }

  const bestSol = solutions[0]
  const best = toTeamSet(bestSol)
  const alternatives = solutions.slice(1).map(toTeamSet)

  const usedIds = new Set<string>(lockedIds)
  for (const i of bestSol.picks) for (const id of kept[i].ids) usedIds.add(id)
  const leftover = pool.filter((id) => !usedIds.has(id))

  return { best, alternatives, leftover, maxTeams, approximate }
}
