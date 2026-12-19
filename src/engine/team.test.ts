import { describe, it, expect } from 'vitest'
import { activeBonds, teamGenerals, type Team } from './team'
import type { Bond, GameData, General } from './types'

const gen = (id: string, bondIds: string[] = []) => ({ id, bondIds }) as unknown as General
const bond = (id: string, memberIds: string[], minMembers = 2) =>
  ({ id, nameVi: id, memberIds, minMembers, effect: '' }) as Bond

function makeData(generals: General[], bonds: Bond[]): GameData {
  return {
    generals,
    bonds,
    byId: {
      generals: new Map(generals.map((g) => [g.id, g])),
      bonds: new Map(bonds.map((b) => [b.id, b])),
    },
  } as unknown as GameData
}

const mkTeam = (ids: [string, string, string]): Team => ({
  formationId: 'f1',
  troopType: 'Khiên',
  slots: ids.map((generalId, i) => ({
    generalId,
    row: i === 0 ? 'front' : 'back',
    tacticIds: [undefined, undefined],
  })) as Team['slots'],
})

describe('team', () => {
  const data = makeData(
    [gen('a'), gen('b'), gen('c'), gen('d')],
    [bond('ab', ['a', 'b']), bond('cd', ['c', 'd'])],
  )

  it('teamGenerals trả 3 tướng theo thứ tự slot', () => {
    expect(teamGenerals(mkTeam(['c', 'a', 'b']), data).map((g) => g.id)).toEqual(['c', 'a', 'b'])
  })

  it('teamGenerals throw nêu id khi generalId lạ', () => {
    expect(() => teamGenerals(mkTeam(['a', 'zzz', 'b']), data)).toThrow(/zzz/)
  })

  it('activeBonds trả duyên khi đủ minMembers', () => {
    expect(activeBonds(mkTeam(['a', 'b', 'c']), data).map((b) => b.id)).toEqual(['ab'])
  })

  it('activeBonds rỗng khi chỉ 1 thành viên', () => {
    expect(activeBonds(mkTeam(['a', 'c', 'x']), data)).toEqual([])
  })
})
