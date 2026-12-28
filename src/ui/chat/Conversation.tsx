import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { GameData } from '../../engine/types'
import { useAdmin } from '../admin/useAdmin'
import { ApiError } from '../api'
import { toHash } from '../route'
import * as chatApi from './chat-api'
import { MAX_BODY, type ChatMessage } from './chat-api'
import { MessageText } from './MessageText'
import { closeChatOnPhone, matches } from './screen'
import { takeTeamLink } from './team-link'
import { FAST_MS, usePoll } from './usePoll'

/** Hỏi lại cũng vô ích: hết phiên, không có quyền, không có người này. */
const FATAL = [401, 403, 404]

/** Gộp tin mới vào danh sách theo id: không trùng, đúng thứ tự, tin đã xoá thì bỏ nội dung. */
function merge(old: ChatMessage[], incoming: ChatMessage[], deleted: number[] = []): ChatMessage[] {
  if (!incoming.length && !deleted.length) return old
  const byId = new Map([...old, ...incoming].map((m) => [m.id, m]))
  for (const id of deleted) {
    const m = byId.get(id)
    if (m) byId.set(id, { ...m, body: '', teamId: null, deleted: true })
  }
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

function timeText(at: number): string {
  const d = new Date(at)
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === new Date().toDateString()) return time
  return `${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} ${time}`
}

function SharedTeam({ teamId, data }: { teamId: string; data: GameData }) {
  const team = data.metaTeams.find((t) => t.id === teamId)
  if (!team) return <div className="tb-chat-team">Đội này không còn</div>
  return (
    <a className="tb-chat-team" href={toHash({ tab: 'metateams', teamId })} onClick={closeChatOnPhone}>
      <strong>{team.nameVi}</strong> <span className="tb-badge">{team.tier}</span>{' '}
      <span className="tb-badge">{`S${team.season}`}</span>
      <span className="tb-chat-team-members">{team.members.map((m) => m.generalNameVi).join(', ')}</span>
    </a>
  )
}

/** Một cuộc trò chuyện. Đặt `key` theo phòng để đổi phòng là bắt đầu lại. */
export function Conversation({
  room,
  data,
  draft,
  pastes,
  onDraft,
  onUnread,
  onSent,
}: {
  /** 'all' hoặc id người kia. */
  room: string
  data: GameData
  draft: string
  /** Tăng mỗi lần link đội được dán vào `draft`: đưa con trỏ vào ô nhập để Enter là gửi. */
  pastes: number
  onDraft: (text: string) => void
  /** Số chưa đọc ở những nơi khác. Phải giữ nguyên giữa các lần render. */
  onUnread: (n: number) => void
  onSent: () => void
}) {
  const isAdmin = useAdmin()
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [more, setMore] = useState(false)
  const [blocked, setBlocked] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [fatal, setFatal] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState<number | null>(null)

  // Mốc của lần hỏi sau. Chỉ tính tin do lần hỏi trả về: lấy cả id tin mình vừa gửi thì sẽ
  // sót tin người khác gửi ngay trước đó.
  const cursor = useRef<{ after: number; since: number } | null>(null)
  const load = useCallback(async () => {
    const from = cursor.current
    try {
      const r = await chatApi.pollRoom(room, from)
      cursor.current = { after: r.messages.at(-1)?.id ?? from?.after ?? 0, since: r.now }
      setOffline(false)
      setMessages((old) => merge(old ?? [], r.messages, r.deleted))
      if (!from) setMore(r.more)
      setBlocked(r.blocked)
      onUnread(r.unread)
    } catch (e) {
      if (e instanceof ApiError && FATAL.includes(e.status)) {
        setFatal(e.message)
        return
      }
      setOffline(true)
      throw e
    }
  }, [room, onUnread])
  usePoll(load, fatal ? null : FAST_MS)

  // Đang ở cuối thì tin mới kéo xuống theo; đang đọc tin cũ thì giữ nguyên chỗ.
  const list = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  const heightBefore = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    if (heightBefore.current !== null) {
      el.scrollTop += el.scrollHeight - heightBefore.current
      heightBefore.current = null
    } else if (atEnd.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages])

  // Trên điện thoại thì không: bàn phím bật lên sẽ che mất tin nhắn.
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = input.current
    if (!el || matches('(pointer: coarse)')) return
    el.focus({ preventScroll: true })
    el.setSelectionRange(el.value.length, el.value.length)
  }, [pastes])

  /** Chạy một thao tác, báo lỗi của máy chủ nếu hỏng. */
  const attempt = async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Có lỗi xảy ra')
    }
    setBusy(false)
  }

  const send = () => {
    if (!draft.trim() || busy || !messages) return
    const { body, teamId } = takeTeamLink(draft.trim(), new Set(data.metaTeams.map((t) => t.id)))
    void attempt(async () => {
      const { message } = await chatApi.sendMessage(room, teamId ? { body, teamId } : { body })
      atEnd.current = true
      setMessages((old) => merge(old ?? [], [message]))
      onDraft('')
      onSent()
    })
  }

  const showOlder = (before: number) =>
    void attempt(async () => {
      const page = await chatApi.olderMessages(room, before)
      heightBefore.current = list.current?.scrollHeight ?? null
      setMessages((old) => merge(page.messages, old ?? []))
      setMore(page.more)
    })

  const remove = (id: number) => {
    if (confirming !== id) {
      setConfirming(id)
      return
    }
    setConfirming(null)
    void attempt(async () => {
      await chatApi.deleteMessage(id)
      setMessages((old) => merge(old ?? [], [], [id]))
    })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    // Bàn phím điện thoại không có Shift+Enter, nên ở đó Enter là xuống dòng và gửi bằng nút.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || matches('(pointer: coarse)')) return
    e.preventDefault()
    send()
  }

  if (fatal) return <p className="tb-error" role="alert">{fatal}</p>

  return (
    <>
      <div
        className="tb-chat-messages"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget
          atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        {!messages && !offline && <p className="tb-empty">Đang tải…</p>}
        {messages?.length === 0 && <p className="tb-empty">Chưa có tin nào. Hãy mở lời trước!</p>}
        {more && messages?.length ? (
          <button type="button" className="tb-chat-older" disabled={busy} onClick={() => showOlder(messages[0].id)}>
            Xem tin cũ hơn
          </button>
        ) : null}
        {messages?.map((m) => (
          <div key={m.id} className={`tb-chat-message${m.mine ? ' tb-mine' : ''}`} data-testid="chat-message">
            <span className="tb-card-meta">
              {!m.mine && <strong>{m.sender} </strong>}
              {timeText(m.at)}
              {!m.deleted && (m.mine || (isAdmin && room === 'all')) && (
                <button type="button" className="tb-chat-delete" disabled={busy} onClick={() => remove(m.id)}>
                  {confirming === m.id ? 'Xoá thật?' : 'Xoá'}
                </button>
              )}
            </span>
            {m.deleted ? (
              <p className="tb-chat-gone">Tin đã xoá</p>
            ) : (
              <>
                {m.body && <p><MessageText text={m.body} /></p>}
                {m.teamId && <SharedTeam teamId={m.teamId} data={data} />}
              </>
            )}
          </div>
        ))}
      </div>

      <div className="tb-chat-compose">
        {offline && <p className="tb-card-meta" role="status">Mất kết nối, đang thử lại…</p>}
        {error && <p className="tb-error" role="alert">{error}</p>}
        {blocked ? (
          <p className="tb-card-meta">{blocked}</p>
        ) : (
          <>
            {room !== 'all' && (
              <p className="tb-card-meta">
                Thành viên khác không đọc được. Tin không mã hoá: admin đặt lại PIN của ai thì vào được tài khoản
                người đó.
              </p>
            )}
            <div className="tb-chat-row">
              <textarea
                ref={input}
                aria-label="Tin nhắn"
                placeholder="Nhập tin nhắn…"
                rows={2}
                maxLength={MAX_BODY}
                readOnly={busy}
                value={draft}
                onChange={(e) => onDraft(e.target.value)}
                onKeyDown={onKeyDown}
              />
              <button type="button" disabled={busy || !messages || !draft.trim()} onClick={send}>
                Gửi
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
