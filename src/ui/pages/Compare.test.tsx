import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import { Compare } from './Compare'
import { Lineups } from './Lineups'
import { miniData, miniConfig, buildTeam } from '../../engine/fixtures/mini-data'
import type { Lineup } from '../../engine/types'

afterEach(cleanup)

describe('Trang So sánh', () => {
  // Hai đội khác hẳn nhau về điểm để nhìn rõ sự khác biệt từng phần:
  // - Hội Vườn Đào (T0, kích duyên, khớp đội mẫu) → điểm cao.
  // - Thục T1 (toàn T1, không duyên, không khớp mẫu) → điểm thấp.
  const teamA = buildTeam(['luu-bi', 'quan-vu', 'truong-phi'], 'Kỵ')
  const teamB = buildTeam(['thuc-t1-a', 'thuc-t1-b', 'thuc-t1-c'], 'Kỵ')

  const teams = [
    { label: 'Hội Vườn Đào', team: teamA },
    { label: 'Thục T1', team: teamB },
  ]

  it('so 2 đội hiện điểm từng phần cạnh nhau', () => {
    render(<Compare teams={teams} data={miniData} config={miniConfig} initialA={0} initialB={1} />)

    // Có đúng 2 cột so sánh.
    const cols = screen.getAllByTestId('compare-col')
    expect(cols).toHaveLength(2)

    // Mỗi cột hiện tổng điểm + xếp loại + từng phần (power/role/synergy/stability/lineupMatch).
    for (const col of cols) {
      const w = within(col)
      expect(w.getByTestId('compare-total')).toBeInTheDocument()
      expect(w.getByTestId('compare-grade')).toBeInTheDocument()
      expect(w.getByTestId('part-power')).toBeInTheDocument()
      expect(w.getByTestId('part-role')).toBeInTheDocument()
      expect(w.getByTestId('part-synergy')).toBeInTheDocument()
      expect(w.getByTestId('part-stability')).toBeInTheDocument()
      expect(w.getByTestId('part-lineupMatch')).toBeInTheDocument()
    }

    // Hai đội có tổng điểm KHÁC nhau (đội mạnh thắng đội yếu) — chứng tỏ chấm riêng từng đội.
    const totalA = within(cols[0]).getByTestId('compare-total').textContent
    const totalB = within(cols[1]).getByTestId('compare-total').textContent
    expect(totalA).not.toBe(totalB)

    // Phần "khớp đội mẫu": Hội Vườn Đào khớp (>0), Thục T1 không khớp (0).
    expect(within(cols[0]).getByTestId('part-lineupMatch').textContent).not.toBe(
      within(cols[1]).getByTestId('part-lineupMatch').textContent,
    )
  })

  it('đổi đội cột B thì điểm cập nhật', () => {
    render(<Compare teams={teams} data={miniData} config={miniConfig} initialA={0} initialB={0} />)
    const cols = screen.getAllByTestId('compare-col')
    // Lúc đầu 2 cột giống nhau (cùng đội).
    expect(within(cols[0]).getByTestId('compare-total').textContent).toBe(
      within(cols[1]).getByTestId('compare-total').textContent,
    )
    // Đổi cột B sang đội yếu.
    fireEvent.change(screen.getByTestId('compare-select-b'), { target: { value: '1' } })
    const cols2 = screen.getAllByTestId('compare-col')
    expect(within(cols2[0]).getByTestId('compare-total').textContent).not.toBe(
      within(cols2[1]).getByTestId('compare-total').textContent,
    )
  })
})

describe('Trang Đội hình mẫu', () => {
  it('đội mẫu thiếu tướng so với kho hiện "thiếu: <tên>"', () => {
    // inventory = danh sách id CÒN THIẾU. Profile thiếu Quan Vũ.
    render(<Lineups data={miniData} inventory={['quan-vu']} />)

    // Đội "Hội Vườn Đào" chứa Quan Vũ → phải báo thiếu đúng tên tiếng Việt.
    const card = screen.getByText('Hội Vườn Đào').closest('[data-testid="lineup-card"]')!
    const missing = within(card as HTMLElement).getByTestId('lineup-missing')
    expect(missing.textContent).toContain('thiếu')
    expect(missing.textContent).toContain('Quan Vũ')

    // Đội "Zalo 3 Họ" không chứa Quan Vũ → không báo thiếu.
    const card2 = screen.getByText('Zalo 3 Họ').closest('[data-testid="lineup-card"]')!
    expect(within(card2 as HTMLElement).queryByTestId('lineup-missing')).toBeNull()
  })

  it('đội mẫu 5 tướng không làm vỡ trang', () => {
    const fiveGenerals: Lineup = {
      name: 'Ngũ Hổ',
      tier: 'T0',
      generalIds: ['luu-bi', 'quan-vu', 'truong-phi', 'thuc-t1-a', 'thuc-t1-b'],
      alternates: [[], [], [], [], []],
      note: '',
    }
    const data = { ...miniData, lineups: [fiveGenerals] }
    render(<Lineups data={data} inventory={[]} />)
    const card = screen.getByText('Ngũ Hổ').closest('[data-testid="lineup-card"]')!
    // Cả 5 tướng đều hiện.
    expect(within(card as HTMLElement).getAllByTestId('lineup-general')).toHaveLength(5)
  })
})
