import { useState } from 'react'

/**
 * Lựa chọn nhớ trên trình duyệt này: sang trang khác, tải lại hay mở lại web vẫn giữ nguyên.
 * Lưu dạng chữ; `options` là mọi giá trị hợp lệ, giá trị lạ thì về `initial`.
 */
export function useRememberedChoice<T extends string | number | null>(
  key: string,
  options: readonly T[],
  initial: T,
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return options.find((o) => String(o) === saved) ?? initial
    } catch {
      return initial
    }
  })
  const set = (next: T) => {
    setValue(next)
    try {
      localStorage.setItem(key, String(next))
    } catch {
      // Trình duyệt chặn lưu trữ: vẫn dùng được, chỉ là không nhớ.
    }
  }
  return [value, set]
}

/** Ô bật/tắt được nhớ. */
export function useRemembered(key: string, initial: boolean): [boolean, (value: boolean) => void] {
  const [value, set] = useRememberedChoice(key, [0, 1], initial ? 1 : 0)
  return [value === 1, (next) => set(next ? 1 : 0)]
}

/** Mùa đang xem ở trang Meta và 5 đội đồng thời: chọn ở trang này thì trang kia theo. */
export function useTeamSeason() {
  return useRememberedChoice<1 | 2 | 3>('tb_season', [1, 2, 3], 1)
}
