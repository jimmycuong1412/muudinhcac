import { describe, it, expect } from 'vitest'
import { checkTeamSet, scoreTeamSet } from './teamset'
import { scoreTeam } from './score'
import { buildTeam, miniConfig, miniData } from './fixtures/mini-data'
import type { Team } from './team'
import type { GameData, Tactic } from './types'

const base = miniData.byId.tactics.get('self-luu-bi')!
const learned = (id: string): Tactic => ({ ...base, id, nameVi: `CP ${id}`, isSelfOnly: false })
const data: GameData = {
  ...miniData,
  byId: {
    ...miniData.byId,
    tactics: new Map([...miniData.byId.tactics, ['cp1', learned('cp1')], ['cp2', learned('cp2')]]),
  },
}
const withTactic = (t: Team, id: string): Team => {
  const slots = t.slots.map((s) => ({ ...s })) as Team['slots']
  slots[0].tacticIds = [id, undefined]
  return { ...t, slots }
}
const A = buildTeam(['luu-bi', 'quan-vu', 'truong-phi'], 'Khiên')
const B = buildTeam(['dong-trac', 'dieu-thuyen', 'lu-bo'], 'Khiên')

describe('checkTeamSet', () => {
  it('R14: cùng tướng ở 2 đội', () => {
    const B2 = buildTeam(['luu-bi', 'dieu-thuyen', 'lu-bo'], 'Khiên')
    const f = checkTeamSet({ teams: [A, B2] }, data, miniConfig)
    const r = f.filter((x) => x.rule === 'R14')
    expect(r).toHaveLength(1)
    expect(r[0].level).toBe('error')
    expect(r[0].source).toBe('confirmed')
    expect(r[0].message).toContain(miniData.byId.generals.get('luu-bi')!.nameVi)
  })
  it('bộ hợp lệ không có lỗi', () => {
    expect(checkTeamSet({ teams: [A, B] }, data, miniConfig, ['luu-bi', 'quan-vu', 'truong-phi', 'dong-trac', 'dieu-thuyen', 'lu-bo'])).toEqual([])
  })
  it('R15 bật: cùng chiến pháp học ở 2 đội', () => {
    const set = { teams: [withTactic(A, 'cp1'), withTactic(B, 'cp1')] }
    const r = checkTeamSet(set, data, miniConfig).filter((x) => x.rule === 'R15')
    expect(r).toHaveLength(1)
    expect(r[0].level).toBe('error')
    expect(r[0].source).toBe('assumed')
  })
  it('R15 tắt: không báo', () => {
    const set = { teams: [withTactic(A, 'cp1'), withTactic(B, 'cp1')] }
    const cfg = { ...miniConfig, tacticExclusiveAcrossTeams: false }
    expect(checkTeamSet(set, data, cfg).filter((x) => x.rule === 'R15')).toHaveLength(0)
  })
  it('R15: chiến pháp tự mang không tính', () => {
    const set = { teams: [withTactic(A, 'self-luu-bi'), withTactic(B, 'self-luu-bi')] }
    expect(checkTeamSet(set, data, miniConfig).filter((x) => x.rule === 'R15')).toHaveLength(0)
  })
  it('R13: tướng ngoài kho', () => {
    const inv = ['luu-bi', 'quan-vu', 'dong-trac', 'dieu-thuyen', 'lu-bo']
    const r = checkTeamSet({ teams: [A, B] }, data, miniConfig, inv).filter((x) => x.rule === 'R13')
    expect(r).toHaveLength(1)
    expect(r[0].level).toBe('error')
    expect(r[0].message).toContain(miniData.byId.generals.get('truong-phi')!.nameVi)
  })
  it('R13: chiến pháp học ngoài kho, tự mang bỏ qua', () => {
    const inv = ['luu-bi', 'quan-vu', 'truong-phi']
    const r = checkTeamSet({ teams: [withTactic(A, 'cp2')] }, data, miniConfig, inv).filter((x) => x.rule === 'R13')
    expect(r).toHaveLength(1)
    expect(r[0].message).toContain('CP cp2')
    const ok = checkTeamSet({ teams: [withTactic(A, 'self-luu-bi')] }, data, miniConfig, inv)
    expect(ok.filter((x) => x.rule === 'R13')).toHaveLength(0)
  })
  it('R13: không có inventory thì bỏ qua', () => {
    expect(checkTeamSet({ teams: [A] }, data, miniConfig).filter((x) => x.rule === 'R13')).toHaveLength(0)
  })
})

describe('scoreTeamSet', () => {
  it('tổng = tổng điểm các đội', () => {
    const r = scoreTeamSet({ teams: [A, B] }, data, miniConfig)
    expect(r.teams).toHaveLength(2)
    expect(r.total).toBeCloseTo(scoreTeam(A, data, miniConfig).total + scoreTeam(B, data, miniConfig).total)
  })
  it('truyền opts', () => {
    const o = { ignoreTactics: true }
    const r = scoreTeamSet({ teams: [A, B] }, data, miniConfig, o)
    expect(r.teams[0].total).toBe(scoreTeam(A, data, miniConfig, o).total)
  })
})
