import type { SeasonMode } from './store'

/* ===========================================================================
 * Thanh điều hướng trên cùng (spec §10): các link tab cho mọi trang + ô CHỌN
 * MÙA (Mùa 1 / Mùa 2, nối với store.seasonMode) + ô PROFILE (hiện tên đã đăng
 * nhập, hoặc link "đăng nhập" dẫn tới tab Profile). Tách từ thanh tab cũ của App.
 * ======================================================================== */

export type NavTab =
  | 'generals'
  | 'tactics'
  | 'builder'
  | 'teamset'
  | 'compare'
  | 'lineups'
  | 'metateams'
  | 'profile'

/** Thứ tự + nhãn tiếng Việt của các tab (một nguồn sự thật). */
export const NAV_TABS: { id: NavTab; label: string }[] = [
  { id: 'generals', label: 'Tướng' },
  { id: 'tactics', label: 'Chiến pháp' },
  { id: 'builder', label: 'Ghép đội' },
  { id: 'teamset', label: 'Bộ đội' },
  { id: 'compare', label: 'So sánh' },
  { id: 'lineups', label: 'Đội mẫu' },
  { id: 'metateams', label: 'Đội hình meta' },
]

export interface NavProps {
  tab: NavTab
  onSelectTab: (tab: NavTab) => void
  seasonMode: SeasonMode
  onSeasonChange: (m: SeasonMode) => void
  /** Tên người đã đăng nhập, hoặc null. */
  profileName: string | null
}

export function Nav({ tab, onSelectTab, seasonMode, onSeasonChange, profileName }: NavProps) {
  return (
    <header className="tb-topbar">
      <strong className="tb-brand">Xếp đội Tam Quốc</strong>

      <nav className="tb-nav" aria-label="Điều hướng chính">
        {NAV_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => onSelectTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="tb-topbar-right">
        {/* --- Chọn mùa (nối store.seasonMode) --- */}
        <label className="tb-season-picker">
          Mùa
          <select
            aria-label="Chọn mùa"
            data-testid="season-picker"
            value={seasonMode}
            onChange={(e) => onSeasonChange(Number(e.target.value) as SeasonMode)}
          >
            <option value={1}>Mùa 1</option>
            <option value={2}>Mùa 2</option>
          </select>
        </label>

        {/* --- Ô profile --- */}
        <div className="tb-profile-slot" data-testid="profile-slot">
          {profileName ? (
            <button
              type="button"
              className="tb-profile-name"
              aria-current={tab === 'profile' ? 'page' : undefined}
              onClick={() => onSelectTab('profile')}
            >
              {profileName}
            </button>
          ) : (
            <button
              type="button"
              className="tb-profile-login"
              onClick={() => onSelectTab('profile')}
            >
              đăng nhập
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
