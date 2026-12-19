import { describe, it, expect } from 'vitest'
import { decodeTeam, decodeTeamSet, encodeTeam, encodeTeamSet } from './share'
import { buildTeam, miniData } from './fixtures/mini-data'
import type { Team } from './team'

const A = buildTeam(['luu-bi', 'quan-vu', 'truong-phi'], 'Khiên')
const B = buildTeam(['dong-trac', 'dieu-thuyen', 'lu-bo'], 'Khiên')
const withTactics = (t: Team): Team => {
  const slots = t.slots.map((s) => ({ ...s })) as Team['slots']
  slots[0].tacticIds = ['self-luu-bi', undefined]
  slots[1].row = 'back'
  return { ...t, slots }
}

describe('share', () => {
  it('encodeTeam→decodeTeam khứ hồi (kể cả ô chiến pháp trống)', () => {
    const t = withTactics(A)
    const s = encodeTeam(t)
    expect(s).toMatch(/^[A-Za-z0-9._~-]+$/)
    expect(decodeTeam(s, miniData)).toEqual(t)
    expect(decodeTeam(encodeTeam(A), miniData)).toEqual(A)
  })
  it('encodeTeamSet→decodeTeamSet khứ hồi 1 và 5 đội', () => {
    const one = { teams: [withTactics(A)] }
    expect(decodeTeamSet(encodeTeamSet(one), miniData)).toEqual(one)
    const five = { teams: [A, B, withTactics(B), A, B] }
    expect(decodeTeamSet(encodeTeamSet(five), miniData)).toEqual(five)
  })
  it('chuỗi cắt dở/rác ném "link không hợp lệ"', () => {
    const s = encodeTeam(A)
    expect(() => decodeTeam(s.slice(0, s.length - 8), miniData)).toThrow('link không hợp lệ')
    expect(() => decodeTeam('rác!!', miniData)).toThrow('link không hợp lệ')
    expect(() => decodeTeam('', miniData)).toThrow('link không hợp lệ')
    expect(() => decodeTeamSet('s1_', miniData)).toThrow('link không hợp lệ')
    expect(() => decodeTeam('t9' + s.slice(2), miniData)).toThrow('link không hợp lệ')
  })
  it('id tướng không tồn tại ném lỗi', () => {
    const bad = { ...A, slots: [{ ...A.slots[0], generalId: 'khong-co' }, A.slots[1], A.slots[2]] } as Team
    expect(() => decodeTeam(encodeTeam(bad), miniData)).toThrow('link không hợp lệ')
    expect(() => decodeTeamSet(encodeTeamSet({ teams: [A, bad] }), miniData)).toThrow('link không hợp lệ')
  })
})
