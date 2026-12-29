import { describe, expect, it } from 'vitest'
import { loadGameData } from './data'
import { gameData } from '../ui/data'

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
  metaTeams: [], metaTeamSets: [],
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

  it('does not throw for stub generals (needsReview / empty selfTacticId)', () => {
    const stub = general({ id: 'stub1', selfTacticId: '', bondIds: [], needsReview: true })
    expect(() => loadGameData(raw({ generals: [general(), stub] }))).not.toThrow()
    const stub2 = general({ id: 'stub2', selfTacticId: '', bondIds: [], needsReview: false })
    expect(() => loadGameData(raw({ generals: [general(), stub2] }))).not.toThrow()
  })
  it('still validates real generals with invalid non-empty selfTacticId', () => {
    expect(() => loadGameData(raw({ generals: [general({ selfTacticId: 'zzz', needsReview: false })] }))).toThrow(/zzz/)
  })
  const mm = { generalId: null, generalNameVi: 'X', tactic1: {}, tactic2: {}, statPlan: '' }
  const team = (members: unknown[]) => ({ id: 'm1', season: 1, seasonSheet: 'S1', index: 1,
    nameVi: 'M', tier: 'T0', formation: {}, members, needsReview: false })
  it('loads metaTeams and metaTeamSets (null generalId allowed)', () => {
    const d = loadGameData(raw({
      metaTeams: [team([mm, mm, mm])],
      metaTeamSets: [{ id: 's1', season: 1, nameVi: 'S', teams: [1, 2, 3, 4, 5].map(() => ({ nameVi: 'T', formationVi: '', members: [] })) }],
    }))
    expect(d.metaTeams).toHaveLength(1)
    expect(d.metaTeamSets).toHaveLength(1)
  })
  it('throws when a metaTeam has != 3 members', () => {
    expect(() => loadGameData(raw({ metaTeams: [team([mm, mm])] }))).toThrow(/m1/)
  })
  it('throws when a metaTeamSet does not have 5 teams', () => {
    expect(() => loadGameData(raw({ metaTeamSets: [{ id: 's1', season: 1, nameVi: 'S', teams: [] }] }))).toThrow(/s1/)
  })
  it('real ui/data loads: 117 metaTeams, 11 metaTeamSets', () => {
    expect(gameData.metaTeams).toHaveLength(117)
    expect(gameData.metaTeamSets).toHaveLength(11)
  })
  it('không có chiến pháp nào là nhiều tên dính chung; Mã Siêu có 3 lựa chọn riêng', () => {
    expect(gameData.tactics.filter((t) => /[>\n/]/.test(t.nameVi))).toEqual([])
    const { tactic2 } = gameData.metaTeams.find((t) => t.id === '3-thai-vien-ma-1')!.members[0]
    expect([tactic2.primaryVi, ...tactic2.alternatesVi]).toEqual(['Càng Thắng Càng Mạnh', 'Không Thể Ngăn Chặn', 'Thế Chẻ Tre'])
  })
})
