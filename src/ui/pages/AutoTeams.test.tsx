import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import type { MetaTeam, TacticChoice } from '../../engine/types'
import { gameData } from '../data'
import { store } from '../store'
import { MetaTeamSets } from './MetaTeamSets'

afterEach(() => {
  cleanup()
  localStorage.clear()
  store.setProfile(null)
})

const [g1, g2, g3] = gameData.generals
const tactics = gameData.tactics.filter((t) => !t.isSelfOnly)
const choice = (...list: { id: string; nameVi: string }[]): TacticChoice => ({
  primaryVi: list[0].nameVi,
  primaryId: list[0].id,
  alternatesVi: list.slice(1).map((t) => t.nameVi),
  alternateIds: list.slice(1).map((t) => t.id),
})
function team(nameVi: string, tier: string, g: { id: string; nameVi: string }, a: TacticChoice, b: TacticChoice, season: 1 | 2 | 3 = 1): MetaTeam {
  return {
    id: nameVi, season, seasonSheet: 'S', index: 1, nameVi, tier, needsReview: false,
    formation: { primaryVi: 'Hình Quạt', alternatesVi: [], primaryId: null },
    members: [{ generalId: g.id, generalNameVi: g.nameVi, tactic1: a, tactic2: b, statPlan: '' }],
  }
}
const [t0, t1, t2, t3, t4, t5, t6] = tactics
const metaTeams = [
  team('Đội Một', 'T0', g1, choice(t0, t6), choice(t1)),
  team('Đội Hai', 'T1', g2, choice(t2), choice(t3)),
  team('Đội Ba', 'T1', g1, choice(t4), choice(t5)),
  team('Đội S2', 'T0', g3, choice(t0), choice(t1), 2),
]
const show = (inventory: string[] = [], inventoryTactics: string[] = []) =>
  render(<MetaTeamSets data={{ ...gameData, metaTeams }} inventory={inventory} inventoryTactics={inventoryTactics} />)
const names = () => screen.queryAllByTestId('auto-team').map((c) => within(c).getByRole('heading').textContent)
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('Xếp từ kho của tôi', () => {
  it('mở trang là thấy bộ đã xếp của mùa đang chọn; "Bộ có sẵn" ở mục bên cạnh', () => {
    show()
    expect(names()).toEqual(['Đội Một', 'Đội Hai'])
    expect(screen.getByText('Xếp được 2 đội, không trùng tướng hay chiến pháp nào.')).toBeInTheDocument()
    expect(screen.queryAllByTestId('meta-set')).toHaveLength(0)
    click('S2')
    expect(names()).toEqual(['Đội S2'])
    click('Bộ có sẵn')
    expect(screen.queryAllByTestId('meta-set').length).toBeGreaterThan(0)
    expect(names()).toEqual([])
  })

  it('đồ thay thế ghi rõ thay cho món gì; tên dẫn tới trang chi tiết', () => {
    show([], [t0.id])
    const card = screen.getAllByTestId('auto-team')[0]
    expect(within(card).getByText(t6.nameVi)).toHaveClass('tb-have')
    expect(within(card).getByText(g1.nameVi)).toHaveClass('tb-have')
    // Trên điện thoại thẻ không có lớp này sẽ gập phần chiến pháp.
    expect(card).toHaveClass('tb-open')
    expect(within(card).getByRole('link', { name: t6.nameVi })).toHaveAttribute('href', `#/chien-phap/${t6.id}`)
    expect(within(card).getByText(`thay ${t0.nameVi}`)).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: g1.nameVi })).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Đội Một' })).toHaveAttribute('href', `#/doi/${encodeURIComponent('Đội Một')}`)
  })

  it('Bỏ thì xếp lại, lấy lại được; Giữ thì luôn có mặt; nhớ khi mở lại, riêng từng mùa', () => {
    const { unmount } = show()
    click('Bỏ Đội Một')
    expect(names()).toEqual(['Đội Hai', 'Đội Ba'])
    click('Giữ Đội Ba')
    click('Dùng lại Đội Một')
    // Đội Ba đang được giữ và cùng tướng với Đội Một.
    expect(names()).toEqual(['Đội Hai', 'Đội Ba'])
    unmount()
    show()
    expect(names()).toEqual(['Đội Hai', 'Đội Ba'])
    expect(screen.getByRole('button', { name: 'Giữ Đội Ba' })).toHaveAttribute('aria-pressed', 'true')
    click('Giữ Đội Ba')
    expect(names()).toEqual(['Đội Một', 'Đội Hai'])
    click('S2')
    expect(names()).toEqual(['Đội S2'])
  })

  it('bỏ một đội là bỏ mọi cách ghép của đội đó', () => {
    const again = { ...team('Đội Một', 'T0', g1, choice(t4), choice(t5)), id: 'cách khác' }
    render(<MetaTeamSets data={{ ...gameData, metaTeams: [metaTeams[0], again, metaTeams[1]] }} />)
    expect(names()).toEqual(['Đội Một', 'Đội Hai'])
    click('Bỏ Đội Một')
    expect(names()).toEqual(['Đội Hai'])
    click('Dùng lại Đội Một')
    expect(names()).toEqual(['Đội Một', 'Đội Hai'])
  })

  it('kho chưa chỉnh: khách được nhắc đăng nhập, người đã đăng nhập được nhắc chỉnh kho', () => {
    show()
    expect(screen.getByText(/Đăng nhập rồi bỏ chọn/)).toBeInTheDocument()
    cleanup()
    store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false })
    show()
    expect(screen.getByText(/bạn chưa chỉnh kho/)).toBeInTheDocument()
    cleanup()
    show([g3.id])
    expect(screen.queryByText(/chưa chỉnh kho|Đăng nhập rồi/)).not.toBeInTheDocument()
  })

  it('không ghép được đội nào thì nói rõ', () => {
    show([g1.id, g2.id])
    expect(names()).toEqual([])
    expect(screen.getByText('Kho hiện tại chưa ghép đủ đội meta nào của mùa này.')).toBeInTheDocument()
  })
})

describe('Nên kiếm gì tiếp', () => {
  const section = () => screen.queryByRole('region', { name: 'Nên kiếm gì tiếp' })

  it('kể món và những đội mở thêm; đủ kho thì ẩn', () => {
    show([g1.id])
    expect(within(section()!).getByRole('link', { name: g1.nameVi })).toHaveAttribute('href', `#/tuong/${g1.id}`)
    expect(section()).toHaveTextContent('mở thêm 2 đội')
    expect(within(section()!).getByText(g1.nameVi)).toHaveClass('tb-lack')
    expect(within(section()!).getByRole('link', { name: /Đội Ba/ })).toBeInTheDocument()
    cleanup()
    show()
    expect(section()).not.toBeInTheDocument()
  })

  it('món giúp ra trận thêm đội đứng đầu, ghi rõ từ mấy lên mấy; đội đã bỏ thì không gợi ý', () => {
    // Có g2 → đã xếp được Đội Hai. Thêm g1 mở Đội Một/Đội Ba nên ra trận được 2 đội.
    show([g1.id])
    const first = () => within(section()!).getAllByRole('listitem')[0]
    expect(first()).toHaveTextContent('ra trận từ 1 lên 2 đội')
    cleanup()
    // Đội Bốn trùng tướng với Đội Hai: thêm chiến pháp chỉ mở thêm lựa chọn, không tăng số đội.
    const four = team('Đội Bốn', 'T0', g2, choice(t5), choice(t6))
    render(<MetaTeamSets data={{ ...gameData, metaTeams: [metaTeams[1], four] }} inventoryTactics={[t6.id]} />)
    expect(first()).toHaveTextContent('mở thêm 1 đội')
    expect(first()).not.toHaveTextContent('ra trận')
  })

  it('không món nào đứng một mình mà đủ thì hiện đội thiếu ít nhất', () => {
    show([g1.id, g2.id], [t0, t6, t1, t2, t3, t4].map((t) => t.id))
    expect(section()).toHaveTextContent('Chưa có món nào chỉ cần thêm một mình là đủ đội')
    expect(section()).toHaveTextContent(`Đội Ba T1 thiếu ${g1.nameVi}, ${t4.nameVi}`)
  })
})
