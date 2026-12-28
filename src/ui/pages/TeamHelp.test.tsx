import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import * as api from '../api'
import { gameData } from '../data'
import { visibleGenerals } from '../hiddenGenerals'
import { emptyTeam, type HelpTeam } from '../../engine/helpTeams'
import { TeamHelp } from './TeamHelp'

vi.mock('../api', async (original) => ({
  ...(await original<typeof api>()),
  listHelp: vi.fn(),
  createHelp: vi.fn(),
  getHelp: vi.fn(),
  deleteHelp: vi.fn(),
  saveHelpBuild: vi.fn(),
  deleteHelpBuild: vi.fn(),
}))

const generals = visibleGenerals(gameData.generals)
const tactics = gameData.tactics.filter((t) => !t.isSelfOnly)
const [g1, g2, g3] = generals
const [t1, t2] = tactics
/** Kho người nhờ: chỉ có g1, g2 và t1, t2. */
const inventory = {
  generals: generals.filter((g) => g.id !== g1.id && g.id !== g2.id).map((g) => g.id),
  tactics: tactics.slice(2).map((t) => t.id),
}

const team = (generalId: string, note = '', tactic: string | null = null): HelpTeam => {
  const t = emptyTeam()
  t.members[0] = { generalId, tactics: [tactic, null] }
  t.note = note
  return t
}

const view = (isOwner: boolean, builds: api.HelpBuild[] = []): api.HelpView => ({
  request: { id: 'r1', note: 'cần đội S2', createdAt: 0, ownerName: 'Lan', isOwner },
  inventory,
  builds,
})
const build = (teams: HelpTeam[], isSelf = false): api.HelpBuild => ({
  helperId: 'b',
  helperName: 'Bình',
  isSelf,
  updatedAt: 0,
  teams,
})

const onOpen = vi.fn()
const show = (helpId?: string, loggedIn = true) =>
  render(
    <TeamHelp
      data={gameData}
      helpId={helpId}
      loggedIn={loggedIn}
      loginForm={<p>form đăng nhập</p>}
      onOpen={onOpen}
    />,
  )

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api.listHelp).mockResolvedValue({ requests: [{ id: 'r1', note: 'cần đội S2', createdAt: 0, builds: 2 }] })
  vi.mocked(api.createHelp).mockResolvedValue({ id: 'r2' })
  vi.mocked(api.deleteHelp).mockResolvedValue({ ok: true })
  vi.mocked(api.saveHelpBuild).mockResolvedValue({ ok: true })
  vi.mocked(api.deleteHelpBuild).mockResolvedValue({ ok: true })
})
afterEach(cleanup)

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
/** Khối của Đội n (các đội xếp dọc trên cùng một trang). */
const doi = (n: number) => within(screen.getByRole('region', { name: `Đội ${n}` }))
const select = (label: string, n = 1) => doi(n).getByRole('combobox', { name: label }) as HTMLSelectElement
const choose = (label: string, value: string, n = 1) => fireEvent.change(select(label, n), { target: { value } })
const values = (label: string, n = 1) => [...select(label, n).options].map((o) => o.value).filter(Boolean)

describe('Nhờ ghép đội: phiếu của tôi', () => {
  it('khách thấy form đăng nhập ngay tại link, không gọi máy chủ', () => {
    show('r1', false)
    expect(screen.getByText('form đăng nhập')).toBeInTheDocument()
    expect(api.getHelp).not.toHaveBeenCalled()
    expect(api.listHelp).not.toHaveBeenCalled()
  })

  it('tạo phiếu kèm lời nhắn rồi mở phiếu đó', async () => {
    show()
    await screen.findByText('2 bộ đội')
    fireEvent.change(screen.getByRole('textbox', { name: 'Lời nhắn' }), { target: { value: 'đội kỵ' } })
    click('Tạo phiếu')
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith('r2'))
    expect(api.createHelp).toHaveBeenCalledWith('đội kỵ')
  })

  it('xoá phiếu phải xác nhận', async () => {
    show()
    await screen.findByText('2 bộ đội')
    click('Xoá')
    expect(api.deleteHelp).not.toHaveBeenCalled()
    click('Xoá hẳn')
    await waitFor(() => expect(api.deleteHelp).toHaveBeenCalledWith('r1'))
  })
})

describe('Nhờ ghép đội: chủ phiếu xem', () => {
  it('thấy người ghép, đội, ghi chú; thứ không còn trong kho tô đỏ; không có ô chọn', async () => {
    vi.mocked(api.getHelp).mockResolvedValue(view(true, [build([team(g1.id, 'cộng tốc trước'), team(g3.id)])]))
    show('r1')
    expect(await screen.findByText('Bình')).toBeInTheDocument()
    expect(screen.getByText('cộng tốc trước')).toBeInTheDocument()
    expect(screen.getByText(g1.nameVi)).toHaveClass('tb-have')
    expect(screen.getByText(g3.nameVi)).toHaveClass('tb-lack')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chép link' })).toBeInTheDocument()
  })

  it('Chép link đưa link có xem trước riêng (không dùng dấu #)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    vi.mocked(api.getHelp).mockResolvedValue(view(true))
    show('r1')
    await screen.findByText(/Chưa ai ghép/)
    click('Chép link')
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/nho-ghep/r1`)
    expect(await screen.findByText('Đã chép link')).toBeInTheDocument()
    Reflect.deleteProperty(navigator, 'clipboard')
  })

  it('chưa ai ghép thì nhắc gửi link; xoá một bộ phải xác nhận', async () => {
    vi.mocked(api.getHelp).mockResolvedValue(view(true))
    const first = show('r1')
    expect(await screen.findByText(/Chưa ai ghép/)).toBeInTheDocument()
    first.unmount()

    vi.mocked(api.getHelp).mockResolvedValue(view(true, [build([team(g1.id)])]))
    show('r1')
    await screen.findByText('Bình')
    click('Xoá bộ này')
    click('Xoá hẳn')
    await waitFor(() => expect(api.deleteHelpBuild).toHaveBeenCalledWith('r1', 'b'))
  })
})

describe('Nhờ ghép đội: người giúp ghép', () => {
  beforeEach(() => {
    vi.mocked(api.getHelp).mockResolvedValue(view(false))
  })
  const open = async () => {
    show('r1')
    await screen.findByRole('heading', { name: /Ghép đội giúp: Lan/ })
  }

  it('chỉ chọn được thứ người nhờ có, không chọn trùng giữa các ô và các đội', async () => {
    await open()
    expect(screen.getByText(/cần đội S2/)).toBeInTheDocument()
    expect(values('Tướng 1').sort()).toEqual([g1.id, g2.id].sort())
    expect(select('Chiến pháp 1 của tướng 1')).toBeDisabled()
    choose('Tướng 1', g1.id)
    expect(values('Tướng 2')).toEqual([g2.id])
    expect(values('Chiến pháp 1 của tướng 1').sort()).toEqual([t1.id, t2.id].sort())
    choose('Chiến pháp 1 của tướng 1', t1.id)
    expect(values('Chiến pháp 2 của tướng 1')).toEqual([t2.id])

    click('+ Thêm đội')
    // Đội 2 nằm dưới Đội 1, cả hai cùng hiện.
    expect(select('Tướng 1', 1).value).toBe(g1.id)
    expect(values('Tướng 1', 2)).toEqual([g2.id])
  })

  it('lưu gửi đúng đội kèm ghi chú của từng đội', async () => {
    await open()
    choose('Tướng 1', g1.id)
    choose('Trận pháp', gameData.formations[0].id)
    choose('Binh chủng', 'Kỵ')
    fireEvent.change(screen.getByRole('textbox', { name: 'Ghi chú cho Đội 1' }), { target: { value: 'ghi chú 1' } })
    click('+ Thêm đội')
    choose('Tướng 1', g2.id, 2)
    fireEvent.change(screen.getByRole('textbox', { name: 'Ghi chú cho Đội 2' }), { target: { value: 'ghi chú 2' } })
    click('Lưu bộ đội')

    expect(await screen.findByText('Đã lưu')).toBeInTheDocument()
    expect(api.saveHelpBuild).toHaveBeenCalledWith('r1', [
      { ...team(g1.id, 'ghi chú 1'), formationId: gameData.formations[0].id, troopType: 'Kỵ' },
      team(g2.id, 'ghi chú 2'),
    ])
  })

  it('đội trống không được gửi; lưu lỗi thì báo và giữ nguyên đội', async () => {
    await open()
    click('Lưu bộ đội')
    expect(screen.getByRole('alert')).toHaveTextContent('Đội 1 chưa có tướng')
    expect(api.saveHelpBuild).not.toHaveBeenCalled()

    vi.mocked(api.saveHelpBuild).mockRejectedValue(new Error('Mất mạng'))
    choose('Tướng 1', g1.id)
    click('Lưu bộ đội')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Mất mạng'))
    expect(select('Tướng 1').value).toBe(g1.id)
  })

  it('mở lại thì sửa tiếp bộ của mình; thứ người nhờ đã bỏ vẫn hiện và ghi rõ', async () => {
    vi.mocked(api.getHelp).mockResolvedValue(view(false, [build([team(g3.id, 'cũ')], true)]))
    await open()
    expect(select('Tướng 1').value).toBe(g3.id)
    expect(select('Tướng 1').selectedOptions[0].textContent).toContain('không còn trong kho')
    expect(screen.getByRole('textbox', { name: 'Ghi chú cho Đội 1' })).toHaveValue('cũ')
  })

  it('tối đa 5 đội trên cùng trang, mỗi đội xoá riêng', async () => {
    await open()
    for (let i = 0; i < 4; i++) click('+ Thêm đội')
    expect(screen.getAllByRole('region', { name: /^Đội \d$/ })).toHaveLength(5)
    expect(screen.getByRole('button', { name: '+ Thêm đội' })).toBeDisabled()
    // Còn đội trống thì thêm nhanh vẫn dùng được (điền vào đội trống).
    expect(screen.getByRole('combobox', { name: 'Thêm nhanh đội meta' })).toBeEnabled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Ghi chú cho Đội 3' }), { target: { value: 'ba' } })
    fireEvent.click(doi(2).getByRole('button', { name: 'Xoá đội này' }))
    expect(screen.getAllByRole('region', { name: /^Đội \d$/ })).toHaveLength(4)
    expect(screen.getByRole('textbox', { name: 'Ghi chú cho Đội 2' })).toHaveValue('ba')
  })

  it('đủ 5 đội đều có tướng thì khoá thêm nhanh', async () => {
    vi.mocked(api.getHelp).mockResolvedValue(view(false, [build([1, 2, 3, 4, 5].map(() => team(g1.id)), true)]))
    show('r1')
    await screen.findByRole('heading', { name: /Ghép đội giúp/ })
    expect(screen.getByRole('combobox', { name: 'Thêm nhanh đội meta' })).toBeDisabled()
  })

  it('thêm nhanh đội meta: điền thứ người nhờ có vào đội trống, kể ra thứ còn thiếu', async () => {
    const choice = (id: string, name: string) => ({ primaryVi: name, alternatesVi: [], primaryId: id, alternateIds: [] })
    const metaMember = (g: (typeof generals)[number]) => ({
      generalId: g.id,
      generalNameVi: g.nameVi,
      tactic1: choice(t1.id, t1.nameVi),
      tactic2: choice(t2.id, t2.nameVi),
      statPlan: '',
    })
    const data = {
      ...gameData,
      metaTeams: [
        {
          ...gameData.metaTeams[0],
          id: 'thu',
          season: 1 as const,
          nameVi: 'Đội Thử',
          tier: 'T0',
          formation: { primaryVi: 'x', alternatesVi: [], primaryId: gameData.formations[0].id },
          members: [metaMember(g1), metaMember(g2), metaMember(g3)],
        },
      ],
    }
    render(<TeamHelp data={data} helpId="r1" loggedIn loginForm={null} onOpen={onOpen} />)
    await screen.findByRole('heading', { name: /Ghép đội giúp/ })
    const meta = screen.getByRole('combobox', { name: 'Thêm nhanh đội meta' }) as HTMLSelectElement
    expect([...meta.options].map((o) => o.textContent)).toContain('Đội Thử · T0 · thiếu 1')
    fireEvent.change(meta, { target: { value: 'thu' } })

    expect(screen.getAllByRole('region', { name: /^Đội \d$/ })).toHaveLength(1)
    expect(select('Tướng 1').value).toBe(g1.id)
    expect(select('Tướng 2').value).toBe(g2.id)
    expect(select('Tướng 3').value).toBe('')
    expect(select('Chiến pháp 1 của tướng 1').value).toBe(t1.id)
    expect(select('Trận pháp').value).toBe(gameData.formations[0].id)
    expect(meta.value).toBe('')
    expect(screen.getByRole('status')).toHaveTextContent(g3.nameVi)
    expect(screen.getByRole('textbox', { name: 'Ghi chú cho Đội 1' })).toHaveValue('Theo đội meta: Đội Thử (T0)')

    // Mọi thứ đã dùng hết ở Đội 1 nên không thêm được lần nữa.
    expect([...meta.options].find((o) => o.value === 'thu')).toBeDisabled()
  })

  it('phiếu đã xoá thì báo lỗi của máy chủ', async () => {
    vi.mocked(api.getHelp).mockRejectedValue(new Error('Không tìm thấy phiếu nhờ này'))
    show('r1')
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy phiếu nhờ này')
  })
})
