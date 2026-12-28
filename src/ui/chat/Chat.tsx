import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { GameData } from '../../engine/types'
import { ApiError } from '../api'
import { useGameDataOr } from '../GameDataContext'
import { navigate } from '../route'
import { matchesQuery } from '../search'
import { store } from '../store'
import * as chatApi from './chat-api'
import type { ChatOverview } from './chat-api'
import { Conversation } from './Conversation'
import { SLOW_MS, usePoll } from './usePoll'
import { unreadText } from './unread'

/* ===========================================================================
 * Chat: bong bóng + khung nổi ở mọi trang, hoặc cả trang ở mục Chat. App dựng một bản duy nhất
 * nằm ngoài các trang, nên chuyển trang không mất cuộc trò chuyện và chữ đang gõ.
 * Mỗi cuộc trò chuyện là một tab ngang, Kênh chung luôn đứng đầu.
 * ======================================================================== */

/** Tổng chưa đọc, trừ cuộc đang xem. */
const unreadElsewhere = (o: ChatOverview, viewing: string | null) =>
  o.rooms.reduce((n, r) => (r.with === viewing ? n : n + r.unread), 0)

function setUnread(n: number) {
  if (store.get().chatUnread !== n) store.set({ chatUnread: n })
}

/** Còn PIN 1234 thì ai cũng vào được tài khoản, nên chưa cho dùng chat riêng. */
function NeedsPin() {
  return (
    <div className="tb-chat-gate">
      <p>Bạn đang dùng mã PIN mặc định 1234, ai biết tên bạn cũng vào được. Đổi mã PIN để dùng chat riêng.</p>
      <button
        type="button"
        onClick={() => {
          store.set({ chatOpen: false })
          navigate({ tab: 'profile', view: 'pin' })
        }}
      >
        Đổi mã PIN
      </button>
    </div>
  )
}

/** Chọn người để bắt đầu nhắn riêng. */
function MemberPicker({ members, onPick }: { members: ChatOverview['members']; onPick: (id: string) => void }) {
  const [query, setQuery] = useState('')
  return (
    <div className="tb-chat-list">
      <input
        type="search"
        aria-label="Tìm tên"
        placeholder="Nhắn riêng cho ai? Tìm tên…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {members
        .filter((m) => matchesQuery(query, m.name))
        .map((m) => (
          <button key={m.id} type="button" className="tb-chat-person" onClick={() => onPick(m.id)}>
            {m.name}
          </button>
        ))}
    </div>
  )
}

/**
 * Chữ đang gõ của từng cuộc trò chuyện. Link đội vừa chép được dán vào cuộc đang mở; chuyển tab mà
 * chưa sửa gì thì link đi theo, để chép xong rồi mới chọn người nhận vẫn được.
 */
function useDrafts(room: string, visible: boolean) {
  const { copiedTeamLink } = useSyncExternalStore(store.subscribe, store.get)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pastes, setPastes] = useState(0)
  const pasted = useRef<{ room: string; link: string } | null>(null)

  useEffect(() => {
    if (!visible) return
    const last = pasted.current
    const untouched = last !== null && drafts[last.room] === last.link
    const link = copiedTeamLink ?? (untouched && last.room !== room ? last.link : null)
    if (!link) return
    const next = { ...drafts }
    if (untouched) next[last.room] = ''
    const typed = (next[room] ?? '').trimEnd()
    next[room] = typed ? `${typed} ${link}` : link
    pasted.current = { room, link }
    setDrafts(next)
    setPastes((n) => n + 1)
    if (copiedTeamLink) store.set({ copiedTeamLink: null })
    // Chỉ chạy khi mở khung, đổi tab hoặc có link mới; `drafts` là bản lúc đó.
  }, [visible, room, copiedTeamLink])

  return { drafts, pastes, setDraft: (text: string) => setDrafts((d) => ({ ...d, [room]: text })) }
}

export interface ChatProps {
  data?: GameData
  /** Đang ở mục Chat: hiện cả trang thay cho bong bóng. */
  page?: boolean
  /** Cuộc trò chuyện trên đường dẫn (chỉ dùng với `page`); không có = kênh chung. */
  room?: string
}

/** Chỉ dựng khi đã đăng nhập, với `key` theo người dùng. */
export function Chat({ data: dataProp, page = false, room: pageRoom = 'all' }: ChatProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  const { chatOpen, chatRoom, chatUnread } = useSyncExternalStore(store.subscribe, store.get)
  const visible = page || chatOpen
  const room = page ? pageRoom : chatRoom
  const [picking, setPicking] = useState(false)
  const select = (next: string) => {
    setPicking(false)
    if (page) navigate({ tab: 'chat', chatWith: next === 'all' ? undefined : next })
    else store.set({ chatRoom: next })
  }

  const [overview, setOverview] = useState<ChatOverview | null>(null)
  const latest = useRef<ChatOverview | null>(null)
  const [error, setError] = useState('')
  const [expired, setExpired] = useState(false)
  const { drafts, pastes, setDraft } = useDrafts(room, visible)

  // Đăng xuất trong lúc chờ máy chủ thì không ghi số của người cũ vào store.
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const gated = room !== 'all' && overview?.needsPin === true
  /** Cuộc trò chuyện đang thật sự nằm trên màn hình. */
  const viewing = visible && !picking && !gated ? room : null

  const loadOverview = useCallback(async () => {
    try {
      const o = await chatApi.getChat()
      if (!mounted.current) return
      latest.current = o
      setOverview(o)
      setError('')
      setUnread(unreadElsewhere(o, viewing))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Có lỗi xảy ra')
      if (e instanceof ApiError && e.status === 401) setExpired(true)
      else throw e
    }
  }, [viewing])

  // Đang mở một cuộc thì chỉ hỏi cuộc đó: câu trả lời đã kèm số chưa đọc ở nơi khác.
  usePoll(loadOverview, expired || (viewing !== null && overview !== null) ? null : SLOW_MS)

  const onUnread = useCallback(
    (n: number) => {
      if (!mounted.current) return
      setUnread(n)
      const o = latest.current
      if (!o) return
      if (unreadElsewhere(o, viewing) !== n) {
        loadOverview().catch(() => {})
      } else if (o.rooms.some((r) => r.with === viewing && r.unread > 0)) {
        // Vừa đọc xong cuộc này: chuyển tab khác thì số cũ không được hiện lại.
        latest.current = { ...o, rooms: o.rooms.map((r) => (r.with === viewing ? { ...r, unread: 0 } : r)) }
        setOverview(latest.current)
      }
    },
    [viewing, loadOverview],
  )

  // Có nhiều tab thì cuộn tới tab đang chọn.
  const tabBar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    tabBar.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [room, visible, overview])

  const bubble = !page && (
    <button
      type="button"
      className="tb-chat-bubble"
      aria-label={chatUnread > 0 ? `Chat, ${unreadText(chatUnread)} tin chưa đọc` : 'Chat'}
      aria-expanded={chatOpen}
      onClick={() => {
        setPicking(false)
        store.set(chatOpen ? { chatOpen: false } : { chatOpen: true, chatRoom: 'all' })
      }}
    >
      <span aria-hidden="true">💬</span>
      {chatUnread > 0 && <span className="tb-chat-count">{unreadText(chatUnread)}</span>}
    </button>
  )
  if (!visible) return bubble

  // Người mới chọn hoặc đang gõ dở chưa có trong danh sách của máy chủ, vẫn phải có tab.
  const rooms = overview?.rooms ?? [{ with: 'all', name: null, unread: 0 }]
  const extra = [...new Set([room, ...Object.keys(drafts).filter((id) => drafts[id].trim())])]
    .filter((id) => !rooms.some((r) => r.with === id))
    .map((id) => ({ with: id, name: overview?.members.find((m) => m.id === id)?.name ?? 'Chat riêng', unread: 0 }))

  const inside = (
    <>
      <header className="tb-chat-head">
        <div className="tb-chat-tabs" role="tablist" aria-label="Cuộc trò chuyện" ref={tabBar}>
          {[...rooms, ...extra].map((r) => (
            <button
              key={r.with}
              type="button"
              role="tab"
              aria-selected={r.with === room && !picking}
              onClick={() => select(r.with)}
            >
              {r.name ?? 'Kênh chung'}
              {r.unread > 0 && r.with !== viewing && <span className="tb-chat-count">{unreadText(r.unread)}</span>}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="tb-modal-close"
          aria-label="Nhắn riêng"
          title="Nhắn riêng"
          aria-expanded={picking}
          onClick={() => setPicking(!picking)}
        >
          ＋
        </button>
        {!page && (
          <button
            type="button"
            className="tb-modal-close"
            aria-label="Đóng"
            onClick={() => store.set({ chatOpen: false })}
          >
            ✕
          </button>
        )}
      </header>
      {error && <p className="tb-error" role="alert">{error}</p>}
      {!overview && !error && <p className="tb-empty">Đang tải…</p>}
      {overview && (gated || (picking && overview.needsPin)) && <NeedsPin />}
      {overview && picking && !overview.needsPin && <MemberPicker members={overview.members} onPick={select} />}
      {overview && viewing && (
        <Conversation
          key={viewing}
          room={viewing}
          data={data}
          draft={drafts[viewing] ?? ''}
          pastes={pastes}
          onDraft={setDraft}
          onUnread={onUnread}
          onSent={() => {
            // Tin riêng đầu tiên: lấy lại danh sách để người này có tab hẳn.
            if (!latest.current?.rooms.some((r) => r.with === viewing)) loadOverview().catch(() => {})
          }}
        />
      )}
    </>
  )

  return page ? (
    <section className="tb-page">
      <h2>Chat</h2>
      <div className="tb-chat tb-chat-wide">{inside}</div>
    </section>
  ) : (
    <>
      <section className="tb-chat tb-chat-popup" role="dialog" aria-label="Chat">
        {inside}
      </section>
      {bubble}
    </>
  )
}
