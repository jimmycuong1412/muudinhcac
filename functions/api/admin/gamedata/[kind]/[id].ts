/**
 * PUT / DELETE /api/admin/gamedata/:kind/:id — chỉ admin.
 * kind = tên bảng D1. PUT: body là object đầy đủ (body.id = :id), trả object đã lưu.
 * Dữ liệu sau thay đổi không nạp được, hoặc bản ghi cần xóa đang được dùng → 422, không ghi.
 */
import { deleteEntity, readAllGameData, TABLES, upsertEntity, type GameDataTable } from '../../../../_lib/gamedata-store';
import { checkDelete, checkPut, findEntity } from '../../../../_lib/gamedata-write';
import { adminRoute, errorResponse, json, readJson } from '../../../../_lib/http';

interface Env {
  DB: D1Database;
}

/** :kind và :id từ URL; null nếu kind không phải 1 trong 6 bảng. */
function target(params: Record<string, string | string[]>): { table: GameDataTable; id: string } | null {
  const table = TABLES.find((t) => t.table === params.kind)?.table;
  return table ? { table, id: String(params.id) } : null;
}

export const onRequestPut = adminRoute<Env>(async ({ request, env, params }) => {
  const t = target(params);
  if (!t) return errorResponse('Loại dữ liệu không hợp lệ', 400);

  const body = await readJson<Record<string, unknown>>(request);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return errorResponse('Body phải là một object JSON', 400);
  }
  if (body.id !== t.id) return errorResponse('id trong body phải trùng id trên URL', 400);

  const error = checkPut(await readAllGameData(env.DB), t.table, { ...body, id: t.id });
  if (error) return errorResponse(error, 422);

  await upsertEntity(env.DB, t.table, t.id, body);
  return json(body);
});

export const onRequestDelete = adminRoute<Env>(async ({ env, params }) => {
  const t = target(params);
  if (!t) return errorResponse('Loại dữ liệu không hợp lệ', 400);

  const data = await readAllGameData(env.DB);
  if (!findEntity(data, t.table, t.id)) return errorResponse('Không tìm thấy bản ghi', 404);
  const error = checkDelete(data, t.table, t.id);
  if (error) return errorResponse(error, 422);

  await deleteEntity(env.DB, t.table, t.id);
  return json({ ok: true });
});
