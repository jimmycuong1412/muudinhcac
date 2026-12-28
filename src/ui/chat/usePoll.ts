import { useEffect } from 'react'

/** Đang mở một cuộc trò chuyện. */
export const FAST_MS = 3_000
/** Chỉ cập nhật số chưa đọc, hoặc trang bị bỏ quên. */
export const SLOW_MS = 30_000
export const IDLE_AFTER_MS = 5 * 60_000
/** Vừa lỗi: chờ lâu hơn một chút, vì lần gọi hỏng cũng tốn lượt. */
const RETRY_MS = 10_000

const ACTIVITY = ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown'] as const

/**
 * Gọi `run` ngay rồi lặp lại mỗi `everyMs` (null = dừng). Dừng khi tab bị ẩn, giãn ra SLOW_MS khi
 * không ai động vào trang. Mức miễn phí của Cloudflare tính theo lượt gọi, chung cho cả web, nên một
 * tab bỏ quên không được hỏi mãi ở nhịp nhanh.
 *
 * `run` phải giữ nguyên giữa các lần render (useCallback); đổi `run` là bắt đầu lại từ đầu.
 */
export function usePoll(run: () => Promise<void>, everyMs: number | null): void {
  useEffect(() => {
    if (everyMs === null) return
    let alive = true
    let busy = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let lastActive = Date.now()
    const idle = () => Date.now() - lastActive >= IDLE_AFTER_MS

    const tick = async () => {
      clearTimeout(timer)
      if (busy || document.hidden) return
      busy = true
      let wait = everyMs
      try {
        await run()
      } catch {
        wait = Math.max(wait, RETRY_MS)
      }
      busy = false
      if (alive && !document.hidden) timer = setTimeout(tick, idle() ? Math.max(wait, SLOW_MS) : wait)
    }

    const onActivity = () => {
      const wasIdle = idle()
      lastActive = Date.now()
      if (wasIdle) void tick()
    }
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer)
      else void tick()
    }

    void tick()
    document.addEventListener('visibilitychange', onVisibility)
    for (const name of ACTIVITY) document.addEventListener(name, onActivity, { passive: true })
    return () => {
      alive = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      for (const name of ACTIVITY) document.removeEventListener(name, onActivity)
    }
  }, [run, everyMs])
}
