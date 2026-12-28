/**
 * /api/chat/:with ('all' = kênh chung, hoặc id người kia)
 *  - GET                  → 50 tin mới nhất
 *  - GET ?after=&since=   → tin mới hơn `after` và id các tin bị xoá từ `since` (giờ máy chủ lần trước)
 *  - GET ?before=         → 50 tin cũ hơn (không đánh dấu đã đọc)
 *  - POST { body, teamId } → gửi tin
 */
import {
  blockedMessage,
  findRoom,
  hasDefaultPin,
  listRooms,
  MAX_BODY,
  MESSAGE_SELECT,
  PAGE_SIZE,
  RATE_LIMIT,
  RATE_WINDOW_MS,
  sumUnread,
  toMessage,
} from '../../_lib/chat';
import { authRoute } from '../../_lib/help';
import { errorResponse, json, readJson } from '../../_lib/http';

interface Env {
  DB: D1Database;
}

type Row = Parameters<typeof toMessage>[0];

/** Một lần hỏi lấy tối đa chừng này tin mới; còn nữa thì lần hỏi sau lấy tiếp. */
const MAX_NEW = 200;
/** Lùi mốc `since` một chút để không sót tin bị xoá đúng lúc đang hỏi. */
const SINCE_OVERLAP_MS = 10_000;

function numberParam(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name);
  return raw !== null && /^\d{1,15}$/.test(raw) ? Number(raw) : null;
}

export const onRequestGet = authRoute<Env>(async ({ request, env, params }, me) => {
  const room = await findRoom(env.DB, me, params.with);
  if (room instanceof Response) return room;

  const query = new URL(request.url).searchParams;
  const [after, before, since] = ['after', 'before', 'since'].map((name) => numberParam(query, name));
  const now = Date.now();

  const messages = (
    after !== null
      ? await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.room = ?1 AND m.id > ?2 ORDER BY m.id LIMIT ${MAX_NEW}`)
          .bind(room.key, after)
          .all<Row>()
      : await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.room = ?1 AND m.id < ?2 ORDER BY m.id DESC LIMIT ${PAGE_SIZE}`)
          .bind(room.key, before ?? Number.MAX_SAFE_INTEGER)
          .all<Row>()
  ).results;
  if (after === null) messages.reverse();
  const page = { messages: messages.map((m) => toMessage(m, me)), more: after === null && messages.length === PAGE_SIZE };
  if (before !== null) return json(page);

  const deleted =
    since === null
      ? []
      : (
          await env.DB.prepare('SELECT id FROM chat_messages WHERE room = ?1 AND deleted_at > ?2')
            .bind(room.key, since - SINCE_OVERLAP_MS)
            .all<{ id: number }>()
        ).results.map((r) => r.id);

  const newest = messages.at(-1);
  if (newest) {
    await env.DB.prepare(
      `INSERT INTO chat_reads (profile_id, room, peer_id, last_id) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(profile_id, room) DO UPDATE SET last_id = excluded.last_id
        WHERE excluded.last_id > chat_reads.last_id`,
    )
      .bind(me.id, room.key, room.peer?.id ?? null, newest.id)
      .run();
  }

  const others = (await listRooms(env.DB, me, await hasDefaultPin(env.DB, me))).filter((r) => r.room !== room.key);
  return json({
    ...page,
    deleted,
    unread: sumUnread(others),
    now,
    blocked: room.peer && (await hasDefaultPin(env.DB, room.peer)) ? blockedMessage(room.peer.name) : null,
  });
});

export const onRequestPost = authRoute<Env>(async ({ request, env, params }, me) => {
  const room = await findRoom(env.DB, me, params.with);
  if (room instanceof Response) return room;

  const input = await readJson<{ body?: unknown; teamId?: unknown }>(request);
  const body = typeof input?.body === 'string' ? input.body.trim() : null;
  const teamId = input?.teamId ?? null;
  if (body === null || body.length > MAX_BODY) return errorResponse(`Tin nhắn tối đa ${MAX_BODY} ký tự`, 400);
  if (teamId === null && !body) return errorResponse('Tin nhắn đang trống', 400);
  if (teamId !== null) {
    const team =
      typeof teamId === 'string' &&
      (await env.DB.prepare('SELECT 1 FROM meta_teams WHERE id = ?1').bind(teamId).first());
    if (!team) return errorResponse('Đội này không còn', 400);
  }
  // Tài khoản còn PIN 1234 thì ai cũng vào được: không để tin riêng nằm chờ ở đó.
  if (room.peer && (await hasDefaultPin(env.DB, room.peer))) return errorResponse(blockedMessage(room.peer.name), 403);

  const now = Date.now();
  const joinRoom = env.DB.prepare(
    'INSERT OR IGNORE INTO chat_reads (profile_id, room, peer_id) VALUES (?1, ?2, ?3)',
  );
  // Giới hạn nằm ngay trong câu INSERT nên gửi song song cũng không vượt được.
  const [inserted] = await env.DB.batch<{ id: number }>([
    env.DB.prepare(
      `INSERT INTO chat_messages (room, sender_id, recipient_id, body, team_id, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6
        WHERE (SELECT COUNT(*) FROM chat_messages WHERE sender_id = ?2 AND created_at > ?7) < ${RATE_LIMIT}
       RETURNING id`,
    ).bind(room.key, me.id, room.peer?.id ?? null, body, teamId, now, now - RATE_WINDOW_MS),
    ...(room.peer
      ? [joinRoom.bind(me.id, room.key, room.peer.id), joinRoom.bind(room.peer.id, room.key, me.id)]
      : []),
  ]);
  const id = inserted.results[0]?.id;
  if (id === undefined) return errorResponse('Bạn gửi nhanh quá, chờ vài giây rồi gửi lại', 429);

  const message = toMessage(
    { id, sender_id: me.id, sender: me.name, body, team_id: teamId as string | null, created_at: now, deleted_at: null },
    me,
  );
  return json({ message }, 201);
});
