import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, within, fireEvent, act, waitFor } from '@testing-library/react'
import App from '../App'
import { store } from './store'
import { gameData } from './data'

vi.mock('./GameDataContext', async (original) => ({
  ...(await original<typeof import('./GameDataContext')>()),
  GameDataProvider: ({ children }: { children: React.ReactNode }) => children,
  useGameData: () => gameData,
  useGameDataOr: (given: unknown, pick: (d: typeof gameData) => unknown) => given ?? pick(gameData),
}))

vi.mock('./chat/chat-api', async (original) => ({
  ...(await original<typeof import('./chat/chat-api')>()),
  getChat: vi.fn(async () => ({ needsPin: false, unread: 4, rooms: [{ with: 'all', name: null, unread: 4 }], members: [] })),
  pollRoom: vi.fn(async () => ({ messages: [], more: false, deleted: [], unread: 0, now: 1, blocked: null })),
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

  it('mỗi thẻ đội có nút chia sẻ', () => {
    render(<App />)
    const card = screen.getAllByTestId('meta-team-card')[0]
    const name = within(card).getByRole('heading', { level: 3 }).textContent!
    expect(within(card).getByRole('button', { name: `Chia sẻ đội ${name}` })).toBeInTheDocument()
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

describe('App — nút Quay lại', () => {
  const back = () => fireEvent.click(screen.getByRole('button', { name: '← Quay lại' }))
  const at = (hash: string) => waitFor(() => expect(window.location.hash).toBe(hash))
  const heading = (name: string) => screen.findByRole('heading', { level: 2, name })
  /** Bấm link đầu tiên có đường dẫn bắt đầu như vậy. */
  const follow = async (prefix: string) => {
    const link = document.querySelector(`a[href^="${prefix}"]`)!
    fireEvent.click(link)
    await at(link.getAttribute('href')!)
    await screen.findByRole('button', { name: '← Quay lại' })
  }

  it('mở chiến pháp từ trang Meta thì về lại Meta, còn nguyên mùa và bộ lọc', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Hạng' }), { target: { value: 'T0' } })
    const names = () => screen.getAllByTestId('meta-team-card').map((c) => c.textContent)
    const before = names()
    const expand = () => screen.getAllByRole('button', { name: /chiến pháp$/ })[0]
    fireEvent.click(expand())
    await follow('#/chien-phap/')
    back()
    await heading('Đội hình meta')
    expect(screen.getByRole('button', { name: 'S2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: 'Hạng' })).toHaveValue('T0')
    // Thẻ đội đang mở trên điện thoại vẫn mở.
    expect(expand()).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(expand())
    expect(names()).toEqual(before)
  })

  it('mở chiến pháp khi đang ở giữa trang thì cuộn lên đầu; đang ở đầu trang thì đứng yên', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect')
    try {
      window.history.replaceState(null, '', `/#/chien-phap/${gameData.tactics[0].id}`)
      rect.mockReturnValue({ top: 90 } as DOMRect)
      render(<App />)
      expect(scroll).not.toHaveBeenCalled()
      cleanup()
      rect.mockReturnValue({ top: -900 } as DOMRect)
      render(<App />)
      expect(scroll).toHaveBeenCalledWith()
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    }
  })

  it('đi nhiều bước thì lùi từng bước: Meta → tướng → chiến pháp', async () => {
    render(<App />)
    await follow('#/tuong/')
    const general = window.location.hash
    await follow('#/chien-phap/')
    back()
    await at(general)
    back()
    await heading('Đội hình meta')
  })

  it('mở từ danh sách Chiến pháp thì về danh sách, còn nguyên chữ đang tìm', async () => {
    window.history.replaceState(null, '', '/#/chien-phap')
    render(<App />)
    const search = () => screen.getByRole('searchbox')
    fireEvent.change(search(), { target: { value: 'a' } })
    fireEvent.click(screen.getAllByTestId('tactic-card')[0])
    back()
    await heading('Chiến pháp')
    expect(search()).toHaveValue('a')
  })

  it('mở thẳng bằng link thì không rời web mà về danh sách', async () => {
    window.history.replaceState(null, '', `/#/chien-phap/${gameData.tactics[0].id}`)
    render(<App />)
    back()
    await heading('Chiến pháp')
    expect(window.location.hash).toBe('#/chien-phap')
  })

  it('bấm tab trên menu là mở mới, không giữ bộ lọc cũ', async () => {
    render(<App />)
    const nav = within(screen.getByRole('navigation', { name: 'Điều hướng chính' }))
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    fireEvent.click(nav.getByRole('button', { name: 'Tướng' }))
    fireEvent.click(nav.getByRole('button', { name: 'Meta' }))
    expect(screen.getByRole('button', { name: 'S1' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('App — chép link đội', () => {
  it('bấm "Chép link" thì chép link có xem trước của đội đang mở', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    window.history.replaceState(null, '', `/#/doi/${encodeURIComponent(gameData.metaTeams[0].id)}`)
    render(<App />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Chép link' }))
    })
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/doi/${encodeURIComponent(gameData.metaTeams[0].id)}`,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Đã chép link')
  })
})

describe('App — chat', () => {
  const nav = () => within(screen.getByRole('navigation', { name: 'Điều hướng chính' }))
  const bubble = () => screen.queryByRole('button', { name: 'Chat, 4 tin chưa đọc' })
  const login = () => act(async () => store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false }))

  it('khách không có bong bóng; mở link chat thì được mời đăng nhập', () => {
    window.history.replaceState(null, '', '/#/chat')
    render(<App />)
    expect(bubble()).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    expect(window.location.hash).toBe('#/tai-khoan')
  })

  it('đổi trang thì khung vẫn mở, chữ đang gõ còn nguyên; ở mục Chat thì bong bóng ẩn', async () => {
    render(<App />)
    await login()
    expect(nav().getByRole('button', { name: 'Chat (4)' })).toBeInTheDocument()
    fireEvent.click(bubble()!)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Tin nhắn' }), { target: { value: 'dở dang' } })
    await act(async () => void fireEvent.click(nav().getByRole('button', { name: 'Chiến pháp' })))
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toHaveValue('dở dang')

    await act(async () => void fireEvent.click(nav().getByRole('button', { name: /^Chat/ })))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Chat' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toHaveValue('dở dang')
  })

  it('đăng xuất thì bong bóng và chữ đang gõ mất, tài khoản sau không thấy', async () => {
    render(<App />)
    await login()
    act(() => store.set({ chatOpen: true, chatRoom: 'all' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Tin nhắn' }), { target: { value: 'bí mật' } })
    act(() => store.setProfile(null))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await login()
    act(() => store.set({ chatOpen: true, chatRoom: 'all' }))
    expect(await screen.findByRole('textbox', { name: 'Tin nhắn' })).toHaveValue('')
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

  const justCreated = () => act(() => {
    store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false })
    store.set({ pinNotice: true })
  })

  it('vừa tạo profile thì nhắc PIN mặc định; "Đổi mã PIN" mở màn đổi PIN', async () => {
    render(<App />)
    justCreated()
    const dialog = screen.getByRole('dialog', { name: 'Đã tạo profile' })
    expect(dialog).toHaveTextContent('1234')
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi mã PIN' }))
    })
    expect(window.location.hash).toBe('#/tai-khoan/doi-pin')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('"Để sau" đóng lời nhắc; đăng xuất rồi vào tài khoản khác không còn nhắc', () => {
    render(<App />)
    justCreated()
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    justCreated()
    act(() => store.setProfile(null))
    login()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('đăng xuất từ menu: xoá phiên và tên trên thanh trên', async () => {
    render(<App />)
    login()
    await choose('Đăng xuất')
    expect(store.get().profile).toBeNull()
    expect(within(screen.getByTestId('profile-slot')).getByRole('button', { name: 'đăng nhập' })).toBeInTheDocument()
  })
})
