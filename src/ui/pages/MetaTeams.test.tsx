import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import type { MetaTeam } from '../../engine/types'
import { store } from '../store'
import { teamGroups } from '../teamTwins'
import { MetaTeams, missingCount, teamOwnership } from './MetaTeams'
import { gameData } from '../data'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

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
  it('mặc định ẩn đội còn thiếu; bỏ tick thì hiện lại, thứ còn thiếu tô đỏ thay cho dòng chữ', () => {
    render(<MetaTeams data={gameData} inventory={['tao-thao']} />)
    const hiddenCount = screen.getAllByTestId('meta-team-card').length
    fireEvent.click(screen.getByLabelText('Ẩn đội còn thiếu'))
    expect(screen.getAllByTestId('meta-team-card').length).toBeGreaterThan(hiddenCount)
    expect(screen.getAllByText('Tào Tháo')[0]).toHaveClass('tb-lack')
    expect(screen.queryByText(/^thiếu:/)).toBeNull()
  })
})

describe('cộng điểm nằm trong mục Chi tiết', () => {
  const show = (t: MetaTeam) =>
    render(<MetaTeams data={{ ...gameData, metaTeams: [t] }} />)

  it('tướng không có thông tin phụ nào khác vẫn có Chi tiết để chứa cộng điểm', () => {
    show(team([{}]))
    const line = screen.getByText('Cộng điểm: Toàn Trí')
    expect(line.closest('details')).not.toBeNull()
    expect(line.closest('details')!.open).toBe(false)
  })

  it('không có cộng điểm lẫn thông tin phụ thì không hiện Chi tiết', () => {
    show(team([{ statPlan: '' }]))
    expect(screen.queryByText('Chi tiết')).not.toBeInTheDocument()
    expect(screen.queryByText(/Cộng điểm/)).not.toBeInTheDocument()
  })
})

describe('tô màu theo kho khi xem đội', () => {
  const two = { primaryVi: 'Chính', primaryId: 'a0', alternatesVi: ['Phụ'], alternateIds: ['alt'] }
  const unknown = { primaryVi: 'Chưa rõ', primaryId: null, alternatesVi: [], alternateIds: [] }

  function showAll(inventory: string[], inventoryTactics: string[]) {
    const t = team([{ tactic1: two, tactic2: unknown }, {}])
    render(<MetaTeams data={{ ...gameData, metaTeams: [t] }} inventory={inventory} inventoryTactics={inventoryTactics} />)
    const toggle = screen.getByRole('checkbox', { name: /Ẩn đội còn thiếu/ })
    if ((toggle as HTMLInputElement).checked) fireEvent.click(toggle)
  }

  it('tướng và chiến pháp đã có màu xanh, còn thiếu màu đỏ, xét riêng từng lựa chọn', () => {
    showAll(['g0'], ['a0'])
    expect(screen.getByText('Tướng 0')).toHaveClass('tb-lack')
    expect(screen.getByText('Tướng 1')).toHaveClass('tb-have')
    expect(screen.getByText('Chính')).toHaveClass('tb-lack')
    expect(screen.getByText('Phụ')).toHaveClass('tb-have')
    expect(screen.getByText('Chính')).toHaveAttribute('title', 'còn thiếu')
  })

  it('mục chưa gắn được id thì không tô màu', () => {
    showAll([], [])
    const el = screen.getByText('Chưa rõ')
    expect(el).not.toHaveClass('tb-have')
    expect(el).not.toHaveClass('tb-lack')
  })
})

describe('bấm tên tướng', () => {
  it('mở trang thông tin tướng, kể cả tướng thay thế', () => {
    const [a, b] = gameData.generals
    const t = team([
      { generalId: a.id, generalNameVi: a.nameVi, extraNamesVi: [b.nameVi] },
      { generalId: null, generalNameVi: 'Chưa rõ tướng' },
    ])
    render(<MetaTeams data={{ ...gameData, metaTeams: [t] }} />)
    expect(screen.getByRole('link', { name: a.nameVi })).toHaveAttribute('href', `#/tuong/${a.id}`)
    expect(screen.getByRole('link', { name: b.nameVi })).toHaveAttribute('href', `#/tuong/${b.id}`)
    expect(screen.queryByRole('link', { name: 'Chưa rõ tướng' })).not.toBeInTheDocument()
  })
})

describe('MetaTeams — tải ảnh', () => {
  it('mọi ảnh trên trang chỉ tải khi cuộn tới', () => {
    const { container } = render(<MetaTeams data={gameData} />)
    const imgs = [...container.querySelectorAll('img')]
    expect(imgs.length).toBeGreaterThan(0)
    expect(imgs.filter((i) => i.getAttribute('loading') !== 'lazy')).toEqual([])
  })
})

describe('MetaTeams — đội gần ghép được nhất', () => {
  it('đếm tướng thiếu và chiến pháp không còn lựa chọn nào, chiến pháp trùng chỉ tính một lần', () => {
    const t = team([{}, { tactic1: choice('a0') }, { tactic1: choice('x', ['y']) }])
    expect(missingCount(t, new Set(), new Set())).toBe(0)
    expect(missingCount(t, new Set(['g0', 'g1']), new Set(['a0', 'x']))).toBe(3)
  })

  const general = gameData.metaTeams.find((t) => t.season === 1)!.members[0].generalId!
  // Mỗi đội một thẻ; các cách ghép S1 cùng thiếu chỉ đúng tướng này nên lấy cách chính.
  const s1 = teamGroups(gameData.metaTeams).map(([t]) => t).filter((t) => t.season === 1)
  const missing = (t: MetaTeam) => missingCount(t, new Set([general]), new Set())
  const chooseSort = () => fireEvent.change(screen.getByLabelText('Xếp theo'), { target: { value: 'missing' } })
  const titles = () =>
    screen.getAllByTestId('meta-team-card').map((c) => within(c).getByRole('heading', { level: 3 }).textContent)

  it('xếp "Thiếu ít nhất" hiện mọi đội, thiếu ít đứng trước, giữ thứ tự cũ khi bằng nhau', () => {
    render(<MetaTeams data={gameData} inventory={[general]} />)
    chooseSort()
    expect(titles()).toEqual([...s1].sort((a, b) => missing(a) - missing(b)).map((t) => t.nameVi))
    expect(screen.getByLabelText('Ẩn đội còn thiếu')).toBeDisabled()
  })

  it('đội còn thiếu có nhãn số món thiếu; đội ghép được thì không', () => {
    render(<MetaTeams data={gameData} inventory={[general]} />)
    expect(screen.queryByText(/^thiếu \d+$/)).toBeNull()
    chooseSort()
    expect(screen.getAllByText(/^thiếu \d+$/)).toHaveLength(s1.filter((t) => missing(t) > 0).length)
  })

  it('kho chưa đánh dấu thiếu gì thì chỉ cách dùng', () => {
    render(<MetaTeams data={gameData} />)
    expect(screen.queryByText(/bỏ chọn tướng và chiến pháp/)).toBeNull()
    chooseSort()
    expect(screen.getByText(/bỏ chọn tướng và chiến pháp/)).toBeInTheDocument()
  })
})

describe('MetaTeams — nên kiếm gì', () => {
  const gen = (i: number) => gameData.generals[i]
  const one = (id: string, tier: string, i: number, season: 1 | 2 = 1): MetaTeam => {
    const [a, b] = gameData.tactics.map((x) => choice(x.id))
    const t = team([{ generalId: gen(i).id, generalNameVi: gen(i).nameVi, tactic1: a, tactic2: b }])
    return { ...t, id, nameVi: id, tier, season }
  }
  const metaTeams = [one('Có rồi', 'T0', 0), one('Một', 'T0', 1), one('Hai', 'T1', 1), one('Ba', 'T1', 2), one('Bốn', 'T1', 3), one('Năm', 'T2', 4), one('S2', 'T0', 5, 2)]
  const lack = [1, 2, 3, 4, 5].map((i) => gen(i).id)
  const show = (over: Partial<Parameters<typeof MetaTeams>[0]> = {}) =>
    render(<MetaTeams data={{ ...gameData, metaTeams }} inventory={lack} {...over} />)
  const strip = () => screen.queryByRole('group', { name: 'Nên kiếm' })
  const chips = () => within(strip()!).getAllByRole('button').map((b) => b.textContent)
  const titles = () => screen.queryAllByTestId('meta-team-card').map((c) => within(c).getByRole('heading', { level: 3 }).textContent)
  beforeEach(() => store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false }))
  afterEach(() => store.setProfile(null))

  it('hiện 3 món lợi nhất của mùa đang chọn, "Xem thêm" ra phần còn lại', () => {
    show()
    expect(chips()).toEqual([`${gen(1).nameVi} +2 đội`, `${gen(2).nameVi} +1 đội`, `${gen(3).nameVi} +1 đội`, 'Xem thêm'])
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm' }))
    expect(chips()).toEqual([`${gen(1).nameVi} +2 đội`, `${gen(2).nameVi} +1 đội`, `${gen(3).nameVi} +1 đội`, `${gen(4).nameVi} +1 đội`, 'Thu gọn'])
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    expect(chips()).toEqual([`${gen(5).nameVi} +1 đội`])
  })

  it('bấm một món: chỉ hiện các đội nó mở ra dù đang ẩn đội còn thiếu; bấm lại thì về như cũ', () => {
    show()
    expect(titles()).toEqual(['Có rồi'])
    const chip = () => screen.getByRole('button', { name: `${gen(1).nameVi} +2 đội` })
    fireEvent.click(chip())
    expect(chip()).toHaveAttribute('aria-pressed', 'true')
    expect(titles()).toEqual(['Một', 'Hai'])
    expect(screen.getByText(`2 đội ghép được nếu có thêm ${gen(1).nameVi}`)).toBeInTheDocument()
    fireEvent.click(chip())
    expect(titles()).toEqual(['Có rồi'])
  })

  it('lọc hạng thì chỉ gợi ý món mở đội hạng đó; đổi bộ lọc thì thôi xem theo món', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: `${gen(1).nameVi} +2 đội` }))
    fireEvent.change(screen.getByLabelText('Hạng'), { target: { value: 'T0' } })
    expect(chips()).toEqual([`${gen(1).nameVi} +1 đội`])
    expect(titles()).toEqual(['Có rồi'])
  })

  it('khách, kho chưa chỉnh hoặc xem kho người khác thì không gợi ý', () => {
    show({ inventory: [] })
    expect(strip()).not.toBeInTheDocument()
    cleanup()
    show({ readOnly: true })
    expect(strip()).not.toBeInTheDocument()
    cleanup()
    store.setProfile(null)
    show()
    expect(strip()).not.toBeInTheDocument()
  })
})

describe('MetaTeams — thẻ thu gọn trên điện thoại', () => {
  // Ẩn/hiện do CSS theo bề rộng màn; ở đây chỉ kiểm trạng thái mở của thẻ.
  it('nút "Xem chiến pháp" mở thẻ rồi đổi thành "Ẩn chiến pháp"', () => {
    render(<MetaTeams data={gameData} />)
    const card = screen.getAllByTestId('meta-team-card')[0]
    expect(card).not.toHaveClass('tb-open')
    const button = within(card).getByRole('button', { name: 'Xem chiến pháp' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(button)
    expect(card).toHaveClass('tb-open')
    expect(within(card).getByRole('button', { name: 'Ẩn chiến pháp' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('xem riêng một đội thì mở sẵn', () => {
    render(<MetaTeams data={gameData} teamId={gameData.metaTeams[0].id} />)
    expect(screen.getByTestId('meta-team-card')).toHaveClass('tb-open')
  })
})

describe('MetaTeams — nhãn chữ', () => {
  it('không còn nhãn "ghép được" — màu sắc đã thay thế', () => {
    render(<MetaTeams data={gameData} />)
    expect(screen.queryByText('ghép được')).not.toBeInTheDocument()
  })
})

describe('viền ảnh tướng theo phe', () => {
  it('đầu thẻ tướng mang data-faction; tướng không tra được thì không có', () => {
    const known = gameData.generals.find((g) => g.faction === 'Ngô')!
    const t = team([{ generalId: known.id, generalNameVi: known.nameVi }, { generalId: null, generalNameVi: 'Tướng lạ' }])
    render(<MetaTeams data={{ ...gameData, metaTeams: [t] }} />)
    const toggle = screen.getByRole('checkbox', { name: /Ẩn đội còn thiếu/ })
    if ((toggle as HTMLInputElement).checked) fireEvent.click(toggle)
    const head = (name: string) => screen.getByText(name).closest('.tb-meta-member-head')!
    expect(head(known.nameVi).getAttribute('data-faction')).toBe('Ngô')
    expect(head('Tướng lạ').hasAttribute('data-faction')).toBe(false)
  })
})
