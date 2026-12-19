import { loadGameData } from '../data'
import type { Team } from '../team'
import type {
  Bond,
  Config,
  Faction,
  Formation,
  GameData,
  General,
  Lineup,
  Role,
  Tactic,
  Tier,
  TroopType,
} from '../types'

/** Config mặc định theo spec §6–§7. */
export const miniConfig: Config = {
  tierPoints: { 'T0': 10, 'T0.3': 8.5, 'T0.5': 7, 'T1': 5, unranked: 4 },
  weights: {
    power: 40,
    role: 25,
    synergy: 20,
    stability: 10,
    lineupMatch: 5,
    penaltyError: 10,
    penaltyWarn: 3,
  },
  gradeThresholds: { chuanSgk: 85, on: 70, tam: 50 },
  statGapThreshold: 20,
  tacticExclusiveAcrossTeams: true,
  rules: {
    R1: 'error', R2: 'error', R3: 'warn', R4: 'error', R5: 'warn', R6: 'warn',
    R7: 'hint', R8: 'hint', R9: 'warn', R10: 'hint', R11: 'warn', R12: 'hint',
    R13: 'error', R14: 'error', R15: 'error',
  },
}

const ALL_TROOPS: TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']

const stat = (v: number) => ({ base: v, growth: 1 })

function gen(
  id: string,
  nameVi: string,
  faction: Faction,
  tier: Tier | null,
  role: Role,
  troopTypes: TroopType[],
  bondIds: string[] = [],
  vo = 90,
  tri = 80,
): General {
  return {
    id,
    nameVi,
    nameCn: nameVi,
    season: 1,
    faction,
    troopTypes,
    quality: 'Cam',
    stats: { voLuc: stat(vo), triLuc: stat(tri), thongSoai: stat(80), tocDo: stat(80) },
    selfTacticId: `self-${id}`,
    bondIds,
    tier,
    role,
    roleSource: 'meta',
    needsReview: false,
  }
}

function selfTactic(g: General): Tactic {
  return {
    id: g.selfTacticId,
    nameVi: `Tuyệt kỹ ${g.nameVi}`,
    nameCn: g.nameCn,
    season: 1,
    type: 'Chỉ Huy',
    traits: [],
    damageStat: null,
    triggerRate: 1,
    troopTypes: ALL_TROOPS,
    quality: 'Cam',
    effectMin: '',
    effectMax: '',
    isSelfOnly: true,
    needsReview: false,
  }
}

const generals: General[] = [
  // Thục — T0 "Hội Vườn Đào" (không có Tank; Lưu Bị hỗ trợ)
  gen('luu-bi', 'Lưu Bị', 'Thục', 'T0', 'Support', ['Khiên', 'Thương/Giáo', 'Kỵ'], ['b-thuc']),
  gen('quan-vu', 'Quan Vũ', 'Thục', 'T0', 'DPS', ['Khiên', 'Thương/Giáo', 'Kỵ'], ['b-thuc']),
  gen('truong-phi', 'Trương Phi', 'Thục', 'T0', 'DPS', ['Khiên', 'Thương/Giáo', 'Kỵ'], ['b-thuc']),
  // Thục — T1 (đội đối chứng)
  gen('thuc-t1-a', 'Thục T1 A', 'Thục', 'T1', 'Tank', ['Khiên', 'Thương/Giáo']),
  gen('thuc-t1-b', 'Thục T1 B', 'Thục', 'T1', 'DPS', ['Khiên', 'Thương/Giáo']),
  gen('thuc-t1-c', 'Thục T1 C', 'Thục', 'T1', 'Support', ['Khiên', 'Thương/Giáo']),
  // Quần — T0 "Zalo 3 Họ"
  gen('dong-trac', 'Đổng Trác', 'Quần', 'T0', 'Tank', ['Khiên', 'Thương/Giáo', 'Kỵ'], ['b-quan']),
  gen('dieu-thuyen', 'Điêu Thuyền', 'Quần', 'T0', 'Support', ['Khiên', 'Thương/Giáo', 'Kỵ'], ['b-quan'], 60, 100),
  gen('lu-bo', 'Lữ Bố', 'Quần', 'T0', 'DPS', ['Khiên', 'Thương/Giáo', 'Kỵ'], ['b-quan']),
  // Quần — T1
  gen('quan-t1-a', 'Quần T1 A', 'Quần', 'T1', 'Tank', ['Khiên', 'Thương/Giáo']),
  gen('quan-t1-b', 'Quần T1 B', 'Quần', 'T1', 'DPS', ['Khiên', 'Thương/Giáo']),
  gen('quan-t1-c', 'Quần T1 C', 'Quần', 'T1', 'Support', ['Khiên', 'Thương/Giáo']),
]

const tactics: Tactic[] = generals.map(selfTactic)

const bonds: Bond[] = [
  { id: 'b-thuc', nameVi: 'Kết Nghĩa Vườn Đào', memberIds: ['luu-bi', 'quan-vu', 'truong-phi'], minMembers: 2, effect: '' },
  { id: 'b-quan', nameVi: 'Loạn Thế', memberIds: ['dong-trac', 'dieu-thuyen', 'lu-bo'], minMembers: 2, effect: '' },
]

const formations: Formation[] = [
  {
    id: 'f-default',
    nameVi: 'Trận Mặc Định',
    frontSlots: 2,
    backSlots: 1,
    frontTargetRate: [],
    backTargetRate: [],
    frontBuff: '',
    backBuff: '',
    unlock: 'mặc định',
  },
]

/** Đội mẫu T0. */
export const T0_LINEUPS: Lineup[] = [
  {
    name: 'Hội Vườn Đào',
    tier: 'T0',
    generalIds: ['luu-bi', 'quan-vu', 'truong-phi'],
    alternates: [[], [], []],
    note: '',
  },
  {
    name: 'Zalo 3 Họ',
    tier: 'T0',
    generalIds: ['dong-trac', 'dieu-thuyen', 'lu-bo'],
    alternates: [[], [], []],
    note: '',
  },
]

/** Đội T1 đối chứng cùng phe (không nằm trong lineups mẫu). */
export const T1_TEAMS: { name: string; faction: Faction; generalIds: [string, string, string] }[] = [
  { name: 'Thục T1', faction: 'Thục', generalIds: ['thuc-t1-a', 'thuc-t1-b', 'thuc-t1-c'] },
  { name: 'Quần T1', faction: 'Quần', generalIds: ['quan-t1-a', 'quan-t1-b', 'quan-t1-c'] },
]

export const miniData: GameData = loadGameData({
  generals,
  tactics,
  bonds,
  formations,
  lineups: T0_LINEUPS,
  config: miniConfig,
})

/** Dựng đội từ 3 id tướng: tướng đầu hàng sau nếu cần, 2 tướng đầu hàng trước. Chưa lắp chiến pháp. */
export function buildTeam(
  generalIds: readonly [string, string, string],
  troopType: string,
  formationId = 'f-default',
): Team {
  const slot = (generalId: string, row: 'front' | 'back') => ({
    generalId,
    row,
    tacticIds: [undefined, undefined] as [string | undefined, string | undefined],
  })
  return {
    formationId,
    troopType,
    slots: [slot(generalIds[0], 'front'), slot(generalIds[1], 'front'), slot(generalIds[2], 'back')],
  }
}
