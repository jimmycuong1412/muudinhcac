import { useEffect, useMemo, useState } from 'react'
import type { General, Tactic } from '../../engine/types'
import { generals as allGenerals, tactics as allTactics } from '../data'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { store as sharedStore, type Store } from '../store'
import * as api from '../api'

/** Nhắc nhở passkey chỉ là khoá nhẹ (spec §8). */
const PIN_REMINDER = 'Mã PIN chỉ là khoá nhẹ — ĐỪNG dùng trùng mã PIN của dịch vụ khác.'

const NAME_RE = /^.{2,24}$/
const PIN_RE = /^\d{4}$/

function validName(name: string): boolean {
  return NAME_RE.test(name.trim())
}
function validPin(pin: string): boolean {
  return PIN_RE.test(pin)
}

/** Định dạng thời gian khoá còn lại thành chuỗi tiếng Việt. */
function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const min = Math.ceil(totalSec / 60)
  if (min >= 1) return `Thử lại sau ${min} phút`
  return `Thử lại sau ${totalSec} giây`
}

export interface ProfileProps {
  store?: Store
  generals?: General[]
  tactics?: Tactic[]
}

type Mode = 'login' | 'create'

export function Profile({ store = sharedStore, generals = allGenerals, tactics = allTactics }: ProfileProps) {
  const [profile, setProfileState] = useState(() => store.get().profile)
  const [missing, setMissing] = useState<string[]>(() => store.get().inventory)
  const [missingTactics, setMissingTactics] = useState<string[]>([])

  // Đồng bộ state cục bộ ↔ store.
  useEffect(() => store.subscribe((s) => {
    setProfileState(s.profile)
    setMissing(s.inventory)
  }), [store])

  const loggedIn = profile != null

  // Khi đã có token mà chưa có profile trong store → tự nạp /api/me.
  useEffect(() => {
    if (loggedIn) return
    if (!api.getToken()) return
    let alive = true
    api.getMe().then((me) => {
      if (!alive) return
      store.setProfile({ id: me.name, name: me.name })
      store.setInventory(me.inventory.generals)
      setMissingTactics(me.inventory.tactics)
    }).catch(() => {
      /* token hỏng/hết hạn — bỏ qua, giữ màn đăng nhập */
    })
    return () => { alive = false }
  }, [loggedIn, store])

  if (loggedIn) {
    return (
      <InventoryScreen
        store={store}
        name={profile!.name}
        generals={generals}
        tactics={tactics}
        missing={missing}
        missingTactics={missingTactics}
        setMissingTactics={setMissingTactics}
      />
    )
  }

  return <AuthScreen store={store} />
}

function AuthScreen({ store }: { store: Store }) {
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [lockedMsg, setLockedMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setError(null)
    setLockedMsg(null)
  }

  async function afterAuth(name: string) {
    store.setProfile({ id: name, name })
    try {
      const inv = await api.getInventory()
      store.setInventory(inv.generals)
    } catch {
      store.setInventory([])
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    reset()
    if (!validName(name)) return setError('Tên phải dài 2–24 ký tự')
    if (!validPin(pin)) return setError('Mã PIN phải gồm đúng 4 chữ số')
    if (pin !== pin2) return setError('Hai lần nhập mã PIN không khớp')
    setBusy(true)
    try {
      const r = await api.createProfile({ name: name.trim(), pin })
      await afterAuth(r.name)
    } catch (err) {
      setError(err instanceof api.ApiError ? err.message : 'Không tạo được profile')
    } finally {
      setBusy(false)
    }
  }

  async function onLogin(e: React.FormEvent) {
    e.preventDefault()
    reset()
    if (!validName(name)) return setError('Tên phải dài 2–24 ký tự')
    if (!validPin(pin)) return setError('Mã PIN phải gồm đúng 4 chữ số')
    setBusy(true)
    try {
      const r = await api.login({ name: name.trim(), pin })
      await afterAuth(r.name)
    } catch (err) {
      if (err instanceof api.ApiError && err.status === 429 && err.locked) {
        setLockedMsg(formatRemaining(err.remainingMs ?? 0))
      } else {
        setError(err instanceof api.ApiError ? err.message : 'Không đăng nhập được')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="tb-profile-auth">
      <h2>Profile</h2>

      <div className="tb-tabs" role="tablist" aria-label="Chế độ">
        <button
          type="button"
          aria-current={mode === 'login' ? 'page' : undefined}
          onClick={() => { setMode('login'); reset() }}
        >
          Vào profile
        </button>
        <button
          type="button"
          aria-current={mode === 'create' ? 'page' : undefined}
          onClick={() => { setMode('create'); reset() }}
        >
          Tạo profile
        </button>
      </div>

      {mode === 'create' ? (
        <form onSubmit={onCreate} className="tb-form">
          <label>
            Tên hiển thị
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
          </label>
          <label>
            Mã PIN
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              maxLength={4}
            />
          </label>
          <label>
            Nhắc lại mã PIN
            <input
              type="password"
              inputMode="numeric"
              value={pin2}
              onChange={(e) => setPin2(e.target.value)}
              maxLength={4}
            />
          </label>
          <p className="tb-hint">{PIN_REMINDER}</p>
          {error && <p role="alert" className="tb-error">{error}</p>}
          <button type="submit" disabled={busy}>Tạo</button>
        </form>
      ) : (
        <form onSubmit={onLogin} className="tb-form">
          <label>
            Tên hiển thị
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
          </label>
          <label>
            Mã PIN
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              maxLength={4}
            />
          </label>
          {error && <p role="alert" className="tb-error">{error}</p>}
          {lockedMsg && <p role="alert" className="tb-locked">{lockedMsg}</p>}
          <button type="submit" disabled={busy}>Vào</button>
        </form>
      )}
    </section>
  )
}

interface InventoryScreenProps {
  store: Store
  name: string
  generals: General[]
  tactics: Tactic[]
  missing: string[]
  missingTactics: string[]
  setMissingTactics: (ids: string[]) => void
}

function InventoryScreen({
  store,
  name,
  generals,
  tactics,
  missing,
  missingTactics,
  setMissingTactics,
}: InventoryScreenProps) {
  const [changingPin, setChangingPin] = useState(false)
  const missingSet = useMemo(() => new Set(missing), [missing])
  const missingTacticSet = useMemo(() => new Set(missingTactics), [missingTactics])

  /** Lưu kho (chiều THIẾU) lên máy chủ; giữ store đồng bộ. */
  async function save(nextMissing: string[], nextMissingTactics: string[]) {
    store.setInventory(nextMissing)
    setMissingTactics(nextMissingTactics)
    try {
      await api.putInventory(nextMissing, nextMissingTactics)
    } catch {
      /* lỗi mạng — trạng thái cục bộ vẫn giữ; UI có thể thử lại lần sau */
    }
  }

  // Checkbox CHECKED = SỞ HỮU (= không nằm trong danh sách THIẾU). Mặc định chọn hết.
  function toggleGeneral(id: string, owned: boolean) {
    const next = new Set(missing)
    if (owned) next.delete(id)   // đang có → vẫn có
    else next.add(id)            // bỏ chọn → THIẾU
    void save([...next], missingTactics)
  }
  function toggleTactic(id: string, owned: boolean) {
    const next = new Set(missingTactics)
    if (owned) next.delete(id)
    else next.add(id)
    void save(missing, [...next])
  }

  async function onLogout() {
    await api.logout()
    store.setProfile(null)
    store.setInventory([])
    setMissingTactics([])
  }

  return (
    <section className="tb-profile">
      <div className="tb-profile-head">
        <h2>Kho của {name}</h2>
        <div className="tb-profile-actions">
          <button type="button" onClick={() => setChangingPin((v) => !v)}>Đổi mã PIN</button>
          <button type="button" onClick={onLogout}>Đăng xuất</button>
        </div>
      </div>

      {changingPin && <ChangePinForm onDone={() => setChangingPin(false)} />}

      <p className="tb-hint">Mặc định chọn hết — bỏ chọn những cái bạn KHÔNG có.</p>

      <h3>Tướng</h3>
      <ul className="tb-inv-list">
        {generals.map((g) => {
          const owned = !missingSet.has(g.id)
          return (
            <li key={g.id} data-testid={`inv-general-${g.id}`} className="tb-inv-row">
              <label className="tb-inv-label">
                <input
                  type="checkbox"
                  checked={owned}
                  onChange={(e) => toggleGeneral(g.id, e.target.checked)}
                />
                <GeneralAvatar general={g} size={40} />
                <span className="tb-inv-name">{g.nameVi}</span>
              </label>
            </li>
          )
        })}
      </ul>

      <h3>Chiến pháp</h3>
      <ul className="tb-inv-list">
        {tactics.map((t) => {
          const owned = !missingTacticSet.has(t.id)
          return (
            <li key={t.id} data-testid={`inv-tactic-${t.id}`} className="tb-inv-row">
              <label className="tb-inv-label">
                <input
                  type="checkbox"
                  checked={owned}
                  onChange={(e) => toggleTactic(t.id, e.target.checked)}
                />
                <span className="tb-inv-name">{t.nameVi}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ChangePinForm({ onDone }: { onDone: () => void }) {
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setOk(false)
    if (!validPin(oldPin) || !validPin(newPin)) {
      return setError('Mã PIN phải gồm đúng 4 chữ số')
    }
    setBusy(true)
    try {
      await api.changePin({ oldPin, newPin })
      setOk(true)
      setOldPin('')
      setNewPin('')
    } catch (err) {
      setError(err instanceof api.ApiError ? err.message : 'Không đổi được mã PIN')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="tb-form tb-changepin">
      <label>
        Mã PIN hiện tại
        <input type="password" inputMode="numeric" maxLength={4} value={oldPin} onChange={(e) => setOldPin(e.target.value)} />
      </label>
      <label>
        Mã PIN mới
        <input type="password" inputMode="numeric" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value)} />
      </label>
      <p className="tb-hint">{PIN_REMINDER}</p>
      {error && <p role="alert" className="tb-error">{error}</p>}
      {ok && <p role="status" className="tb-ok">Đã đổi mã PIN.</p>}
      <div className="tb-profile-actions">
        <button type="submit" disabled={busy}>Lưu mã PIN</button>
        <button type="button" onClick={onDone}>Đóng</button>
      </div>
    </form>
  )
}
