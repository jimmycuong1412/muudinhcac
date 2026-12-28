/* ===========================================================================
 * Thanh điều hướng trên cùng (spec §10): các link tab cho mọi trang + ô PROFILE
 * (tên đã đăng nhập mở menu tài khoản, hoặc link "đăng nhập" dẫn tới tab Profile).
 * (Ô chọn mùa toàn cục đã bỏ: các trang tự giữ bộ lọc mùa riêng.)
 * ======================================================================== */

import { useEffect, useRef, useState } from 'react'
import { unreadText } from './chat/unread'
import type { AccountView } from './route'

export type NavTab =
  | 'generals'
  | 'tactics'
  | 'metateams'
  | 'metateamsets'
  | 'khaihoang'
  | 'members'
  /** Nhờ ghép đội: mở từ menu tài khoản hoặc từ link. */
  | 'help'
  | 'chat'
  | 'profile'

/** Thứ tự + nhãn tiếng Việt của các tab (một nguồn sự thật). */
export const NAV_TABS: { id: NavTab; label: string }[] = [
  { id: 'metateams', label: 'Meta' },
  { id: 'generals', label: 'Tướng' },
  { id: 'tactics', label: 'Chiến pháp' },
  { id: 'metateamsets', label: '5 đội đồng thời' },
  { id: 'khaihoang', label: 'Khai hoang' },
  { id: 'members', label: 'Thành viên' },
  { id: 'chat', label: 'Chat' },
]

const LOGGED_IN_ONLY: NavTab[] = ['members', 'chat']

export type AccountAction = AccountView | 'help' | 'logout'

const ACCOUNT_ITEMS: { id: AccountAction; label: string }[] = [
  { id: 'generals', label: 'Kho tướng' },
  { id: 'tactics', label: 'Kho chiến pháp' },
  { id: 'help', label: 'Nhờ ghép đội' },
  { id: 'pin', label: 'Đổi mã PIN' },
  { id: 'manage', label: 'Quản lý profile' },
  { id: 'logout', label: 'Đăng xuất' },
]

/** Nút tên người dùng kèm danh sách thả xuống. */
function AccountMenu({
  name,
  current,
  isAdmin,
  onAccount,
}: {
  name: string
  current: boolean
  isAdmin: boolean
  onAccount: (action: AccountAction) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  // Đang mở thì bấm ra ngoài hoặc nhấn Escape sẽ đóng.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="tb-account" ref={box}>
      <button
        type="button"
        className="tb-profile-name"
        aria-current={current ? 'page' : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {name}
        <span aria-hidden="true"> ▾</span>
      </button>
      {open && (
        <div className="tb-account-menu">
          {ACCOUNT_ITEMS.filter((item) => isAdmin || item.id !== 'manage').map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setOpen(false)
                onAccount(item.id)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export interface NavProps {
  tab: NavTab
  onSelectTab: (tab: NavTab) => void
  /** Tên người đã đăng nhập, hoặc null. */
  profileName: string | null
  /** Người đăng nhập là admin: hiện thêm mục quản lý. */
  isAdmin?: boolean
  /** Số tin chat chưa đọc. */
  unread?: number
  /** Chọn một mục trong menu tài khoản. */
  onAccount: (action: AccountAction) => void
}

export function Nav({ tab, onSelectTab, profileName, isAdmin = false, unread = 0, onAccount }: NavProps) {
  return (
    <header className="tb-topbar">
      <strong className="tb-brand">Mưu Định Các</strong>

      <nav className="tb-nav" aria-label="Điều hướng chính">
        {NAV_TABS.filter((t) => profileName || !LOGGED_IN_ONLY.includes(t.id)).map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => onSelectTab(t.id)}
          >
            {t.id === 'chat' && unread > 0 ? `${t.label} (${unreadText(unread)})` : t.label}
          </button>
        ))}
      </nav>

      <div className="tb-topbar-right">
        {/* --- Ô profile --- */}
        <div className="tb-profile-slot" data-testid="profile-slot">
          {profileName ? (
            <AccountMenu name={profileName} current={tab === 'profile' || tab === 'help'} isAdmin={isAdmin} onAccount={onAccount} />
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
