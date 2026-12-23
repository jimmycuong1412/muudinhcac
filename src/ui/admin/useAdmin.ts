import { useEffect, useSyncExternalStore } from 'react'
import * as api from '../api'
import { store as sharedStore, type Store } from '../store'

/** Người đang đăng nhập có phải admin không (chỉ để hiện nút; máy chủ mới là nơi chặn). */
export function useAdmin(store: Store = sharedStore): boolean {
  return useSyncExternalStore(store.subscribe, () => store.get().profile?.isAdmin === true)
}

/**
 * Sau khi tải lại trang, store trống dù token còn trong trình duyệt. Khôi phục profile + kho
 * ngay cho mọi người để không phải đăng nhập lại (phiên máy chủ sống 90 ngày).
 */
export function useSessionRestore(store: Store = sharedStore): void {
  useEffect(() => {
    const token = api.getToken()
    if (!token || store.get().profile) return
    let alive = true
    Promise.resolve(api.getMe())
      .then((me) => {
        // Trong lúc chờ có thể đã đăng xuất hoặc đăng nhập người khác.
        if (!alive || !me || store.get().profile || api.getToken() !== token) return
        store.set({
          profile: { id: me.name, name: me.name, isAdmin: me.isAdmin === true },
          inventory: me.inventory.generals,
          inventoryTactics: me.inventory.tactics,
        })
      })
      .catch(() => {
        /* token hỏng/hết hạn hoặc mất mạng — coi như khách */
      })
    return () => {
      alive = false
    }
  }, [store])
}
