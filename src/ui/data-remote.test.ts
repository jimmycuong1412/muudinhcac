import { describe, it, expect, afterEach, vi } from 'vitest'
import { fetchGameData } from './data-remote'
import { gameData } from './data'

afterEach(() => {
  vi.unstubAllGlobals()
})

const { byId: _byId, ...payload } = gameData

function stubFetch(res: Response) {
  const fn = vi.fn().mockResolvedValue(res)
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('fetchGameData', () => {
  it('200 → GameData đã qua loadGameData (có byId)', async () => {
    const fn = stubFetch(new Response(JSON.stringify(payload)))
    const data = await fetchGameData()
    // Gọi đúng endpoint; tham số thứ 2 (signal timeout) không kiểm ở đây.
    expect(fn.mock.calls[0][0]).toBe('/api/gamedata')
    expect(data.byId.generals.size).toBe(gameData.generals.length)
  })

  it('non-2xx → ném lỗi', async () => {
    stubFetch(new Response('{"error":"x"}', { status: 503 }))
    await expect(fetchGameData()).rejects.toThrow('503')
  })

  it('200 nhưng dữ liệu thiếu mảng → ném lỗi', async () => {
    stubFetch(new Response('{}'))
    await expect(fetchGameData()).rejects.toThrow(/generals/)
  })
})
