import { describe, it, expect } from 'vitest'
import { gameData } from './data'
import { createStore, filterBySeason, filterByInventory, selectSuggestion } from './store'

describe('filterBySeason', () => {
  const items = [{ id: 'a', season: 1 as const }, { id: 'b', season: 2 as const }, { id: 'c', season: 1 as const }]
  it('Mùa 1 ẩn mục S2', () => {
    expect(filterBySeason(items, 1).map((i) => i.id)).toEqual(['a', 'c'])
  })
  it('Mùa 2 giữ cả S1 và S2', () => {
    expect(filterBySeason(items, 2).map((i) => i.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('filterByInventory', () => {
  it('inventory là id còn thiếu: trả về mục profile có', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(filterByInventory(items, ['b']).map((i) => i.id)).toEqual(['a', 'c'])
    expect(filterByInventory(items, [])).toHaveLength(3)
  })
})

describe('selectSuggestion', () => {
  it('kho 5 tướng xin k=3 → maxTeams=1, không văng', () => {
    const s1 = filterBySeason(gameData.generals, 1)
    const keep = new Set(s1.slice(0, 5).map((g) => g.id))
    const missing = gameData.generals.filter((g) => !keep.has(g.id)).map((g) => g.id)
    let r!: ReturnType<typeof selectSuggestion>
    expect(() => { r = selectSuggestion({ seasonMode: 1, inventory: missing }, 3, gameData) }).not.toThrow()
    expect(r.maxTeams).toBe(1)
    expect(r.insufficient).toBe(true)
    expect(r.best.teams).toHaveLength(1)
  })
})

describe('createStore', () => {
  it('cập nhật và thông báo subscriber', () => {
    const st = createStore()
    let calls = 0
    const off = st.subscribe(() => calls++)
    st.setSeasonMode(2)
    st.setInventory(['x'])
    off()
    st.setSeasonMode(1)
    expect(calls).toBe(2)
    expect(st.get().inventory).toEqual(['x'])
  })
})
