import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameData, General } from '../../engine/types'
import type { Team } from '../../engine/team'
import type { TeamSet as TeamSetType } from '../../engine/teamset'
import { gameData } from '../data'
import { filterBySeason, filterByInventory, type SeasonMode } from '../store'
import { GeneralAvatar } from '../components/GeneralAvatar'
import type { SuggestRequest, SuggestResponse } from '../suggest.worker'

/* ===========================================================================
 * Trang Bộ đội hình (spec §9, §10.4): chọn số đội k = 1..5, bấm "Gợi ý từ kho"
 * để chạy bộ gợi ý (có thể chậm) trong Web Worker — giao diện KHÔNG đơ. Hiện
 * bộ tốt nhất: từng đội (3 tướng qua GeneralAvatar, không trùng tướng), tướng
 * dư, số đội tối đa. Khoá được từng đội rồi gợi ý lại (đội khoá giữ nguyên).
 * Nhãn "gần đúng" khi hết giờ. Mở từng đội sang Ghép đội.
 * ======================================================================== */

/** Kết quả engine (đã bỏ phần vận chuyển). */
export interface SuggestOutcome {
  best: TeamSetType
  alternatives: TeamSetType[]
  leftover: string[]
  maxTeams: number
  approximate: boolean
}

/** Tham số một lần gọi gợi ý (chiều inventory = KHẢ DỤNG, đã lọc mùa). */
export interface SuggestCall {
  inventory: string[]
  k: number
  config: GameData['config']
  locked?: Team[]
  timeBudgetMs?: number
}

/**
 * Hàm gợi ý (bất đồng bộ). Mặc định dùng Web Worker; test TIÊM fake đồng bộ để
 * KHÔNG spawn worker thật trong jsdom.
 */
export type SuggestFn = (req: SuggestCall) => Promise<SuggestOutcome>

/**
 * suggest mặc định: mỗi lần gọi mở một Web Worker module, gửi yêu cầu, chờ
 * phản hồi, rồi đóng. Dữ liệu game + config nằm trong worker (bó sẵn), nên chỉ
 * gửi các tham số thay đổi. Chỉ chạy ở trình duyệt thật (không trong test).
 */
export const workerSuggest: SuggestFn = (req) =>
  new Promise<SuggestOutcome>((resolve, reject) => {
    const worker = new Worker(new URL('../suggest.worker.ts', import.meta.url), {
      type: 'module',
    })
    const reqId = Date.now()
    worker.onmessage = (ev: MessageEvent<SuggestResponse>) => {
      const res = ev.data
      worker.terminate()
      if (res.ok) resolve(res.result)
      else reject(new Error(res.error))
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'Lỗi worker gợi ý'))
    }
    const msg: SuggestRequest = {
      id: reqId,
      inventory: req.inventory,
      k: req.k,
      locked: req.locked,
      timeBudgetMs: req.timeBudgetMs,
    }
    worker.postMessage(msg)
  })

export interface TeamSetPageProps {
  data?: GameData
  seasonMode?: SeasonMode
  /** Id tướng profile KHÔNG có (chiều THIẾU). */
  inventory?: string[]
  /** Id chiến pháp profile KHÔNG có (chiều THIẾU). */
  inventoryTactics?: string[]
  /** Hàm gợi ý; mặc định worker. Test tiêm fake đồng bộ. */
  suggest?: SuggestFn
  /** Mở một đội trong trang Ghép đội (App nhận và chuyển tab). */
  onOpenInBuilder?: (team: Team) => void
}

/** So sánh 2 đội theo danh sách generalId (để giữ đội khoá ổn định). */
function teamGeneralIds(team: Team): string[] {
  return team.slots.map((s) => s.generalId)
}

export function TeamSet({
  data = gameData,
  seasonMode = 1,
  inventory = [],
  inventoryTactics: _inventoryTactics = [],
  suggest = workerSuggest,
  onOpenInBuilder,
}: TeamSetPageProps) {
  const [k, setK] = useState(1)
  const [loading, setLoading] = useState(false)
  const [outcome, setOutcome] = useState<SuggestOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Chỉ số (trong best.teams) của các đội người dùng đã khoá. */
  const [lockedTeams, setLockedTeams] = useState<Team[]>([])
  /** Mã yêu cầu mới nhất — bỏ qua phản hồi của lần bấm cũ. */
  const runIdRef = useRef(0)

  // Tướng KHẢ DỤNG: đổi chiều MISSING→AVAILABLE rồi lọc mùa (spec: owned = toàn
  // bộ tướng theo mùa TRỪ các id còn thiếu). Khớp `selectSuggestion` của store.
  const availableIds = useMemo(
    () => filterByInventory(filterBySeason(data.generals, seasonMode), inventory).map((g) => g.id),
    [data.generals, seasonMode, inventory],
  )

  // M3: khi k / mùa / kho đổi, pool khả dụng đổi theo → đội đã khoá có thể chứa
  // tướng không còn khả dụng (hoặc k nhỏ hơn số đội khoá). XOÁ khoá để không gợi
  // ý sai (truyền locked chứa tướng ngoài pool). Cách gọn & đúng nhất.
  useEffect(() => {
    setLockedTeams([])
  }, [k, seasonMode, inventory])

  const runSuggest = async (locked: Team[]) => {
    const myRun = ++runIdRef.current
    setLoading(true)
    setError(null)
    try {
      const result = await suggest({
        inventory: availableIds,
        k,
        config: data.config,
        locked,
        timeBudgetMs: data.config.suggestTimeBudgetMs,
      })
      if (myRun !== runIdRef.current) return // phản hồi cũ → bỏ
      setOutcome(result)
    } catch (e) {
      if (myRun !== runIdRef.current) return
      setError(e instanceof Error ? e.message : String(e))
      setOutcome(null)
    } finally {
      if (myRun === runIdRef.current) setLoading(false)
    }
  }

  const onSuggest = () => {
    void runSuggest(lockedTeams)
  }

  /** Khoá/mở khoá một đội trong kết quả hiện tại (theo danh sách tướng). */
  const toggleLock = (team: Team) => {
    const key = teamGeneralIds(team).join(',')
    setLockedTeams((prev) => {
      const exists = prev.some((t) => teamGeneralIds(t).join(',') === key)
      return exists
        ? prev.filter((t) => teamGeneralIds(t).join(',') !== key)
        : [...prev, team]
    })
  }

  const isLocked = (team: Team) => {
    const key = teamGeneralIds(team).join(',')
    return lockedTeams.some((t) => teamGeneralIds(t).join(',') === key)
  }

  const general = (id: string): General | undefined => data.byId.generals.get(id)

  const teams = outcome?.best.teams ?? []

  return (
    <section className="tb-teamset">
      <h2>Bộ đội hình</h2>

      {/* --- Chọn số đội + gợi ý --- */}
      <div className="tb-section tb-teamset-controls">
        <label>
          Số đội
          <select
            aria-label="Số đội"
            value={k}
            onChange={(e) => setK(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={onSuggest} disabled={loading}>
          Gợi ý từ kho
        </button>
        {loading && (
          <span className="tb-note" role="status" data-testid="suggest-loading">
            Đang tìm bộ đội hình…
          </span>
        )}
      </div>

      {error && (
        <p className="tb-error" role="alert" data-testid="suggest-error">
          Lỗi gợi ý: {error}
        </p>
      )}

      {outcome && (
        <>
          {/* Số đội tối đa + báo thiếu kho (spec §9: không crash khi kho thiếu). */}
          <p className="tb-note" data-testid="max-teams">
            {outcome.maxTeams < k
              ? `Kho chỉ đủ ghép ${outcome.maxTeams} đội (yêu cầu ${k}).`
              : `Số đội tối đa ghép được: ${outcome.maxTeams}.`}
          </p>

          {outcome.approximate && (
            <p className="tb-note" data-testid="approximate-label">
              ⚠ Kết quả <b>gần đúng</b> (đã hết giờ, chưa thử hết mọi cách).
            </p>
          )}

          {/* --- Các đội của bộ tốt nhất --- */}
          <div className="tb-teamset-teams">
            {teams.map((team, i) => {
              const locked = isLocked(team)
              return (
                <div
                  key={i}
                  className={locked ? 'tb-team-card tb-team-locked' : 'tb-team-card'}
                  data-testid={`suggested-team-${i}`}
                >
                  <div className="tb-team-head">
                    <strong>Đội {i + 1}</strong>
                    <div className="tb-team-actions">
                      <button
                        type="button"
                        aria-pressed={locked}
                        onClick={() => toggleLock(team)}
                      >
                        {locked ? 'Mở khoá' : 'Khoá'}
                      </button>
                      <button type="button" onClick={() => onOpenInBuilder?.(team)}>
                        Mở trong Ghép đội
                      </button>
                    </div>
                  </div>
                  <div className="tb-team-generals">
                    {team.slots.map((s, j) => {
                      const g = general(s.generalId)
                      return (
                        <span
                          key={j}
                          className="tb-team-general"
                          data-testid="team-general"
                          data-general-id={s.generalId}
                        >
                          {g ? (
                            <GeneralAvatar general={g} size={48} />
                          ) : (
                            <span>{s.generalId}</span>
                          )}
                          <span className="tb-team-general-name">
                            {g?.nameVi ?? s.generalId}
                          </span>
                        </span>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>

          {/* --- Tướng còn dư --- */}
          <div className="tb-section" data-testid="leftover">
            <h3>Tướng còn dư ({outcome.leftover.length})</h3>
            {outcome.leftover.length === 0 ? (
              <p className="tb-note">Không có tướng dư.</p>
            ) : (
              <div className="tb-leftover-list">
                {outcome.leftover.map((id) => {
                  const g = general(id)
                  return (
                    <span
                      key={id}
                      className="tb-leftover-general"
                      data-testid="leftover-general"
                      data-general-id={id}
                    >
                      {g ? <GeneralAvatar general={g} size={36} /> : null}
                      <span>{g?.nameVi ?? id}</span>
                    </span>
                  )
                })}
              </div>
            )}
          </div>

          {/* --- Phương án thay thế --- */}
          {outcome.alternatives.length > 0 && (
            <p className="tb-note" data-testid="alternatives-count">
              Có {outcome.alternatives.length} phương án thay thế.
            </p>
          )}
        </>
      )}

      <p className="tb-note tb-teamset-footnote">
        Điểm tính theo kiểu chưa lắp chiến pháp — mở từng đội trong Ghép đội để
        lắp chiến pháp và chấm đầy đủ.
      </p>
    </section>
  )
}
