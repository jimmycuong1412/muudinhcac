import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, within, fireEvent, act } from '@testing-library/react'
import App from '../App'
import { store } from './store'
import { gameData } from './data'

vi.mock('./GameDataContext', async (original) => ({
  ...(await original<typeof import('./GameDataContext')>()),
  GameDataProvider: ({ children }: { children: React.ReactNode }) => children,
  useGameData: () => gameData,
  useGameDataOr: (given: unknown, pick: (d: typeof gameData) => unknown) => given ?? pick(gameData),
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  store.setProfile(null)
  window.history.replaceState(null, '', '/')
})

describe('App', () => {
  it('phiên khôi phục xong trước khi App kịp đăng ký nghe store vẫn hiện tên', async () => {
    // Đổi store đúng lúc component đầu tiên đăng ký (component con chạy effect trước App).
    const subscribe = store.subscribe.bind(store)
    vi.spyOn(store, 'subscribe').mockImplementationOnce((fn) => {
      store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false })
      return subscribe(fn)
    })
    render(<App />)
    const slot = screen.getByTestId('profile-slot')
    expect(await within(slot).findByRole('button', { name: 'Khoa' })).toBeInTheDocument()
  })
})

describe('App — đường dẫn riêng cho từng trang', () => {
  const nav = () => within(screen.getByRole('navigation', { name: 'Điều hướng chính' }))
  const heading = (name: string) => screen.getByRole('heading', { level: 2, name })

  it('mở thẳng link thì vào đúng trang', () => {
    window.history.replaceState(null, '', '/#/tuong')
    render(<App />)
    expect(heading('Tướng')).toBeInTheDocument()
  })

  it('bấm tab đổi đường dẫn, nút Back quay lại trang trước', async () => {
    render(<App />)
    fireEvent.click(nav().getByRole('button', { name: 'Tướng' }))
    expect(window.location.hash).toBe('#/tuong')
    fireEvent.click(nav().getByRole('button', { name: 'Khai hoang' }))
    expect(window.location.hash).toBe('#/khai-hoang')

    await act(async () => {
      window.history.back()
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(heading('Tướng')).toBeInTheDocument()
  })

  it('link một đội chỉ hiện đội đó, kể cả khi kho còn thiếu', () => {
    const team = gameData.metaTeams.find((t) => t.season === 2)!
    store.setInventory(team.members.flatMap((m) => (m.generalId ? [m.generalId] : [])))
    window.history.replaceState(null, '', `/#/doi/${encodeURIComponent(team.id)}`)
    render(<App />)
    expect(screen.getAllByTestId('meta-team-card')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 3, name: team.nameVi })).toBeInTheDocument()
    store.setInventory([])
  })

  it('link đội không tồn tại thì báo và cho về danh sách', () => {
    window.history.replaceState(null, '', '/#/doi/khong-co')
    render(<App />)
    expect(screen.getByText(/Không tìm thấy đội này/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Tất cả đội/ })).toHaveAttribute('href', '#/')
  })

  it('mỗi thẻ đội có link riêng', () => {
    render(<App />)
    const card = screen.getAllByTestId('meta-team-card')[0]
    const name = within(card).getByRole('heading', { level: 3 }).textContent!
    expect(within(card).getByRole('link', { name: `Link đội ${name}` }).getAttribute('href')).toMatch(/^#\/doi\/.+/)
  })

  it('ai cũng mở được trang Chiến pháp bằng link', () => {
    window.history.replaceState(null, '', '/#/chien-phap')
    render(<App />)
    expect(heading('Chiến pháp')).toBeInTheDocument()
  })

  it('tên chiến pháp trong thẻ đội dẫn tới chi tiết chiến pháp', () => {
    render(<App />)
    const card = screen.getAllByTestId('meta-team-card')[0]
    const link = within(card)
      .getAllByRole('link')
      .find((a) => a.getAttribute('href')!.startsWith('#/chien-phap/'))
    expect(link).toBeDefined()
  })
})

describe('App — chép link đội', () => {
  it('bấm "Chép link" thì chép đúng đường dẫn đang mở', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    window.history.replaceState(null, '', `/#/doi/${encodeURIComponent(gameData.metaTeams[0].id)}`)
    render(<App />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Chép link' }))
    })
    expect(writeText).toHaveBeenCalledWith(window.location.href)
    expect(screen.getByRole('status')).toHaveTextContent('Đã chép link')
  })
})

describe('App — menu tài khoản', () => {
  // Mỗi cú bấm phải là một lượt cập nhật riêng, menu mở rồi mới có mục để chọn.
  async function choose(item: string) {
    fireEvent.click(within(screen.getByTestId('profile-slot')).getByRole('button', { name: 'Khoa' }))
    fireEvent.click(screen.getByRole('button', { name: item }))
    await act(async () => {})
  }
  const login = () => act(() => store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false }))

  it('đi đến từng kho và màn đổi mã PIN, mỗi màn một đường dẫn', async () => {
    render(<App />)
    login()
    await choose('Kho chiến pháp')
    expect(window.location.hash).toBe('#/tai-khoan/chien-phap')
    expect(screen.getByRole('heading', { level: 2, name: 'Kho chiến pháp của Khoa' })).toBeInTheDocument()
    await choose('Đổi mã PIN')
    expect(window.location.hash).toBe('#/tai-khoan/doi-pin')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    })
    expect(window.location.hash).toBe('#/tai-khoan')
    expect(screen.getByRole('heading', { level: 2, name: 'Kho tướng của Khoa' })).toBeInTheDocument()
  })

  it('đăng xuất từ menu: xoá phiên và tên trên thanh trên', async () => {
    render(<App />)
    login()
    await choose('Đăng xuất')
    expect(store.get().profile).toBeNull()
    expect(within(screen.getByTestId('profile-slot')).getByRole('button', { name: 'đăng nhập' })).toBeInTheDocument()
  })
})
