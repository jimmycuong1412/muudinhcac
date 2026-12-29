import { useMemo } from 'react'
import type { MetaTeam, Quality, Tactic, TacticType, TroopType } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { useRememberedChoice } from '../remembered'
import { useKept } from '../route'
import { matchesQuery } from '../search'
import { isTacticName, tacticUsage } from '../tacticUsage'
import { AdminEditButton } from '../admin/AdminEditModal'
import { useAdmin } from '../admin/useAdmin'
import { SelectFilter, SearchBox, Toggle } from '../components/filters'
import { ReviewBadge } from '../components/badges'
import { TACTIC_GROUPS, TacticGroups } from '../components/TacticGroup'

const SEASONS = [
  ['S1', 1],
  ['S2', 2],
  ['S3', 3],
  ['Tất cả', null],
] as const

const TYPES: readonly TacticType[] = ['Chỉ Huy', 'Bị Động', 'Chủ Động', 'Đột Kích', 'Trận Pháp', 'Binh Chủng']
const TROOP_TYPES: readonly TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']
const QUALITIES: readonly Quality[] = ['Cam', 'Tím', 'Lam']

export interface TacticsProps {
  tactics?: Tactic[]
  metaTeams?: MetaTeam[]
  /** Id chiến pháp profile KHÔNG có. */
  inventory?: string[]
  onSelect?: (id: string) => void
}

export function Tactics({ tactics: tacticsProp, metaTeams: metaTeamsProp, inventory = [], onSelect }: TacticsProps) {
  const tactics = useGameDataOr(tacticsProp, (d) => d.tactics)
  const metaTeams = useGameDataOr(metaTeamsProp, (d) => d.metaTeams)
  const [season, setSeason] = useRememberedChoice<1 | 2 | 3 | null>('tb_season_tactics', SEASONS.map(([, value]) => value), null)
  const [group, setGroup] = useKept('tactics.group', '')
  const [type, setType] = useKept('tactics.type', '')
  const [troop, setTroop] = useKept('tactics.troop', '')
  const [quality, setQuality] = useKept('tactics.quality', '')
  const [ownedOnly, setOwnedOnly] = useKept('tactics.ownedOnly', false)
  const [metaOnly, setMetaOnly] = useKept('tactics.metaOnly', false)
  const [query, setQuery] = useKept('tactics.query', '')
  const isAdmin = useAdmin()

  const usage = useMemo(() => tacticUsage(metaTeams), [metaTeams])

  const list = useMemo(() => {
    const missing = new Set(inventory)
    // Chiến pháp tự mang đi liền với tướng, không liệt kê ở đây.
    let items = tactics.filter((t) => isTacticName(t) && !t.isSelfOnly)
    if (season) items = items.filter((t) => t.season === season)
    if (ownedOnly) items = items.filter((t) => !missing.has(t.id))
    if (metaOnly) items = items.filter((t) => usage(t.id).teams.length > 0)
    if (group) items = items.filter((t) => t.traits.includes(group))
    if (type) items = items.filter((t) => t.type === type)
    if (troop) items = items.filter((t) => t.troopTypes.includes(troop as TroopType))
    if (quality) items = items.filter((t) => t.quality === quality)
    if (query.trim()) items = items.filter((t) => matchesQuery(query, t.nameVi, t.nameCn))
    return [...items].sort(
      (a, b) => usage(b.id).teams.length - usage(a.id).teams.length || a.nameVi.localeCompare(b.nameVi, 'vi'),
    )
  }, [tactics, usage, season, ownedOnly, inventory, metaOnly, group, type, troop, quality, query])

  return (
    <section>
      <h2>Chiến pháp</h2>
      <p className="tb-card-meta">{list.length} chiến pháp · xếp theo số đội meta đang dùng</p>

      <div className="tb-tabs" role="group" aria-label="Nhóm chiến pháp">
        {['', ...Object.keys(TACTIC_GROUPS)].map((g) => (
          <button key={g} aria-current={group === g ? 'page' : undefined} onClick={() => setGroup(g)}>
            {g || 'Mọi nhóm'}
          </button>
        ))}
      </div>

      <div className="tb-tabs" role="group" aria-label="Mùa ra chiến pháp">
        {SEASONS.map(([label, value]) => (
          <button key={label} aria-current={season === value ? 'page' : undefined} onClick={() => setSeason(value)}>
            {label}
          </button>
        ))}
      </div>

      <div className="tb-filters">
        <SearchBox value={query} onChange={setQuery} />
        <SelectFilter label="Loại" value={type} options={TYPES} onChange={setType} />
        <SelectFilter label="Binh chủng" value={troop} options={TROOP_TYPES} onChange={setTroop} />
        <SelectFilter label="Phẩm chất" value={quality} options={QUALITIES} onChange={setQuality} />
        <Toggle label="Chỉ chiến pháp tôi có" checked={ownedOnly} onChange={setOwnedOnly} />
        <Toggle label="Chỉ chiến pháp có trong meta" checked={metaOnly} onChange={setMetaOnly} />
      </div>

      {list.length === 0 ? (
        <p className="tb-empty">Không có chiến pháp nào khớp bộ lọc.</p>
      ) : (
        <div className="tb-grid tb-tactic-grid">
          {list.map((t) => {
            const uses = usage(t.id).teams.length
            const card = (
              <button
                key={t.id}
                type="button"
                className="tb-card tb-tactic-card"
                data-testid="tactic-card"
                onClick={() => onSelect?.(t.id)}
              >
                <span className="tb-card-body">
                  <span className="tb-card-name">{t.nameVi}</span>
                  <span className="tb-tactic-tags">
                    <TacticGroups traits={t.traits} />
                    <span className="tb-card-meta">
                      {t.type}
                      {t.triggerRate > 0 ? ` · ${Math.round(t.triggerRate * 100)}%` : ''}
                      {` · S${t.season}`}
                    </span>
                  </span>
                  {t.effectMin && <span className="tb-tactic-desc">{t.effectMin}</span>}
                  <span className="tb-badges">
                    <ReviewBadge show={t.needsReview} />
                  </span>
                </span>
                {uses > 0 && (
                  <span className="tb-tactic-uses" data-testid="tactic-uses">
                    <b>{uses}</b>
                    <small>đội meta</small>
                  </span>
                )}
              </button>
            )
            if (!isAdmin) return card
            // Thẻ đã là <button> nên nút Sửa đứng cạnh, không lồng vào trong.
            return (
              <div key={t.id} className="tb-admin-cell tb-tactic-cell">
                {card}
                <AdminEditButton kind="tactics" entity={t} />
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
