import { describe, it, expect, afterEach, vi } from 'vitest'
import { randomPin } from './pin'

afterEach(() => vi.restoreAllMocks())

describe('randomPin', () => {
  it('đủ 4 chữ số, bỏ qua 1234', () => {
    const values = [1234, 7]
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      ;(array as Uint32Array)[0] = values.shift()!
      return array
    })
    expect(randomPin()).toBe('0007')
  })
})
