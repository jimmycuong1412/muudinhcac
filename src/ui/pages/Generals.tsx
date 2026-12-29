import { useMemo, useState } from 'react'
import type { General, Quality, Role, Tier, TroopType } from '../../engine/types'
import { visibleGenerals } from '../hiddenGenerals'
import { useGameDataOr } from '../GameDataContext'
import { useRememberedChoice } from '../remembered'
import { useKept } from '../route'
import { FACTIONS, groupByFaction } from '../groupByFaction'
import { matchesQuery } from '../search'
import { AdminEditButton } from '../admin/AdminEditModal'
import { useAdmin } from '../admin/useAdmin'
import { filterByInventory } from '../store'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { SelectFilter, SearchBox, Toggle } from '../components/filters'
import { ReviewBadge, AssumedRoleBadge } from '../components/badges'

const SEASON_TABS = ['S1', 'S2', 'S3', 'Tất cả'] as const

const TROOP_TYPES: readonly TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']
const TIERS: readonly Tier[] = ['T0', 'T0.3', 'T0.5', 'T1']
const ROLES: readonly Role[] = ['DPS', 'Tank', 'Support']
const QUALITIES: readonly Quality[] = ['Cam', 'Tím', 'Lam']

export interface GeneralsProps {
  /** Danh sách tướng (mặc định: dữ liệu game từ GameDataProvider). */
  generals?: General[]
  /** Id tướng profile KHÔNG có (spec §8). Dùng cho bộ lọc "chỉ cái tôi có". */
  inventory?: string[]
  /** Mở trang chi tiết một tướng. */
  onSelect?: (id: string) => void
}

export function Generals({ generals: generalsProp, inventory = [], onSelect }: GeneralsProps) {
  const allGenerals = useGameDataOr(generalsProp, (d) => d.generals)
  const generals = useMemo(() => visibleGenerals(allGenerals), [allGenerals])
  const [tab, setTab] = useRememberedChoice('tb_season_generals', SEASON_TABS, 'Tất cả')
  const [faction, setFaction] = useKept('generals.faction', '')
  const [troop, setTroop] = useKept('generals.troop', '')
  const [tier, setTier] = useKept('generals.tier', '')
  const [role, setRole] = useKept('generals.role', '')
  const [quality, setQuality] = useKept('generals.quality', '')
  const [ownedOnly, setOwnedOnly] = useKept('generals.ownedOnly', false)
  const [query, setQuery] = useKept('generals.query', '')
  const isAdmin = useAdmin()
  // Trên điện thoại các ô lọc được gấp lại (CSS); nút "Bộ lọc" mở ra.
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilters = [faction, troop, tier, role, quality, ownedOnly].filter(Boolean).length

  const list = useMemo(() => {
    let items = generals
    if (tab === 'S1') items = items.filter((g) => g.season === 1)
    else if (tab === 'S2') items = items.filter((g) => g.season === 2)
    else if (tab === 'S3') items = items.filter((g) => g.season === 3)
    if (ownedOnly) items = filterByInventory(items, inventory)
    if (faction) items = items.filter((g) => g.faction === faction)
    if (troop) items = items.filter((g) => g.troopTypes.includes(troop as TroopType))
    if (tier) items = items.filter((g) => g.tier === tier)
    if (role) items = items.filter((g) => g.role === role)
    if (quality) items = items.filter((g) => g.quality === quality)
    if (query.trim()) items = items.filter((g) => matchesQuery(query, g.nameVi, g.nameCn))
    return items
  }, [generals, tab, ownedOnly, inventory, faction, troop, tier, role, quality, query])

  return (
    <section>
      <h2>Tướng</h2>

      <div className="tb-tabs" role="tablist" aria-label="Mùa ra tướng">
        {SEASON_TABS.map((t) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className={`tb-filters tb-filters-collapsible${filtersOpen ? ' tb-open' : ''}`}>
        <SearchBox value={query} onChange={setQuery} />
        <button
          type="button"
          className="tb-filters-toggle"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          {activeFilters ? `Bộ lọc (${activeFilters})` : 'Bộ lọc'}
        </button>
        <SelectFilter label="Phe" value={faction} options={FACTIONS} onChange={setFaction} />
        <SelectFilter label="Binh chủng" value={troop} options={TROOP_TYPES} onChange={setTroop} />
        <SelectFilter label="Tier" value={tier} options={TIERS} onChange={setTier} />
        <SelectFilter label="Vai trò" value={role} options={ROLES} onChange={setRole} />
        <SelectFilter label="Phẩm chất" value={quality} options={QUALITIES} onChange={setQuality} />
        <Toggle label="Chỉ tướng tôi có" checked={ownedOnly} onChange={setOwnedOnly} />
      </div>

      {list.length === 0 ? (
        <p className="tb-empty">Không có tướng nào khớp bộ lọc.</p>
      ) : (
        groupByFaction(list).map(([group, members]) => (
          <div key={group} className="tb-group" data-testid={`general-group-${group}`}>
            <h3 className="tb-group-title">
              {group} <span className="tb-inv-count">({members.length})</span>
            </h3>
            <div className="tb-grid">
              {members.map((g) => {
                const card = (
                  <button
                    key={g.id}
                    type="button"
                    className="tb-card"
                    data-testid="general-card"
                    data-faction={g.faction || undefined}
                    onClick={() => onSelect?.(g.id)}
                  >
                    <GeneralAvatar general={g} />
                    <span className="tb-card-body">
                      <span className="tb-card-name">{g.nameVi}</span>
                      <span className="tb-card-meta">
                        {g.faction} · {g.role} · {g.tier ?? 'chưa xếp'} · {g.troopTypes.join(', ')}
                      </span>
                      <span className="tb-badges">
                        <ReviewBadge show={g.needsReview} />
                        <AssumedRoleBadge general={g} />
                      </span>
                    </span>
                  </button>
                )
                if (!isAdmin) return card
                // Thẻ đã là <button> nên nút Sửa đứng cạnh, không lồng vào trong.
                return (
                  <div key={g.id} className="tb-admin-cell">
                    {card}
                    <AdminEditButton kind="generals" entity={g} />
                  </div>
                )
              })}
            </div>
          </div>
        ))
      )}
    </section>
  )
}
