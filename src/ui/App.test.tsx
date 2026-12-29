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
  localStorage.clear()
})

/** Bấm một trang trên thanh điều hướng, mở nhóm chứa nó trước nếu cần. */
function openTab(name: string) {
  const nav = within(screen.getByRole('navigation', { name: 'Điều hướng chính' }))
  const group = ['Meta', '5 đội đồng thời'].includes(name) ? 'Xếp Team' : ['Tướng', 'Chiến pháp', 'Khai hoang'].includes(name) ? 'Wiki' : null
  if (group) fireEvent.click(nav.getByRole('button', { name: group }))
  fireEvent.click(nav.getByRole('button', { name }))
}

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
  const heading = (name: string) => screen.getByRole('heading', { level: 2, name })

  it('mở thẳng link thì vào đúng trang', () => {
    window.history.replaceState(null, '', '/#/tuong')
    render(<App />)
    expect(heading('Tướng')).toBeInTheDocument()
  })

  it('bấm tab đổi đường dẫn, nút Back quay lại trang trước', async () => {
    render(<App />)
    openTab('Tướng')
    expect(window.location.hash).toBe('#/tuong')
    openTab('Khai hoang')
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

  it('bấm tab trên menu là mở mới: nhớ mùa, không giữ các ô lọc khác', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Hạng' }), { target: { value: 'T0' } })
    openTab('Tướng')
    openTab('Meta')
    expect(screen.getByRole('button', { name: 'S2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: 'Hạng' })).toHaveValue('')
  })

  it('đổi mùa ở trang khác rồi quay lại: hạng không có trong mùa mới thì coi như không lọc', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'S3' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Hạng' }), { target: { value: 'T0.8' } })
    openTab('5 đội đồng thời')
    fireEvent.click(screen.getByRole('button', { name: 'S1' }))
    act(() => window.history.back())
    await heading('Đội hình meta')
    expect(screen.getByRole('button', { name: 'S1' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: 'Hạng' })).toHaveValue('')
    expect(screen.getAllByTestId('meta-team-card').length).toBeGreaterThan(5)
  })
})

describe('App — ghi nhớ mùa đang chọn', () => {
  const go = openTab
  const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const chosen = (name: string) => {
    const button = screen.getByRole('button', { name })
    return button.getAttribute('aria-pressed') === 'true' || button.getAttribute('aria-current') === 'page'
  }
  const reopen = () => {
    cleanup()
    window.history.replaceState(null, '', '/')
    render(<App />)
  }

  it('Meta và 5 đội đồng thời dùng chung một mùa, còn nguyên khi mở lại web', () => {
    render(<App />)
    pick('S2')
    go('5 đội đồng thời')
    expect(chosen('S2')).toBe(true)
    pick('S3')
    go('Meta')
    expect(chosen('S3')).toBe(true)
    reopen()
    expect(chosen('S3')).toBe(true)
  })

  it('Tướng, Chiến pháp và Khai hoang nhớ riêng, không đổi theo Meta', () => {
    render(<App />)
    pick('S2')
    go('Tướng')
    expect(chosen('Tất cả')).toBe(true)
    pick('S1')
    go('Chiến pháp')
    expect(chosen('Tất cả')).toBe(true)
    pick('S3')
    go('Khai hoang')
    pick('Theo mùa')
    pick('S5–S16')
    reopen()
    go('Tướng')
    expect(chosen('S1')).toBe(true)
    go('Chiến pháp')
    expect(chosen('S3')).toBe(true)
    pick('Tất cả')
    go('Khai hoang')
    pick('Theo mùa')
    expect(chosen('S5–S16')).toBe(true)
    go('Chiến pháp')
    expect(chosen('Tất cả')).toBe(true)
  })

  it('giá trị lưu lạ thì về mặc định', () => {
    localStorage.setItem('tb_season', '9')
    render(<App />)
    expect(chosen('S1')).toBe(true)
  })
})

describe('App — ghi nhớ "Ẩn đội còn thiếu"', () => {
  const box = () => screen.getByRole('checkbox', { name: 'Ẩn đội còn thiếu' })
  const go = openTab

  it('tắt rồi sang trang khác, về lại hay mở lại web vẫn tắt; bật lại cũng được nhớ', () => {
    const { unmount } = render(<App />)
    expect(box()).toBeChecked()
    fireEvent.click(box())
    go('Tướng')
    go('Meta')
    expect(box()).not.toBeChecked()

    unmount()
    window.history.replaceState(null, '', '/')
    render(<App />)
    expect(box()).not.toBeChecked()

    fireEvent.click(box())
    go('Tướng')
    go('Meta')
    expect(box()).toBeChecked()
  })

  it('trang tướng nhớ riêng, không đổi theo trang Meta', () => {
    const member = gameData.metaTeams[0].members.find((m) => m.generalId)!
    window.history.replaceState(null, '', `/#/tuong/${member.generalId}`)
    render(<App />)
    expect(box()).not.toBeChecked()
    fireEvent.click(box())
    go('Meta')
    fireEvent.click(box())
    cleanup()
    window.history.replaceState(null, '', `/#/tuong/${member.generalId}`)
    render(<App />)
    expect(box()).toBeChecked()
  })

  it('dữ liệu lưu bị hỏng hoặc trình duyệt chặn lưu thì vẫn dùng được', () => {
    localStorage.setItem('tb_hide_meta', 'hỏng')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<App />)
    expect(box()).toBeChecked()
    fireEvent.click(box())
    expect(box()).not.toBeChecked()
  })
})

describe('App — đội ghi lặp trong tài liệu', () => {
  const cards = (name: string) =>
    screen.getAllByTestId('meta-team-card').filter((c) => within(c).getByRole('heading', { level: 3 }).textContent === name)
  const TAG = 'Thảo Nguyên Mã • 4 đội cùng tồn tại'

  it('trang Meta và trang tướng: Kỵ Thảo Nguyên S2 chỉ còn một thẻ, có nhãn', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    expect(cards('Kỵ Thảo Nguyên')).toHaveLength(1)
    expect(within(cards('Kỵ Thảo Nguyên')[0]).getByText(TAG)).toBeInTheDocument()
    // Cùng tướng, khác cách ghép: một thẻ, đổi cách ghép ngay trên thẻ.
    expect(cards('Từ – Hoàng – Du')).toHaveLength(1)
    cleanup()

    window.history.replaceState(null, '', '/#/tuong/ma-sieu')
    render(<App />)
    expect(cards('Kỵ Thảo Nguyên')).toHaveLength(1)
  })

  it('đổi cách ghép ngay trên thẻ: chiến pháp và nhãn đổi theo, còn nguyên khi quay lại', async () => {
    window.history.replaceState(null, '', '/#/tuong/cam-phu-nhan')
    render(<App />)
    const card = () => cards('Triệu – Cam – Điêu')[0]
    expect(cards('Triệu – Cam – Điêu')).toHaveLength(1)
    const variants = () => within(within(card()).getByRole('group', { name: 'Cách ghép' }))
    expect(variants().getAllByRole('button').map((b) => b.textContent)).toEqual(['Chính', 'Mọi mức sao đỏ', 'Không dùng Tư Mã Ý'])
    expect(variants().getByRole('button', { name: 'Chính' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(card()).queryByText('Bách Chiến Bất Bại')).not.toBeInTheDocument()

    fireEvent.click(variants().getByRole('button', { name: 'Mọi mức sao đỏ' }))
    expect(within(card()).getByText('Bách Chiến Bất Bại')).toBeInTheDocument()
    expect(within(card()).getByText('Mọi mức sao đỏ • 5 đội cùng tồn tại')).toBeInTheDocument()

    fireEvent.click(within(card()).getByRole('link', { name: 'Bách Chiến Bất Bại' }))
    await screen.findByRole('heading', { level: 2, name: /^Bách Chiến Bất Bại/ })
    fireEvent.click(screen.getByRole('button', { name: '← Quay lại' }))
    await screen.findByRole('heading', { level: 2, name: 'Cam Phu Nhân' })
    expect(variants().getByRole('button', { name: 'Mọi mức sao đỏ' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('kho chỉ ghép được một cách thì thẻ mở sẵn cách đó, đội không bị ẩn', () => {
    // Cách chính của Cam Phu Nhân cần Chặn Đường Lương Địch; hai cách kia thì không.
    store.setInventoryTactics(['chan-duong-luong-dich'])
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'S3' }))
    expect(within(cards('Triệu – Cam – Điêu')[0]).getByRole('button', { name: 'Mọi mức sao đỏ' })).toHaveAttribute('aria-pressed', 'true')
    store.setInventoryTactics([])
  })

  it('link tới một cách ghép mở đúng cách đó', () => {
    window.history.replaceState(null, '', '/#/doi/3-trieu-cam-dieu-18')
    render(<App />)
    expect(screen.getByRole('button', { name: 'Không dùng Tư Mã Ý' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('link cũ tới thẻ đã gộp vẫn mở được', () => {
    window.history.replaceState(null, '', '/#/doi/2-ky-thao-nguyen-6')
    render(<App />)
    expect(cards('Kỵ Thảo Nguyên')).toHaveLength(1)
    expect(screen.getByText(TAG)).toBeInTheDocument()
  })

  it('trang chiến pháp: danh sách và số đội đang dùng không đếm lặp', () => {
    window.history.replaceState(null, '', '/#/chien-phap/vuot-kho-diet-dich')
    render(<App />)
    const links = [...document.querySelectorAll('.tb-tactic-teams a')]
    expect(links.filter((a) => a.textContent!.startsWith('Kỵ Thảo Nguyên'))).toHaveLength(1)
    expect(links.some((a) => a.textContent!.includes(TAG))).toBe(true)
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
    openTab('Chiến pháp')
    await act(async () => {})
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
