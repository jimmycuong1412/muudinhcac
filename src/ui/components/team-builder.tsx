import type { GameData, General, Tactic, TroopType } from '../../engine/types'
import type { Finding } from '../../engine/rules'
import type { ScoreResult } from '../../engine/score'
import { GeneralAvatar } from './GeneralAvatar'

/* ===========================================================================
 * Các component con của trang Ghép đội (spec §10.3).
 * - Ô tướng (chọn tướng + hàng trước/sau + binh chủng của tướng là binh chủng đội)
 * - Ô chiến pháp (tự mang auto + 2 ô lắp thêm, lọc theo binh chủng & kho)
 * - Bảng điểm (gọi scoreTeam)
 * - Danh sách cảnh báo (gọi checkTeam)
 * ======================================================================== */

export const TROOP_TYPES: readonly TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']

/* ---- Ô chọn tướng ------------------------------------------------------- */

export interface TeamSlotProps {
  index: number
  general: General | undefined
  row: 'front' | 'back'
  /** Danh sách tướng khả dụng để chọn (đã lọc mùa/kho). */
  candidates: General[]
  onPickGeneral: (id: string) => void
  onSetRow: (row: 'front' | 'back') => void
}

export function TeamSlot({ index, general, row, candidates, onPickGeneral, onSetRow }: TeamSlotProps) {
  return (
    <div className="tb-slot" data-testid={`team-slot-${index}`}>
      <div className="tb-slot-head">
        {general ? (
          <GeneralAvatar general={general} size={44} />
        ) : (
          <span className="tb-slot-empty" aria-hidden>?</span>
        )}
        <label className="tb-slot-pick">
          Tướng {index + 1}
          <select
            aria-label={`Tướng ${index + 1}`}
            value={general?.id ?? ''}
            onChange={(e) => onPickGeneral(e.target.value)}
          >
            <option value="">— chọn tướng —</option>
            {candidates.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nameVi}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="tb-slot-row" role="radiogroup" aria-label={`Hàng của tướng ${index + 1}`}>
        {(['front', 'back'] as const).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={row === r}
            className={row === r ? 'tb-row-on' : undefined}
            onClick={() => onSetRow(r)}
          >
            {r === 'front' ? 'Hàng trước' : 'Hàng sau'}
          </button>
        ))}
      </div>
    </div>
  )
}

/* ---- Ô chiến pháp -------------------------------------------------------- */

export interface TacticSlotProps {
  slotIndex: number
  tacticNo: 0 | 1
  /** Chiến pháp đang lắp (nếu có). */
  tactic: Tactic | undefined
  /** Danh sách chiến pháp được phép lắp (đã ẩn sai binh chủng / ngoài kho). */
  candidates: Tactic[]
  onPick: (id: string | undefined) => void
}

export function TacticSlot({ slotIndex, tacticNo, tactic, candidates, onPick }: TacticSlotProps) {
  const label = `Chiến pháp ${tacticNo + 1} của tướng ${slotIndex + 1}`
  return (
    <label className="tb-tactic-slot">
      <span className="tb-tactic-no">Chiến pháp {tacticNo + 1}</span>
      <select
        aria-label={label}
        data-testid={`tactic-${slotIndex}-${tacticNo}`}
        value={tactic?.id ?? ''}
        onChange={(e) => onPick(e.target.value === '' ? undefined : e.target.value)}
      >
        <option value="">— trống —</option>
        {/* Giữ lại chiến pháp đang lắp dù nay đã bị lọc, để không "biến mất". */}
        {tactic && !candidates.some((c) => c.id === tactic.id) && (
          <option value={tactic.id}>{tactic.nameVi} (không hợp lệ)</option>
        )}
        {candidates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.nameVi}
          </option>
        ))}
      </select>
    </label>
  )
}

/* ---- Bảng điểm ----------------------------------------------------------- */

export const PART_LABELS: Record<keyof ScoreResult['parts'], string> = {
  power: 'Sức mạnh tướng',
  role: 'Độ phủ vai trò',
  synergy: 'Gắn kết',
  stability: 'Độ ổn định',
  lineupMatch: 'Khớp đội mẫu',
}

export function ScorePanel({ score }: { score: ScoreResult }) {
  return (
    <div className="tb-score" data-testid="score-panel">
      <div className="tb-score-head">
        <span className="tb-score-total" data-testid="score-total">
          {score.total}
        </span>
        <span className="tb-score-grade" data-testid="score-grade">
          {score.grade}
        </span>
      </div>
      <ul className="tb-score-parts">
        {(Object.keys(PART_LABELS) as (keyof ScoreResult['parts'])[]).map((k) => (
          <li key={k}>
            <span>{PART_LABELS[k]}</span>
            <b>{score.parts[k]}</b>
          </li>
        ))}
      </ul>
      <details className="tb-score-breakdown">
        <summary>Vì sao được điểm này</summary>
        <ul>
          {score.breakdown.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </details>
      <p className="tb-note">
        Điểm phản ánh mức độ khớp với meta của liên minh, không phải sức mạnh thật trong trận.
      </p>
    </div>
  )
}

/* ---- Danh sách cảnh báo -------------------------------------------------- */

const LEVEL_LABEL: Record<Finding['level'], string> = {
  error: 'Lỗi',
  warn: 'Cảnh báo',
  hint: 'Gợi ý',
}

export function WarningsList({ findings }: { findings: Finding[] }) {
  return (
    <div className="tb-warnings" data-testid="warnings">
      <h3>Cảnh báo</h3>
      {findings.length === 0 ? (
        <p className="tb-note">Không có cảnh báo.</p>
      ) : (
        <ul>
          {findings.map((f, i) => (
            <li key={i} className={`tb-finding tb-finding-${f.level}`} data-rule={f.rule}>
              <span className={`tb-badge tb-level-${f.level}`}>
                {f.rule} · {LEVEL_LABEL[f.level]}
              </span>{' '}
              {f.message}
              {f.source === 'assumed' && <span className="tb-badge tb-badge-warn"> giả định</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ---- Lọc chiến pháp cho một ô (R2 binh chủng + R13 kho) ------------------ */

/**
 * Chiến pháp được phép lắp vào ô: phải lắp được (`!isSelfOnly`), hợp binh chủng
 * đội (ẩn cái sai — R2), và có trong kho profile (ẩn cái thiếu — R13).
 * `missingTactics` là danh sách id CÒN THIẾU (song song với store.inventoryTactics).
 */
export function equippableTactics(
  data: GameData,
  troopType: string,
  missingTactics: string[],
): Tactic[] {
  const missing = new Set(missingTactics)
  return data.tactics.filter(
    (t) =>
      !t.isSelfOnly &&
      (!troopType || t.troopTypes.includes(troopType as TroopType)) &&
      !missing.has(t.id),
  )
}
