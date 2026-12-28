import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import * as adminApi from '../admin/admin-api'
import type { AdminProfile } from '../admin/admin-api'
import { AdminProfiles } from './AdminProfiles'

vi.mock('../admin/admin-api')

const base = { createdAt: Date.UTC(2026, 11, 22, 3), updatedAt: Date.UTC(2026, 11, 25, 3), generals: 0, tactics: 0, locked: false, isAdmin: false, isOwner: false, isSelf: false }
const rows: AdminProfile[] = [
  { ...base, id: 'o', name: 'Chủ', isAdmin: true, isOwner: true, generals: 72, tactics: 81 },
  { ...base, id: 'h', name: 'Phó', isAdmin: true, isSelf: true },
  { ...base, id: 'l', name: 'Lan', generals: 31, tactics: 20 },
  { ...base, id: 'm', name: 'Minh', locked: true },
]

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(adminApi.listProfiles).mockResolvedValue({ profiles: rows })
  for (const f of [adminApi.setProfilePin, adminApi.unlockProfile, adminApi.setProfileAdmin, adminApi.removeProfile])
    vi.mocked(f).mockResolvedValue({ ok: true })
})
afterEach(cleanup)

const row = async (name: string) =>
  (await screen.findByText(name, { selector: '.tb-card-name' })).closest<HTMLElement>('[data-testid="profile-row"]')!
const buttons = (el: HTMLElement) => within(el).queryAllByRole('button').map((b) => b.textContent)
const click = (el: HTMLElement, name: string) => fireEvent.click(within(el).getByRole('button', { name }))

describe('AdminProfiles', () => {
  it('liệt kê profile với số tướng, chiến pháp và nhãn trạng thái', async () => {
    render(<AdminProfiles />)
    expect((await row('Lan')).textContent).toContain('31 tướng · 20 chiến pháp')
    expect(within(await row('Chủ')).getByText('Chủ', { selector: '.tb-badge' })).toBeInTheDocument()
    expect(within(await row('Phó')).getByText('Admin', { selector: '.tb-badge' })).toBeInTheDocument()
    expect(within(await row('Minh')).getByText('Bị khoá')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Quản lý profile (4)' })).toBeInTheDocument()
  })

  it('nút theo quy tắc: chủ và chính mình không có nút nguy hiểm', async () => {
    render(<AdminProfiles />)
    expect(buttons(await row('Chủ'))).toEqual([])
    expect(buttons(await row('Phó'))).toEqual([])
    expect(buttons(await row('Lan'))).toEqual(['Đặt PIN', 'Cấp admin', 'Xoá'])
    expect(buttons(await row('Minh'))).toEqual(['Đặt PIN', 'Mở khoá', 'Cấp admin', 'Xoá'])
  })

  it('tìm theo tên, không cần dấu', async () => {
    render(<AdminProfiles />)
    await row('Lan')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm tên' }), { target: { value: 'pho' } })
    expect(screen.getAllByTestId('profile-row')).toHaveLength(1)
    expect(screen.getByText('Phó')).toBeInTheDocument()
  })

  it('đặt PIN: chỉ lưu được khi đủ 4 chữ số, xong thì báo và tải lại', async () => {
    render(<AdminProfiles />)
    const lan = await row('Lan')
    click(lan, 'Đặt PIN')
    const input = within(lan).getByLabelText('PIN mới (4 số)')
    const save = within(lan).getByRole('button', { name: 'Lưu PIN' })
    // Điền sẵn số ngẫu nhiên: để 1234 thì ai cũng vào đọc được tin riêng của họ.
    expect((input as HTMLInputElement).value).toMatch(/^\d{4}$/)
    expect(input).not.toHaveValue('1234')
    fireEvent.change(input, { target: { value: '12a' } })
    expect(save).toBeDisabled()
    fireEvent.change(input, { target: { value: '5678' } })
    fireEvent.click(save)
    expect(adminApi.setProfilePin).toHaveBeenCalledWith('l', '5678')
    expect(await screen.findByText('Đã đặt PIN mới cho Lan: 5678. Hãy nhắn riêng số này cho họ.')).toBeInTheDocument()
    expect(adminApi.listProfiles).toHaveBeenCalledTimes(2)
  })

  it('xoá: phải gõ đúng tên mới bấm được', async () => {
    render(<AdminProfiles />)
    const lan = await row('Lan')
    click(lan, 'Xoá')
    const confirm = within(lan).getByRole('button', { name: 'Xoá hẳn' })
    const input = within(lan).getByLabelText('Gõ "Lan" để xoá')
    fireEvent.change(input, { target: { value: 'lan' } })
    expect(confirm).toBeDisabled()
    expect(adminApi.removeProfile).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: 'Lan' } })
    fireEvent.click(confirm)
    expect(adminApi.removeProfile).toHaveBeenCalledWith('l')
    expect(await screen.findByText('Đã xoá Lan.')).toBeInTheDocument()
  })

  it('cấp admin hỏi xác nhận; huỷ thì không gọi gì', async () => {
    render(<AdminProfiles />)
    const lan = await row('Lan')
    click(lan, 'Cấp admin')
    click(lan, 'Huỷ')
    expect(adminApi.setProfileAdmin).not.toHaveBeenCalled()
    click(lan, 'Cấp admin')
    click(lan, 'Đồng ý')
    expect(adminApi.setProfileAdmin).toHaveBeenCalledWith('l', true)
    expect(await screen.findByText('Đã cấp quyền admin cho Lan.')).toBeInTheDocument()
  })

  it('mở khoá làm ngay', async () => {
    render(<AdminProfiles />)
    click(await row('Minh'), 'Mở khoá')
    expect(adminApi.unlockProfile).toHaveBeenCalledWith('m')
    expect(await screen.findByText('Đã mở khoá Minh.')).toBeInTheDocument()
  })

  it('máy chủ từ chối thì hiện lỗi của máy chủ', async () => {
    vi.mocked(adminApi.unlockProfile).mockRejectedValue(new Error('Không tìm thấy profile'))
    render(<AdminProfiles />)
    click(await row('Minh'), 'Mở khoá')
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy profile')
  })
})
