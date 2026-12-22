import { useMemo, useState } from 'react'
import type { GameData, General, MetaTeamSet, MetaTeamSetTeamMember } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'

/* ===========================================================================
 * Trang "5 đội đồng thời": các bộ 5 đội dựng sẵn theo mùa (S1–S3), chỉ hiển thị.
 * Mùa do trang tự giữ. Bộ chỉ lưu chuỗi chiến pháp thô nên chỉ kiểm tra tướng.
 * ======================================================================== */

export interface SetOwnership {
  ok: boolean
  missingGeneralNames: string[]
}

/** Bộ "ghép được" khi mọi tướng có id (5×3) đều không nằm trong danh sách thiếu. */
export function setOwnership(set: MetaTeamSet, missingGenerals: Set<string>): SetOwnership {
  const names: string[] = []
  for (const t of set.teams) {
    for (const m of t.members) {
      if (m.generalId !== null && missingGenerals.has(m.generalId) && !names.includes(m.generalNameVi)) {
        names.push(m.generalNameVi)
      }
    }
  }
  return { ok: names.length === 0, missingGeneralNames: names }
}

function Member({ m, data }: { m: MetaTeamSetTeamMember; data: GameData }) {
  const g: General | undefined = m.generalId ? data.byId.generals.get(m.generalId) : undefined
  const avatar = g ?? { nameVi: m.generalNameVi, image: null, faction: null }
  return (
    <div className="tb-meta-member" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
      <GeneralAvatar general={avatar as General} size={40} />
      <div>
        <strong>{m.generalNameVi}</strong>
        <div>{m.tactic1Vi}</div>
        <div>{m.tactic2Vi}</div>
      </div>
    </div>
  )
}

function SetCard({ set, data, missing }: { set: MetaTeamSet; data: GameData; missing: Set<string> }) {
  const own = setOwnership(set, missing)
  return (
    <article className="tb-card tb-meta-set" data-testid="meta-set">
      <header style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>{set.nameVi}</h3>
        {own.ok ? (
          <span className="tb-badge tb-badge-ok" style={{ color: '#16a34a' }}>
            ghép được
          </span>
        ) : (
          <span className="tb-badge tb-badge-miss" style={{ color: '#dc2626' }}>
            thiếu: {own.missingGeneralNames.join(', ')}
          </span>
        )}
      </header>
      <div className="tb-meta-set-teams" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {set.teams.map((t, i) => (
          <section key={i} data-testid="meta-set-team" style={{ minWidth: 220 }}>
            <h4 style={{ marginBottom: 2 }}>{t.nameVi}</h4>
            <div>Trận pháp: {t.formationVi}</div>
            {t.members.map((m, j) => (
              <Member key={j} m={m} data={data} />
            ))}
          </section>
        ))}
      </div>
      {set.note && (
        <div className="tb-meta-note">
          <strong>Ghi chú</strong>
          <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{set.note}</p>
        </div>
      )}
    </article>
  )
}

export interface MetaTeamSetsProps {
  data?: GameData
  /** id tướng THIẾU. */
  inventory?: string[]
  /** Giữ cho đồng bộ với MetaTeams; bộ 5 đội chỉ kiểm tra tướng. */
  inventoryTactics?: string[]
}

export function MetaTeamSets({ data: dataProp, inventory = [] }: MetaTeamSetsProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  const [season, setSeason] = useState<1 | 2 | 3>(1)
  const missing = useMemo(() => new Set(inventory), [inventory])
  const shown = useMemo(() => data.metaTeamSets.filter((s) => s.season === season), [data, season])

  return (
    <section className="tb-page tb-meta">
      <h2>5 đội đồng thời</h2>
      <div role="group" aria-label="Mùa">
        {([1, 2, 3] as const).map((s) => (
          <button key={s} type="button" aria-pressed={season === s} onClick={() => setSeason(s)}>
            {`S${s}`}
          </button>
        ))}
      </div>
      <p>{shown.length} bộ</p>
      <div className="tb-meta-list">
        {shown.map((s) => (
          <SetCard key={s.id} set={s} data={data} missing={missing} />
        ))}
      </div>
    </section>
  )
}
