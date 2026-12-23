import { useMemo, useState } from 'react'
import type { GameData, MetaTeam, MetaTeamMember, TacticChoice, General } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { assetUrl } from '../assets'
import { matchesQuery } from '../search'
import { AdminEditButton, AdminEditModal } from '../admin/AdminEditModal'
import { newMetaTeam } from '../admin/entity-form'
import { useAdmin } from '../admin/useAdmin'

/* ===========================================================================
 * Trang "Đội hình meta": danh mục đội dựng sẵn theo mùa (S1–S3), chỉ hiển thị
 * (không chấm điểm). Mùa do trang tự giữ, không dùng store.seasonMode.
 * ======================================================================== */

export interface TeamOwnership {
  ok: boolean
  missingGeneralNames: string[]
}

function tacticAvailable(c: TacticChoice, missing: Set<string>): boolean {
  const ids = [c.primaryId, ...c.alternateIds].filter((x): x is string => !!x)
  // Không có id nào (chưa map được) → không chặn.
  if (ids.length === 0) return true
  return ids.some((id) => !missing.has(id))
}

/**
 * Đội "ghép được" khi mọi tướng có id đều không thiếu, và mỗi chiến pháp có
 * ít nhất một lựa chọn (chính hoặc thay thế) không thiếu. id null không chặn.
 */
export function teamOwnership(
  team: MetaTeam,
  missingGenerals: Set<string>,
  missingTactics: Set<string>,
): TeamOwnership {
  const missingGeneralNames = team.members
    .filter((m) => m.generalId !== null && missingGenerals.has(m.generalId))
    .map((m) => m.generalNameVi)
  const tacticsOk = team.members.every(
    (m) => tacticAvailable(m.tactic1, missingTactics) && tacticAvailable(m.tactic2, missingTactics),
  )
  return { ok: missingGeneralNames.length === 0 && tacticsOk, missingGeneralNames }
}

function choiceText(primary: string, alternates: string[]): string {
  return alternates.length ? `${primary} / ${alternates.join(' / ')}` : primary
}

function MemberBlock({ m, data }: { m: MetaTeamMember; data: GameData }) {
  const g: General | undefined = m.generalId ? data.byId.generals.get(m.generalId) : undefined
  const avatar = g ?? { nameVi: m.generalNameVi, image: null, faction: 'Quần' as const }
  const extras = [
    m.troopTypeVi && ['Binh chủng', m.troopTypeVi],
    m.traitVi && ['Đặc tính', m.traitVi],
    m.thaoLuoc?.length && ['Thao lược', m.thaoLuoc.join(', ')],
    m.uuTienVi && ['Ưu tiên', m.uuTienVi],
  ].filter(Boolean) as [string, string][]
  return (
    <div className="tb-meta-member">
      <div className="tb-meta-member-head">
        <GeneralAvatar general={avatar} size={44} />
        <div className="tb-meta-member-name">
          <strong>{m.generalNameVi}</strong>
          {m.extraNamesVi?.length ? (
            <span className="tb-meta-member-alt"> (hoặc {m.extraNamesVi.join(', ')})</span>
          ) : null}
        </div>
      </div>
      <ul className="tb-meta-tactics">
        <li>
          <span className="tb-meta-tactic-label">CP1</span>
          <span>{choiceText(m.tactic1.primaryVi, m.tactic1.alternatesVi)}</span>
        </li>
        <li>
          <span className="tb-meta-tactic-label">CP2</span>
          <span>{choiceText(m.tactic2.primaryVi, m.tactic2.alternatesVi)}</span>
        </li>
      </ul>
      <div className="tb-meta-statplan">Cộng điểm: {m.statPlan}</div>
      {extras.length > 0 && (
        <details className="tb-meta-extras">
          <summary>Chi tiết</summary>
          {extras.map(([k, v]) => (
            <div key={k}>
              {k}: {v}
            </div>
          ))}
        </details>
      )}
    </div>
  )
}

export function TeamCard({
  team,
  data,
  missingGenerals,
  missingTactics,
  showSeason = false,
}: {
  team: MetaTeam
  data: GameData
  missingGenerals: Set<string>
  missingTactics: Set<string>
  /** Gắn nhãn mùa, dùng khi danh sách trộn nhiều mùa. */
  showSeason?: boolean
}) {
  const own = teamOwnership(team, missingGenerals, missingTactics)
  const f = team.formation
  const formation = f.primaryId ? data.formations.find((x) => x.id === f.primaryId) : undefined
  return (
    <article className="tb-card tb-meta-card" data-testid="meta-team-card">
      <header className="tb-meta-head">
        <h3 className="tb-meta-title">{team.nameVi}</h3>
        {showSeason && <span className="tb-badge">{`S${team.season}`}</span>}
        <span className="tb-badge" data-testid="tier-badge">
          {team.tier}
        </span>
        {team.needsReview && <span className="tb-badge tb-badge-warn">cần rà</span>}
        {own.ok ? (
          <span className="tb-badge tb-badge-ok">ghép được</span>
        ) : (
          <span className="tb-badge tb-badge-miss">
            {own.missingGeneralNames.length
              ? `thiếu: ${own.missingGeneralNames.join(', ')}`
              : 'thiếu: chiến pháp'}
          </span>
        )}
        <span className="tb-meta-formation">
          {formation?.image && (
            <img src={assetUrl(formation.image)} alt={f.primaryVi} height={24} />
          )}
          Trận pháp: {choiceText(f.primaryVi, f.alternatesVi)}
        </span>
        <AdminEditButton kind="meta_teams" entity={team} />
      </header>
      {team.image && (
        <img className="tb-meta-image" src={assetUrl(team.image)} alt={`Ảnh đội ${team.nameVi}`} />
      )}
      <div className="tb-meta-members">
        {team.members.map((m, i) => (
          <MemberBlock key={i} m={m} data={data} />
        ))}
      </div>
      {team.note && (
        <div className="tb-meta-note">
          <strong>Ghi chú</strong>
          <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{team.note}</p>
        </div>
      )}
    </article>
  )
}

export interface MetaTeamsProps {
  data?: GameData
  /** id tướng THIẾU. */
  inventory?: string[]
  /** id chiến pháp THIẾU. */
  inventoryTactics?: string[]
}

export function MetaTeams({ data: dataProp, inventory = [], inventoryTactics = [] }: MetaTeamsProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  const [season, setSeason] = useState<1 | 2 | 3>(1)
  const [tier, setTier] = useState('')
  const [query, setQuery] = useState('')
  // Mặc định ẩn các đội còn thiếu tướng/chiến pháp so với kho profile.
  const [hideIncomplete, setHideIncomplete] = useState(true)
  const isAdmin = useAdmin()
  const [newTeam, setNewTeam] = useState<MetaTeam | null>(null)

  const missingGenerals = useMemo(() => new Set(inventory), [inventory])
  const missingTactics = useMemo(() => new Set(inventoryTactics), [inventoryTactics])

  const seasonTeams = useMemo(() => data.metaTeams.filter((t) => t.season === season), [data, season])
  const tiers = useMemo(() => [...new Set(seasonTeams.map((t) => t.tier))], [seasonTeams])

  const matchFilters = seasonTeams.filter(
    (t) =>
      (tier === '' || t.tier === tier) &&
      matchesQuery(query, t.nameVi, ...t.members.map((m) => m.generalNameVi)),
  )
  // Số đội bị ẩn vì thiếu (chỉ tính trong phần đã lọc mùa/hạng/tìm).
  const incompleteCount = matchFilters.filter(
    (t) => !teamOwnership(t, missingGenerals, missingTactics).ok,
  ).length
  const shown = hideIncomplete
    ? matchFilters.filter((t) => teamOwnership(t, missingGenerals, missingTactics).ok)
    : matchFilters

  return (
    <section className="tb-page tb-meta">
      <h2>Đội hình meta</h2>
      {isAdmin && (
        <>
          <button type="button" onClick={() => setNewTeam(newMetaTeam(season, data.metaTeams))}>
            Thêm đội
          </button>
          {newTeam && (
            <AdminEditModal kind="meta_teams" entity={newTeam} isNew onClose={() => setNewTeam(null)} />
          )}
        </>
      )}
      <div className="tb-meta-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <div role="group" aria-label="Mùa">
          {([1, 2, 3] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={season === s}
              onClick={() => {
                setSeason(s)
                setTier('')
              }}
            >
              {`S${s}`}
            </button>
          ))}
        </div>
        <label>
          Hạng{' '}
          <select aria-label="Hạng" value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="">Tất cả</option>
            {tiers.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <input
          type="search"
          aria-label="Tìm đội"
          placeholder="Tìm đội hoặc tướng…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="tb-meta-toggle">
          <input
            type="checkbox"
            checked={hideIncomplete}
            onChange={(e) => setHideIncomplete(e.target.checked)}
          />
          Ẩn đội còn thiếu
        </label>
      </div>
      <p>
        {shown.length} đội
        {hideIncomplete && incompleteCount > 0 && (
          <span className="tb-meta-count"> · đang ẩn {incompleteCount} đội thiếu</span>
        )}
      </p>
      <div className="tb-meta-list">
        {shown.map((t) => (
          <TeamCard
            key={t.id}
            team={t}
            data={data}
            missingGenerals={missingGenerals}
            missingTactics={missingTactics}
          />
        ))}
      </div>
    </section>
  )
}
