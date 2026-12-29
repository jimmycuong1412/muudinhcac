/* ===========================================================================
 * Thanh điều hướng trên cùng (spec §10): các link tab cho mọi trang + ô PROFILE
 * (tên đã đăng nhập mở menu tài khoản, hoặc link "đăng nhập" dẫn tới tab Profile).
 * (Ô chọn mùa toàn cục đã bỏ: các trang tự giữ bộ lọc mùa riêng.)
 * ======================================================================== */

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { unreadText } from './chat/unread'
import { InstallApp } from './components/InstallApp'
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

/** Thanh điều hướng: trang đứng riêng, hoặc nhóm trang trong một danh sách thả xuống. */
const NAV: ({ id: NavTab; label: string } | { label: string; items: { id: NavTab; label: string }[] })[] = [
  {
    label: 'Xếp Team',
    items: [
      { id: 'metateams', label: 'Meta' },
      { id: 'metateamsets', label: '5 đội đồng thời' },
    ],
  },
  {
    label: 'Wiki',
    items: [
      { id: 'generals', label: 'Tướng' },
      { id: 'tactics', label: 'Chiến pháp' },
      { id: 'khaihoang', label: 'Khai hoang' },
    ],
  },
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

/** Nút kèm danh sách thả xuống; bấm hay chuyển ra ngoài, nhấn Escape hoặc chọn một mục thì đóng. */
function Dropdown({
  label,
  className,
  current,
  children,
}: {
  label: string
  className?: string
  current: 'page' | 'true' | undefined
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('focusin', onOutside)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('focusin', onOutside)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="tb-account" ref={box}>
      <button type="button" className={className} aria-current={current} aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}
        <span aria-hidden="true"> ▾</span>
      </button>
      {open && <div className="tb-account-menu">{children(() => setOpen(false))}</div>}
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
        {NAV.map((entry) => {
          if ('items' in entry) {
            return (
              <Dropdown key={entry.label} label={entry.label} current={entry.items.some((t) => t.id === tab) ? 'true' : undefined}>
                {(close) =>
                  entry.items.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-current={tab === t.id ? 'page' : undefined}
                      onClick={() => {
                        close()
                        onSelectTab(t.id)
                      }}
                    >
                      {t.label}
                    </button>
                  ))
                }
              </Dropdown>
            )
          }
          if (!profileName && LOGGED_IN_ONLY.includes(entry.id)) return null
          return (
            <button key={entry.id} type="button" aria-current={tab === entry.id ? 'page' : undefined} onClick={() => onSelectTab(entry.id)}>
              {entry.id === 'chat' && unread > 0 ? `${entry.label} (${unreadText(unread)})` : entry.label}
            </button>
          )
        })}
      </nav>

      <div className="tb-topbar-right">
        {/* --- Ô profile --- */}
        <div className="tb-profile-slot" data-testid="profile-slot">
          {profileName ? (
            <Dropdown
              label={profileName}
              className="tb-profile-name"
              current={tab === 'profile' || tab === 'help' ? 'page' : undefined}
            >
              {(close) => (
                <>
                  {ACCOUNT_ITEMS.filter((item) => isAdmin || item.id !== 'manage').map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        close()
                        onAccount(item.id)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                  <InstallApp onClick={close} />
                </>
              )}
            </Dropdown>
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
