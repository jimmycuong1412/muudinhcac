import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import type { MetaTeam } from '../../engine/types'
import { MetaTeams, teamOwnership } from './MetaTeams'
import { gameData } from '../data'

afterEach(cleanup)

const choice = (primaryId: string | null, alternateIds: string[] = []) => ({
  primaryVi: 'x',
  alternatesVi: [],
  primaryId,
  alternateIds,
})

function team(over: Partial<MetaTeam['members'][number]>[] ): MetaTeam {
  return {
    id: 't',
    season: 1,
    seasonSheet: 'S1',
    index: 1,
    nameVi: 'T',
    tier: 'T0',
    formation: { primaryVi: 'Hình Quạt', alternatesVi: [], primaryId: null },
    needsReview: false,
    members: over.map((o, i) => ({
      generalId: `g${i}`,
      generalNameVi: `Tướng ${i}`,
      tactic1: choice(`a${i}`),
      tactic2: choice(`b${i}`),
      statPlan: 'Toàn Trí',
      ...o,
    })),
  }
}

describe('teamOwnership', () => {
  it('tất cả có sẵn → ok', () => {
    expect(teamOwnership(team([{}, {}, {}]), new Set(), new Set())).toEqual({
      ok: true,
      missingGeneralNames: [],
    })
  })
  it('tướng thiếu → not ok, liệt kê tên', () => {
    const r = teamOwnership(team([{}, {}, {}]), new Set(['g1']), new Set())
    expect(r.ok).toBe(false)
    expect(r.missingGeneralNames).toEqual(['Tướng 1'])
  })
  it('thiếu primary nhưng có alternate → ok', () => {
    const t = team([{ tactic1: choice('a0', ['alt']) }])
    expect(teamOwnership(t, new Set(), new Set(['a0'])).ok).toBe(true)
  })
  it('thiếu cả primary lẫn alternate → not ok', () => {
    const t = team([{ tactic2: choice('b0', ['alt']) }])
    expect(teamOwnership(t, new Set(), new Set(['b0', 'alt'])).ok).toBe(false)
  })
  it('id null không chặn', () => {
    const t = team([{ generalId: null, tactic1: choice(null), tactic2: choice(null) }])
    expect(teamOwnership(t, new Set(['g0']), new Set(['a0'])).ok).toBe(true)
  })
})

describe('MetaTeams page', () => {
  it('hiện đội S1 với tên + hạng', () => {
    render(<MetaTeams data={gameData} />)
    expect(screen.getAllByText('Chu Du Bạo Pháp').length).toBeGreaterThan(0)
    expect(screen.getAllByText('T0').length).toBeGreaterThan(0)
  })
  it('đổi sang S2 bỏ đội chỉ có ở S1', () => {
    render(<MetaTeams data={gameData} />)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    expect(screen.queryByText('Chu Du Bạo Pháp')).toBeNull()
    expect(screen.getAllByTestId('meta-team-card').length).toBeGreaterThan(0)
  })
  it('tìm không dấu theo tên tướng', () => {
    render(<MetaTeams data={gameData} />)
    fireEvent.change(screen.getByLabelText('Tìm đội'), { target: { value: 'chu du' } })
    expect(screen.getAllByText('Chu Du Bạo Pháp').length).toBeGreaterThan(0)
  })
  it('đội needsReview có nhãn "cần rà"', () => {
    render(<MetaTeams data={gameData} />)
    expect(screen.getAllByText('cần rà').length).toBeGreaterThan(0)
  })
  it('lọc hạng thu hẹp danh sách', () => {
    render(<MetaTeams data={gameData} />)
    const before = screen.getAllByTestId('meta-team-card').length
    fireEvent.change(screen.getByLabelText('Hạng'), { target: { value: 'T1.5' } })
    const cards = screen.getAllByTestId('meta-team-card')
    expect(cards.length).toBeLessThan(before)
    for (const c of cards) expect(within(c).getByTestId('tier-badge').textContent).toBe('T1.5')
  })
  it('mặc định ẩn đội còn thiếu; bỏ tick thì hiện lại kèm badge thiếu', () => {
    render(<MetaTeams data={gameData} inventory={['tao-thao']} />)
    // Mặc định: đội thiếu Tào Tháo bị ẩn → không có badge "thiếu:".
    expect(screen.queryByText(/^thiếu:/)).toBeNull()
    const hiddenCount = screen.getAllByTestId('meta-team-card').length
    // Bỏ tick "Ẩn đội còn thiếu" → hiện tất cả, có badge thiếu.
    fireEvent.click(screen.getByLabelText('Ẩn đội còn thiếu'))
    expect(screen.getAllByText(/^thiếu:/).length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('meta-team-card').length).toBeGreaterThan(hiddenCount)
  })
})
