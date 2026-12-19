import { describe, it, expect } from 'vitest'
import { scoreTeam } from './score'
import type { Team } from './team'
import type {
  Bond,
  Config,
  Formation,
  GameData,
  General,
  Lineup,
  RuleLevel,
  Tactic,
  TacticType,
} from './types'

// ---- builders (giống rules.test.ts) ---------------------------------------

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

const defaultWeights: Config['weights'] = {
  power: 40,
  role: 25,
  synergy: 20,
  stability: 10,
  lineupMatch: 5,
  penaltyError: 10,
  penaltyWarn: 3,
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
    weights: { ...defaultWeights },
    rules: { ...defaultRules },
    tacticExclusiveAcrossTeams: true,
    statGapThreshold: 20,
    gradeThresholds: { chuanSgk: 85, on: 70, tam: 50 },
    ...over,
  }) as Config

function makeData(opts: {
  generals?: General[]
  tactics?: Tactic[]
  bonds?: Bond[]
  formations?: Formation[]
  lineups?: Lineup[]
  config?: Config
}): GameData {
  const generals = opts.generals ?? []
  const tactics = opts.tactics ?? []
  const bonds = opts.bonds ?? []
  const formations = opts.formations ?? []
  const lineups = opts.lineups ?? []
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
    lineups,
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

const mkTeam = (slots: [SlotSpec, SlotSpec, SlotSpec], over: Partial<Team> = {}): Team => ({
  formationId: over.formationId ?? 'f1',
  troopType: over.troopType ?? 'Khiên',
  slots: slots.map((s, i) => ({
    generalId: s.generalId,
    row: s.row ?? (i === 0 ? 'front' : 'back'),
    tacticIds: s.tacticIds ?? [undefined, undefined],
  })) as Team['slots'],
})

// ---- fixture: Hội Vườn Đào (Lưu Bị / Quan Vũ / Trương Phi) -----------------
// Cả 3 đều T0, phe Thục, binh chủng Khiên. Lưu Bị mang chiến pháp tự mang có
// đặc tính Trị Liệu → có nguồn hồi máu (khớp hand-calc §11: vai trò 15/25).

function peachGardenData(): GameData {
  const luuBi = gen('luu-bi', {
    nameVi: 'Lưu Bị',
    faction: 'Thục',
    role: 'DPS',
    troopTypes: ['Khiên', 'Kỵ'],
    selfTacticId: 'self-luu-bi',
    bondIds: ['vuon-dao'],
  })
  const quanVu = gen('quan-vu', {
    nameVi: 'Quan Vũ',
    faction: 'Thục',
    role: 'DPS',
    troopTypes: ['Khiên', 'Kỵ'],
    selfTacticId: 'self-quan-vu',
    bondIds: ['vuon-dao'],
  })
  const truongPhi = gen('truong-phi', {
    nameVi: 'Trương Phi',
    faction: 'Thục',
    role: 'DPS',
    troopTypes: ['Khiên', 'Thương/Giáo'],
    selfTacticId: 'self-truong-phi',
    bondIds: ['vuon-dao'],
  })
  const tactics: Tactic[] = [
    // Lưu Bị tự mang chiến pháp hồi máu (Chỉ Huy, tỉ lệ 1.0).
    tactic('self-luu-bi', { type: 'Chỉ Huy', traits: ['Trị Liệu'], isSelfOnly: true }),
    tactic('self-quan-vu', { type: 'Bị Động', isSelfOnly: true }),
    tactic('self-truong-phi', { type: 'Bị Động', isSelfOnly: true }),
  ]
  const lineups: Lineup[] = [
    {
      name: 'Hội Vườn Đào',
      tier: 'T0',
      generalIds: ['luu-bi', 'quan-vu', 'truong-phi'],
      alternates: [[], [], []],
      note: '',
    },
  ]
  return makeData({
    generals: [luuBi, quanVu, truongPhi],
    tactics,
    bonds: [bond('vuon-dao', ['luu-bi', 'quan-vu', 'truong-phi'])],
    formations: [formation('f1', { nameVi: 'Nhạn Hành Trận' })],
    lineups,
  })
}

const peachTeam = (): Team =>
  mkTeam(
    [
      { generalId: 'luu-bi', row: 'front' },
      { generalId: 'quan-vu', row: 'back' },
      { generalId: 'truong-phi', row: 'back' },
    ],
    { formationId: 'f1', troopType: 'Khiên' },
  )

// ---- Test vàng: Hội Vườn Đào, ignoreTactics ≈ 89 --------------------------

describe('Hội Vườn Đào (ignoreTactics)', () => {
  it('total ≈ 89 (±1) và nhãn "Chuẩn SGK"', () => {
    const data = peachGardenData()
    const r = scoreTeam(peachTeam(), data, data.config, { ignoreTactics: true })
    // power 40, role 15, synergy 20, lineup 5 → 80/90 → ×100/90 ≈ 88.9
    expect(r.total).toBeGreaterThanOrEqual(88)
    expect(r.total).toBeLessThanOrEqual(90)
    expect(r.grade).toBe('Chuẩn SGK')
  })

  it('từng phần đúng theo hand-calc §11', () => {
    const data = peachGardenData()
    const r = scoreTeam(peachTeam(), data, data.config, { ignoreTactics: true })
    expect(r.parts.power).toBe(40) // avg tier 10 ÷10 ×40
    expect(r.parts.role).toBe(15) // DPS 10 + hồi máu 5, thiếu Tank
    expect(r.parts.synergy).toBe(20) // Thục 3/3 (8) + Khiên 3/3 (6) + duyên (6)
    expect(r.parts.stability).toBe(0) // bỏ khi ignoreTactics
    expect(r.parts.lineupMatch).toBe(5) // trùng 3 tướng đội mẫu
  })

  it('R8 (hint thiếu Tank) KHÔNG nằm trong penalties', () => {
    const data = peachGardenData()
    const r = scoreTeam(peachTeam(), data, data.config, { ignoreTactics: true })
    expect(r.penalties.some((f) => f.rule === 'R8')).toBe(false)
    expect(r.penalties.every((f) => f.level !== 'hint')).toBe(true)
  })
})

// ---- CRITICAL: hint không bao giờ trừ điểm --------------------------------

describe('Gợi ý (hint) không trừ điểm — R8', () => {
  it('đội có R8 hint có TỔNG BẰNG đội không có R8', () => {
    // Đội A: hàng trước DPS → kích R8 (thiếu Tank hàng trước).
    const mkData = (frontRole: General['role']) =>
      makeData({
        generals: [
          gen('a', { role: frontRole, faction: 'Thục' }),
          gen('b', { role: 'DPS', faction: 'Thục' }),
          gen('c', { role: 'Support', faction: 'Thục' }),
        ],
        formations: [formation('f1', { nameVi: 'Nhạn Hành Trận' })],
      })
    const team = mkTeam(
      [
        { generalId: 'a', row: 'front' },
        { generalId: 'b', row: 'back' },
        { generalId: 'c', row: 'back' },
      ],
      { formationId: 'f1', troopType: 'Khiên' },
    )
    const withHint = mkData('DPS') // front DPS → R8 hint
    const withTank = mkData('Tank') // front Tank → không R8

    const rHint = scoreTeam(team, withHint, withHint.config, { ignoreTactics: true })
    const rTank = scoreTeam(team, withTank, withTank.config, { ignoreTactics: true })

    // R8 là hint → tổng KHÔNG bị trừ. (Role khác nhau vì có/không Tank, nên so
    // riêng: xác nhận R8 xuất hiện ở findings nhưng không có trong penalties và
    // không làm giảm phần nào ngoài role.)
    expect(rHint.penalties.some((f) => f.rule === 'R8')).toBe(false)

    // So sánh trực tiếp: cùng một đội, cùng vai trò, chỉ khác việc R8 có mặt.
    // Dùng formation Hình Nhất để tắt R8 mà giữ nguyên mọi thứ khác.
    const dataDps = makeData({
      generals: [
        gen('a', { role: 'DPS', faction: 'Thục' }),
        gen('b', { role: 'DPS', faction: 'Thục' }),
        gen('c', { role: 'Support', faction: 'Thục' }),
      ],
      formations: [
        formation('f1', { nameVi: 'Nhạn Hành Trận' }),
        formation('hn', { nameVi: 'Hình Nhất Trận', frontSlots: 3, backSlots: 0 }),
      ],
    })
    const teamR8 = mkTeam(
      [
        { generalId: 'a', row: 'front' },
        { generalId: 'b', row: 'back' },
        { generalId: 'c', row: 'back' },
      ],
      { formationId: 'f1', troopType: 'Khiên' },
    )
    const teamNoR8 = mkTeam(
      [
        { generalId: 'a', row: 'front' },
        { generalId: 'b', row: 'front' },
        { generalId: 'c', row: 'front' },
      ],
      { formationId: 'hn', troopType: 'Khiên' },
    )
    const sR8 = scoreTeam(teamR8, dataDps, dataDps.config, { ignoreTactics: true })
    const sNoR8 = scoreTeam(teamNoR8, dataDps, dataDps.config, { ignoreTactics: true })
    // Team teamR8 có R8 hint; teamNoR8 không (Hình Nhất). Mọi phần điểm khác
    // giống nhau → tổng PHẢI bằng nhau.
    expect(sR8.total).toBe(sNoR8.total)
  })
})

// ---- Đội sai binh chủng: có penalty error, total thấp hơn -----------------

describe('Đội sai binh chủng', () => {
  it('chiến pháp sai binh chủng → penalty error, total < đội sạch', () => {
    // Chiến pháp chỉ hợp Cung, nhưng đội chọn Khiên → R2 error.
    const badTactic = tactic('cung-only', { troopTypes: ['Cung'], damageStat: 'Võ Lực' })
    const goodTactic = tactic('khien-ok', {
      troopTypes: ['Khiên', 'Cung'],
      damageStat: 'Võ Lực',
    })
    const generals = [
      gen('a', { faction: 'Thục', troopTypes: ['Khiên'] }),
      gen('b', { faction: 'Thục', troopTypes: ['Khiên'] }),
      gen('c', { faction: 'Thục', troopTypes: ['Khiên'] }),
    ]
    const dataBad = makeData({
      generals: generals.map((g) => ({ ...g })),
      tactics: [tactic('cung-only', { troopTypes: ['Cung'], damageStat: 'Võ Lực' })],
      formations: [formation('f1', { nameVi: 'Nhạn Hành Trận' })],
    })
    const dataGood = makeData({
      generals: generals.map((g) => ({ ...g })),
      tactics: [tactic('khien-ok', { troopTypes: ['Khiên', 'Cung'], damageStat: 'Võ Lực' })],
      formations: [formation('f1', { nameVi: 'Nhạn Hành Trận' })],
    })
    const teamBad = mkTeam(
      [
        { generalId: 'a', row: 'front', tacticIds: ['cung-only', undefined] },
        { generalId: 'b', row: 'back' },
        { generalId: 'c', row: 'back' },
      ],
      { troopType: 'Khiên' },
    )
    const teamGood = mkTeam(
      [
        { generalId: 'a', row: 'front', tacticIds: ['khien-ok', undefined] },
        { generalId: 'b', row: 'back' },
        { generalId: 'c', row: 'back' },
      ],
      { troopType: 'Khiên' },
    )
    void badTactic
    void goodTactic

    const rBad = scoreTeam(teamBad, dataBad, dataBad.config)
    const rGood = scoreTeam(teamGood, dataGood, dataGood.config)

    expect(rBad.penalties.some((f) => f.rule === 'R2' && f.level === 'error')).toBe(true)
    expect(rBad.total).toBeLessThan(rGood.total)
  })
})

// ---- Từng phần điểm trên fixture nhỏ --------------------------------------

describe('Phần Sức mạnh tướng', () => {
  it('trung bình tier ÷10 × weights.power', () => {
    const data = makeData({
      generals: [gen('a', { tier: 'T0' }), gen('b', { tier: 'T0.5' }), gen('c', { tier: 'T1' })],
      formations: [formation('f1')],
    })
    // avg = (10+7+5)/3 = 7.333..; /10 ×40 = 29.33 → 29.3
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.power).toBeCloseTo(29.3, 1)
  })
  it('tướng chưa xếp dùng tierPoints.unranked', () => {
    const data = makeData({
      generals: [gen('a', { tier: null }), gen('b', { tier: null }), gen('c', { tier: null })],
      formations: [formation('f1')],
    })
    // avg = 4; /10 ×40 = 16
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.power).toBe(16)
  })
})

describe('Phần Độ phủ vai trò', () => {
  const formations = [formation('f1')]
  it('đủ Tank + DPS + hồi máu → 25', () => {
    const data = makeData({
      generals: [gen('a', { role: 'Tank' }), gen('b', { role: 'DPS' }), gen('c', { role: 'Support' })],
      formations,
    })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.role).toBe(25)
  })
  it('DPS suy từ ≥2 chiến pháp gây sát thương', () => {
    const data = makeData({
      generals: [gen('a', { role: 'Tank' }), gen('b', { role: 'Tank' }), gen('c', { role: 'Support' })],
      tactics: [tactic('d1', { damageStat: 'Võ Lực' }), tactic('d2', { damageStat: 'Trí Lực' })],
      formations,
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['d1', undefined] },
      { generalId: 'b', tacticIds: ['d2', undefined] },
      { generalId: 'c' },
    ])
    const r = scoreTeam(team, data, data.config)
    // Tank(10)+DPS từ 2 chiến pháp(10)+Support hồi máu(5) = 25
    expect(r.parts.role).toBe(25)
  })
  it('chỉ DPS → 10/25', () => {
    const data = makeData({
      generals: [gen('a', { role: 'DPS' }), gen('b', { role: 'DPS' }), gen('c', { role: 'DPS' })],
      formations,
    })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.role).toBe(10)
  })
})

describe('Phần Gắn kết', () => {
  const formations = [formation('f1')]
  it('cùng phe 3/3 + binh chủng 3/3 + duyên = 20', () => {
    const data = makeData({
      generals: [
        gen('a', { faction: 'Thục' }),
        gen('b', { faction: 'Thục' }),
        gen('c', { faction: 'Thục' }),
      ],
      bonds: [bond('bx', ['a', 'b'])],
      formations,
    })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { troopType: 'Khiên' }), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.synergy).toBe(20)
  })
  it('2/3 cùng phe (3) + binh chủng 2/3 (2), không duyên = 5', () => {
    const data = makeData({
      generals: [
        gen('a', { faction: 'Thục', troopTypes: ['Khiên'] }),
        gen('b', { faction: 'Thục', troopTypes: ['Khiên'] }),
        gen('c', { faction: 'Ngụy', troopTypes: ['Cung'] }),
      ],
      formations,
    })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { troopType: 'Khiên' }), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.synergy).toBe(5)
  })
  it('chưa chọn binh chủng → dùng binh chủng chung lợi nhất', () => {
    const data = makeData({
      generals: [
        gen('a', { faction: 'Thục', troopTypes: ['Kỵ', 'Khiên'] }),
        gen('b', { faction: 'Thục', troopTypes: ['Kỵ'] }),
        gen('c', { faction: 'Thục', troopTypes: ['Kỵ'] }),
      ],
      formations,
    })
    // troopType rỗng → chọn Kỵ (cả 3 dùng được) → binh chủng 3/3 (6)
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }], { troopType: '' as unknown as Team['troopType'] })
    const r = scoreTeam(team, data, data.config, { ignoreTactics: true })
    expect(r.parts.synergy).toBe(14) // phe 8 + binh chủng 6 (không duyên)
  })
})

describe('Phần Độ ổn định', () => {
  it('trung bình tỉ lệ phát động × weights.stability; Chỉ Huy/Bị Động = 1.0', () => {
    const data = makeData({
      generals: [
        gen('a', { selfTacticId: 's1' }),
        gen('b', { selfTacticId: 's2' }),
        gen('c', { selfTacticId: 's3' }),
      ],
      tactics: [
        tactic('s1', { type: 'Bị Động', isSelfOnly: true }), // 1.0
        tactic('s2', { type: 'Bị Động', isSelfOnly: true }), // 1.0
        tactic('s3', { type: 'Bị Động', isSelfOnly: true }), // 1.0
        tactic('t1', { type: 'Chủ Động', triggerRate: 0.4 }),
      ],
      formations: [formation('f1')],
    })
    const team = mkTeam([
      { generalId: 'a', tacticIds: ['t1', undefined] },
      { generalId: 'b' },
      { generalId: 'c' },
    ])
    // 9 ô: 3 tự mang (1.0 mỗi) + t1 (0.4) + 5 ô trống (0)
    // tổng = 3 + 0.4 = 3.4; /9 = 0.3778; ×10 = 3.78 → 3.8
    const r = scoreTeam(team, data, data.config)
    expect(r.parts.stability).toBeCloseTo(3.8, 1)
  })
  it('ignoreTactics → stability = 0', () => {
    const data = makeData({ generals: [gen('a'), gen('b'), gen('c')], formations: [formation('f1')] })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.stability).toBe(0)
  })
})

describe('Phần Khớp đội hình mẫu', () => {
  const lineups: Lineup[] = [
    { name: 'L1', tier: 'T0', generalIds: ['a', 'b', 'c'], alternates: [[], [], ['c2']], note: '' },
  ]
  it('trùng ≥3 tướng → full (5)', () => {
    const data = makeData({ generals: [gen('a'), gen('b'), gen('c')], formations: [formation('f1')], lineups })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.lineupMatch).toBe(5)
  })
  it('tính cả tướng thay thế', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('c2')],
      formations: [formation('f1')],
      lineups,
    })
    // c2 là alternate của ô thứ 3 → vẫn khớp 3/3
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c2' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.lineupMatch).toBe(5)
  })
  it('trùng 2 tướng → partial (3)', () => {
    const data = makeData({
      generals: [gen('a'), gen('b'), gen('x')],
      formations: [formation('f1')],
      lineups,
    })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'x' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.lineupMatch).toBe(3)
  })
  it('trùng <2 → 0', () => {
    const data = makeData({
      generals: [gen('a'), gen('x'), gen('y')],
      formations: [formation('f1')],
      lineups,
    })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'x' }, { generalId: 'y' }]), data, data.config, {
      ignoreTactics: true,
    })
    expect(r.parts.lineupMatch).toBe(0)
  })
})

// ---- Phạt + xếp loại -------------------------------------------------------

describe('Phạt theo luật', () => {
  it('mỗi Lỗi −penaltyError, mỗi Cảnh báo −penaltyWarn; không xuống dưới 0', () => {
    const data = makeData({
      generals: [gen('a'), gen('a'), gen('a')], // R1 error (trùng tướng)
      formations: [formation('f1')],
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'a' }, { generalId: 'a' }], { troopType: 'Khiên' })
    const r = scoreTeam(team, data, data.config, { ignoreTactics: true })
    expect(r.penalties.some((f) => f.rule === 'R1' && f.level === 'error')).toBe(true)
    expect(r.total).toBeGreaterThanOrEqual(0)
  })

  it('total không bao giờ âm', () => {
    const config = cfg({ weights: { ...defaultWeights, penaltyError: 1000 } })
    const data = makeData({
      generals: [gen('a'), gen('a'), gen('a')],
      formations: [formation('f1')],
      config,
    })
    const team = mkTeam([{ generalId: 'a' }, { generalId: 'a' }, { generalId: 'a' }])
    const r = scoreTeam(team, data, config)
    expect(r.total).toBe(0)
  })
})

describe('Xếp loại từ gradeThresholds', () => {
  const data = makeData({ generals: [gen('a'), gen('b'), gen('c')], formations: [formation('f1')] })
  it('≥chuanSgk → Chuẩn SGK', () => {
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, cfg({ gradeThresholds: { chuanSgk: 0, on: 0, tam: 0 } }))
    expect(r.grade).toBe('Chuẩn SGK')
  })
  it('<tam → Cần sửa', () => {
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, cfg({ gradeThresholds: { chuanSgk: 200, on: 150, tam: 120 } }))
    expect(r.grade).toBe('Cần sửa')
  })
})

// ---- weights từ config (không viết cứng số) -------------------------------

describe('weights đọc từ config', () => {
  it('đổi weights.power đổi phần power', () => {
    const config = cfg({ weights: { ...defaultWeights, power: 80 } })
    const data = makeData({ generals: [gen('a'), gen('b'), gen('c')], formations: [formation('f1')], config })
    const r = scoreTeam(mkTeam([{ generalId: 'a' }, { generalId: 'b' }, { generalId: 'c' }]), data, config, {
      ignoreTactics: true,
    })
    expect(r.parts.power).toBe(80) // avg tier 10 ÷10 ×80
  })
})
