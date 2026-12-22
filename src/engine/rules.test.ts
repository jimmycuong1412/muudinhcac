import { describe, it, expect } from 'vitest'
import { checkTeam, type Finding } from './rules'
import type { Team } from './team'
import type {
  Bond,
  Config,
  Formation,
  GameData,
  General,
  RuleLevel,
  Tactic,
  TacticType,
} from './types'

// ---- builders -------------------------------------------------------------

const defaultRules: Record<string, RuleLevel> = {
  R1: 'error',
  R2: 'error',
  R3: 'warn',
  R4: 'error',
  R5: 'warn',
  R6: 'warn',
  R7: 'hint',
  R8: 'hint',
  R9: 'warn',
  R10: 'hint',
  R11: 'warn',
  R12: 'hint',
}

const gen = (id: string, over: Partial<General> = {}): General =>
  ({
    id,
    nameVi: id,
    nameCn: id,
    season: 1,
    faction: 'Ngụy',
    troopTypes: ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ'],
    quality: 'Cam',
    stats: {
      voLuc: { base: 100, growth: 1 },
      triLuc: { base: 100, growth: 1 },
      thongSoai: { base: 100, growth: 1 },
      tocDo: { base: 100, growth: 1 },
    },
    selfTacticId: `self-${id}`,
    bondIds: [],
    tier: 'T0',
    role: 'DPS',
    roleSource: 'meta',
    needsReview: false,
    ...over,
  }) as General

const tactic = (id: string, over: Partial<Tactic> = {}): Tactic =>
  ({
    id,
    nameVi: id,
    nameCn: id,
    season: 1,
    type: 'Chủ Động' as TacticType,
    traits: [],
    damageStat: null,
    triggerRate: 0.35,
    troopTypes: ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ'],
    quality: 'Cam',
    effectMin: '',
    effectMax: '',
    isSelfOnly: false,
    needsReview: false,
    ...over,
  }) as Tactic

const bond = (id: string, memberIds: string[], minMembers = 2): Bond =>
  ({ id, nameVi: id, memberIds, minMembers, effect: '' }) as Bond

const formation = (id: string, over: Partial<Formation> = {}): Formation =>
  ({
    id,
    nameVi: id,
    frontSlots: 1,
    backSlots: 2,
    frontTargetRate: [],
    backTargetRate: [],
    frontBuff: '',
    backBuff: '',
    unlock: '',
    ...over,
  }) as Formation

const cfg = (over: Partial<Config> = {}): Config =>
  ({
    tierPoints: { T0: 10, 'T0.3': 8.5, 'T0.5': 7, T1: 5, unranked: 4 },
    weights: {} as Config['weights'],
    rules: { ...defaultRules },
    tacticExclusiveAcrossTeams: true,
    ...over,
  }) as Config

function makeData(opts: {
  generals?: General[]
  tactics?: Tactic[]
  bonds?: Bond[]
  formations?: Formation[]
  config?: Config
}): GameData {
  const generals = opts.generals ?? []
  const tactics = opts.tactics ?? []
  const bonds = opts.bonds ?? []
  const formations = opts.formations ?? []
  // self tactics referenced by generals, auto-add if missing
  const tacticIds = new Set(tactics.map((t) => t.id))
  for (const g of generals) {
    if (!tacticIds.has(g.selfTacticId)) {
      tactics.push(tactic(g.selfTacticId, { type: 'Bị Động', isSelfOnly: true }))
      tacticIds.add(g.selfTacticId)
    }
  }
  return {
    generals,
    tactics,
    bonds,
    formations,
    lineups: [],
    metaTeams: [],
    metaTeamSets: [],
    config: opts.config ?? cfg(),
    byId: {
      generals: new Map(generals.map((g) => [g.id, g])),
      tactics: new Map(tactics.map((t) => [t.id, t])),
      bonds: new Map(bonds.map((b) => [b.id, b])),
    },
  } as GameData
}

type SlotSpec = {
  generalId: string
  row?: 'front' | 'back'
  tacticIds?: [string | undefined, string | undefined]
}

const mkTeam = (
  slots: [SlotSpec, SlotSpec, SlotSpec],
  over: Partial<Team> = {},
): Team => ({
  formationId: over.formationId ?? 'f1',
  troopType: over.troopType ?? 'Khiên',
  slots: slots.map((s, i) => ({
    generalId: s.generalId,
    row: s.row ?? (i === 0 ? 'front' : 'back'),
    tacticIds: s.tacticIds ?? [undefined, undefined],
  })) as Team['slots'],
})

const rulesOf = (fs: Finding[]) => fs.map((f) => f.rule)
const findingFor = (fs: Finding[], rule: string) => fs.find((f) => f.rule === rule)

// ---- R1: tướng trùng trong đội --------------------------------------------

describe('R1 tướng trùng', () => {
  const data = makeData({ generals: [gen('a'), gen('b')], formations: [formation('f1')] })
  it('dương: cùng tướng 2 lần → error', () => {
    const fs = checkTeam(mkTeam([{ generalId: 'a' }, { generalId: 'a' }, { generalId: 'b' }]), data, data.config)
    const f = findingFor(fs, 'R1')
    expect(f).toBeDefined()
    expect(f!.level).toBe('error')
    expect(f!.source).toBe('confirmed')
    expect(f!.message).toContain('a')
  })
  it('âm: 3 tướng khác nhau → không R1', () => {
    const data2 = makeData({ generals: [gen('a'), gen('b'), gen('c')], formations: [formation('f1')] })
    const fs = checkTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data2, data2.config)
    expect(rulesOf(fs)).not.toContain('R1')
  })
})

// ---- R2: chiến pháp sai binh chủng -----------------------------------------

describe('R2 chiến pháp sai binh chủng', () => {
  it('dương: chiến pháp troopTypes không có binh chủng đội → error', () => {
    const t = tactic('tCung', { troopTypes: ['Cung'] })
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [t],
      formations: [formation('f1')],
    })
    const team = mkTeam(
      [{ generalId: 'a', tacticIds: ['tCung', undefined] }, { generalId: 'b' }, { generalId: 'c' }],
      { troopType: 'Khiên' },
    )
    const f = findingFor(checkTeam(team, data, data.config), 'R2')
    expect(f).toBeDefined()
    expect(f!.level).toBe('error')
    expect(f!.message).toContain('tCung')
  })
  it('âm: chiến pháp hỗ trợ binh chủng đội → không R2', () => {
    const t = tactic('tAll', { troopTypes: ['Khiên', 'Cung'] })
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [t],
      formations: [formation('f1')],
    })
    const team = mkTeam(
      [{ generalId: 'a', tacticIds: ['tAll', undefined] }, { generalId: 'b' }, { generalId: 'c' }],
      { troopType: 'Khiên' },
    )
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R2')
  })
})

// ---- R3: tướng không dùng được binh chủng đội ------------------------------

describe('R3 tướng sai binh chủng', () => {
  const formations = [formation('f1')]
  it('dương: tướng không có binh chủng đội → warn', () => {
    const data = makeData({
      generals: [gen('a', { troopTypes: ['Cung'] }), gen('b'), gen('c')],
      formations,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { troopType: 'Khiên' })
    const f = findingFor(checkTeam(team, data, data.config), 'R3')
    expect(f).toBeDefined()
    expect(f!.level).toBe('warn')
    expect(f!.message).toContain('a')
  })
  it('âm: mọi tướng dùng được binh chủng → không R3', () => {
    const data = makeData({ generals: [gen('a'), gen('b'), gen('c')], formations })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { troopType: 'Khiên' })
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R3')
  })
})

// ---- R4: cùng chiến pháp trên 2 tướng --------------------------------------

describe('R4 chiến pháp trùng (giả định)', () => {
  const t = tactic('dup')
  it('dương: chiến pháp lắp trên 2 tướng → error, assumed', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [t],
      formations: [formation('f1')],
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['dup', undefined] },
      { generalId: 'b', tacticIds: ['dup', undefined] },
      { generalId: 'c' },
    ])
    const f = findingFor(checkTeam(team, data, data.config), 'R4')
    expect(f).toBeDefined()
    expect(f!.level).toBe('error')
    expect(f!.source).toBe('assumed')
    expect(f!.message).toContain('dup')
  })
  it('dương: cùng chiến pháp ở cả 2 ô của một tướng → error', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [t],
      formations: [formation('f1')],
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['dup', 'dup'] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    const f = findingFor(checkTeam(team, data, data.config), 'R4')
    expect(f).toBeDefined()
    expect(f!.level).toBe('error')
  })
  it('âm: mỗi chiến pháp một lần → không R4', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [t, tactic('other')],
      formations: [formation('f1')],
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['dup', undefined] },
      { generalId: 'b', tacticIds: ['other', undefined] },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R4')
  })
})

// ---- R5: >1 Chỉ Huy hoặc >1 Trận Pháp --------------------------------------

describe('R5 hai Chỉ Huy / hai Trận Pháp (giả định)', () => {
  it('dương: hai Chỉ Huy → warn, assumed', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [tactic('ch1', { type: 'Chỉ Huy' }), tactic('ch2', { type: 'Chỉ Huy' })],
      formations: [formation('f1')],
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['ch1', undefined] },
      { generalId: 'b', tacticIds: ['ch2', undefined] },
      { generalId: 'c' },
    ])
    const f = findingFor(checkTeam(team, data, data.config), 'R5')
    expect(f).toBeDefined()
    expect(f!.level).toBe('warn')
    expect(f!.source).toBe('assumed')
  })
  it('âm: một Chỉ Huy, một Trận Pháp → không R5', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [tactic('ch1', { type: 'Chỉ Huy' }), tactic('tp1', { type: 'Trận Pháp' })],
      formations: [formation('f1')],
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['ch1', undefined] },
      { generalId: 'b', tacticIds: ['tp1', undefined] },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R5')
  })
})

// ---- R6: lệch hệ -----------------------------------------------------------

describe('R6 lệch hệ sát thương', () => {
  const formations = [formation('f1')]
  it('dương: chiến pháp Trí Lực trên tướng Võ>Trí ≥ ngưỡng → warn', () => {
    const a = gen('a', {
      stats: {
        voLuc: { base: 130, growth: 1 },
        triLuc: { base: 100, growth: 1 },
        thongSoai: { base: 100, growth: 1 },
        tocDo: { base: 100, growth: 1 },
      },
    })
    const data = makeData({
      generals: [a, gen('b'), gen('c')],
      tactics: [tactic('triDmg', { damageStat: 'Trí Lực' })],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['triDmg', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    const f = findingFor(checkTeam(team, data, data.config), 'R6')
    expect(f).toBeDefined()
    expect(f!.level).toBe('warn')
    expect(f!.message).toContain('triDmg')
    expect(f!.message).toContain('a')
  })
  it('âm: chênh lệch dưới ngưỡng → không R6', () => {
    const a = gen('a', {
      stats: {
        voLuc: { base: 110, growth: 1 },
        triLuc: { base: 100, growth: 1 },
        thongSoai: { base: 100, growth: 1 },
        tocDo: { base: 100, growth: 1 },
      },
    })
    const data = makeData({
      generals: [a, gen('b'), gen('c')],
      tactics: [tactic('triDmg', { damageStat: 'Trí Lực' })],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['triDmg', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R6')
  })
  it('ngưỡng từ config.statGapThreshold', () => {
    const a = gen('a', {
      stats: {
        voLuc: { base: 115, growth: 1 },
        triLuc: { base: 100, growth: 1 },
        thongSoai: { base: 100, growth: 1 },
        tocDo: { base: 100, growth: 1 },
      },
    })
    const config = cfg({ statGapThreshold: 10 })
    const data = makeData({
      generals: [a, gen('b'), gen('c')],
      tactics: [tactic('triDmg', { damageStat: 'Trí Lực' })],
      formations,
      config,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['triDmg', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, config))).toContain('R6')
  })
  it('dương chiều ngược: chiến pháp Võ Lực trên tướng Trí>Võ ≥ ngưỡng → warn', () => {
    const a = gen('a', {
      stats: {
        voLuc: { base: 100, growth: 1 },
        triLuc: { base: 125, growth: 1 },
        thongSoai: { base: 100, growth: 1 },
        tocDo: { base: 100, growth: 1 },
      },
    })
    const data = makeData({
      generals: [a, gen('b'), gen('c')],
      tactics: [tactic('voDmg', { damageStat: 'Võ Lực' })],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['voDmg', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    const f = findingFor(checkTeam(team, data, data.config), 'R6')
    expect(f).toBeDefined()
    expect(f!.level).toBe('warn')
    expect(f!.message).toContain('voDmg')
  })
  it('biên: chênh lệch đúng bằng ngưỡng (20) → có R6 (dùng >=)', () => {
    const a = gen('a', {
      stats: {
        voLuc: { base: 120, growth: 1 },
        triLuc: { base: 100, growth: 1 },
        thongSoai: { base: 100, growth: 1 },
        tocDo: { base: 100, growth: 1 },
      },
    })
    const data = makeData({
      generals: [a, gen('b'), gen('c')],
      tactics: [tactic('triDmg', { damageStat: 'Trí Lực' })],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['triDmg', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, data.config))).toContain('R6')
  })
})

// ---- R7: duyên phận --------------------------------------------------------

describe('R7 duyên phận', () => {
  const formations = [formation('f1')]
  it('dương: 2 tướng chung duyên → hint "đã kích"', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      bonds: [bond('duyenX', ['a', 'b'])],
      formations,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    const f = findingFor(checkTeam(team, data, data.config), 'R7')
    expect(f).toBeDefined()
    expect(f!.level).toBe('hint')
    expect(f!.message).toContain('duyenX')
  })
  it('âm: không duyên nào kích → không R7', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      bonds: [bond('duyenX', ['a', 'd'])],
      formations,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R7')
  })
})

// ---- R8: thiếu Tank hàng trước (không trừ điểm) ----------------------------

describe('R8 thiếu Tank hàng trước', () => {
  it('dương: hàng trước không có Tank, không phải Hình Nhất → hint', () => {
    const data = makeData({
      generals: [gen('a', { role: 'DPS' }), gen('b'), gen('c')],
      formations: [formation('f1', { nameVi: 'Nhạn Hành Trận' })],
    })
    const team = mkTeam(
      [{ generalId: 'a', row: 'front' }, { generalId: 'b', row: 'back' }, { generalId: 'c', row: 'back' }],
      { formationId: 'f1' },
    )
    const f = findingFor(checkTeam(team, data, data.config), 'R8')
    expect(f).toBeDefined()
    expect(f!.level).toBe('hint')
  })
  it('âm: có Tank hàng trước → không R8', () => {
    const data = makeData({
      generals: [gen('a', { role: 'Tank' }), gen('b'), gen('c')],
      formations: [formation('f1', { nameVi: 'Nhạn Hành Trận' })],
    })
    const team = mkTeam(
      [{ generalId: 'a', row: 'front' }, { generalId: 'b', row: 'back' }, { generalId: 'c', row: 'back' }],
      { formationId: 'f1' },
    )
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R8')
  })
  it('âm: trận Hình Nhất dù không Tank → không R8', () => {
    const data = makeData({
      generals: [gen('a', { role: 'DPS' }), gen('b', { role: 'DPS' }), gen('c', { role: 'DPS' })],
      formations: [formation('hn', { nameVi: 'Hình Nhất Trận', frontSlots: 3, backSlots: 0 })],
    })
    const team = mkTeam(
      [{ generalId: 'a', row: 'front' }, { generalId: 'b', row: 'front' }, { generalId: 'c', row: 'front' }],
      { formationId: 'hn' },
    )
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R8')
  })
})

// ---- R9: không có hồi máu --------------------------------------------------

describe('R9 không có nguồn hồi máu', () => {
  const formations = [formation('f1')]
  it('dương: không Support, không Trị Liệu → warn', () => {
    const data = makeData({
      generals: [gen('a', { role: 'DPS' }), gen('b', { role: 'DPS' }), gen('c', { role: 'Tank' })],
      formations,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    const f = findingFor(checkTeam(team, data, data.config), 'R9')
    expect(f).toBeDefined()
    expect(f!.level).toBe('warn')
  })
  it('âm: có tướng Support → không R9', () => {
    const data = makeData({
      generals: [gen('a', { role: 'Support' }), gen('b'), gen('c')],
      formations,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R9')
  })
  it('âm: có chiến pháp Trị Liệu → không R9', () => {
    const data = makeData({
      generals: [gen('a', { role: 'DPS' }), gen('b', { role: 'DPS' }), gen('c', { role: 'DPS' })],
      tactics: [tactic('heal', { traits: ['Trị Liệu'] })],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['heal', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R9')
  })
})

// ---- R10: trận hình cần mở khoá --------------------------------------------

describe('R10 trận hình cần mở khoá', () => {
  it('dương: unlock nhắc Điện Quân Vương 7/9 → hint', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      formations: [formation('f1', { unlock: 'Điện Quân Vương 7/9' })],
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { formationId: 'f1' })
    const f = findingFor(checkTeam(team, data, data.config), 'R10')
    expect(f).toBeDefined()
    expect(f!.level).toBe('hint')
  })
  it('âm: trận hình không cần mở khoá (rỗng) → không R10', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      formations: [formation('f1', { unlock: '' })],
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { formationId: 'f1' })
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R10')
  })
  it('âm: unlock = "mặc định" → không R10', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      formations: [formation('f1', { unlock: 'mặc định' })],
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { formationId: 'f1' })
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R10')
  })
})

// ---- R11: ngoài mùa đang chọn ----------------------------------------------

describe('R11 ngoài mùa', () => {
  const formations = [formation('f1')]
  it('dương: tướng S2 khi chọn S1 → warn', () => {
    const data = makeData({
      generals: [gen('a', { season: 2 }), gen('b'), gen('c')],
      formations,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    const f = findingFor(checkTeam(team, data, data.config, { season: 1 }), 'R11')
    expect(f).toBeDefined()
    expect(f!.level).toBe('warn')
    expect(f!.message).toContain('a')
  })
  it('dương: chiến pháp S2 khi chọn S1 → warn', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c')],
      tactics: [tactic('t2', { season: 2 })],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['t2', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    const f = findingFor(checkTeam(team, data, data.config, { season: 1 }), 'R11')
    expect(f).toBeDefined()
    expect(f!.message).toContain('t2')
  })
  it('âm: mọi thứ thuộc mùa đang chọn → không R11', () => {
    const data = makeData({ generals: [gen('a'), gen('b'), gen('c')], formations })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    expect(rulesOf(checkTeam(team, data, data.config, { season: 1 }))).not.toContain('R11')
  })
  it('âm: không truyền season → không R11', () => {
    const data = makeData({ generals: [gen('a', { season: 2 }), gen('b'), gen('c')], formations })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R11')
  })
  it('âm: chế độ S2 GỒM nội dung S1 — tướng S1 và chiến pháp S1 → không R11', () => {
    const data = makeData({
      generals: [
        gen('a', { season: 1, selfTacticId: 's1' }),
        gen('b', { season: 1, selfTacticId: 's2' }),
        gen('c', { season: 2, selfTacticId: 's3' }),
      ],
      tactics: [
        tactic('s1', { season: 1, type: 'Bị Động', isSelfOnly: true }),
        tactic('s2', { season: 1, type: 'Bị Động', isSelfOnly: true }),
        tactic('s3', { season: 2, type: 'Bị Động', isSelfOnly: true }),
        tactic('addS1', { season: 1 }),
      ],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['addS1', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, data.config, { season: 2 }))).not.toContain('R11')
  })
  it('dương: item S2 ở chế độ S1 vẫn có R11', () => {
    const data = makeData({
      generals: [gen('a', { season: 2 }), gen('b', { season: 1 }), gen('c', { season: 1 })],
      formations,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }])
    expect(rulesOf(checkTeam(team, data, data.config, { season: 1 }))).toContain('R11')
  })
})

// ---- R12: phần lớn Chủ Động / Đột Kích -------------------------------------

describe('R12 độ ổn định thấp', () => {
  const formations = [formation('f1')]
  it('dương: phần lớn chiến pháp Chủ Động/Đột Kích → hint', () => {
    const data = makeData({
      generals: [
        gen('a', { selfTacticId: 's1' }),
        gen('b', { selfTacticId: 's2' }),
        gen('c', { selfTacticId: 's3' }),
      ],
      tactics: [
        tactic('s1', { type: 'Chủ Động', isSelfOnly: true }),
        tactic('s2', { type: 'Đột Kích', isSelfOnly: true }),
        tactic('s3', { type: 'Chủ Động', isSelfOnly: true }),
        tactic('act1', { type: 'Chủ Động' }),
        tactic('act2', { type: 'Đột Kích' }),
      ],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['act1', undefined] },
      { generalId: 'b', tacticIds: ['act2', undefined] },
      { generalId: 'c' },
    ])
    const f = findingFor(checkTeam(team, data, data.config), 'R12')
    expect(f).toBeDefined()
    expect(f!.level).toBe('hint')
  })
  it('âm: phần lớn Chỉ Huy/Bị Động → không R12', () => {
    const data = makeData({
      generals: [
        gen('a', { selfTacticId: 's1' }),
        gen('b', { selfTacticId: 's2' }),
        gen('c', { selfTacticId: 's3' }),
      ],
      tactics: [
        tactic('s1', { type: 'Bị Động', isSelfOnly: true }),
        tactic('s2', { type: 'Bị Động', isSelfOnly: true }),
        tactic('s3', { type: 'Bị Động', isSelfOnly: true }),
        tactic('ch', { type: 'Chỉ Huy' }),
      ],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['ch', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    expect(rulesOf(checkTeam(team, data, data.config))).not.toContain('R12')
  })
})

// ---- khung chung: đọc mức từ config ---------------------------------------

describe('checkTeam đọc mức từ config', () => {
  it('R1 mức đổi theo config', () => {
    const config = cfg({ rules: { ...defaultRules, R1: 'warn' } })
    const data = makeData({ generals: [gen('a'), gen('b')], formations: [formation('f1')], config })
    const fs = checkTeam(mkTeam([{ generalId: 'a' }, { generalId: 'a' }, { generalId: 'b' }]), data, config)
    expect(findingFor(fs, 'R1')!.level).toBe('warn')
  })
})
