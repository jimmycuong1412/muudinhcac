/** Máy chủ dừng đếm ở 100 tin cho mỗi cuộc trò chuyện. */
export const unreadText = (n: number): string => (n > 99 ? '99+' : String(n))
