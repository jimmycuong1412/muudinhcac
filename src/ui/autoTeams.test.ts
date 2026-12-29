import { describe, it, expect } from 'vitest'
import type { General, MetaTeam, TacticChoice } from '../engine/types'
import { gameData } from './data'
import { distinctTeams } from './teamTwins'
import { tierRank } from './tier'
import { lineupGains, nearestTeams, nextItems, pickTeams, type Pool } from './autoTeams'

const generals = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((id) => ({ id, nameVi: id.toUpperCase() })) as General[]
const pool = (gs: string, ts: string): Pool => ({ generals: new Set(gs.split('')), tactics: new Set(ts.split('')) })
/** "1/2": chính 1, thay thế 2. */
const choice = (s: string): TacticChoice => {
  const [primaryId, ...alternateIds] = s.split('/')
  return { primaryVi: primaryId, alternatesVi: alternateIds, primaryId, alternateIds }
}
/** Mỗi tướng: "a 1 2", hoặc "a|b 1/3 2" khi tướng a thay được bằng b. */
function team(id: string, tier: string, ...members: string[]): MetaTeam {
  return {
    id, season: 1, seasonSheet: 'S', index: 1, nameVi: id, tier, needsReview: false,
    formation: { primaryVi: 'x', alternatesVi: [], primaryId: null },
    members: members.map((m) => {
      const [who, t1, t2] = m.split(' ')
      const [main, ...extra] = who.split('|')
      return { generalId: main, generalNameVi: main.toUpperCase(), extraNamesVi: extra.map((x) => x.toUpperCase()), tactic1: choice(t1), tactic2: choice(t2), statPlan: '' }
    }),
  }
}
const ids = (r: { team: MetaTeam }[]) => r.map((x) => x.team.id)
const ALL = pool('abcdefghi', '123456789')

describe('pickTeams', () => {
  it('không dùng trùng tướng hay chiến pháp; nhiều đội quan trọng hơn hạng cao', () => {
    const teams = [team('mạnh', 'T0', 'a 1 2', 'b 3 4'), team('x', 'T1', 'a 1 5'), team('y', 'T1', 'b 3 6')]
    expect(ids(pickTeams(teams, generals, ALL))).toEqual(['x', 'y'])
    expect(ids(pickTeams([teams[0], team('trùng CP', 'T1', 'c 1 7')], generals, ALL))).toEqual(['mạnh'])
  })

  it('cùng số đội thì lấy tổng hạng cao nhất', () => {
    const teams = [team('t0', 'T0', 'a 1 2'), team('t2', 'T2', 'a 3 4'), team('t1', 'T1', 'b 5 6')]
    expect(ids(pickTeams(teams, generals, ALL))).toEqual(['t0', 't1'])
  })

  it('ưu tiên món chính, chỉ dùng đồ thay thế khi cần', () => {
    const [only] = pickTeams([team('x', 'T0', 'a|b 1/2 3')], generals, ALL)
    expect(only.members).toEqual([{ generalId: 'a', tactics: ['1', '3'] }])
    // Đội kia bắt buộc cần 1 và a, nên đội này nhường.
    const picked = pickTeams([team('x', 'T0', 'a|b 1/2 3'), team('y', 'T1', 'a 1 4')], generals, ALL)
    expect(picked.map((p) => p.members[0])).toEqual([
      { generalId: 'b', tactics: ['2', '3'] },
      { generalId: 'a', tactics: ['1', '4'] },
    ])
  })

  it('không có trong kho thì không dùng; trong một đội cũng không trùng', () => {
    expect(pickTeams([team('x', 'T0', 'a 1 2')], generals, pool('b', '12'))).toEqual([])
    expect(pickTeams([team('x', 'T0', 'a 1/2 1')], generals, pool('a', '1'))).toEqual([])
    expect(pickTeams([team('x', 'T0', 'a 1/2 1')], generals, pool('a', '12'))[0].members[0].tactics).toEqual(['2', '1'])
    expect(pickTeams([], generals, ALL)).toEqual([])
  })

  it('tối đa 5 đội, bỏ đội chưa xếp hạng', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((g) => team(g, 'T1', `${g} ${g}1 ${g}2`))
    const all: Pool = { generals: new Set('abcdef'), tactics: new Set('abcdef'.split('').flatMap((g) => [`${g}1`, `${g}2`])) }
    expect(pickTeams(many, generals, all)).toHaveLength(5)
    expect(pickTeams([team('x', 'Chưa xếp hạng', 'a 1 2')], generals, ALL)).toEqual([])
  })

  it('đội được giữ luôn có mặt dù làm giảm số đội; đội bị bỏ thì không dùng', () => {
    const teams = [team('mạnh', 'T0', 'a 1 2', 'b 3 4'), team('x', 'T1', 'a 1 5'), team('y', 'T1', 'b 3 6')]
    expect(ids(pickTeams(teams, generals, ALL, { keep: ['mạnh'] }))).toEqual(['mạnh'])
    expect(ids(pickTeams(teams, generals, ALL, { drop: ['x'] }))).toEqual(['mạnh'])
    // Hai đội giữ đụng nhau: đội giữ trước thắng. Đội đã giữ mà kho không còn đủ thì bỏ qua.
    expect(ids(pickTeams(teams, generals, ALL, { keep: ['x', 'mạnh'] }))).toEqual(['x', 'y'])
    expect(ids(pickTeams(teams, generals, pool('b', '36'), { keep: ['x'] }))).toEqual(['y'])
  })

  it('ô chưa tra được id thì không chặn đội', () => {
    const t = team('x', 'T0', 'a 1 2')
    t.members[0].tactic2 = { primaryVi: 'lạ', alternatesVi: [], primaryId: null, alternateIds: [] }
    expect(pickTeams([t], generals, ALL)[0].members[0]).toEqual({ generalId: 'a', tactics: ['1', null] })
  })
})

describe('pickTeams trên dữ liệu thật', () => {
  let seed = 11
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const some = (list: { id: string }[], p: number) => new Set(list.filter(() => rnd() < p).map((x) => x.id))
  const inSeason = (s: number) => distinctTeams(gameData.metaTeams).filter((t) => t.season === s)

  it('đủ kho: S1 được 4 đội, S2 và S3 được 5', () => {
    const full: Pool = { generals: some(gameData.generals, 2), tactics: some(gameData.tactics, 2) }
    expect([1, 2, 3].map((s) => pickTeams(inSeason(s), gameData.generals, full).length)).toEqual([4, 5, 5])
  })

  it('kho bất kỳ: không trùng món, chỉ dùng thứ đang có, không kém cách thử hết mọi tổ hợp', () => {
    for (let i = 0; i < 12; i++) {
      const own: Pool = { generals: some(gameData.generals, 0.75), tactics: some(gameData.tactics, 0.9) }
      const teams = inSeason((i % 3) + 1)
      const picked = pickTeams(teams, gameData.generals, own)
      const gs = picked.flatMap((p) => p.members.map((m) => m.generalId!))
      const ts = picked.flatMap((p) => p.members.flatMap((m) => m.tactics as string[]))
      expect(new Set(gs).size).toBe(gs.length)
      expect(new Set(ts).size).toBe(ts.length)
      expect(gs.every((g) => own.generals.has(g)) && ts.every((t) => own.tactics.has(t))).toBe(true)

      // Cách ngây thơ: thử hết các bộ 2 đội; nếu có bộ 2 đội thì kết quả phải ≥ 2, và hạng không kém.
      const fits = (list: MetaTeam[]) => pickTeams(list, gameData.generals, own, { keep: list.map((t) => t.id) }).length === list.length
      const usable = teams.filter((t) => tierRank(t.tier) < Infinity && fits([t]))
      const pairs = usable.flatMap((a, x) => usable.slice(x + 1).map((b) => [a, b])).filter(fits)
      expect(picked.length).toBeGreaterThanOrEqual(pairs.length ? 2 : Math.min(usable.length, 1))
      if (picked.length === 2) {
        const sum = (list: MetaTeam[]) => list.reduce((n, t) => n + tierRank(t.tier), 0)
        expect(sum(picked.map((p) => p.team))).toBeCloseTo(Math.min(...pairs.map(sum)))
      }
    }
  })
})

describe('lineupGains: món giúp ra trận thêm đội', () => {
  const found = (r: { id: string; count: number }[]) => r.map((x) => [x.id, x.count])

  it('chỉ kể món làm tăng số đội ra trận; món chỉ mở đội trùng tướng thì không', () => {
    const teams = [team('đang có', 'T1', 'a 1 2'), team('trùng tướng', 'T0', 'a 3 4'), team('khác hẳn', 'T1', 'b 5 6')]
    const own = pool('a', '12356')
    expect(nextItems(teams, generals, own).map((i) => i.id)).toEqual(['4', 'b'])
    expect(found(lineupGains(teams, generals, own))).toEqual([['b', 2]])
  })

  it('món gỡ được chỗ trùng cũng tính, dù không mở đội nào mới', () => {
    const teams = [team('x', 'T0', 'a 1 2'), team('y', 'T1', 'b 1/7 3')]
    expect(nextItems(teams, generals, pool('ab', '123'))).toEqual([])
    expect(found(lineupGains(teams, generals, pool('ab', '123')))).toEqual([['7', 2]])
  })

  it('cùng số đội thì bộ hạng cao đứng trước; theo đội đã giữ và đã bỏ; đủ 5 đội thì thôi', () => {
    const teams = [team('có', 'T1', 'a 1 2'), team('t1', 'T1', 'b 3 4'), team('t0', 'T0', 'c 5 6')]
    expect(found(lineupGains(teams, generals, pool('a', '123456')))).toEqual([['c', 2], ['b', 2]])
    expect(found(lineupGains(teams, generals, pool('a', '123456'), { drop: ['t0'] }))).toEqual([['b', 2]])
    const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((g) => team(g, 'T1', `${g} ${g}1 ${g}2`))
    const five: Pool = { generals: new Set('abcde'), tactics: new Set('abcdef'.split('').flatMap((g) => [`${g}1`, `${g}2`])) }
    expect(lineupGains(six, generals, five)).toEqual([])
  })

  it('dữ liệu thật: đủ nhanh để tính ngay khi đổi mùa', () => {
    const s3 = distinctTeams(gameData.metaTeams).filter((t) => t.season === 3)
    const half: Pool = { generals: new Set(gameData.generals.filter((_, i) => i % 3).map((g) => g.id)), tactics: new Set(gameData.tactics.map((t) => t.id)) }
    const start = performance.now()
    lineupGains(s3, gameData.generals, half)
    expect(performance.now() - start).toBeLessThan(1500)
  })
})

describe('nên kiếm gì tiếp', () => {
  const teams = [
    team('p', 'T0', 'a 1 2', 'b 3 4'),
    team('q', 'T1', 'b 5 6'),
    team('r', 'T1', 'c 7 8'),
    team('s', 'T2', 'd 1/9 2', 'e 3 4', 'f 5 6'),
  ]

  it('mỗi món thiếu: thêm riêng nó thì ghép thêm được đội nào, lợi nhất đứng trước', () => {
    const items = nextItems(teams, generals, pool('ac', '1234567'))
    expect(items.map((i) => [i.kind, i.id, i.teams.map((t) => t.id)])).toEqual([
      ['general', 'b', ['p', 'q']],
      ['tactic', '8', ['r']],
    ])
    // Đội còn thiếu hai món trở lên thì không món nào đứng một mình mà mở được.
    expect(nextItems([teams[0]], generals, pool('c', '1234'))).toEqual([])
  })

  it('cách ghép "• Phối hợp" cũng là đội đó; đội đã ghép được bằng cách khác thì không kể là mở thêm', () => {
    const joint = { ...team('x2', 'T0', 'a 3 4'), nameVi: 'x • Phối hợp' }
    const both = [team('x', 'T0', 'a 1 2'), joint]
    expect(nextItems(both, generals, pool('', '1234')).map((i) => [i.id, i.teams.map((t) => t.id)])).toEqual([['a', ['x']]])
    // Có 1, 2 nên đã ghép được đội x; thêm 4 chỉ mở thêm một cách ghép.
    expect(nextItems(both, generals, pool('a', '123'))).toEqual([])
    expect(nearestTeams(both, generals, pool('a', '123'))).toEqual([])
    expect(nearestTeams(both, generals, pool('', '1'))).toHaveLength(1)
  })

  it('đội cùng tên khác cách ghép chỉ tính một lần, lấy hạng tốt nhất', () => {
    const same = [{ ...team('x2', 'T1', 'a 3 4'), nameVi: 'x' }, team('x', 'T0', 'a 1 2'), team('y', 'T1', 'a 5 6')]
    expect(nextItems(same, generals, pool('', '123456'))[0].teams.map((t) => t.id)).toEqual(['x', 'y'])
  })

  it('đủ kho thì không gợi ý gì', () => {
    expect(nextItems(teams, generals, ALL)).toEqual([])
    expect(nearestTeams(teams, generals, ALL)).toEqual([])
  })

  it('đội thiếu ít nhất, kể đúng món còn thiếu', () => {
    const near = nearestTeams(teams, generals, pool('d', '1234567'))
    expect(near.map((n) => [n.team.id, n.missing])).toEqual([
      ['q', ['B']],
      ['p', ['A', 'B']],
      ['r', ['C', '8']],
      ['s', ['E', 'F']],
    ])
  })
})
