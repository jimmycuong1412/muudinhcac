import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import * as api from '../api'
import { gameData } from '../data'
import { visibleGenerals } from '../hiddenGenerals'
import { store } from '../store'
import { Members } from './Members'

vi.mock('../api', async (original) => ({ ...(await original<typeof api>()), listMembers: vi.fn() }))

const generals = visibleGenerals(gameData.generals)
const tactics = gameData.tactics.filter((t) => !t.isSelfOnly)
const [keepG, ...otherG] = generals
const [keepT, ...otherT] = tactics

const members: api.Member[] = [
  { id: 'a', name: 'Ánh', isSelf: false, inventory: { generals: otherG.map((g) => g.id), tactics: otherT.map((t) => t.id) } },
  { id: 'l', name: 'Lan', isSelf: true, inventory: { generals: [], tactics: [] } },
]

const onOpen = vi.fn()
const show = (memberId?: string, loggedIn = true) =>
  render(<Members data={gameData} memberId={memberId} loggedIn={loggedIn} onOpen={onOpen} onLogin={() => {}} />)

beforeEach(() => {
  vi.mocked(api.listMembers).mockReset().mockResolvedValue({ members })
  onOpen.mockReset()
})
afterEach(() => {
  cleanup()
  store.setProfile(null)
})

const row = async (name: string) => (await screen.findByText(name)).closest<HTMLElement>('[data-testid="member-row"]')!

describe('Thành viên: danh sách', () => {
  it('khách được mời đăng nhập, không gọi máy chủ', () => {
    show(undefined, false)
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument()
    expect(api.listMembers).not.toHaveBeenCalled()
  })

  it('tên, số tướng và chiến pháp; người chọn hết có nhãn "Chưa chỉnh kho"', async () => {
    show()
    expect((await row('Ánh')).textContent).toContain('1 tướng · 1 chiến pháp')
    expect((await row('Lan')).textContent).toContain(`${generals.length} tướng · ${tactics.length} chiến pháp`)
    expect(within(await row('Lan')).getByText('Chưa chỉnh kho')).toBeInTheDocument()
    expect(within(await row('Ánh')).queryByText('Chưa chỉnh kho')).not.toBeInTheDocument()
    expect(within(await row('Lan')).getByText('(bạn)')).toBeInTheDocument()
  })

  it('tìm không dấu; bấm vào thì mở người đó', async () => {
    show()
    await row('Ánh')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm tên' }), { target: { value: 'anh' } })
    expect(screen.getAllByTestId('member-row')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Ánh/ }))
    expect(onOpen).toHaveBeenCalledWith('a')
  })

  it('máy chủ lỗi thì báo lỗi', async () => {
    vi.mocked(api.listMembers).mockRejectedValue(new Error('Chưa đăng nhập'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa đăng nhập')
  })
})

describe('Thành viên: một người', () => {
  const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

  it('id lạ → không tìm thấy', async () => {
    show('khong-co')
    expect(await screen.findByText('Không tìm thấy thành viên này.')).toBeInTheDocument()
  })

  it('Tướng và Chiến pháp chỉ hiện thứ người đó có, không có ô chọn', async () => {
    show('a')
    await screen.findByRole('heading', { name: /Ánh/ })
    tab('Tướng')
    expect(screen.getAllByTestId('member-general')).toHaveLength(1)
    expect(screen.getByText(keepG.nameVi)).toBeInTheDocument()
    tab('Chiến pháp')
    expect(screen.getAllByTestId('member-tactic')).toHaveLength(1)
    expect(screen.getByText(keepT.nameVi)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('Đội ghép được tính theo kho người đó, admin cũng không có nút sửa', async () => {
    store.setProfile({ id: 'x', name: 'x', isAdmin: true })
    show('l')
    await screen.findByRole('heading', { name: /Lan/ })
    expect(screen.getAllByTestId('meta-team-card').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /^Sửa/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm đội' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Link đội/ })).not.toBeInTheDocument()
  })

  it('người chỉ có một tướng thì không ghép được đội nào', async () => {
    show('a')
    await screen.findByRole('heading', { name: /Ánh/ })
    expect(screen.queryByTestId('meta-team-card')).not.toBeInTheDocument()
  })
})
