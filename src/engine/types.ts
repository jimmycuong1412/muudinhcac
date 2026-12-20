export type Season = 1 | 2
export type Faction = 'Ngụy' | 'Thục' | 'Ngô' | 'Quần'
export type TroopType = 'Khiên' | 'Thương/Giáo' | 'Cung' | 'Kỵ'
export type Quality = 'Cam' | 'Tím' | 'Lam'
export type Tier = 'T0' | 'T0.3' | 'T0.5' | 'T1'
export type Role = 'DPS' | 'Tank' | 'Support'
export type RoleSource = 'meta' | 'suy ra' | 'sửa tay'

export interface StatValue {
  base: number
  growth: number
}

export interface General {
  id: string
  nameVi: string
  nameCn: string
  season: Season
  faction: Faction
  troopTypes: TroopType[]
  quality: Quality
  stats: { voLuc: StatValue; triLuc: StatValue; thongSoai: StatValue; tocDo: StatValue }
  selfTacticId: string
  bondIds: string[]
  tier: Tier | null
  role: Role
  roleSource: RoleSource
  note?: string
  /** Đường dẫn ảnh chân dung (ví dụ `img/generals/gia-cat-luong.png`), hoặc null nếu chưa có ảnh. */
  image?: string | null
  needsReview: boolean
}

export type TacticType =
  | 'Chỉ Huy'
  | 'Bị Động'
  | 'Chủ Động'
  | 'Đột Kích'
  | 'Trận Pháp'
  | 'Binh Chủng'

export interface Tactic {
  id: string
  nameVi: string
  nameCn: string
  season: Season
  type: TacticType
  traits: string[]
  damageStat: 'Võ Lực' | 'Trí Lực' | 'Cả hai' | null
  triggerRate: number
  troopTypes: TroopType[]
  quality: Quality
  effectMin: string
  effectMax: string
  isSelfOnly: boolean
  needsReview: boolean
}

export interface Bond {
  id: string
  nameVi: string
  memberIds: string[]
  minMembers: number
  effect: string
}

export interface Formation {
  id: string
  nameVi: string
  frontSlots: number
  backSlots: number
  frontTargetRate: number[]
  backTargetRate: number[]
  frontBuff: string
  backBuff: string
  unlock: string
  /** Ảnh minh hoạ trận hình (ví dụ `img/formations/hinh-nhat.png`), hoặc null nếu chưa có. */
  image?: string | null
}

export interface Lineup {
  name: string
  tier: Tier
  generalIds: string[]
  alternates: string[][]
  note: string
  loadout?: {
    formationId?: string
    troopType?: TroopType
    tacticIds?: string[]
  }
}

export type RuleLevel = 'error' | 'warn' | 'hint'

export interface Config {
  tierPoints: { 'T0': number; 'T0.3': number; 'T0.5': number; 'T1': number; unranked: number }
  weights: {
    power: number
    role: number
    synergy: number
    stability: number
    lineupMatch: number
    penaltyError: number
    penaltyWarn: number
  }
  rules: Record<string, RuleLevel>
  tacticExclusiveAcrossTeams?: boolean
  statGapThreshold?: number
  gradeThresholds?: { chuanSgk: number; on: number; tam: number }
  suggestTimeBudgetMs?: number
  suggestKeepTop?: number
}

export interface GameData {
  generals: General[]
  tactics: Tactic[]
  bonds: Bond[]
  formations: Formation[]
  lineups: Lineup[]
  config: Config
  byId: {
    generals: Map<string, General>
    tactics: Map<string, Tactic>
    bonds: Map<string, Bond>
  }
}
