import { describe, expect, it } from 'vitest'
import { loadGameData } from './data'

const stat = { base: 1, growth: 0.1 }
const general = (over: Record<string, unknown> = {}) => ({
  id: 'g1', nameVi: 'A', nameCn: 'A', season: 1, faction: 'Thục', troopTypes: ['Kỵ'],
  quality: 'Cam', stats: { voLuc: stat, triLuc: stat, thongSoai: stat, tocDo: stat },
  selfTacticId: 't1', bondIds: ['b1'], tier: 'T0', role: 'DPS', roleSource: 'meta',
  needsReview: false, ...over,
})
const tactic = { id: 't1', nameVi: 'T', nameCn: 'T', season: 1, type: 'Chủ Động', traits: [],
  damageStat: null, triggerRate: 1, troopTypes: [], quality: 'Cam', effectMin: '', effectMax: '',
  isSelfOnly: true, needsReview: false }
const bond = (over: Record<string, unknown> = {}) => ({ id: 'b1', nameVi: 'B', memberIds: ['g1'],
  minMembers: 2, effect: '', ...over })
const raw = (o: Record<string, unknown> = {}) => ({
  generals: [general()], tactics: [tactic], bonds: [bond()], formations: [],
  lineups: [{ name: 'L', tier: 'T0', generalIds: ['g1'], alternates: [], note: '' }],
  config: {}, ...o,
})

describe('loadGameData', () => {
  it('builds id maps for valid data', () => {
    const d = loadGameData(raw())
    expect(d.byId.generals.get('g1')?.nameVi).toBe('A')
    expect(d.byId.tactics.get('t1')?.id).toBe('t1')
    expect(d.byId.bonds.get('b1')?.id).toBe('b1')
  })
  it('throws naming a missing selfTacticId', () => {
    expect(() => loadGameData(raw({ generals: [general({ selfTacticId: 'zzz' })] }))).toThrow(/zzz/)
  })
  it('throws naming a missing bondId', () => {
    expect(() => loadGameData(raw({ generals: [general({ bondIds: ['bad_bond'] })] }))).toThrow(/bad_bond/)
  })
  it('throws naming a missing bond memberId', () => {
    expect(() => loadGameData(raw({ bonds: [bond({ memberIds: ['ghost'] })] }))).toThrow(/ghost/)
  })
  it('throws naming a missing lineup generalId', () => {
    const lineups = [{ name: 'L', tier: 'T0', generalIds: ['nobody'], alternates: [], note: '' }]
    expect(() => loadGameData(raw({ lineups }))).toThrow(/nobody/)
  })
  it('throws naming a missing alternates id', () => {
    const lineups = [{ name: 'L', tier: 'T0', generalIds: ['g1'], alternates: [['alt_bad']], note: '' }]
    expect(() => loadGameData(raw({ lineups }))).toThrow(/alt_bad/)
  })
  it('throws naming a missing loadout formationId', () => {
    const lineups = [{ name: 'L', tier: 'T0', generalIds: ['g1'], alternates: [], note: '',
      loadout: { formationId: 'form_bad' } }]
    expect(() => loadGameData(raw({ lineups }))).toThrow(/form_bad/)
  })
  it('throws naming a missing loadout tacticId', () => {
    const lineups = [{ name: 'L', tier: 'T0', generalIds: ['g1'], alternates: [], note: '',
      loadout: { tacticIds: ['tac_bad'] } }]
    expect(() => loadGameData(raw({ lineups }))).toThrow(/tac_bad/)
  })
})
