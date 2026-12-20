import { useMemo, useState } from 'react'
import type { GameData, Config } from '../../engine/types'
import type { Team } from '../../engine/team'
import { teamGenerals } from '../../engine/team'
import { scoreTeam, type ScoreResult } from '../../engine/score'
import { gameData } from '../data'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { PART_LABELS } from '../components/team-builder'

/* ===========================================================================
 * Trang So sánh (spec §7, §10): chọn 2 đội (từ bộ đội đã lưu) rồi hiện điểm
 * TỪNG PHẦN cạnh nhau (sức mạnh / vai trò / gắn kết / ổn định / khớp mẫu +
 * tổng + xếp loại) để thấy đội nào hơn ở trục nào. Dùng scoreTeam cho cả hai.
 * Điểm là xếp hạng theo meta, KHÔNG phải sức mạnh thật (spec §2) — có ghi chú.
 * ======================================================================== */

/** Một đội ứng viên để so sánh (nhãn để chọn trong dropdown). */
export interface CompareCandidate {
  label: string
  team: Team
}

export interface CompareProps {
  /** Các đội có thể so (thường từ bộ đội đã lưu trong store). */
  teams: CompareCandidate[]
  data?: GameData
  config?: Config
  /** Chỉ số đội mặc định cho cột A/B (test tiêm; mặc định 0 và 1). */
  initialA?: number
  initialB?: number
}

const PART_KEYS = Object.keys(PART_LABELS) as (keyof ScoreResult['parts'])[]

/** Một cột: tên đội, tướng, tổng/xếp loại, bảng điểm từng phần. */
function CompareColumn({
  label,
  team,
  data,
  config,
}: {
  label: string
  team: Team
  data: GameData
  config: Config
}) {
  // Chấm điểm an toàn: đội thiếu/hỏng tướng không được làm vỡ trang.
  const scored = useMemo<{ score: ScoreResult | null; error: string | null }>(() => {
    try {
      return { score: scoreTeam(team, data, config), error: null }
    } catch (e) {
      return { score: null, error: e instanceof Error ? e.message : String(e) }
    }
  }, [team, data, config])

  const generals = useMemo(() => {
    try {
      return teamGenerals(team, data)
    } catch {
      return []
    }
  }, [team, data])

  return (
    <div className="tb-compare-col" data-testid="compare-col">
      <h3 className="tb-compare-name">{label}</h3>

      <div className="tb-compare-generals">
        {generals.map((g, i) => (
          <span key={i} className="tb-compare-general" data-general-id={g.id}>
            <GeneralAvatar general={g} size={40} />
            <span className="tb-compare-general-name">{g.nameVi}</span>
          </span>
        ))}
      </div>

      {scored.error || !scored.score ? (
        <p className="tb-error" role="alert" data-testid="compare-error">
          Không chấm được đội này{scored.error ? `: ${scored.error}` : ''}.
        </p>
      ) : (
        <>
          <div className="tb-compare-head">
            <span className="tb-score-total" data-testid="compare-total">
              {scored.score.total}
            </span>
            <span className="tb-score-grade" data-testid="compare-grade">
              {scored.score.grade}
            </span>
          </div>
          <ul className="tb-compare-parts">
            {PART_KEYS.map((k) => (
              <li key={k}>
                <span>{PART_LABELS[k]}</span>
                <b data-testid={`part-${k}`}>{scored.score!.parts[k]}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export function Compare({
  teams,
  data = gameData,
  config = (data ?? gameData).config,
  initialA = 0,
  initialB = 1,
}: CompareProps) {
  const cfg = config ?? data.config
  const [a, setA] = useState(initialA)
  const [b, setB] = useState(initialB)

  if (teams.length < 2) {
    return (
      <section className="tb-compare">
        <h2>So sánh đội</h2>
        <p className="tb-empty" data-testid="compare-empty">
          Cần ít nhất 2 đội đã lưu để so sánh. Vào <b>Ghép đội</b> để tạo và lưu
          đội, hoặc <b>Bộ đội hình</b> để gợi ý từ kho.
        </p>
      </section>
    )
  }

  // Giữ chỉ số trong phạm vi hợp lệ (phòng khi danh sách đổi).
  const idxA = Math.min(a, teams.length - 1)
  const idxB = Math.min(b, teams.length - 1)

  const picker = (
    value: number,
    onChange: (n: number) => void,
    testid: string,
    aria: string,
  ) => (
    <select
      aria-label={aria}
      data-testid={testid}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {teams.map((t, i) => (
        <option key={i} value={i}>
          {t.label}
        </option>
      ))}
    </select>
  )

  return (
    <section className="tb-compare">
      <h2>So sánh đội</h2>

      <div className="tb-compare-pickers">
        <label>
          Đội A {picker(idxA, setA, 'compare-select-a', 'Đội A')}
        </label>
        <label>
          Đội B {picker(idxB, setB, 'compare-select-b', 'Đội B')}
        </label>
      </div>

      <div className="tb-compare-cols">
        <CompareColumn label={teams[idxA].label} team={teams[idxA].team} data={data} config={cfg} />
        <CompareColumn label={teams[idxB].label} team={teams[idxB].team} data={data} config={cfg} />
      </div>

      <p className="tb-note">
        Điểm phản ánh mức độ khớp với meta của liên minh, không phải sức mạnh
        thật trong trận.
      </p>
    </section>
  )
}
