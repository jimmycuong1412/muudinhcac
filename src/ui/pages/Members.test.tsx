import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import * as adminApi from '../admin/admin-api'
import type { AdminProfile } from '../admin/admin-api'
import * as api from '../api'
import { gameData } from '../data'
import { visibleGenerals } from '../hiddenGenerals'
import { store } from '../store'
import { Members } from './Members'

vi.mock('../api', async (original) => ({ ...(await original<typeof api>()), listMembers: vi.fn() }))
vi.mock('../admin/admin-api')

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
    fireEvent.click(within(await row('Ánh')).getByRole('button', { name: 'Ánh' }))
    expect(onOpen).toHaveBeenCalledWith('a')
  })

  it('mỗi người có nút nhắn riêng mở khung chat, trừ chính mình', async () => {
    show()
    await row('Ánh')
    // Biểu tượng nằm ngay trong thẻ của người đó.
    fireEvent.click(within(await row('Ánh')).getByRole('button', { name: 'Nhắn riêng Ánh' }))
    expect(store.get()).toMatchObject({ chatOpen: true, chatRoom: 'a' })
    expect(onOpen).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Nhắn riêng Lan' })).not.toBeInTheDocument()
  })

  it('máy chủ lỗi thì báo lỗi', async () => {
    vi.mocked(api.listMembers).mockRejectedValue(new Error('Chưa đăng nhập'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa đăng nhập')
  })
})

describe('Thành viên: admin quản lý ngay trên danh sách', () => {
  const base = { createdAt: 0, updatedAt: 0, generals: 0, tactics: 0, locked: false, isAdmin: false, isOwner: false, isSelf: false }
  const profiles: AdminProfile[] = [
    { ...base, id: 'a', name: 'Ánh' },
    { ...base, id: 'l', name: 'Lan', isAdmin: true, isSelf: true },
  ]

  beforeEach(() => {
    vi.mocked(adminApi.listProfiles).mockReset().mockResolvedValue({ profiles })
    vi.mocked(adminApi.setProfilePin).mockReset().mockResolvedValue({ ok: true })
    vi.mocked(adminApi.removeProfile).mockReset().mockResolvedValue({ ok: true })
  })
  const asAdmin = () => store.setProfile({ id: 'l', name: 'Lan', isAdmin: true })

  it('thành viên thường không có nút quản lý và không gọi API admin', async () => {
    store.setProfile({ id: 'l', name: 'Lan', isAdmin: false })
    show()
    await row('Ánh')
    expect(screen.queryByRole('button', { name: 'Đặt PIN' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xoá' })).not.toBeInTheDocument()
    expect(adminApi.listProfiles).not.toHaveBeenCalled()
  })

  it('đặt lại PIN cho người khác; dòng của chính mình không có nút', async () => {
    asAdmin()
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Đặt PIN' }))
    const pin = (screen.getByLabelText('PIN mới (4 số)') as HTMLInputElement).value
    fireEvent.click(screen.getByRole('button', { name: 'Lưu PIN' }))
    expect(adminApi.setProfilePin).toHaveBeenCalledWith('a', pin)
    expect(await screen.findByText(`Đã đặt PIN mới cho Ánh: ${pin}. Hãy nhắn riêng số này cho họ.`)).toBeInTheDocument()
  })

  it('xoá phải gõ đúng tên; xong thì tải lại danh sách', async () => {
    asAdmin()
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Xoá' }))
    const confirm = screen.getByRole('button', { name: 'Xoá hẳn' })
    expect(confirm).toBeDisabled()
    vi.mocked(api.listMembers).mockResolvedValue({ members: [members[1]] })
    fireEvent.change(screen.getByLabelText('Gõ "Ánh" để xoá'), { target: { value: 'Ánh' } })
    fireEvent.click(confirm)
    expect(adminApi.removeProfile).toHaveBeenCalledWith('a')
    expect(await screen.findByText('Đã xoá Ánh.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByTestId('member-row')).toHaveLength(1))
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
    expect(screen.queryByRole('button', { name: /Chia sẻ/ })).not.toBeInTheDocument()
  })

  it('"Nhắn riêng" mở khung chat với người đó; trang của chính mình không có', async () => {
    show('a')
    fireEvent.click(await screen.findByRole('button', { name: 'Nhắn riêng' }))
    expect(store.get()).toMatchObject({ chatOpen: true, chatRoom: 'a' })
    cleanup()
    show('l')
    await screen.findByRole('heading', { name: /Lan/ })
    expect(screen.queryByRole('button', { name: 'Nhắn riêng' })).not.toBeInTheDocument()
  })

  it('người chỉ có một tướng thì không ghép được đội nào', async () => {
    show('a')
    await screen.findByRole('heading', { name: /Ánh/ })
    expect(screen.queryByTestId('meta-team-card')).not.toBeInTheDocument()
  })
})
