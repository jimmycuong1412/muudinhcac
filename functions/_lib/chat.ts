/** Phần dùng chung của /api/chat. */
import { verifyPin } from './crypto';
import { errorResponse } from './http';
import { DEFAULT_PIN, findById, type ProfileRow } from './profile';

export const MAX_BODY = 500;
export const PAGE_SIZE = 50;
/** Tối đa chừng này tin trong RATE_WINDOW_MS, tính cả mọi cuộc trò chuyện. */
export const RATE_LIMIT = 5;
export const RATE_WINDOW_MS = 10_000;
/** Đếm chưa đọc dừng ở đây (giao diện hiện "99+"), để mỗi lần hỏi không quét cả lịch sử. */
const UNREAD_CAP = 100;

export const NEEDS_PIN_MESSAGE = 'Hãy đổi mã PIN mặc định 1234 để dùng chat riêng';
export const blockedMessage = (name: string) => `${name} chưa bật chat riêng`;

export interface Room {
  key: string;
  /** Người kia; null = kênh chung. */
  peer: ProfileRow | null;
}

/**
 * Phòng ứng với phần <với> trên đường dẫn: 'all' hoặc id người kia.
 * Khoá phòng riêng luôn chứa id của chính người gọi nên không vào được phòng của hai người khác.
 */
export async function findRoom(db: D1Database, me: ProfileRow, withId: unknown): Promise<Room | Response> {
  if (withId === 'all') return { key: 'all', peer: null };
  const peer = withId === me.id ? null : await findById(db, String(withId));
  if (!peer) return errorResponse('Không tìm thấy thành viên này', 404);
  if (await hasDefaultPin(db, me)) return errorResponse(NEEDS_PIN_MESSAGE, 403);
  return { key: [me.id, peer.id].sort().join(':'), peer };
}

/**
 * Còn dùng PIN 1234 không. Băm PIN tốn CPU nên chỉ thử một lần rồi ghi lại;
 * updatePin đưa cờ về NULL.
 */
export async function hasDefaultPin(db: D1Database, profile: ProfileRow): Promise<boolean> {
  if (profile.pin_is_default != null) return profile.pin_is_default === 1;
  const isDefault = await verifyPin(DEFAULT_PIN, profile.pin_salt, profile.pin_hash);
  // So pin_hash: PIN vừa đổi trong lúc băm thì kết quả này đã cũ, không ghi.
  await db
    .prepare('UPDATE profiles SET pin_is_default = ?2 WHERE id = ?1 AND pin_hash = ?3')
    .bind(profile.id, isDefault ? 1 : 0, profile.pin_hash)
    .run();
  profile.pin_is_default = isDefault ? 1 : 0;
  return isDefault;
}

interface MessageRow {
  id: number;
  sender_id: string;
  sender: string;
  body: string;
  team_id: string | null;
  created_at: number;
  deleted_at: number | null;
}

export const MESSAGE_SELECT = `SELECT m.id, m.sender_id, p.name AS sender, m.body, m.team_id, m.created_at, m.deleted_at
   FROM chat_messages m JOIN profiles p ON p.id = m.sender_id`;

export function toMessage(row: MessageRow, me: ProfileRow) {
  return {
    id: row.id,
    senderId: row.sender_id,
    sender: row.sender,
    mine: row.sender_id === me.id,
    body: row.body,
    teamId: row.team_id,
    at: row.created_at,
    deleted: row.deleted_at != null,
  };
}

export interface RoomSummary {
  room: string;
  peer_id: string | null;
  name: string | null;
  unread: number;
}

/** Kênh chung rồi tới các cuộc riêng, mới nhất trước. Còn PIN mặc định thì chỉ có kênh chung. */
export async function listRooms(db: D1Database, me: ProfileRow, defaultPin: boolean): Promise<RoomSummary[]> {
  const res = await db
    .prepare(
      `WITH mine AS (
         SELECT 'all' AS room, NULL AS peer_id,
                COALESCE((SELECT last_id FROM chat_reads WHERE profile_id = ?1 AND room = 'all'), 0) AS last_id
         UNION ALL
         SELECT room, peer_id, last_id FROM chat_reads
          WHERE profile_id = ?1 AND peer_id IS NOT NULL AND ?2 = 0
       )
       SELECT mine.room, mine.peer_id, p.name,
              (SELECT COUNT(*) FROM (
                 SELECT 1 FROM chat_messages m
                  WHERE m.room = mine.room AND m.id > mine.last_id
                    AND m.sender_id <> ?1 AND m.deleted_at IS NULL
                  LIMIT ${UNREAD_CAP})) AS unread
         FROM mine LEFT JOIN profiles p ON p.id = mine.peer_id
        ORDER BY mine.peer_id IS NOT NULL,
                 (SELECT MAX(id) FROM chat_messages m WHERE m.room = mine.room) DESC`,
    )
    .bind(me.id, defaultPin ? 1 : 0)
    .all<RoomSummary>();
  return res.results ?? [];
}

export const sumUnread = (rooms: RoomSummary[]) => rooms.reduce((n, r) => n + r.unread, 0);
