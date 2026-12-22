/** Lệnh ghi dữ liệu game, chỉ admin. Đi qua `request` của api.ts (Bearer + ApiError). */
import { request } from '../api'

export type EditKind = 'generals' | 'tactics' | 'meta_teams'
/** Mọi loại mà route /api/admin/gamedata nhận. */
export type GameDataKind = EditKind | 'meta_team_sets' | 'formations' | 'bonds'
export type UploadKind = 'generals' | 'teams'

const entityPath = (kind: GameDataKind, id: string) => `/api/admin/gamedata/${kind}/${encodeURIComponent(id)}`

/** Tạo/sửa: `entity` là object ĐẦY ĐỦ. */
export function putEntity(kind: GameDataKind, entity: { id: string }): Promise<unknown> {
  return request(entityPath(kind, entity.id), { method: 'PUT', auth: true, body: entity })
}

export function deleteEntity(kind: GameDataKind, id: string): Promise<unknown> {
  return request(entityPath(kind, id), { method: 'DELETE', auth: true })
}

/** Lưu ảnh lên R2; `url` (`img/r2/<key>`) là giá trị ghi vào trường `image`. */
export function uploadImage(kind: UploadKind, id: string, file: File): Promise<{ key: string; url: string }> {
  const body = new FormData()
  body.set('file', file)
  body.set('kind', kind)
  body.set('id', id)
  return request('/api/admin/upload', { method: 'POST', auth: true, body })
}
