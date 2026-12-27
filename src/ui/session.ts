import * as api from './api'
import type { Store } from './store'

/** Xoá phiên ở phía trình duyệt. */
export function clearSession(store: Store): void {
  store.setProfile(null)
  store.setInventory([])
  store.setInventoryTactics([])
}

/** Đăng xuất: báo máy chủ (lỗi cũng bỏ qua) rồi LUÔN xoá phiên cục bộ. */
export async function logout(store: Store): Promise<void> {
  try {
    await api.logout()
  } catch {
    /* mạng lỗi — api.logout() vẫn đã xoá token trong finally */
  } finally {
    clearSession(store)
  }
}
