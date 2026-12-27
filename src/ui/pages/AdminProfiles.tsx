import { useCallback, useEffect, useState } from 'react'
import * as api from '../admin/admin-api'
import type { AdminProfile } from '../admin/admin-api'
import { matchesQuery } from '../search'

type Panel = 'pin' | 'admin' | 'delete'

const day = (ms: number) => new Date(ms).toLocaleDateString('vi-VN')
const message = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra')

/** Danh sách profile cho admin: đặt PIN, mở khoá, cấp/gỡ admin, xoá. Máy chủ mới là nơi chặn. */
export function AdminProfiles() {
  const [profiles, setProfiles] = useState<AdminProfile[] | null>(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setProfiles((await api.listProfiles()).profiles)
    } catch (e) {
      setError(message(e))
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await action()
      setNotice(done)
    } catch (e) {
      setError(message(e))
    }
    await load()
    setBusy(false)
  }

  const shown = (profiles ?? []).filter((p) => matchesQuery(query, p.name))

  return (
    <section className="tb-page">
      <h2>Quản lý profile{profiles && ` (${profiles.length})`}</h2>
      <input
        type="search"
        className="tb-admin-search"
        aria-label="Tìm tên"
        placeholder="Tìm tên…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {notice && <p className="tb-card-meta" role="status">{notice}</p>}
      {error && <p className="tb-error" role="alert">{error}</p>}
      {!profiles && !error && <p className="tb-empty">Đang tải…</p>}
      {profiles && shown.length === 0 && <p className="tb-empty">Không có profile nào khớp.</p>}
      <div className="tb-admin-list">
        {shown.map((p) => (
          <ProfileRow key={p.id} profile={p} busy={busy} run={run} />
        ))}
      </div>
    </section>
  )
}

function ProfileRow({
  profile: p,
  busy,
  run,
}: {
  profile: AdminProfile
  busy: boolean
  run: (action: () => Promise<unknown>, done: string) => Promise<void>
}) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const [text, setText] = useState('')
  const open = (next: Panel | null) => {
    setPanel(next)
    setText('')
  }
  const submit = (action: () => Promise<unknown>, done: string) => {
    open(null)
    void run(action, done)
  }
  // Tài khoản chủ và chính mình: máy chủ từ chối, nên không bày nút.
  const guarded = p.isOwner || p.isSelf

  return (
    <div className="tb-admin-row" data-testid="profile-row">
      <div className="tb-admin-who">
        <span className="tb-card-name">{p.name}</span>
        {p.isOwner ? (
          <span className="tb-badge">Chủ</span>
        ) : (
          p.isAdmin && <span className="tb-badge">Admin</span>
        )}
        {p.locked && <span className="tb-badge tb-badge-lack">Bị khoá</span>}
        {p.isSelf && <span className="tb-card-meta">(bạn)</span>}
        <div className="tb-card-meta">
          {p.generals} tướng · {p.tactics} chiến pháp · tạo {day(p.createdAt)} · cập nhật {day(p.updatedAt)}
        </div>
      </div>

      <div className="tb-admin-actions">
        {!guarded && (
          <button type="button" disabled={busy} onClick={() => open('pin')}>
            Đặt PIN
          </button>
        )}
        {p.locked && (
          <button type="button" disabled={busy} onClick={() => submit(() => api.unlockProfile(p.id), `Đã mở khoá ${p.name}.`)}>
            Mở khoá
          </button>
        )}
        {!guarded && (
          <>
            <button type="button" disabled={busy} onClick={() => open('admin')}>
              {p.isAdmin ? 'Gỡ admin' : 'Cấp admin'}
            </button>
            <button type="button" disabled={busy} onClick={() => open('delete')}>
              Xoá
            </button>
          </>
        )}
      </div>

      {panel === 'pin' && (
        <div className="tb-admin-panel">
          <label>
            PIN mới (4 số)
            <input
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <p className="tb-card-meta">{p.name} sẽ bị đăng xuất khỏi mọi máy. Nhắn họ đổi lại PIN sau khi vào.</p>
          <button
            type="button"
            disabled={!/^\d{4}$/.test(text)}
            onClick={() => submit(() => api.setProfilePin(p.id, text), `Đã đặt PIN mới cho ${p.name}.`)}
          >
            Lưu PIN
          </button>
          <button type="button" onClick={() => open(null)}>Huỷ</button>
        </div>
      )}

      {panel === 'admin' && (
        <div className="tb-admin-panel">
          <p>
            {p.isAdmin
              ? `Gỡ quyền admin của ${p.name}?`
              : `Cấp quyền admin cho ${p.name}? Người này sẽ sửa được dữ liệu game và quản lý profile.`}
          </p>
          <button
            type="button"
            onClick={() =>
              submit(
                () => api.setProfileAdmin(p.id, !p.isAdmin),
                p.isAdmin ? `Đã gỡ quyền admin của ${p.name}.` : `Đã cấp quyền admin cho ${p.name}.`,
              )
            }
          >
            Đồng ý
          </button>
          <button type="button" onClick={() => open(null)}>Huỷ</button>
        </div>
      )}

      {panel === 'delete' && (
        <div className="tb-admin-panel">
          <p>Mất luôn kho và đội đã lưu của {p.name}, không lấy lại được.</p>
          <label>
            {`Gõ "${p.name}" để xoá`}
            <input autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <button
            type="button"
            className="tb-danger"
            disabled={text !== p.name}
            onClick={() => submit(() => api.removeProfile(p.id), `Đã xoá ${p.name}.`)}
          >
            Xoá hẳn
          </button>
          <button type="button" onClick={() => open(null)}>Huỷ</button>
        </div>
      )}
    </div>
  )
}
