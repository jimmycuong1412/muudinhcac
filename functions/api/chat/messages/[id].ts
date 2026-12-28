/**
 * DELETE /api/chat/messages/:id — xoá tin của mình; admin xoá được mọi tin ở kênh chung.
 * Nội dung mất hẳn, dòng còn lại để người đang xem biết tin đã bị xoá.
 */
import { authRoute } from '../../../_lib/help';
import { errorResponse, json } from '../../../_lib/http';

interface Env {
  DB: D1Database;
}

export const onRequestDelete = authRoute<Env>(async ({ env, params }, me) => {
  const row = await env.DB.prepare('SELECT id, sender_id, recipient_id FROM chat_messages WHERE id = ?1')
    .bind(String(params.id))
    .first<{ id: number; sender_id: string; recipient_id: string | null }>();
  const isPublic = row?.recipient_id === null;
  // Tin riêng của người khác: trả lời như thể không có.
  if (!row || (!isPublic && row.sender_id !== me.id && row.recipient_id !== me.id)) {
    return errorResponse('Không tìm thấy tin nhắn này', 404);
  }
  if (row.sender_id !== me.id && !(isPublic && me.is_admin === 1)) {
    return errorResponse('Bạn chỉ xoá được tin của mình', 403);
  }
  await env.DB.prepare(
    "UPDATE chat_messages SET body = '', team_id = NULL, deleted_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
  )
    .bind(row.id, Date.now())
    .run();
  return json({ ok: true });
});
