import { useMemo, useState } from 'react'
import type { GameData, General } from '../../engine/types'
import type { Team, Slot } from '../../engine/team'
import { checkTeam } from '../../engine/rules'
import { scoreTeam } from '../../engine/score'
import { encodeTeam, decodeTeam } from '../../engine/share'
import { gameData } from '../data'
import { filterBySeason, filterByInventory, type SeasonMode } from '../store'
import { assetUrl } from '../assets'
import {
  TeamSlot,
  TacticSlot,
  ScorePanel,
  WarningsList,
  TROOP_TYPES,
  equippableTactics,
} from '../components/team-builder'

/* ===========================================================================
 * Trang Ghép đội (spec §10.3): chọn trận hình → đặt 3 tướng (hàng trước/sau) →
 * chọn binh chủng đội → lắp 2 chiến pháp mỗi tướng. Điểm + cảnh báo cập nhật
 * tức thì. Chép/mở link chia sẻ. Lưu vào bộ đội hình.
 * ======================================================================== */

/** Đội rỗng mặc định (chưa chọn gì) — trận hình đầu, binh chủng Kỵ. */
export function emptyTeam(data: GameData): Team {
  const formationId = data.formations[0]?.id ?? ''
  const blank = (): Slot => ({ generalId: '', row: 'front', tacticIds: [undefined, undefined] })
  return { formationId, troopType: 'Kỵ', slots: [blank(), blank(), blank()] }
}

/**
 * Đọc đội từ phần `#` của URL. Trả null nếu không có hash đội; THROW
 * "link không hợp lệ" nếu hash có nhưng hỏng (để UI bắt và báo, không trắng trang).
 */
export function teamFromHash(hash: string, data: GameData): Team | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw || !raw.startsWith('t1.')) return null
  return decodeTeam(raw, data) // throw "link không hợp lệ (...)" nếu hỏng
}

export interface BuilderProps {
  /** Dữ liệu game (mặc định dữ liệu thật); test tiêm dữ liệu riêng. */
  data?: GameData
  /** Đội khởi tạo (ưu tiên hơn initialHash). */
  initialTeam?: Team
  /** Hash URL để giải mã đội khi mở link chia sẻ. */
  initialHash?: string
  seasonMode?: SeasonMode
  /** Id tướng profile KHÔNG có (chiều THIẾU). */
  inventory?: string[]
  /** Id chiến pháp profile KHÔNG có (chiều THIẾU). */
  inventoryTactics?: string[]
  /** Lưu đội hiện tại vào bộ đội hình (store). */
  onSaveToSet?: (team: Team) => void
  /**
   * Chế độ controlled: đội do component cha giữ (ví dụ App), nên state SỐNG QUA
   * việc đổi tab (Builder có thể unmount mà không mất đội). Khi truyền `team` thì
   * cũng nên truyền `onTeamChange`. Không truyền → Builder tự giữ state (uncontrolled).
   */
  team?: Team
  onTeamChange?: (team: Team) => void
  /** Thông báo lỗi link (khi cha tự giải mã hash); hiện banner "link không hợp lệ". */
  hashError?: string | null
}

export function Builder({
  data = gameData,
  initialTeam,
  initialHash,
  seasonMode = 1,
  inventory = [],
  inventoryTactics = [],
  onSaveToSet,
  team: controlledTeam,
  onTeamChange,
  hashError: hashErrorProp,
}: BuilderProps) {
  // Giải mã hash một lần; nếu hỏng thì giữ thông báo lỗi và dùng đội rỗng.
  // Khi controlled (cha giữ team), cha đã giải mã rồi → chỉ cần lỗi từ prop.
  const [{ team0, hashError: innerHashError }] = useState(() => {
    if (controlledTeam !== undefined) return { team0: controlledTeam, hashError: null as string | null }
    if (initialTeam) return { team0: initialTeam, hashError: null as string | null }
    if (initialHash) {
      try {
        const t = teamFromHash(initialHash, data)
        if (t) return { team0: t, hashError: null }
      } catch (e) {
        return { team0: emptyTeam(data), hashError: e instanceof Error ? e.message : String(e) }
      }
    }
    return { team0: emptyTeam(data), hashError: null }
  })
  const hashError = hashErrorProp ?? innerHashError

  // State uncontrolled dùng khi cha không giữ `team`.
  const [innerTeam, setInnerTeam] = useState<Team>(team0)
  const controlled = controlledTeam !== undefined
  const team = controlled ? controlledTeam : innerTeam
  const setTeam = (next: Team) => {
    if (!controlled) setInnerTeam(next)
    onTeamChange?.(next)
  }

  const [linkMsg, setLinkMsg] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  const formation = data.formations.find((f) => f.id === team.formationId)

  // Tướng khả dụng (đúng mùa + trong kho) cho các ô chọn.
  const candidateGenerals = useMemo(
    () => filterByInventory(filterBySeason(data.generals, seasonMode), inventory),
    [data.generals, seasonMode, inventory],
  )

  // Chiến pháp lắp được cho binh chủng hiện tại (ẩn sai binh chủng R2 + ngoài kho R13).
  const equippable = useMemo(
    () => equippableTactics(data, team.troopType, inventoryTactics),
    [data, team.troopType, inventoryTactics],
  )

  // Chấm điểm + cảnh báo — gọi engine mỗi lần đội đổi (chỉ khi đủ 3 tướng hợp lệ).
  const teamReady = team.slots.every((s) => s.generalId && data.byId.generals.has(s.generalId))
  const score = useMemo(
    () => (teamReady ? scoreTeam(team, data, data.config) : null),
    [team, data, teamReady],
  )
  const findings = useMemo(
    () => (teamReady ? checkTeam(team, data, data.config, { season: seasonMode }) : []),
    [team, data, teamReady, seasonMode],
  )

  /* ---- Cập nhật đội ------------------------------------------------------ */

  const update = (next: Team) => setTeam(next)

  const setFormation = (formationId: string) => update({ ...team, formationId })
  const setTroop = (troopType: string) => update({ ...team, troopType })

  const setSlot = (i: number, patch: Partial<Slot>) => {
    const slots = team.slots.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) as Team['slots']
    update({ ...team, slots })
  }

  const pickGeneral = (i: number, id: string) => setSlot(i, { generalId: id })
  const setRow = (i: number, row: 'front' | 'back') => setSlot(i, { row })
  const pickTactic = (i: number, no: 0 | 1, id: string | undefined) => {
    const cur = team.slots[i]
    const tacticIds: Slot['tacticIds'] = [cur.tacticIds[0], cur.tacticIds[1]]
    tacticIds[no] = id
    setSlot(i, { tacticIds })
  }

  /* ---- Chép link / lưu vào bộ ------------------------------------------- */

  const copyLink = async () => {
    const link = '#' + encodeTeam(team)
    try {
      await navigator.clipboard.writeText(link)
      setLinkMsg('Đã chép link chia sẻ.')
    } catch {
      setLinkMsg(`Không chép được. Link: ${link}`)
    }
  }

  const saveToSet = () => {
    onSaveToSet?.(team)
    setSavedMsg('Đã lưu vào bộ đội hình (trong phiên này).')
  }

  return (
    <section className="tb-builder">
      <h2>Ghép đội</h2>

      {hashError && (
        <p className="tb-error" role="alert" data-testid="hash-error">
          {hashError}
        </p>
      )}

      {/* --- Chọn trận hình --- */}
      <div className="tb-section">
        <h3>Trận hình</h3>
        <div className="tb-formations" role="radiogroup" aria-label="Trận hình">
          {data.formations.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={team.formationId === f.id}
              className={team.formationId === f.id ? 'tb-formation tb-row-on' : 'tb-formation'}
              onClick={() => setFormation(f.id)}
              title={f.nameVi}
            >
              {f.image ? (
                <img src={assetUrl(f.image)} alt={f.nameVi} width={48} height={48} />
              ) : null}
              <span>{f.nameVi}</span>
            </button>
          ))}
        </div>
        {formation && (
          <p className="tb-card-meta">
            Hàng trước {formation.frontSlots} · Hàng sau {formation.backSlots}
            {formation.unlock && formation.unlock !== 'mặc định' ? ` · Mở khoá: ${formation.unlock}` : ''}
          </p>
        )}
      </div>

      {/* --- Binh chủng đội --- */}
      <div className="tb-section">
        <h3>Binh chủng đội</h3>
        <div className="tb-troops" role="radiogroup" aria-label="Binh chủng đội">
          {TROOP_TYPES.map((tt) => (
            <button
              key={tt}
              type="button"
              aria-pressed={team.troopType === tt}
              className={team.troopType === tt ? 'tb-row-on' : undefined}
              onClick={() => setTroop(tt)}
            >
              {tt}
            </button>
          ))}
        </div>
      </div>

      {/* --- 3 ô tướng + chiến pháp --- */}
      <div className="tb-section">
        <h3>Tướng &amp; chiến pháp</h3>
        <div className="tb-slots">
          {team.slots.map((slot, i) => {
            const general: General | undefined = slot.generalId
              ? data.byId.generals.get(slot.generalId)
              : undefined
            const selfTactic = general ? data.byId.tactics.get(general.selfTacticId) : undefined
            return (
              <div key={i} className="tb-slot-card">
                <TeamSlot
                  index={i}
                  general={general}
                  row={slot.row}
                  candidates={candidateGenerals}
                  onPickGeneral={(id) => pickGeneral(i, id)}
                  onSetRow={(r) => setRow(i, r)}
                />
                {general && (
                  <div className="tb-tactics">
                    <div className="tb-self-tactic">
                      Tự mang: <b>{selfTactic?.nameVi ?? '—'}</b>
                    </div>
                    {([0, 1] as const).map((no) => {
                      const id = slot.tacticIds[no]
                      const tactic = id ? data.byId.tactics.get(id) : undefined
                      return (
                        <TacticSlot
                          key={no}
                          slotIndex={i}
                          tacticNo={no}
                          tactic={tactic}
                          candidates={equippable}
                          onPick={(tid) => pickTactic(i, no, tid)}
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* --- Điểm + cảnh báo --- */}
      {teamReady && score ? (
        <ScorePanel score={score} />
      ) : (
        <p className="tb-note">Chọn đủ 3 tướng để chấm điểm.</p>
      )}
      <WarningsList findings={findings} />

      {/* --- Hành động --- */}
      <div className="tb-actions">
        <button type="button" onClick={copyLink}>
          Chép link chia sẻ
        </button>
        <button type="button" onClick={saveToSet}>
          Lưu vào bộ đội hình
        </button>
      </div>
      {linkMsg && <p className="tb-note" data-testid="link-msg">{linkMsg}</p>}
      {savedMsg && <p className="tb-note" data-testid="saved-msg">{savedMsg}</p>}
    </section>
  )
}
