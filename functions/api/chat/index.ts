/**
 * GET /api/chat — các cuộc trò chuyện của mình, số chưa đọc và tên thành viên để bắt đầu nhắn.
 */
import { hasDefaultPin, listRooms, sumUnread } from '../../_lib/chat';
import { authRoute } from '../../_lib/help';
import { json } from '../../_lib/http';

interface Env {
  DB: D1Database;
}

export const onRequestGet = authRoute<Env>(async ({ env }, me) => {
  const needsPin = await hasDefaultPin(env.DB, me);
  const rooms = await listRooms(env.DB, me, needsPin);
  const members = await env.DB.prepare('SELECT id, name FROM profiles WHERE id <> ?1 ORDER BY name_key')
    .bind(me.id)
    .all<{ id: string; name: string }>();
  return json({
    needsPin,
    unread: sumUnread(rooms),
    rooms: rooms.map((r) => ({ with: r.peer_id ?? 'all', name: r.name, unread: r.unread })),
    members: members.results ?? [],
  });
});
