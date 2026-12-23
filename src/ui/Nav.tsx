/* ===========================================================================
 * Thanh điều hướng trên cùng (spec §10): các link tab cho mọi trang + ô PROFILE
 * (hiện tên đã đăng nhập, hoặc link "đăng nhập" dẫn tới tab Profile).
 * (Ô chọn mùa toàn cục đã bỏ: các trang tự giữ bộ lọc mùa riêng.)
 * ======================================================================== */

import { useAdmin } from './admin/useAdmin'

export type NavTab =
  | 'generals'
  | 'tactics'
  | 'metateams'
  | 'metateamsets'
  | 'khaihoang'
  | 'profile'

/** Thứ tự + nhãn tiếng Việt của các tab (một nguồn sự thật). */
export const NAV_TABS: { id: NavTab; label: string; adminOnly?: boolean }[] = [
  { id: 'metateams', label: 'Đội hình meta' },
  { id: 'generals', label: 'Tướng' },
  // Chiến pháp ẩn với người thường; admin cần trang này để sửa chiến pháp.
  { id: 'tactics', label: 'Chiến pháp', adminOnly: true },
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
  const isAdmin = useAdmin()
  return (
    <header className="tb-topbar">
      <strong className="tb-brand">Mưu Định Các</strong>

      <nav className="tb-nav" aria-label="Điều hướng chính">
        {NAV_TABS.filter((t) => isAdmin || !t.adminOnly).map((t) => (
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
