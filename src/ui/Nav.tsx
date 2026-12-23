/* ===========================================================================
 * Thanh điều hướng trên cùng (spec §10): các link tab cho mọi trang + ô PROFILE
 * (hiện tên đã đăng nhập, hoặc link "đăng nhập" dẫn tới tab Profile).
 * (Ô chọn mùa toàn cục đã bỏ: các trang tự giữ bộ lọc mùa riêng.)
 * ======================================================================== */

export type NavTab =
  | 'generals'
  | 'tactics'
  | 'metateams'
  | 'metateamsets'
  | 'khaihoang'
  | 'profile'

/** Thứ tự + nhãn tiếng Việt của các tab (một nguồn sự thật). */
export const NAV_TABS: { id: NavTab; label: string }[] = [
  { id: 'metateams', label: 'Đội hình meta' },
  { id: 'generals', label: 'Tướng' },
  // 'tactics' (Chiến pháp) đang ẩn theo yêu cầu; thêm lại dòng ở đây để hiện.
  { id: 'metateamsets', label: '5 đội đồng thời' },
  { id: 'khaihoang', label: 'Khai hoang' },
]

export interface NavProps {
  tab: NavTab
  onSelectTab: (tab: NavTab) => void
  /** Tên người đã đăng nhập, hoặc null. */
  profileName: string | null
}

export function Nav({ tab, onSelectTab, profileName }: NavProps) {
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
