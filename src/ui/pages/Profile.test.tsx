import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import type { General } from '../../engine/types'

// MOCK toàn bộ client api — test KHÔNG chạm mạng.
vi.mock('../api', () => ({
  createProfile: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  getMe: vi.fn(),
  getInventory: vi.fn(),
  putInventory: vi.fn(),
  getTeamSets: vi.fn(),
  putTeamSets: vi.fn(),
  changePin: vi.fn(),
  getToken: vi.fn(() => null),
  ApiError: class ApiError extends Error {
    status: number
    locked?: boolean
    remainingMs?: number
    constructor(message: string, status: number, extra?: { locked?: boolean; remainingMs?: number }) {
      super(message)
      this.name = 'ApiError'
      this.status = status
      this.locked = extra?.locked
      this.remainingMs = extra?.remainingMs
    }
  },
}))

import * as api from '../api'
import { Profile } from './Profile'
import { createStore } from '../store'

const ApiError = (api as unknown as { ApiError: typeof Error & (new (...a: unknown[]) => Error) }).ApiError

afterEach(cleanup)
beforeEach(() => {
  // resetAllMocks: xoá cả implementation (mockResolvedValue/mockReturnValue) để
  // trạng thái mock KHÔNG rò rỉ giữa các test (vd getToken='tok' từ test trước).
  vi.resetAllMocks()
})

function gen(partial: Partial<General> & Pick<General, 'id' | 'nameVi' | 'nameCn' | 'season' | 'faction'>): General {
  return {
    troopTypes: ['Kỵ'],
    quality: 'Cam',
    stats: {
      voLuc: { base: 100, growth: 2 },
      triLuc: { base: 80, growth: 1 },
      thongSoai: { base: 90, growth: 1.5 },
      tocDo: { base: 70, growth: 1.2 },
    },
    selfTacticId: `self-${partial.id}`,
    bondIds: [],
    tier: 'T0',
    role: 'DPS',
    roleSource: 'meta',
    image: null,
    needsReview: false,
    ...partial,
  }
}

const generals: General[] = [
  gen({ id: 'trieu-van', nameVi: 'Triệu Vân', nameCn: '赵云', season: 1, faction: 'Thục' }),
  gen({ id: 'quan-vu', nameVi: 'Quan Vũ', nameCn: '关羽', season: 1, faction: 'Thục' }),
]

describe('Profile page', () => {
  it('(1) gửi form tạo profile gọi API với đúng tên + pin đã nhập', async () => {
    vi.mocked(api.createProfile).mockResolvedValue({ token: 't', name: 'Tào Tháo' })
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    vi.mocked(api.getTeamSets).mockResolvedValue({ teamSets: [] })
    const store = createStore()

    render(<Profile store={store} generals={generals} tactics={[]} />)

    // Chuyển sang chế độ tạo profile (tab).
    fireEvent.click(screen.getByRole('button', { name: 'Tạo profile' }))

    fireEvent.change(screen.getByLabelText(/tên hiển thị/i), { target: { value: 'Tào Tháo' } })
    fireEvent.change(screen.getByLabelText(/^mã pin$/i), { target: { value: '1234' } })
    fireEvent.change(screen.getByLabelText(/nhắc lại|xác nhận/i), { target: { value: '1234' } })

    fireEvent.click(screen.getByRole('button', { name: 'Tạo' }))

    await waitFor(() => {
      expect(api.createProfile).toHaveBeenCalledWith({ name: 'Tào Tháo', pin: '1234' })
    })
  })

  it('(2) màn kho mặc định chọn hết; bỏ 1 tướng thì putInventory nhận đúng id đó trong danh sách THIẾU', async () => {
    const store = createStore({ profile: { id: 'Tào Tháo', name: 'Tào Tháo' }, inventory: [] })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getMe).mockResolvedValue({
      name: 'Tào Tháo',
      inventory: { generals: [], tactics: [] },
      teamSets: [],
    })
    vi.mocked(api.putInventory).mockResolvedValue({ generals: ['quan-vu'], tactics: [] })

    render(<Profile store={store} generals={generals} tactics={[]} />)

    // Chờ màn kho hiện.
    const row = await screen.findByTestId('inv-general-quan-vu')
    const checkbox = within(row).getByRole('checkbox') as HTMLInputElement
    // Mặc định chọn hết = owned = checked.
    expect(checkbox.checked).toBe(true)

    // Bỏ chọn Quan Vũ → đánh dấu THIẾU.
    fireEvent.click(checkbox)

    await waitFor(() => {
      expect(api.putInventory).toHaveBeenCalled()
    })
    const arg = vi.mocked(api.putInventory).mock.calls[0][0]
    expect(arg).toContain('quan-vu')
    expect(arg).not.toContain('trieu-van')
  })

  it('(3) đăng nhập trả 429 đang khoá thì hiện thời gian còn lại', async () => {
    vi.mocked(api.login).mockRejectedValue(
      new ApiError('Profile đang bị khoá', 429, { locked: true, remainingMs: 5 * 60 * 1000 }),
    )
    const store = createStore()

    const { getByLabelText, getByRole, findByText } = render(
      <Profile store={store} generals={generals} tactics={[]} />,
    )

    // Mặc định đã ở tab đăng nhập. Nút submit tên "Vào".
    fireEvent.change(getByLabelText(/tên hiển thị/i), { target: { value: 'Tào Tháo' } })
    fireEvent.change(getByLabelText(/^mã pin$/i), { target: { value: '0000' } })
    fireEvent.click(getByRole('button', { name: 'Vào' }))

    // Hiện thời gian còn lại (5 phút).
    expect(await findByText(/5 phút|thử lại sau/i)).toBeInTheDocument()
  })
})
