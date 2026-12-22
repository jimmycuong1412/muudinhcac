import { describe, it, expect } from 'vitest'
import { createStore, filterBySeason, filterByInventory } from './store'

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
