import { describe, it, expect } from 'vitest'
import type { MetaTeam } from '../engine/types'
import { gameData } from './data'
import { distinctTeams, groupOf, teamGroups, teamTags, variantLabel } from './teamTwins'

const base = gameData.metaTeams[0]
const team = (id: string, over: Partial<MetaTeam> = {}): MetaTeam => ({ ...structuredClone(base), id, ...over })
const ids = (teams: MetaTeam[]) => teams.map((t) => t.id)

describe('nhóm cách ghép của cùng một đội', () => {
  const other = structuredClone(base.members)
  other[0].tactic1.primaryVi = 'khác'

  it('cùng mùa, cùng tên, cùng 3 tướng (không kể thứ tự, không kể đuôi "Phối hợp") là một nhóm', () => {
    const swapped = [other[2], other[0], other[1]]
    const all = [
      team('a'),
      team('b', { members: other, variantTag: 'Bộ X • 4 đội cùng tồn tại' }),
      team('c', { members: swapped, nameVi: `${base.nameVi} • Phối hợp` }),
      team('khác mùa', { season: 3 }),
      team('khác tên', { nameVi: 'Đội khác' }),
      team('khác tướng', { members: [{ ...other[0], generalId: 'x' }, other[1], other[2]] }),
    ]
    expect(teamGroups(all).map(ids)).toEqual([['a', 'b', 'c'], ['khác mùa'], ['khác tên'], ['khác tướng']])
    expect(ids(groupOf(all[1], all))).toEqual(['a', 'b', 'c'])
    expect(teamGroups(all)[0].map((t, i) => variantLabel(t, all, i))).toEqual(['Chính', 'Bộ X', 'Phối hợp'])
  })

  it('đội giống hệt đã gộp thì link của nó vẫn tìm ra nhóm', () => {
    const all = [team('a'), team('b', { variantTag: 'Bộ X' })]
    expect(ids(groupOf(all[1], all))).toEqual(['a'])
  })

  it('dữ liệu thật: 117 đội còn 92 thẻ; Triệu – Cam – Điêu một thẻ, ba cách ghép', () => {
    const groups = teamGroups(gameData.metaTeams)
    expect(groups).toHaveLength(92)
    expect(groups.filter((g) => g[0].nameVi === 'Triệu – Cam – Điêu').map((g) => g.length)).toEqual([3])
  })
})

describe('đội ghi lặp trong tài liệu', () => {
  it('giống hệt, chỉ khác id, thứ tự và nhãn thì còn một, giữ đội đứng trước', () => {
    const all = [team('a', { index: 1 }), team('b', { index: 6, variantTag: 'Bộ X' }), team('c', { index: 7, variantTag: 'Bộ Y' })]
    expect(ids(distinctTeams(all))).toEqual(['a'])
    expect(teamTags(all[0], all)).toEqual(['Bộ X', 'Bộ Y'])
    // Mở link của đội đã gộp vẫn thấy đủ nhãn.
    expect(teamTags(all[2], all)).toEqual(['Bộ X', 'Bộ Y'])
  })

  it('khác mùa, hạng, ghi chú, cộng điểm hay chiến pháp thì giữ riêng, mỗi đội nhãn của mình', () => {
    const members = structuredClone(base.members)
    members[0].statPlan = 'khác'
    const swapped = structuredClone(base.members)
    swapped[1].tactic2.alternatesVi = ['khác']
    const all = [
      team('a'),
      team('b', { season: 3 }),
      team('c', { tier: 'T9' }),
      team('d', { note: 'khác', variantTag: 'Bộ X' }),
      team('e', { members }),
      team('f', { members: swapped }),
    ]
    expect(distinctTeams(all)).toEqual(all)
    expect(teamTags(all[0], all)).toEqual([])
    expect(teamTags(all[3], all)).toEqual(['Bộ X'])
  })

  it('dữ liệu thật: gộp đúng 4 cặp, 22 đội có nhãn', () => {
    const kept = new Set(ids(distinctTeams(gameData.metaTeams)))
    expect(ids(gameData.metaTeams).filter((id) => !kept.has(id))).toEqual([
      '2-ky-thao-nguyen-6',
      '2-tam-ton-18',
      '2-quan-vu-giam-sat-thuong-kep-34',
      '3-lu-bo-mo-tran-7',
    ])
    expect(gameData.metaTeams.filter((t) => t.variantTag)).toHaveLength(22)
  })
})
