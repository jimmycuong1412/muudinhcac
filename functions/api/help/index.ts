/**
 * /api/help
 *  - GET  → phiếu nhờ của chính mình, kèm số bộ đội đã được ghép.
 *  - POST → tạo phiếu { note }.
 */
import { authRoute, MAX_REQUEST_NOTE, MAX_REQUESTS } from '../../_lib/help';
import { errorResponse, json, readJson } from '../../_lib/http';

interface Env {
  DB: D1Database;
}

export const onRequestGet = authRoute<Env>(async ({ env }, me) => {
  const res = await env.DB.prepare(
    `SELECT r.id, r.note, r.created_at AS createdAt,
            (SELECT COUNT(*) FROM help_builds b WHERE b.request_id = r.id) AS builds
       FROM help_requests r WHERE r.owner_id = ?1 ORDER BY r.created_at DESC`,
  )
    .bind(me.id)
    .all();
  return json({ requests: res.results ?? [] });
});

export const onRequestPost = authRoute<Env>(async ({ request, env }, me) => {
  const body = await readJson<{ note?: unknown }>(request);
  const note = typeof body?.note === 'string' ? body.note.trim() : null;
  if (note === null || note.length > MAX_REQUEST_NOTE) {
    return errorResponse(`Lời nhắn tối đa ${MAX_REQUEST_NOTE} ký tự`, 400);
  }
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM help_requests WHERE owner_id = ?1')
    .bind(me.id)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_REQUESTS) {
    return errorResponse(`Tối đa ${MAX_REQUESTS} phiếu — hãy xoá bớt phiếu cũ`, 409);
  }
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO help_requests (id, owner_id, note, created_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(id, me.id, note, Date.now())
    .run();
  return json({ id }, 201);
});
