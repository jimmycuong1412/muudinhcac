import { describe, it, expect } from 'vitest'
import { validateData, extractNumbers } from './validate-data.mjs'

const stat = { base: 80, growth: 1 }
const mk = () => ({
  generals: [
    {
      id: 'g1', nameVi: 'A', nameCn: 'A', season: 1, faction: 'Thục', troopTypes: ['Kỵ'], quality: 'Cam',
      stats: { voLuc: stat, triLuc: stat, thongSoai: stat, tocDo: stat },
      selfTacticId: 't1', bondIds: ['b1'], tier: 'T0', role: 'DPS', roleSource: 'meta', needsReview: false,
    },
    {
      id: 'g2', nameVi: 'B', nameCn: 'B', season: 1, faction: 'Thục', troopTypes: ['Kỵ'], quality: 'Cam',
      stats: { voLuc: stat, triLuc: stat, thongSoai: stat, tocDo: stat },
      selfTacticId: 't1', bondIds: ['b1'], tier: 'T0', role: 'Tank', roleSource: 'meta', needsReview: false,
    },
  ],
  tactics: [
    {
      id: 't1', nameVi: 'T', nameCn: 'T', season: 1, type: 'Chủ Động', traits: [], damageStat: null,
      triggerRate: 45, troopTypes: ['Kỵ'], quality: 'Cam',
      effectMin: 'Gây 45% sát thương', effectMax: 'Gây 50% sát thương',
      effectMinCn: '造成45%伤害', effectMaxCn: '造成50%伤害',
      isSelfOnly: true, needsReview: false,
    },
  ],
  bonds: [{ id: 'b1', nameVi: 'N', memberIds: ['g1', 'g2'], minMembers: 2, effect: 'Tăng 8%', effectCn: '提升8%' }],
  formations: [
    { id: 'f1', nameVi: 'F', frontSlots: 1, backSlots: 2, frontTargetRate: [1], backTargetRate: [1, 1], frontBuff: '', backBuff: '', unlock: '' },
  ],
  lineups: [
    { name: 'L', tier: 'T0', generalIds: ['g1', 'g2'], alternates: [], loadout: { formationId: 'f1', tacticIds: ['t1'] } },
  ],
  config: {},
})

const kinds = (errs) => errs.map((e) => e.kind)

describe('validateData', () => {
  it('(c) dữ liệu sạch → không có lỗi', () => {
    expect(validateData(mk())).toEqual([])
  })

  it('(a) bond trỏ tới id tướng sai → báo broken-ref', () => {
    const d = mk()
    d.bonds[0].memberIds = ['g1', 'khong-co']
    const errs = validateData(d)
    expect(errs).toContainEqual(expect.objectContaining({ kind: 'broken-ref', id: 'b1' }))
  })

  it('tướng trỏ bondId / selfTacticId sai, lineup / formation sai → broken-ref', () => {
    const d = mk()
    d.generals[0].bondIds = ['bx']
    d.generals[1].selfTacticId = 'tx'
    d.lineups[0].generalIds = ['g1', 'gx']
    d.lineups[0].loadout.formationId = 'fx'
    const errs = validateData(d).filter((e) => e.kind === 'broken-ref')
    expect(errs.length).toBe(4)
  })

  it('trùng id trong collection → duplicate-id', () => {
    const d = mk()
    d.generals.push({ ...d.generals[0] })
    expect(kinds(validateData(d))).toContain('duplicate-id')
  })

  it('thiếu trường bắt buộc → missing-field', () => {
    const d = mk()
    delete d.generals[0].role
    delete d.generals[0].tier
    delete d.tactics[0].type
    delete d.tactics[0].triggerRate
    const errs = validateData(d).filter((e) => e.kind === 'missing-field')
    const details = errs.map((e) => e.detail).join('|')
    for (const f of ['role', 'tier', 'type', 'triggerRate']) expect(details).toContain(f)
  })

  it('tier = null được phép (tướng chưa xếp hạng)', () => {
    const d = mk()
    d.generals[0].tier = null
    expect(validateData(d)).toEqual([])
  })

  it('trường null: lỗi nếu bản ghi không needsReview, được tha nếu là bản giữ chỗ needsReview', () => {
    const d = mk()
    d.generals[0].faction = null
    expect(kinds(validateData(d))).toContain('missing-field')
    d.generals[0].needsReview = true
    expect(validateData(d)).toEqual([])
  })

  it('(b) bản dịch đổi "45%" thành "40%" → number-mismatch', () => {
    const d = mk()
    d.tactics[0].effectMin = 'Gây 40% sát thương' // gốc: 造成45%伤害
    const errs = validateData(d)
    const e = errs.find((x) => x.kind === 'number-mismatch')
    expect(e).toBeDefined()
    expect(e.id).toBe('t1')
    expect(e.detail).toContain('45%')
    expect(e.detail).toContain('40%')
  })

  it('bản dịch bond đổi số → number-mismatch', () => {
    const d = mk()
    d.bonds[0].effect = 'Tăng 9%'
    expect(errsOf(d, 'number-mismatch')).toHaveLength(1)
  })

  it('bản dịch thiếu một số → number-mismatch', () => {
    const d = mk()
    d.tactics[0].effectMinCn = '造成45%伤害，持续2回合'
    d.tactics[0].effectMin = 'Gây 45% sát thương'
    expect(errsOf(d, 'number-mismatch')).toHaveLength(1)
  })

  it('needsReview chỉ là cờ, không phải lỗi', () => {
    const d = mk()
    d.tactics[0].needsReview = true
    expect(validateData(d)).toEqual([])
  })
})

describe('extractNumbers', () => {
  it('lấy dãy số theo thứ tự: nguyên, thập phân, phần trăm (kể cả ％ toàn góc)', () => {
    expect(extractNumbers('12%-13.3%，有50%概率，5次')).toEqual(['12%', '13.3%', '50%', '5'])
    expect(extractNumbers('Tăng 3％, 2 hồi hợp')).toEqual(['3%', '2'])
    expect(extractNumbers('không có số')).toEqual([])
  })
})

function errsOf(d, kind) {
  return validateData(d).filter((e) => e.kind === kind)
}
