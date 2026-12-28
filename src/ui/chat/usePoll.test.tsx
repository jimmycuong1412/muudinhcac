import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { FAST_MS, IDLE_AFTER_MS, SLOW_MS, usePoll } from './usePoll'

let hidden = false
const setHidden = async (value: boolean) => {
  hidden = value
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
}
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

beforeEach(() => {
  vi.useFakeTimers()
  hidden = false
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'hidden')
})

describe('usePoll', () => {
  it('chạy ngay rồi lặp đúng nhịp; null hoặc gỡ ra thì dừng', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    const { rerender, unmount } = renderHook(({ ms }) => usePoll(run, ms), { initialProps: { ms: FAST_MS as number | null } })
    await pass(0)
    expect(run).toHaveBeenCalledTimes(1)
    await pass(FAST_MS * 3)
    expect(run).toHaveBeenCalledTimes(4)
    rerender({ ms: null })
    await pass(SLOW_MS)
    expect(run).toHaveBeenCalledTimes(4)
    rerender({ ms: FAST_MS })
    await pass(0)
    expect(run).toHaveBeenCalledTimes(5)
    unmount()
    await pass(SLOW_MS)
    expect(run).toHaveBeenCalledTimes(5)
  })

  it('tab ẩn thì dừng hẳn, hiện lại thì hỏi ngay', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    renderHook(() => usePoll(run, FAST_MS))
    await pass(0)
    await setHidden(true)
    await pass(60 * 60 * 1000)
    expect(run).toHaveBeenCalledTimes(1)
    await setHidden(false)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('5 phút không động vào trang thì giãn ra 30 giây; động vào thì hỏi ngay và nhanh trở lại', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    renderHook(() => usePoll(run, FAST_MS))
    await pass(IDLE_AFTER_MS + FAST_MS)
    run.mockClear()
    await pass(SLOW_MS * 4)
    expect(run).toHaveBeenCalledTimes(4)
    run.mockClear()
    await act(async () => void document.dispatchEvent(new Event('pointerdown')))
    expect(run).toHaveBeenCalledTimes(1)
    await pass(FAST_MS)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('không gọi chồng khi lần trước chưa xong; lỗi thì vẫn thử lại nhưng thưa hơn', async () => {
    let finish = () => {}
    const run = vi.fn(() => new Promise<void>((_, reject) => (finish = () => reject(new Error('mạng')))))
    renderHook(() => usePoll(run, FAST_MS))
    await pass(FAST_MS * 5)
    expect(run).toHaveBeenCalledTimes(1)
    await act(async () => finish())
    await pass(FAST_MS)
    expect(run).toHaveBeenCalledTimes(1)
    await pass(FAST_MS * 3)
    expect(run).toHaveBeenCalledTimes(2)
  })
})
