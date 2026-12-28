import { store } from '../store'

export const matches = (query: string): boolean => window.matchMedia?.(query).matches ?? false

/** Trên điện thoại khung chat che hết trang, phải đóng mới thấy trang vừa mở. */
export function closeChatOnPhone(): void {
  if (matches('(max-width: 600px)')) store.set({ chatOpen: false })
}
