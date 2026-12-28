import { describe, it, expect } from 'vitest'
import { fillFromMeta, troopTypeOf } from './metaFill'
import type { General, MetaTeam, MetaTeamMember } from './types'

const generals = [
  { id: 'g1', nameVi: 'Một' },
  { id: 'g2', nameVi: 'Hai' },
  { id: 'g3', nameVi: 'Ba' },
  { id: 'g4', nameVi: 'Bốn' },
] as General[]
const data = { generals, formations: [{ id: 'f1' }] as never }

const choice = (primaryId: string | null, ...alternateIds: string[]) => ({
  primaryVi: `cp-${primaryId}`,
  alternatesVi: alternateIds.map((a) => `cp-${a}`),
  primaryId,
  alternateIds,
})
const member = (generalId: string, a: string, b: string, extra: Partial<MetaTeamMember> = {}): MetaTeamMember => ({
  generalId,
  generalNameVi: generals.find((g) => g.id === generalId)!.nameVi,
  tactic1: choice(a),
  tactic2: choice(b),
  statPlan: '',
  ...extra,
})
const meta = (members: MetaTeamMember[], extra: Partial<MetaTeam> = {}): MetaTeam =>
  ({
    id: 'm',
    nameVi: 'Đội Thử',
    tier: 'T0',
    formation: { primaryVi: 'Trận A', alternatesVi: [], primaryId: 'f1' },
    members,
    ...extra,
  }) as MetaTeam

const pool = {
  generals: new Set(['g1', 'g2', 'g3', 'g4']),
  tactics: new Set(['a', 'b', 'c', 'd', 'e', 'f', 'x']),
}
const none = { generals: new Set<string>(), tactics: new Set<string>() }
const full = [member('g1', 'a', 'b', { statPlan: 'Toàn Trí', troopTypeVi: 'Khinh Kỵ Phóng Thương' }), member('g2', 'c', 'd'), member('g3', 'e', 'f')]

describe('fillFromMeta', () => {
  it('đủ kho thì điền hết tướng, chiến pháp, trận pháp, binh chủng và ghi cộng điểm', () => {
    const r = fillFromMeta(meta(full), data, pool, none)
    expect(r.missing).toBe(0)
    expect(r.left).toEqual([])
    expect(r.team.members).toEqual([
      { generalId: 'g1', tactics: ['a', 'b'] },
      { generalId: 'g2', tactics: ['c', 'd'] },
      { generalId: 'g3', tactics: ['e', 'f'] },
    ])
    expect(r.team.formationId).toBe('f1')
    expect(r.team.troopType).toBe('Kỵ')
    expect(r.team.note).toBe('Theo đội meta: Đội Thử (T0)\nMột — cộng Toàn Trí')
  })

  it('thiếu thì để trống và kể ra; dùng lựa chọn thay thế nếu có', () => {
    const m = meta([
      member('g1', 'zz', 'b', { tactic1: choice('zz', 'x') }),
      member('g2', 'zz', 'd'),
      member('g3', 'e', 'f', { extraNamesVi: ['Bốn'] }),
    ])
    const r = fillFromMeta(m, data, { ...pool, generals: new Set(['g1', 'g4']) }, none)
    expect(r.team.members).toEqual([
      { generalId: 'g1', tactics: ['x', 'b'] },
      { generalId: null, tactics: [null, null] },
      { generalId: 'g4', tactics: ['e', 'f'] },
    ])
    expect(r.left).toEqual(['Hai (kèm cp-zz, cp-d)'])
    expect(r.missing).toBe(2)
  })

  it('không dùng lại thứ đội khác đã dùng', () => {
    const r = fillFromMeta(meta(full), data, pool, { generals: new Set(['g1']), tactics: new Set(['c']) })
    expect(r.team.members[0].generalId).toBeNull()
    expect(r.team.members[1].tactics).toEqual([null, 'd'])
    expect(r.left).toEqual(['Một (kèm cp-a, cp-b)', 'cp-c'])
  })

  it('trận pháp chưa khớp dữ liệu thì ghi tên vào ghi chú', () => {
    const r = fillFromMeta(
      meta(full, { formation: { primaryVi: 'Hình Quạt', alternatesVi: [], primaryId: null } }),
      data,
      pool,
      none,
    )
    expect(r.team.formationId).toBeNull()
    expect(r.team.note).toContain('Trận pháp: Hình Quạt')
  })

  it('đọc binh chủng theo hai chữ đầu', () => {
    expect(['Trọng Thuẫn', 'Kiếm Thuẫn Bách Chiến', 'Mâu Binh', 'Trường Thương', 'Nỏ Binh', 'Trường Cung', 'Trọng Kỵ'].map(troopTypeOf)).toEqual(
      ['Khiên', 'Khiên', 'Thương/Giáo', 'Thương/Giáo', 'Cung', 'Cung', 'Kỵ'],
    )
    expect(troopTypeOf(undefined)).toBeNull()
  })
})
