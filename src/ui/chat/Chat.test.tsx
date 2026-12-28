import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ApiError } from '../api'
import { gameData } from '../data'
import { store } from '../store'
import { Chat } from './Chat'
import * as chatApi from './chat-api'
import type { ChatMessage, ChatOverview, ChatPoll } from './chat-api'
import { FAST_MS, SLOW_MS } from './usePoll'

vi.mock('./chat-api', async (original) => ({
  ...(await original<typeof chatApi>()),
  getChat: vi.fn(),
  pollRoom: vi.fn(),
  olderMessages: vi.fn(),
  sendMessage: vi.fn(),
  deleteMessage: vi.fn(),
}))

const msg = (id: number, body: string, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id, body, senderId: 'l', sender: 'Lan', mine: false, teamId: null, at: Date.now(), deleted: false, ...over,
})
const poll = (messages: ChatMessage[], over: Partial<ChatPoll> = {}): ChatPoll => ({
  messages, more: false, deleted: [], unread: 0, now: 1000, blocked: null, ...over,
})
const overview = (over: Partial<ChatOverview> = {}): ChatOverview => ({
  needsPin: false,
  unread: 3,
  rooms: [
    { with: 'all', name: null, unread: 1 },
    { with: 'l', name: 'Lan', unread: 2 },
  ],
  members: [{ id: 'b', name: 'Bình' }, { id: 'l', name: 'Lan' }],
  ...over,
})

beforeEach(() => {
  vi.mocked(chatApi.getChat).mockReset().mockResolvedValue(overview())
  vi.mocked(chatApi.pollRoom).mockReset().mockResolvedValue(poll([msg(1, 'chào')]))
  vi.mocked(chatApi.olderMessages).mockReset()
  vi.mocked(chatApi.sendMessage).mockReset()
  vi.mocked(chatApi.deleteMessage).mockReset().mockResolvedValue({ ok: true })
  store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  store.setProfile(null)
  window.history.replaceState(null, '', '/')
})

const team = gameData.metaTeams[0]
const teamUrl = `${window.location.origin}/doi/${encodeURIComponent(team.id)}`
const bubble = () => screen.getByRole('button', { name: /^Chat/ })
const tab = (name: string | RegExp) => screen.getByRole('tab', { name })
const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const box = () => screen.getByRole('textbox', { name: 'Tin nhắn' })
const type = (value: string) => fireEvent.change(box(), { target: { value } })

/** Mở khung nổi rồi vào một cuộc trò chuyện (mặc định đã ở kênh chung). */
async function openRoom(name?: string | RegExp) {
  render(<Chat data={gameData} />)
  fireEvent.click(bubble())
  await screen.findByText('chào')
  if (!name) return
  fireEvent.click(tab(name))
  await screen.findByText('chào')
}

describe('bong bóng chat', () => {
  it('hiện số chưa đọc; bấm thì vào thẳng kênh chung, mỗi người đang nhắn riêng là một tab; ✕ thì đóng', async () => {
    render(<Chat data={gameData} />)
    await waitFor(() => expect(bubble()).toHaveAccessibleName('Chat, 3 tin chưa đọc'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(bubble())
    await screen.findByText('chào')
    expect(chatApi.pollRoom).toHaveBeenCalledWith('all', null)
    expect(tabNames()).toEqual(['Kênh chung', 'Lan2'])
    expect(tab(/Kênh chung/)).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Chat' })).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('đóng khi đang nhắn riêng, mở lại thì về kênh chung; chữ đang gõ ở từng tab còn nguyên', async () => {
    await openRoom(/Lan/)
    type('gửi Lan')
    fireEvent.click(button('Đóng'))
    fireEvent.click(bubble())
    await screen.findByText('chào')
    expect(tab(/Kênh chung/)).toHaveAttribute('aria-selected', 'true')
    expect(box()).toHaveValue('')
    fireEvent.click(tab(/Lan/))
    await screen.findByText('chào')
    expect(box()).toHaveValue('gửi Lan')
  })

  it('nhắn người mới: tìm tên không dấu, chọn thì thêm tab; gửi tin đầu tiên thì tab ở lại', async () => {
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([msg(1, 'chào')], { unread: 2 }))
    await openRoom()
    expect(tabNames()).toEqual(['Kênh chung', 'Lan2'])
    // Mở ô chọn người thì tải lại danh sách; máy chủ đã biết kênh chung được đọc.
    vi.mocked(chatApi.getChat).mockResolvedValue(
      overview({ rooms: [{ with: 'all', name: null, unread: 0 }, { with: 'l', name: 'Lan', unread: 2 }] }),
    )
    fireEvent.click(button('Nhắn riêng'))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm tên' }), { target: { value: 'binh' } })
    fireEvent.click(button('Bình'))
    await waitFor(() => expect(tab('Bình')).toHaveAttribute('aria-selected', 'true'))
    expect(chatApi.pollRoom).toHaveBeenCalledWith('b', null)
    expect(tabNames()).toEqual(['Kênh chung', 'Lan2', 'Bình'])

    vi.mocked(chatApi.sendMessage).mockResolvedValue({ message: msg(5, 'chào Bình', { mine: true }) })
    vi.mocked(chatApi.getChat).mockResolvedValue(
      overview({ rooms: [{ with: 'all', name: null, unread: 0 }, { with: 'b', name: 'Bình', unread: 0 }, { with: 'l', name: 'Lan', unread: 2 }] }),
    )
    await screen.findByText('chào')
    type('chào Bình')
    await act(async () => void fireEvent.click(button('Gửi')))
    fireEvent.click(tab(/Kênh chung/))
    await waitFor(() => expect(tabNames()).toEqual(['Kênh chung', 'Bình', 'Lan2']))
  })
})

describe('link đội vừa chép', () => {
  const copy = () => act(() => store.set({ copiedTeamLink: teamUrl }))

  it('mở chat thì link nằm sẵn trong ô nhập đang được chọn; Enter là gửi thành thẻ đội', async () => {
    copy()
    await openRoom()
    expect(box()).toHaveValue(teamUrl)
    expect(box()).toHaveFocus()
    vi.mocked(chatApi.sendMessage).mockResolvedValue({ message: msg(2, '', { mine: true, teamId: team.id }) })
    await act(async () => void fireEvent.keyDown(box(), { key: 'Enter' }))
    expect(chatApi.sendMessage).toHaveBeenCalledWith('all', { body: '', teamId: team.id })
    expect(box()).toHaveValue('')
    // Chỉ dán một lần.
    fireEvent.click(button('Đóng'))
    fireEvent.click(bubble())
    await screen.findByText('chào')
    expect(box()).toHaveValue('')
  })

  it('đang mở chat thì dán ngay, giữ chữ đang gõ; chép đội khác thì thay link cũ', async () => {
    await openRoom()
    copy()
    expect(box()).toHaveValue(teamUrl)
    act(() => store.set({ copiedTeamLink: `${teamUrl}-2` }))
    expect(box()).toHaveValue(`${teamUrl}-2`)
    type('xem thử')
    copy()
    expect(box()).toHaveValue(`xem thử ${teamUrl}`)
  })

  it('chuyển tab khi chưa gõ gì thêm thì link đi theo; đã gõ thêm thì ở lại', async () => {
    copy()
    await openRoom(/Lan/)
    expect(box()).toHaveValue(teamUrl)
    type(`${teamUrl} hợp kho bạn`)
    fireEvent.click(tab(/Kênh chung/))
    await screen.findByText('chào')
    expect(box()).toHaveValue('')
    fireEvent.click(tab(/Lan/))
    await screen.findByText('chào')
    expect(box()).toHaveValue(`${teamUrl} hợp kho bạn`)
  })
})

describe('trong cuộc trò chuyện', () => {
  it('gửi: tin hiện một lần dù lần hỏi sau trả lại, và không sót tin người khác gửi cùng lúc', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await openRoom()
    vi.mocked(chatApi.sendMessage).mockResolvedValue({ message: msg(3, 'của mình', { mine: true }) })
    type('  của mình ')
    fireEvent.click(button('Gửi'))
    await screen.findByText('của mình')
    expect(chatApi.sendMessage).toHaveBeenCalledWith('all', { body: 'của mình' })
    expect(box()).toHaveValue('')

    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([msg(2, 'xen giữa'), msg(3, 'của mình', { mine: true })]))
    await act(async () => void (await vi.advanceTimersByTimeAsync(FAST_MS)))
    // Mốc là tin cuối máy chủ đã trả, không phải tin mình vừa gửi.
    expect(chatApi.pollRoom).toHaveBeenLastCalledWith('all', { after: 1, since: 1000 })
    expect(screen.getAllByTestId('chat-message').map((m) => m.querySelector('p')!.textContent)).toEqual(['chào', 'xen giữa', 'của mình'])
  })

  it('gửi lỗi thì giữ chữ đã gõ và báo lỗi', async () => {
    await openRoom()
    vi.mocked(chatApi.sendMessage).mockRejectedValue(new ApiError('Bạn gửi nhanh quá', 429))
    type('nội dung')
    fireEvent.click(button('Gửi'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn gửi nhanh quá')
    expect(box()).toHaveValue('nội dung')
  })

  it('Enter gửi, Shift+Enter và lúc bộ gõ đang ghép chữ thì không', async () => {
    await openRoom()
    vi.mocked(chatApi.sendMessage).mockResolvedValue({ message: msg(2, 'a', { mine: true }) })
    fireEvent.keyDown(box(), { key: 'Enter' })
    type('a')
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true })
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
    expect(chatApi.sendMessage).not.toHaveBeenCalled()
    await act(async () => void fireEvent.keyDown(box(), { key: 'Enter' }))
    expect(chatApi.sendMessage).toHaveBeenCalledTimes(1)
  })

  it('xem tin cũ hơn: thêm vào đầu, hết thì ẩn nút', async () => {
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([msg(9, 'chào')], { more: true }))
    vi.mocked(chatApi.olderMessages).mockResolvedValue({ messages: [msg(8, 'cũ')], more: false })
    await openRoom()
    fireEvent.click(button('Xem tin cũ hơn'))
    await screen.findByText('cũ')
    expect(chatApi.olderMessages).toHaveBeenCalledWith('all', 9)
    expect(screen.getAllByTestId('chat-message')[0]).toHaveTextContent('cũ')
    expect(screen.queryByRole('button', { name: 'Xem tin cũ hơn' })).not.toBeInTheDocument()
  })

  it('xoá: chỉ có nút ở tin của mình, phải bấm hai lần', async () => {
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([msg(1, 'chào'), msg(2, 'lỡ tay', { mine: true })]))
    await openRoom()
    fireEvent.click(button('Xoá'))
    expect(chatApi.deleteMessage).not.toHaveBeenCalled()
    await act(async () => void fireEvent.click(button('Xoá thật?')))
    expect(chatApi.deleteMessage).toHaveBeenCalledWith(2)
    expect(screen.queryByText('lỡ tay')).not.toBeInTheDocument()
    expect(screen.getByText('Tin đã xoá')).toBeInTheDocument()
  })

  it('admin có nút xoá mọi tin ở kênh chung nhưng không có ở tin riêng của người kia', async () => {
    store.setProfile({ id: 'k', name: 'Khoa', isAdmin: true })
    await openRoom()
    expect(button('Xoá')).toBeInTheDocument()
    fireEvent.click(tab(/Lan/))
    await screen.findByText('chào')
    expect(screen.queryByRole('button', { name: 'Xoá' })).not.toBeInTheDocument()
  })

  it('tin người khác vừa xoá thì mất nội dung ở lần hỏi sau', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await openRoom()
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([], { deleted: [1] }))
    await act(async () => void (await vi.advanceTimersByTimeAsync(FAST_MS)))
    expect(screen.queryByText('chào')).not.toBeInTheDocument()
    expect(screen.getByText('Tin đã xoá')).toBeInTheDocument()
  })

  it('đội được chia sẻ hiện thành thẻ dẫn tới đội; đội đã xoá thì nói rõ', async () => {
    vi.mocked(chatApi.pollRoom).mockResolvedValue(
      poll([msg(1, 'chào', { teamId: team.id }), msg(2, '', { teamId: 'khong-co' })]),
    )
    await openRoom()
    const link = screen.getByRole('link', { name: new RegExp(team.nameVi) })
    expect(link).toHaveAttribute('href', `#/doi/${encodeURIComponent(team.id)}`)
    for (const m of team.members) expect(link).toHaveTextContent(m.generalNameVi)
    expect(screen.getByText('Đội này không còn')).toBeInTheDocument()
  })

  it('nội dung hiện dạng chữ thuần', async () => {
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([msg(1, 'chào'), msg(2, '<img src=x onerror=alert(1)>')]))
    await openRoom()
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
  })
})

describe('luật PIN và phiên', () => {
  it('còn PIN 1234: chat riêng chỉ hiện lời nhắc đổi PIN, không hỏi tin', async () => {
    vi.mocked(chatApi.getChat).mockResolvedValue(overview({ needsPin: true, rooms: [{ with: 'all', name: null, unread: 0 }] }))
    store.set({ chatOpen: true, chatRoom: 'l' })
    render(<Chat data={gameData} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Đổi mã PIN' }))
    expect(window.location.hash).toBe('#/tai-khoan/doi-pin')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chatApi.pollRoom).not.toHaveBeenCalled()
  })

  it('người kia chưa bật chat riêng: thay ô nhập bằng lời báo', async () => {
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([msg(1, 'chào')], { blocked: 'Lan chưa bật chat riêng' }))
    await openRoom(/Lan/)
    expect(screen.getByText('Lan chưa bật chat riêng')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Tin nhắn' })).not.toBeInTheDocument()
  })

  it('phiên hết hạn thì báo và thôi hỏi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(chatApi.getChat).mockRejectedValue(new ApiError('Phiên đã hết hạn', 401))
    render(<Chat data={gameData} />)
    fireEvent.click(bubble())
    expect(await screen.findByRole('alert')).toHaveTextContent('Phiên đã hết hạn')
    const calls = vi.mocked(chatApi.getChat).mock.calls.length
    await act(async () => void (await vi.advanceTimersByTimeAsync(SLOW_MS * 5)))
    expect(chatApi.getChat).toHaveBeenCalledTimes(calls)
  })

  it('mất mạng giữa chừng thì báo, có lại thì hết', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await openRoom()
    vi.mocked(chatApi.pollRoom).mockRejectedValueOnce(new ApiError('Không kết nối được', 0))
    await act(async () => void (await vi.advanceTimersByTimeAsync(FAST_MS)))
    expect(screen.getByText('Mất kết nối, đang thử lại…')).toBeInTheDocument()
    await act(async () => void (await vi.advanceTimersByTimeAsync(SLOW_MS)))
    expect(screen.queryByText('Mất kết nối, đang thử lại…')).not.toBeInTheDocument()
  })
})

describe('số chưa đọc và nhịp hỏi', () => {
  it('đang mở một cuộc: chỉ hỏi cuộc đó; nơi khác có tin mới thì cập nhật danh sách và số trên bong bóng', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([msg(1, 'chào')], { unread: 2 }))
    await openRoom()
    const calls = vi.mocked(chatApi.getChat).mock.calls.length
    await act(async () => void (await vi.advanceTimersByTimeAsync(SLOW_MS * 2)))
    expect(chatApi.getChat).toHaveBeenCalledTimes(calls)
    expect(bubble()).toHaveAccessibleName('Chat, 2 tin chưa đọc')

    vi.mocked(chatApi.getChat).mockResolvedValue(overview({ rooms: [{ with: 'all', name: null, unread: 0 }, { with: 'l', name: 'Lan', unread: 5 }] }))
    vi.mocked(chatApi.pollRoom).mockResolvedValue(poll([], { unread: 5 }))
    await act(async () => void (await vi.advanceTimersByTimeAsync(FAST_MS)))
    expect(chatApi.getChat).toHaveBeenCalledTimes(calls + 1)
    expect(bubble()).toHaveAccessibleName('Chat, 5 tin chưa đọc')
  })
})

describe('trang Chat', () => {
  it('vào thẳng kênh chung, không có bong bóng; chọn tab thì đổi đường dẫn', async () => {
    render(<Chat data={gameData} page />)
    await screen.findByText('chào')
    expect(chatApi.pollRoom).toHaveBeenCalledWith('all', null)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Chat/ })).not.toBeInTheDocument()
    fireEvent.click(tab(/Lan/))
    expect(window.location.hash).toBe('#/chat/l')
  })
})
