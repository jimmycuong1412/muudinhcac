export type Season = 1 | 2 | 3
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
  /** Số liệu hay dùng, lấy từ MDTH Wiki. */
  usage?: GeneralUsage
}

export interface GeneralUsage {
  /** Slug trang tướng tương ứng trên MDTH Wiki. */
  wiki: string
  /** Chiến pháp hay được mang cùng tướng, kèm số lần. */
  tactics: { name: string; count: number }[]
  troops?: string
  statPlan?: string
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
  /** Slug trang chiến pháp tương ứng trên MDTH Wiki. */
  wiki?: string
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

export interface TacticChoice {
  primaryVi: string
  alternatesVi: string[]
  primaryId: string | null
  alternateIds: string[]
}

export interface FormationChoice {
  primaryVi: string
  alternatesVi: string[]
  primaryId: string | null
}

export interface MetaTeamMember {
  generalId: string | null
  generalNameVi: string
  tactic1: TacticChoice
  tactic2: TacticChoice
  statPlan: string
  troopTypeVi?: string
  traitVi?: string
  thaoLuoc?: string[]
  /** Tên thay thế của tướng (vd "Chu Thái"). */
  extraNamesVi?: string[]
  uuTienVi?: string
}

export interface MetaTeam {
  id: string
  season: Season
  seasonSheet: string
  index: number
  nameVi: string
  /** Plain string, not the Tier enum: source tiers include T0.3, T0.8, T1.2, T1.5. */
  tier: string
  variantTag?: string
  formation: FormationChoice
  members: MetaTeamMember[]
  note?: string
  /** Ảnh của đội (`img/r2/teams/<id>.<ext>`), hoặc null nếu chưa có. */
  image?: string | null
  needsReview: boolean
}

export interface MetaTeamSetTeamMember {
  generalId: string | null
  generalNameVi: string
  tactic1Vi: string
  tactic2Vi: string
}

export interface MetaTeamSetTeam {
  nameVi: string
  formationVi: string
  members: MetaTeamSetTeamMember[]
}

export interface MetaTeamSet {
  id: string
  season: Season
  nameVi: string
  teams: MetaTeamSetTeam[]
  note?: string
}

export interface GameData {
  generals: General[]
  tactics: Tactic[]
  bonds: Bond[]
  formations: Formation[]
  lineups: Lineup[]
  metaTeams: MetaTeam[]
  metaTeamSets: MetaTeamSet[]
  config: Config
  byId: {
    generals: Map<string, General>
    tactics: Map<string, Tactic>
    bonds: Map<string, Bond>
  }
}
