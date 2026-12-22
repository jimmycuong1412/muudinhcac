import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { MetaTeamSet } from '../../engine/types'
import { MetaTeamSets, setOwnership } from './MetaTeamSets'
import { gameData } from '../data'

afterEach(cleanup)

function mkSet(ids: (string | null)[]): MetaTeamSet {
  return {
    id: 's',
    season: 1,
    nameVi: 'Bộ',
    teams: [0, 1, 2, 3, 4].map((t) => ({
      nameVi: `Đội ${t + 1}`,
      formationVi: 'Hình Quạt',
      members: [0, 1, 2].map((i) => ({
        generalId: t === 0 ? ids[i] ?? null : `x${t}${i}`,
        generalNameVi: t === 0 ? `Tướng ${i}` : `X${t}${i}`,
        tactic1Vi: 'a',
        tactic2Vi: 'b',
      })),
    })),
  }
}

describe('setOwnership', () => {
  it('đủ tướng → ok', () => {
    expect(setOwnership(mkSet(['a', 'b', 'c']), new Set())).toEqual({ ok: true, missingGeneralNames: [] })
  })
  it('thiếu tướng → liệt kê', () => {
    expect(setOwnership(mkSet(['a', 'b', 'c']), new Set(['b']))).toEqual({
      ok: false,
      missingGeneralNames: ['Tướng 1'],
    })
  })
  it('id null không chặn', () => {
    expect(setOwnership(mkSet([null, null, null]), new Set(['b'])).ok).toBe(true)
  })
})

describe('MetaTeamSets page', () => {
  it('S1 có 3 bộ, mỗi bộ 5 đội; S2 có 6 bộ', () => {
    render(<MetaTeamSets data={gameData} />)
    const sets = screen.getAllByTestId('meta-set')
    expect(sets).toHaveLength(3)
    expect(screen.getAllByTestId('meta-set-team')).toHaveLength(15)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    expect(screen.getAllByTestId('meta-set')).toHaveLength(6)
  })
})
