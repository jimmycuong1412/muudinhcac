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
    const store = createStore({ profile: { id: 'Tào Tháo', name: 'Tào Tháo', isAdmin: false }, inventory: [] })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    vi.mocked(api.putInventory).mockResolvedValue({ generals: ['quan-vu'], tactics: [] })

    render(<Profile store={store} generals={generals} tactics={[]} />)

    // Chờ màn kho hiện + nạp kho xong (checkbox bật = owned).
    const row = await screen.findByTestId('inv-general-quan-vu')
    const checkbox = within(row).getByRole('checkbox') as HTMLInputElement
    await waitFor(() => expect(checkbox.disabled).toBe(false))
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

  it('(N1) tạo profile khi mất mạng (ApiError status 0) hiện thông báo kiểm tra mạng, không phải lỗi chung', async () => {
    vi.mocked(api.createProfile).mockRejectedValue(
      new ApiError('Không kết nối được máy chủ — kiểm tra mạng rồi thử lại.', 0),
    )
    const store = createStore()

    render(<Profile store={store} generals={generals} tactics={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tạo profile' }))
    fireEvent.change(screen.getByLabelText(/tên hiển thị/i), { target: { value: 'Tào Tháo' } })
    fireEvent.change(screen.getByLabelText(/^mã pin$/i), { target: { value: '1234' } })
    fireEvent.change(screen.getByLabelText(/nhắc lại|xác nhận/i), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo' }))

    expect(await screen.findByText(/không kết nối được máy chủ/i)).toBeInTheDocument()
    // KHÔNG hiện thông báo fallback chung chung.
    expect(screen.queryByText(/^Không tạo được profile$/)).toBeNull()
  })

  it('(N2) tạo profile trùng tên (409) hiện thông báo của máy chủ', async () => {
    vi.mocked(api.createProfile).mockRejectedValue(new ApiError('Tên đã có người dùng', 409))
    const store = createStore()

    render(<Profile store={store} generals={generals} tactics={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tạo profile' }))
    fireEvent.change(screen.getByLabelText(/tên hiển thị/i), { target: { value: 'Jimmy' } })
    fireEvent.change(screen.getByLabelText(/^mã pin$/i), { target: { value: '1234' } })
    fireEvent.change(screen.getByLabelText(/nhắc lại|xác nhận/i), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo' }))

    expect(await screen.findByText(/tên đã có người dùng/i)).toBeInTheDocument()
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

  it('(M1) nạp kho ban đầu có quan-vu THIẾU → ô quan-vu bỏ tích; PUT đúng danh sách thiếu', async () => {
    const store = createStore({ profile: { id: 'Tào Tháo', name: 'Tào Tháo', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: ['quan-vu'], tactics: [] })
    vi.mocked(api.putInventory).mockResolvedValue({ generals: ['quan-vu', 'trieu-van'], tactics: [] })

    render(<Profile store={store} generals={generals} tactics={[]} />)

    // Nạp server: quan-vu THIẾU → KHÔNG tích; trieu-van có → tích.
    const quanVu = await screen.findByTestId('inv-general-quan-vu')
    await waitFor(() => {
      expect((within(quanVu).getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    })
    const trieuVan = screen.getByTestId('inv-general-trieu-van')
    expect((within(trieuVan).getByRole('checkbox') as HTMLInputElement).checked).toBe(true)

    // Bỏ tích trieu-van → danh sách THIẾU = cả hai, gửi CHÍNH XÁC (không nuốt quan-vu).
    fireEvent.click(within(trieuVan).getByRole('checkbox'))
    await waitFor(() => {
      expect(api.putInventory).toHaveBeenCalled()
    })
    const [missingGenerals, missingTactics] = vi.mocked(api.putInventory).mock.calls.at(-1)!
    expect([...missingGenerals].sort()).toEqual(['quan-vu', 'trieu-van'])
    expect(missingTactics ?? []).toEqual([])
  })

  it('(I1) tactic THIẾU từ server được giữ; toggle general KHÔNG ghi đè tactics', async () => {
    const store = createStore({ profile: { id: 'Tào Tháo', name: 'Tào Tháo', isAdmin: false } })
    const tactics = [{ id: 'hoa-công', nameVi: 'Hoả Công' }] as unknown as Parameters<typeof Profile>[0]['tactics']
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: ['hoa-công'] })
    vi.mocked(api.putInventory).mockResolvedValue({ generals: ['quan-vu'], tactics: ['hoa-công'] })

    render(<Profile store={store} generals={generals} tactics={tactics} />)

    // Chờ nạp xong: tactic THIẾU không tích.
    const tacticRow = await screen.findByTestId('inv-tactic-hoa-công')
    await waitFor(() => {
      expect((within(tacticRow).getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    })

    // Toggle 1 general → PUT phải GIỮ tactic THIẾU, không gửi [].
    fireEvent.click(within(screen.getByTestId('inv-general-quan-vu')).getByRole('checkbox'))
    await waitFor(() => {
      expect(api.putInventory).toHaveBeenCalled()
    })
    const [, missingTactics] = vi.mocked(api.putInventory).mock.calls.at(-1)!
    expect(missingTactics).toEqual(['hoa-công'])
  })

  it('(I2) getInventory lỗi → báo lỗi + CHẶN chỉnh sửa, KHÔNG mặc định rỗng', async () => {
    const store = createStore({ profile: { id: 'Tào Tháo', name: 'Tào Tháo', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockRejectedValue(new ApiError('Lỗi mạng', 500))

    render(<Profile store={store} generals={generals} tactics={[]} />)

    // Hiện lỗi tải kho.
    expect(await screen.findByText(/không tải được kho|thử lại/i)).toBeInTheDocument()
    // Checkbox bị vô hiệu hoá → không cho chỉnh (tránh PUT đè server).
    const quanVu = screen.getByTestId('inv-general-quan-vu')
    expect((within(quanVu).getByRole('checkbox') as HTMLInputElement).disabled).toBe(true)
    // Dù có click cũng KHÔNG gọi putInventory.
    fireEvent.click(within(quanVu).getByRole('checkbox'))
    expect(api.putInventory).not.toHaveBeenCalled()
  })

  it('(I3) save lỗi → hiện "chưa lưu được"; logout lỗi vẫn clear phiên về màn đăng nhập', async () => {
    const store = createStore({ profile: { id: 'Tào Tháo', name: 'Tào Tháo', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    vi.mocked(api.putInventory).mockRejectedValue(new ApiError('Lỗi mạng', 500))
    vi.mocked(api.logout).mockRejectedValue(new ApiError('Lỗi mạng', 500))

    render(<Profile store={store} generals={generals} tactics={[]} />)

    const quanVu = await screen.findByTestId('inv-general-quan-vu')
    fireEvent.click(within(quanVu).getByRole('checkbox'))
    // Báo chưa lưu được.
    expect(await screen.findByText(/chưa lưu được/i)).toBeInTheDocument()

    // Logout lỗi mạng → vẫn về màn đăng nhập (clear local state).
    fireEvent.click(screen.getByRole('button', { name: /đăng xuất/i }))
    await waitFor(() => {
      expect(store.get().profile).toBeNull()
    })
  })

  it('(I3b) save 401 (hết phiên) → clear session, quay về màn đăng nhập', async () => {
    const store = createStore({ profile: { id: 'Tào Tháo', name: 'Tào Tháo', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    vi.mocked(api.putInventory).mockRejectedValue(new ApiError('Hết phiên', 401))

    render(<Profile store={store} generals={generals} tactics={[]} />)

    const quanVu = await screen.findByTestId('inv-general-quan-vu')
    fireEvent.click(within(quanVu).getByRole('checkbox'))
    await waitFor(() => {
      expect(store.get().profile).toBeNull()
    })
  })

  // Tướng nhiều phe để kiểm "chọn hết/bỏ hết" theo phe.
  const multiFaction: General[] = [
    gen({ id: 'trieu-van', nameVi: 'Triệu Vân', nameCn: '赵云', season: 1, faction: 'Thục' }),
    gen({ id: 'quan-vu', nameVi: 'Quan Vũ', nameCn: '关羽', season: 1, faction: 'Thục' }),
    gen({ id: 'tao-thao', nameVi: 'Tào Tháo', nameCn: '曹操', season: 1, faction: 'Ngụy' }),
  ]

  it('(B1) "Bỏ hết" tướng → PUT danh sách THIẾU = toàn bộ id tướng', async () => {
    const store = createStore({ profile: { id: 'A', name: 'A', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    vi.mocked(api.putInventory).mockResolvedValue({ generals: [], tactics: [] })

    render(<Profile store={store} generals={multiFaction} tactics={[]} />)

    const btn = await screen.findByTestId('inv-generals-none')
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(btn)

    await waitFor(() => expect(api.putInventory).toHaveBeenCalled())
    const [missingGenerals] = vi.mocked(api.putInventory).mock.calls.at(-1)!
    expect([...missingGenerals].sort()).toEqual(['quan-vu', 'tao-thao', 'trieu-van'])
  })

  it('(B2) "Chọn hết" sau khi thiếu → PUT danh sách THIẾU rỗng', async () => {
    const store = createStore({ profile: { id: 'A', name: 'A', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: ['quan-vu', 'tao-thao'], tactics: [] })
    vi.mocked(api.putInventory).mockResolvedValue({ generals: [], tactics: [] })

    render(<Profile store={store} generals={multiFaction} tactics={[]} />)

    const btn = await screen.findByTestId('inv-generals-all')
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(btn)

    await waitFor(() => expect(api.putInventory).toHaveBeenCalled())
    const [missingGenerals] = vi.mocked(api.putInventory).mock.calls.at(-1)!
    expect(missingGenerals).toEqual([])
  })

  it('(B3) "Bỏ hết" theo phe Thục chỉ đánh THIẾU tướng Thục, không chạm Ngụy', async () => {
    const store = createStore({ profile: { id: 'A', name: 'A', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    vi.mocked(api.putInventory).mockResolvedValue({ generals: [], tactics: [] })

    render(<Profile store={store} generals={multiFaction} tactics={[]} />)

    const btn = await screen.findByTestId('inv-faction-none-Thục')
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(btn)

    await waitFor(() => expect(api.putInventory).toHaveBeenCalled())
    const [missingGenerals] = vi.mocked(api.putInventory).mock.calls.at(-1)!
    expect([...missingGenerals].sort()).toEqual(['quan-vu', 'trieu-van'])
    expect(missingGenerals).not.toContain('tao-thao')
  })

  it('(B4) tướng hiện theo nhóm phe (Ngụy và Thục có mặt)', async () => {
    const store = createStore({ profile: { id: 'A', name: 'A', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })

    render(<Profile store={store} generals={multiFaction} tactics={[]} />)

    expect(await screen.findByTestId('inv-faction-Thục')).toBeInTheDocument()
    expect(screen.getByTestId('inv-faction-Ngụy')).toBeInTheDocument()
    // Tào Tháo (Ngụy) phải nằm trong nhóm Ngụy.
    expect(within(screen.getByTestId('inv-faction-Ngụy')).getByTestId('inv-general-tao-thao')).toBeInTheDocument()
  })

  it('(B5) tướng chưa có phe tách nhóm theo mùa, xếp sau các phe theo thứ tự mùa', async () => {
    const store = createStore({ profile: { id: 'A', name: 'A', isAdmin: false } })
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    // Dữ liệu thật có faction null; cố ý đưa mùa 3 lên trước để kiểm thứ tự.
    const noFaction = null as unknown as General['faction']
    const list: General[] = [
      gen({ id: 'nhac-tien', nameVi: 'Nhạc Tiến', nameCn: '', season: 3, faction: noFaction }),
      gen({ id: 'chan-lac', nameVi: 'Chân Lạc', nameCn: '', season: 1, faction: noFaction }),
      gen({ id: 'luc-ton', nameVi: 'Lục Tốn', nameCn: '', season: 2, faction: noFaction }),
      ...multiFaction,
    ]

    render(<Profile store={store} generals={list} tactics={[]} />)

    expect(await screen.findByTestId('inv-faction-Tướng SS1')).toBeInTheDocument()
    expect(within(screen.getByTestId('inv-faction-Tướng SS2')).getByTestId('inv-general-luc-ton')).toBeInTheDocument()
    const order = screen.getAllByTestId(/^inv-faction-(?!all|none)/).map((e) => e.getAttribute('data-testid'))
    expect(order).toEqual([
      'inv-faction-Ngụy',
      'inv-faction-Thục',
      'inv-faction-Tướng SS1',
      'inv-faction-Tướng SS2',
      'inv-faction-Tướng SS3',
    ])
  })

  it('(A1) đăng nhập xong lấy cờ isAdmin từ /api/me vào profile', async () => {
    vi.mocked(api.login).mockResolvedValue({ token: 't', name: 'jimmy' })
    vi.mocked(api.getInventory).mockResolvedValue({ generals: [], tactics: [] })
    vi.mocked(api.getMe).mockResolvedValue({
      name: 'jimmy',
      inventory: { generals: [], tactics: [] },
      teamSets: [],
      isAdmin: true,
    })
    const store = createStore()

    render(<Profile store={store} generals={generals} tactics={[]} />)
    fireEvent.change(screen.getByLabelText(/tên hiển thị/i), { target: { value: 'jimmy' } })
    fireEvent.change(screen.getByLabelText(/^mã pin$/i), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Vào' }))

    await waitFor(() => expect(store.get().profile?.isAdmin).toBe(true))
  })
})
