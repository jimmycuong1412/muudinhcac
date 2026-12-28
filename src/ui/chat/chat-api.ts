/** Client của /api/chat. `withId` là 'all' (kênh chung) hoặc id người kia. */
import { request } from '../api'

/** Khớp MAX_BODY trong functions/_lib/chat.ts. */
export const MAX_BODY = 500

export interface ChatMessage {
  id: number
  senderId: string
  sender: string
  mine: boolean
  body: string
  /** Đội meta được chia sẻ. */
  teamId: string | null
  at: number
  /** Đã xoá: body rỗng. */
  deleted: boolean
}

export interface ChatOverview {
  /** Còn dùng PIN 1234 nên chưa dùng được chat riêng. */
  needsPin: boolean
  unread: number
  rooms: { with: string; name: string | null; unread: number }[]
  members: { id: string; name: string }[]
}

export interface ChatPage {
  messages: ChatMessage[]
  more: boolean
}

export interface ChatPoll extends ChatPage {
  /** Id các tin bị xoá từ lần hỏi trước. */
  deleted: number[]
  /** Số chưa đọc ở những cuộc trò chuyện khác. */
  unread: number
  now: number
  /** Lý do không gửi được cho người này, hoặc null. */
  blocked: string | null
}

const roomPath = (withId: string) => `/api/chat/${encodeURIComponent(withId)}`

export function getChat(): Promise<ChatOverview> {
  return request('/api/chat', { auth: true })
}

/** Không có `cursor`: 50 tin mới nhất. Có: chỉ những gì mới từ lần hỏi trước. */
export function pollRoom(withId: string, cursor: { after: number; since: number } | null): Promise<ChatPoll> {
  const query = cursor ? `?after=${cursor.after}&since=${cursor.since}` : ''
  return request(roomPath(withId) + query, { auth: true })
}

export function olderMessages(withId: string, before: number): Promise<ChatPage> {
  return request(`${roomPath(withId)}?before=${before}`, { auth: true })
}

export function sendMessage(withId: string, input: { body: string; teamId?: string }): Promise<{ message: ChatMessage }> {
  return request(roomPath(withId), { method: 'POST', auth: true, body: input })
}

export function deleteMessage(id: number): Promise<{ ok: boolean }> {
  return request(`/api/chat/messages/${id}`, { method: 'DELETE', auth: true })
}
