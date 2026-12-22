import { useMemo, useState } from 'react'
import type { Quality, Tactic, TacticType, TroopType } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { matchesQuery } from '../search'
import { AdminEditButton } from '../admin/AdminEditModal'
import { useAdmin } from '../admin/useAdmin'
import { SelectFilter, SearchBox, Toggle } from '../components/filters'
import { ReviewBadge } from '../components/badges'

type SeasonTab = 'S1' | 'S2' | 'Tất cả'

const TYPES: readonly TacticType[] = ['Chỉ Huy', 'Bị Động', 'Chủ Động', 'Đột Kích', 'Trận Pháp', 'Binh Chủng']
const TROOP_TYPES: readonly TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']
const QUALITIES: readonly Quality[] = ['Cam', 'Tím', 'Lam']

export interface TacticsProps {
  tactics?: Tactic[]
  /** Id chiến pháp profile KHÔNG có. Chỉ áp cho chiến pháp học được (không phải tự mang). */
  inventory?: string[]
  onSelect?: (id: string) => void
}

export function Tactics({ tactics: tacticsProp, inventory = [], onSelect }: TacticsProps) {
  const tactics = useGameDataOr(tacticsProp, (d) => d.tactics)
  const [tab, setTab] = useState<SeasonTab>('Tất cả')
  const [type, setType] = useState('')
  const [trait, setTrait] = useState('')
  const [troop, setTroop] = useState('')
  const [quality, setQuality] = useState('')
  const [ownedOnly, setOwnedOnly] = useState(false)
  const [query, setQuery] = useState('')
  const isAdmin = useAdmin()

  const allTraits = useMemo(
    () => Array.from(new Set(tactics.flatMap((t) => t.traits))).sort((a, b) => a.localeCompare(b, 'vi')),
    [tactics],
  )

  const list = useMemo(() => {
    const missing = new Set(inventory)
    let items = tactics
    if (tab === 'S1') items = items.filter((t) => t.season === 1)
    else if (tab === 'S2') items = items.filter((t) => t.season === 2)
    // Kho chỉ chứa chiến pháp học được; chiến pháp tự mang luôn giữ lại.
    if (ownedOnly) items = items.filter((t) => t.isSelfOnly || !missing.has(t.id))
    if (type) items = items.filter((t) => t.type === type)
    if (trait) items = items.filter((t) => t.traits.includes(trait))
    if (troop) items = items.filter((t) => t.troopTypes.includes(troop as TroopType))
    if (quality) items = items.filter((t) => t.quality === quality)
    if (query.trim()) items = items.filter((t) => matchesQuery(query, t.nameVi, t.nameCn))
    return items
  }, [tactics, tab, ownedOnly, inventory, type, trait, troop, quality, query])

  return (
    <section>
      <h2>Chiến pháp</h2>

      <div className="tb-tabs" role="tablist" aria-label="Mùa ra chiến pháp">
        {(['S1', 'S2', 'Tất cả'] as SeasonTab[]).map((t) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className="tb-filters">
        <SearchBox value={query} onChange={setQuery} />
        <SelectFilter label="Loại" value={type} options={TYPES} onChange={setType} />
        <SelectFilter label="Đặc tính" value={trait} options={allTraits} onChange={setTrait} />
        <SelectFilter label="Binh chủng" value={troop} options={TROOP_TYPES} onChange={setTroop} />
        <SelectFilter label="Phẩm chất" value={quality} options={QUALITIES} onChange={setQuality} />
        <Toggle label="Chỉ cái tôi có" checked={ownedOnly} onChange={setOwnedOnly} />
      </div>

      {list.length === 0 ? (
        <p className="tb-empty">Không có chiến pháp nào khớp bộ lọc.</p>
      ) : (
        <div className="tb-grid">
          {list.map((t) => {
            const card = (
              <button
                key={t.id}
                type="button"
                className="tb-card"
                data-testid="tactic-card"
                onClick={() => onSelect?.(t.id)}
              >
                <span className="tb-card-body">
                  <span className="tb-card-name">{t.nameVi}</span>
                  <span className="tb-card-cn">{t.nameCn}</span>
                  <span className="tb-card-meta">
                    {t.type} · {t.quality} · phát động {Math.round(t.triggerRate * 100)}%
                    {t.isSelfOnly ? ' · tự mang' : ''}
                  </span>
                  <span className="tb-badges">
                    <ReviewBadge show={t.needsReview} />
                  </span>
                </span>
              </button>
            )
            if (!isAdmin) return card
            // Thẻ đã là <button> nên nút Sửa đứng cạnh, không lồng vào trong.
            return (
              <div key={t.id} className="tb-admin-cell">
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
