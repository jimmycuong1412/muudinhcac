import { suggestTeamSets } from '../engine/suggest'
import type { Team } from '../engine/team'
import type { TeamSet } from '../engine/teamset'
import type { Config, GameData, Season } from '../engine/types'

export type SeasonMode = 1 | 2

export interface Profile {
  id: string
  name: string
}

export interface UiState {
  seasonMode: SeasonMode
  profile: Profile | null
  /** Id tướng profile KHÔNG có (spec §8: mặc định chọn hết, người dùng bỏ cái thiếu). */
  inventory: string[]
  /** Id chiến pháp profile KHÔNG có (chiều THIẾU, song song với `inventory`). */
  inventoryTactics: string[]
  currentTeam: Team | null
  teamSet: TeamSet
}

export const initialState: UiState = {
  seasonMode: 1,
  profile: null,
  inventory: [],
  inventoryTactics: [],
  currentTeam: null,
  teamSet: { teams: [] },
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

export interface SuggestResult {
  ok: boolean
  maxTeams: number
  /** true khi kho không đủ 3k tướng cho k đội yêu cầu. */
  insufficient: boolean
  best: TeamSet
  alternatives: TeamSet[]
  leftover: string[]
  approximate: boolean
  error?: string
}

/** Gợi ý k đội từ tướng khả dụng (đúng mùa, trong kho). Không bao giờ ném lỗi. */
export function selectSuggestion(
  state: Pick<UiState, 'seasonMode' | 'inventory'>,
  k: number,
  data: GameData,
  config: Config = data.config,
  opts?: { locked?: Team[]; timeBudgetMs?: number },
): SuggestResult {
  try {
    const owned = filterByInventory(filterBySeason(data.generals, state.seasonMode), state.inventory).map((g) => g.id)
    const r = suggestTeamSets(owned, k, data, config, opts)
    return { ok: true, ...r, insufficient: r.maxTeams < k }
  } catch (e) {
    return {
      ok: false, maxTeams: 0, insufficient: true, best: { teams: [] }, alternatives: [],
      leftover: [], approximate: false, error: e instanceof Error ? e.message : String(e),
    }
  }
}

export interface Store {
  get(): UiState
  set(patch: Partial<UiState>): void
  subscribe(fn: (s: UiState) => void): () => void
  setSeasonMode(m: SeasonMode): void
  setProfile(p: Profile | null): void
  setInventory(missingIds: string[]): void
  setInventoryTactics(missingIds: string[]): void
  setCurrentTeam(t: Team | null): void
  setTeamSet(ts: TeamSet): void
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
    setCurrentTeam: (currentTeam) => set({ currentTeam }),
    setTeamSet: (teamSet) => set({ teamSet }),
  }
}

export const store = createStore()
