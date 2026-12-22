import type { Season } from '../engine/types'

export type SeasonMode = 1 | 2

export interface Profile {
  id: string
  name: string
  /** Cờ từ /api/me, chỉ để hiện nút quản trị. */
  isAdmin: boolean
}

export interface UiState {
  seasonMode: SeasonMode
  profile: Profile | null
  /** Id tướng profile KHÔNG có (spec §8: mặc định chọn hết, người dùng bỏ cái thiếu). */
  inventory: string[]
  /** Id chiến pháp profile KHÔNG có (chiều THIẾU, song song với `inventory`). */
  inventoryTactics: string[]
}

export const initialState: UiState = {
  seasonMode: 1,
  profile: null,
  inventory: [],
  inventoryTactics: [],
}

/** Mùa 1 → chỉ S1; Mùa 2 → S1 + S2 (mục 10). */
export function filterBySeason<T extends { season: Season }>(items: T[], mode: SeasonMode): T[] {
  return mode === 1 ? items.filter((i) => i.season === 1) : items.filter((i) => i.season === 1 || i.season === 2)
}

/** `inventory` là danh sách id CÒN THIẾU; trả về các mục profile ĐANG CÓ. */
export function filterByInventory<T extends { id: string }>(items: T[], inventory: string[]): T[] {
  const missing = new Set(inventory)
  return items.filter((i) => !missing.has(i.id))
}

export interface Store {
  get(): UiState
  set(patch: Partial<UiState>): void
  subscribe(fn: (s: UiState) => void): () => void
  setSeasonMode(m: SeasonMode): void
  setProfile(p: Profile | null): void
  setInventory(missingIds: string[]): void
  setInventoryTactics(missingIds: string[]): void
}

/** Store tối giản, không phụ thuộc framework. */
export function createStore(init: Partial<UiState> = {}): Store {
  let state: UiState = { ...initialState, ...init }
  const subs = new Set<(s: UiState) => void>()
  const set = (patch: Partial<UiState>) => {
    state = { ...state, ...patch }
    subs.forEach((f) => f(state))
  }
  return {
    get: () => state,
    set,
    subscribe(fn) { subs.add(fn); return () => { subs.delete(fn) } },
    setSeasonMode: (seasonMode) => set({ seasonMode }),
    setProfile: (profile) => set({ profile }),
    setInventory: (inventory) => set({ inventory: [...inventory] }),
    setInventoryTactics: (inventoryTactics) => set({ inventoryTactics: [...inventoryTactics] }),
  }
}

export const store = createStore()
