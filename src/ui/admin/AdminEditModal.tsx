/** Form sửa một thực thể (tướng / chiến pháp / đội meta) và nút "Sửa" chỉ hiện với admin. */
import { useState } from 'react'
import type { General, MetaTeam, Tactic } from '../../engine/types'
import { ApiError } from '../api'
import { assetUrl } from '../assets'
import { useReloadGameData } from '../GameDataContext'
import { deleteEntity, putEntity, uploadImage, type EditKind } from './admin-api'
import { applyDraft, FIELDS, metaTeamShapeError, toDraft, type DraftValue, type Field } from './entity-form'
import { useAdmin } from './useAdmin'

export type EditTarget =
  | { kind: 'generals'; entity: General }
  | { kind: 'tactics'; entity: Tactic }
  | { kind: 'meta_teams'; entity: MetaTeam }

export type AdminEditModalProps = EditTarget & {
  /** Đang tạo mới: không có nút Xóa (nút này vốn chỉ có ở đội meta). */
  isNew?: boolean
  onClose: () => void
}

const KIND_LABEL: Record<EditKind, string> = { generals: 'tướng', tactics: 'chiến pháp', meta_teams: 'đội' }

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Có lỗi xảy ra')

function FieldControl({
  field: f,
  value,
  onChange,
}: {
  field: Field
  value: DraftValue
  onChange: (v: DraftValue) => void
}) {
  if (f.type === 'bool') {
    return (
      <label className="tb-toggle">
        <input type="checkbox" checked={value as boolean} onChange={(e) => onChange(e.target.checked)} />
        {f.label}
      </label>
    )
  }
  if (f.type === 'multi') {
    const picked = value as string[]
    return (
      <fieldset>
        <legend>{f.label}</legend>
        {f.options!.map((o) => (
          <label key={o} className="tb-toggle">
            <input
              type="checkbox"
              checked={picked.includes(o)}
              onChange={(e) => onChange(e.target.checked ? [...picked, o] : picked.filter((x) => x !== o))}
            />
            {o}
          </label>
        ))}
      </fieldset>
    )
  }
  const common = {
    'aria-label': f.label,
    value: value as string,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  }
  return (
    <label>
      {f.label}
      {f.type === 'select' ? (
        <select {...common}>
          {f.nullable && <option value="">(không)</option>}
          {f.options!.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : f.type === 'textarea' || f.type === 'lines' || f.type === 'json' ? (
        <textarea {...common} rows={f.type === 'json' ? 12 : 3} spellCheck={f.type === 'textarea'} />
      ) : (
        <input {...common} type="text" inputMode={f.type === 'number' ? 'decimal' : undefined} />
      )}
    </label>
  )
}

export function AdminEditModal({ kind, entity, isNew = false, onClose }: AdminEditModalProps) {
  const fields = FIELDS[kind]
  const reload = useReloadGameData()
  const [draft, setDraft] = useState(() => toDraft(entity, fields))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (path: string, v: DraftValue) => setDraft((d) => ({ ...d, [path]: v }))
  const title = `${isNew ? 'Thêm' : 'Sửa'} ${KIND_LABEL[kind]}`

  /** Ghi lên máy chủ rồi tải lại dữ liệu. Lỗi ghi → giữ form mở với thông báo máy chủ. */
  async function commit(write: () => Promise<unknown>, done: string) {
    setError(null)
    setBusy(true)
    try {
      await write()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không ghi được dữ liệu')
      setBusy(false)
      return
    }
    try {
      await reload()
      onClose()
    } catch {
      setError(`${done}, nhưng chưa tải lại được dữ liệu — hãy tải lại trang.`)
      setBusy(false)
    }
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault()
    let next: General | Tactic | MetaTeam
    try {
      next = applyDraft<General | Tactic | MetaTeam>(entity, fields, draft)
      if (!next.nameVi.trim()) throw new Error('Tên tiếng Việt không được để trống')
      const shape = kind === 'meta_teams' ? metaTeamShapeError(next as MetaTeam) : null
      if (shape) throw new Error(shape)
    } catch (err) {
      setError(messageOf(err))
      return
    }
    void commit(() => putEntity(kind, next), 'Đã lưu')
  }

  function onDelete() {
    if (!window.confirm(`Xóa "${entity.nameVi}"? Không hoàn tác được.`)) return
    void commit(() => deleteEntity(kind, entity.id), 'Đã xóa')
  }

  async function onUpload(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file || kind === 'tactics') return
    setError(null)
    setBusy(true)
    try {
      const { url } = await uploadImage(kind === 'generals' ? 'generals' : 'teams', entity.id, file)
      set('image', url)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được ảnh lên')
    } finally {
      // Cho phép chọn lại đúng file đó.
      input.value = ''
      setBusy(false)
    }
  }

  return (
    <div className="tb-modal-backdrop">
      <form className="tb-modal" role="dialog" aria-modal="true" aria-label={title} onSubmit={onSave}>
        <div className="tb-modal-head">
          <h3>{title}</h3>
          <button type="button" className="tb-modal-close" aria-label="Đóng" title="Đóng" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="tb-card-meta">id: {entity.id}</p>
        {fields.map((f) => (
          <div key={f.path} className="tb-modal-field">
            <FieldControl field={f} value={draft[f.path]} onChange={(v) => set(f.path, v)} />
            {f.type === 'image' && (
              <>
                {draft[f.path] && <img src={assetUrl(draft[f.path] as string)} alt="Xem trước" height={72} />}
                <label>
                  Tải ảnh lên
                  <input
                    type="file"
                    aria-label="Tải ảnh lên"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(e) => void onUpload(e.target)}
                  />
                </label>
                <p className="tb-note">jpg/png/webp, tối đa 2MB. Tải xong nhớ bấm Lưu.</p>
              </>
            )}
          </div>
        ))}
        {error && (
          <p role="alert" className="tb-error">
            {error}
          </p>
        )}
        <div className="tb-actions tb-modal-actions">
          <button type="submit" disabled={busy}>
            Lưu
          </button>
          <button type="button" onClick={onClose}>
            Hủy
          </button>
          {/* Chỉ đội meta được xóa: tướng/chiến pháp không tạo lại được từ giao diện. */}
          {!isNew && kind === 'meta_teams' && (
            <button type="button" className="tb-modal-delete" disabled={busy} onClick={onDelete}>
              Xóa
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

/** Nút "Sửa" + form của nó. Người không phải admin không thấy gì. */
export function AdminEditButton(target: EditTarget) {
  const isAdmin = useAdmin()
  const [open, setOpen] = useState(false)
  if (!isAdmin) return null
  return (
    <>
      <button type="button" aria-label={`Sửa ${target.entity.nameVi}`} onClick={() => setOpen(true)}>
        Sửa
      </button>
      {open && <AdminEditModal {...target} onClose={() => setOpen(false)} />}
    </>
  )
}
