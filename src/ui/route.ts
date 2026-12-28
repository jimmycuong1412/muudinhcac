/* ===========================================================================
 * Đường dẫn riêng cho từng trang, đặt sau dấu # (không cần cấu hình máy chủ).
 * Nhờ vậy tải lại trang vẫn đúng chỗ, nút Back hoạt động và gửi link được.
 * ======================================================================== */

import { useMemo, useState, useSyncExternalStore } from 'react'
import type { NavTab } from './Nav'

/** Màn trong trang tài khoản; 'generals' (kho tướng) là mặc định. */
export type AccountView = 'generals' | 'tactics' | 'pin' | 'manage'

const ACCOUNT_SLUG = { tactics: 'chien-phap', pin: 'doi-pin', manage: 'quan-ly' } as const

export interface Route {
  tab: NavTab
  generalId?: string
  tacticId?: string
  /** Xem kho của một thành viên (chỉ dùng với tab 'members'). */
  memberId?: string
  /** Một phiếu nhờ ghép đội (chỉ dùng với tab 'help'). */
  helpId?: string
  /** Cuộc trò chuyện đang mở: 'all' hoặc id người kia (chỉ dùng với tab 'chat'). */
  chatWith?: string
  /** Xem riêng một đội meta. */
  teamId?: string
  /** Kho chiến pháp, đổi mã PIN hoặc quản lý profile (chỉ dùng với tab 'profile'). */
  view?: Exclude<AccountView, 'generals'>
}

const SLUG: Record<NavTab, string> = {
  metateams: '',
  generals: 'tuong',
  tactics: 'chien-phap',
  metateamsets: '5-doi',
  khaihoang: 'khai-hoang',
  members: 'thanh-vien',
  help: 'nho-ghep',
  chat: 'chat',
  profile: 'tai-khoan',
}

export function toHash(route: Route): string {
  if (route.teamId) return `#/doi/${encodeURIComponent(route.teamId)}`
  const id =
    route.generalId ??
    route.tacticId ??
    route.memberId ??
    route.helpId ??
    route.chatWith ??
    (route.view && ACCOUNT_SLUG[route.view])
  return `#/${SLUG[route.tab]}${id ? `/${encodeURIComponent(id)}` : ''}`
}

/** Đường dẫn rỗng, lạ hoặc hỏng đều về trang đội hình meta. */
export function parseHash(hash: string): Route {
  const home: Route = { tab: 'metateams' }
  if (!hash.startsWith('#/')) return home
  const [slug, rawId, ...rest] = hash.slice(2).split('/')
  if (rest.length) return home
  let id: string | undefined
  try {
    id = rawId ? decodeURIComponent(rawId) : undefined
  } catch {
    return home
  }
  if (slug === 'doi') return id ? { tab: 'metateams', teamId: id } : home
  const tab = (Object.keys(SLUG) as NavTab[]).find((t) => SLUG[t] === slug)
  if (!tab) return home
  if (tab === 'generals' && id) return { tab, generalId: id }
  if (tab === 'tactics' && id) return { tab, tacticId: id }
  if (tab === 'members' && id) return { tab, memberId: id }
  if (tab === 'help' && id) return { tab, helpId: id }
  if (tab === 'chat' && id) return { tab, chatWith: id }
  const view = (['tactics', 'pin', 'manage'] as const).find((v) => ACCOUNT_SLUG[v] === id)
  if (tab === 'profile' && view) return { tab, view }
  return { tab }
}

/** Ghi kèm từng mục lịch sử của trình duyệt, nên quay lại hay tải lại trang vẫn còn. */
interface EntryState {
  /** Trước mục này còn một trang khác của web để quay lại. */
  back: boolean
  /** Ô lọc của trang (xem `useKept`). */
  kept?: Record<string, unknown>
}

function entryState(): EntryState | null {
  const state = window.history.state as EntryState | null
  return typeof state?.back === 'boolean' ? state : null
}

/** Bấm link thường thì trình duyệt tự tạo mục mới chưa ghi gì; chỉ mục lúc mở web là không có trang trước. */
function markEntry(back: boolean): void {
  if (!entryState()) window.history.replaceState({ back } satisfies EntryState, '')
}

const listeners = new Set<() => void>()

function subscribe(onChange: () => void): () => void {
  markEntry(false)
  const onLocation = () => {
    markEntry(true)
    onChange()
  }
  listeners.add(onChange)
  window.addEventListener('popstate', onLocation)
  window.addEventListener('hashchange', onLocation)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('popstate', onLocation)
    window.removeEventListener('hashchange', onLocation)
  }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return useMemo(() => parseHash(hash), [hash])
}

/** Sang trang khác và thêm một mục vào lịch sử trình duyệt. */
export function navigate(route: Route): void {
  const hash = toHash(route)
  if (hash !== (window.location.hash || '#/')) window.history.pushState({ back: true } satisfies EntryState, '', hash)
  listeners.forEach((onChange) => onChange())
}

/** Về trang vừa đứng trước đó; mở thẳng bằng link thì chưa có trang nào, về `fallback`. */
export function goBack(fallback: Route): void {
  if (entryState()?.back) window.history.back()
  else navigate(fallback)
}

/** Như `useState`, nhưng quay lại trang thì giá trị vẫn còn. Mở trang mới từ menu thì bắt đầu lại. */
export function useKept<T>(name: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const kept = entryState()?.kept
    return kept && name in kept ? (kept[name] as T) : initial
  })
  const set = (next: T) => {
    setValue(next)
    const state = entryState()
    if (state) window.history.replaceState({ ...state, kept: { ...state.kept, [name]: next } }, '')
  }
  return [value, set]
}
