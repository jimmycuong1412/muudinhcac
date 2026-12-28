import { describe, it, expect } from 'vitest'
import { checkTeams, emptyTeam, MAX_NOTE, type HelpTeam } from './helpTeams'

const pool = {
  generals: new Set(['g1', 'g2', 'g3', 'g4', 'g5', 'g6']),
  tactics: new Set(['t1', 't2', 't3']),
  formations: new Set(['f1']),
}

/** Một đội với tướng ở ô đầu, chiến pháp tuỳ chọn. */
const team = (generalId: string | null, t1: string | null = null, t2: string | null = null): HelpTeam => {
  const t = emptyTeam()
  t.members[0] = { generalId, tactics: [t1, t2] }
  return t
}

const error = (input: unknown) => {
  const r = checkTeams(input, pool)
  return 'error' in r ? r.error : null
}

describe('checkTeams', () => {
  it('bộ hợp lệ trả về đúng dữ liệu, ghi chú được cắt khoảng trắng', () => {
    const t = { ...team('g1', 't1', 't2'), formationId: 'f1', troopType: 'Kỵ', note: '  cộng tốc  ' }
    expect(checkTeams([t], pool)).toEqual({ teams: [{ ...t, note: 'cộng tốc' }] })
  })

  it('chỉ giữ các trường đã biết', () => {
    const r = checkTeams([{ ...team('g1'), isAdmin: true }], pool)
    expect('teams' in r && Object.keys(r.teams[0]).sort()).toEqual(['formationId', 'members', 'note', 'troopType'])
  })

  it('từ 1 đến 5 đội', () => {
    expect(error([])).toMatch('1 đến 5')
    expect(error(['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].map((g) => team(g)))).toMatch('1 đến 5')
    expect(error(['g1', 'g2', 'g3', 'g4', 'g5'].map((g) => team(g)))).toBeNull()
  })

  it('mỗi đội cần ít nhất một tướng', () => {
    expect(error([emptyTeam()])).toMatch('Đội 1 chưa có tướng')
  })

  it('tướng và chiến pháp không dùng hai lần trong cả bộ', () => {
    expect(error([team('g1'), team('g1')])).toMatch('tướng')
    expect(error([team('g1', 't1'), team('g2', 't1')])).toMatch('chiến pháp')
    expect(error([team('g1', 't1', 't1')])).toMatch('chiến pháp')
  })

  it('chỉ nhận thứ có trong kho và dữ liệu game', () => {
    expect(error([team('la')])).toMatch('không có')
    expect(error([team('g1', 'la')])).toMatch('không có')
    expect(error([{ ...team('g1'), formationId: 'la' }])).toMatch('Trận pháp')
    expect(error([{ ...team('g1'), troopType: 'Voi' }])).toMatch('Binh chủng')
  })

  it('ô chưa có tướng thì không gắn chiến pháp', () => {
    const t = team('g1')
    t.members[1] = { generalId: null, tactics: ['t1', null] }
    expect(error([t])).toMatch('chưa chọn tướng')
  })

  it('ghi chú quá dài và dữ liệu sai hình dạng bị từ chối', () => {
    expect(error([{ ...team('g1'), note: 'a'.repeat(MAX_NOTE + 1) }])).toMatch('Ghi chú')
    for (const bad of [null, {}, [null], [{ ...team('g1'), members: [] }], [{ ...team('g1'), note: 5 }]]) {
      expect(error(bad)).not.toBeNull()
    }
  })
})
