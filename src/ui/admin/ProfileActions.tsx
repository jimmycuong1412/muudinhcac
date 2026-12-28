import { useState } from 'react'
import * as api from './admin-api'
import type { AdminProfile } from './admin-api'
import { randomPin } from '../pin'

export type ProfileAction = 'pin' | 'unlock' | 'admin' | 'delete'
type Panel = 'pin' | 'admin' | 'delete'
export type RunProfileAction = (action: () => Promise<unknown>, done: string) => Promise<void>

const ALL: ProfileAction[] = ['pin', 'unlock', 'admin', 'delete']

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra')

/** Chạy một thao tác quản lý rồi tải lại danh sách, kèm thông báo thành công hoặc lỗi của máy chủ. */
export function useProfileRun(reload: () => Promise<void>) {
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run: RunProfileAction = async (action, done) => {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await action()
      setNotice(done)
    } catch (e) {
      setError(errorText(e))
    }
    await reload()
    setBusy(false)
  }

  return { notice, error, setError, busy, run }
}

/** Các nút quản lý một profile và ô xác nhận của chúng. Đặt trong một hàng flex cho phép xuống dòng. */
export function ProfileActions({
  profile: p,
  busy,
  run,
  only = ALL,
}: {
  profile: AdminProfile
  busy: boolean
  run: RunProfileAction
  only?: ProfileAction[]
}) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const [text, setText] = useState('')
  const open = (next: Panel | null) => {
    setPanel(next)
    // Số ngẫu nhiên thay vì 1234: người này có thể đã có tin riêng trong chat.
    setText(next === 'pin' ? randomPin() : '')
  }
  const submit = (action: () => Promise<unknown>, done: string) => {
    open(null)
    void run(action, done)
  }
  // Tài khoản chủ và chính mình: máy chủ từ chối, nên không bày nút.
  const guarded = p.isOwner || p.isSelf

  return (
    <>
      <div className="tb-admin-actions">
        {!guarded && only.includes('pin') && (
          <button type="button" disabled={busy} onClick={() => open('pin')}>
            Đặt PIN
          </button>
        )}
        {p.locked && only.includes('unlock') && (
          <button type="button" disabled={busy} onClick={() => submit(() => api.unlockProfile(p.id), `Đã mở khoá ${p.name}.`)}>
            Mở khoá
          </button>
        )}
        {!guarded && only.includes('admin') && (
          <button type="button" disabled={busy} onClick={() => open('admin')}>
            {p.isAdmin ? 'Gỡ admin' : 'Cấp admin'}
          </button>
        )}
        {!guarded && only.includes('delete') && (
          <button type="button" disabled={busy} onClick={() => open('delete')}>
            Xoá
          </button>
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
            onClick={() => submit(() => api.setProfilePin(p.id, text), `Đã đặt PIN mới cho ${p.name}: ${text}. Hãy nhắn riêng số này cho họ.`)}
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
    </>
  )
}
