import { useEffect, useMemo, useRef, useState } from 'react'
import type { Faction, General, Tactic } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { store as sharedStore, type Store } from '../store'
import * as api from '../api'

/** Thứ tự phe dùng để nhóm danh sách tướng (khớp trang Tướng). */
const FACTIONS: readonly Faction[] = ['Ngụy', 'Thục', 'Ngô', 'Quần']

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

function isUnauthorized(err: unknown): boolean {
  return err instanceof api.ApiError && err.status === 401
}

export interface ProfileProps {
  store?: Store
  generals?: General[]
  tactics?: Tactic[]
}

type Mode = 'login' | 'create'

export function Profile({ store = sharedStore, generals: generalsProp, tactics: tacticsProp }: ProfileProps) {
  const generals = useGameDataOr(generalsProp, (d) => d.generals)
  const tactics = useGameDataOr(tacticsProp, (d) => d.tactics)
  const [profile, setProfileState] = useState(() => store.get().profile)

  // Đồng bộ profile cục bộ ↔ store.
  useEffect(() => store.subscribe((s) => setProfileState(s.profile)), [store])

  const loggedIn = profile != null

  // Khi đã có token mà chưa có profile trong store → tự nạp tên từ /api/me.
  // (Kho do InventoryScreen tự nạp qua getInventory khi đã đăng nhập.)
  useEffect(() => {
    if (loggedIn) return
    if (!api.getToken()) return
    let alive = true
    Promise.resolve(api.getMe()).then((me) => {
      if (!alive || !me) return
      store.setProfile({ id: me.name, name: me.name, isAdmin: me.isAdmin === true })
    }).catch(() => {
      /* token hỏng/hết hạn — bỏ qua, giữ màn đăng nhập */
    })
    return () => { alive = false }
  }, [loggedIn, store])

  if (loggedIn) {
    return <InventoryScreen store={store} name={profile!.name} generals={generals} tactics={tactics} />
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

  // Đăng nhập/tạo xong: set profile. Kho sẽ do InventoryScreen tự nạp (getInventory)
  // để có một đường nạp duy nhất, đúng + đủ (cả generals LẪN tactics).
  function afterAuth(authName: string) {
    store.setProfile({ id: authName, name: authName, isAdmin: false })
    // Đăng nhập không trả cờ admin → hỏi /api/me.
    Promise.resolve(api.getMe()).then((me) => {
      if (me?.isAdmin && store.get().profile?.name === authName) {
        store.setProfile({ id: authName, name: authName, isAdmin: true })
      }
    }).catch(() => {
      /* không lấy được cờ — dùng như người thường */
    })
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
      afterAuth(r.name)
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
      afterAuth(r.name)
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
}

type LoadState = 'loading' | 'ready' | 'error'

function InventoryScreen({ store, name, generals, tactics }: InventoryScreenProps) {
  const [changingPin, setChangingPin] = useState(false)
  const [missing, setMissing] = useState<string[]>(() => store.get().inventory)
  const [missingTactics, setMissingTactics] = useState<string[]>(() => store.get().inventoryTactics)
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [saveError, setSaveError] = useState<string | null>(null)

  // Hàng đợi PUT tuần tự: tránh race khi toggle nhanh (PUT sau không vượt PUT trước).
  const chainRef = useRef<Promise<unknown>>(Promise.resolve())

  // Nạp kho từ máy chủ (nguồn sự thật). Lỗi → loadState='error', CHẶN chỉnh sửa,
  // KHÔNG mặc định "sở hữu tất cả" (tránh toggle kế tiếp ghi đè server — I2).
  useEffect(() => {
    let alive = true
    setLoadState('loading')
    api.getInventory()
      .then((inv) => {
        if (!alive) return
        setMissing(inv.generals)
        setMissingTactics(inv.tactics)
        store.setInventory(inv.generals)
        store.setInventoryTactics(inv.tactics)
        setLoadState('ready')
      })
      .catch((err) => {
        if (!alive) return
        if (isUnauthorized(err)) {
          // Hết phiên: đưa về màn đăng nhập.
          clearSession()
          return
        }
        setLoadState('error')
      })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store])

  function clearSession() {
    store.setProfile(null)
    store.setInventory([])
    store.setInventoryTactics([])
  }

  const missingSet = useMemo(() => new Set(missing), [missing])
  const missingTacticSet = useMemo(() => new Set(missingTactics), [missingTactics])
  const editable = loadState === 'ready'

  // Nhóm tướng theo phe, giữ thứ tự FACTIONS; phe rỗng được bỏ qua.
  const generalsByFaction = useMemo(() => {
    const groups = new Map<Faction, General[]>()
    for (const f of FACTIONS) groups.set(f, [])
    for (const g of generals) {
      const arr = groups.get(g.faction)
      if (arr) arr.push(g)
      else groups.set(g.faction, [g]) // phe lạ (phòng xa) vẫn hiện
    }
    return [...groups.entries()].filter(([, arr]) => arr.length > 0)
  }, [generals])

  const allGeneralIds = useMemo(() => generals.map((g) => g.id), [generals])
  const allTacticIds = useMemo(() => tactics.map((t) => t.id), [tactics])
  const ownedGeneralCount = allGeneralIds.length - missingSet.size
  const ownedTacticCount = allTacticIds.length - missingTacticSet.size

  /**
   * Lưu kho (chiều THIẾU) lên máy chủ. Luôn gửi CẢ generals LẪN tactics để không
   * bao giờ ghi đè nhầm bên kia (I1). PUT xếp hàng tuần tự (I3). Lỗi → "chưa lưu
   * được"; 401 → clear phiên về đăng nhập.
   */
  function save(nextMissing: string[], nextMissingTactics: string[]) {
    // Cập nhật lạc quan state cục bộ + store.
    setMissing(nextMissing)
    setMissingTactics(nextMissingTactics)
    store.setInventory(nextMissing)
    store.setInventoryTactics(nextMissingTactics)
    setSaveError(null)

    chainRef.current = chainRef.current
      .catch(() => {})
      .then(() => api.putInventory(nextMissing, nextMissingTactics))
      .then(() => {
        setSaveError(null)
      })
      .catch((err) => {
        if (isUnauthorized(err)) {
          clearSession()
          return
        }
        setSaveError('Chưa lưu được — kiểm tra kết nối rồi thử lại.')
      })
  }

  // Checkbox CHECKED = SỞ HỮU (= không nằm trong danh sách THIẾU). Mặc định chọn hết.
  function toggleGeneral(id: string, owned: boolean) {
    if (!editable) return
    const next = new Set(missing)
    if (owned) next.delete(id)   // đang có → vẫn có
    else next.add(id)            // bỏ chọn → THIẾU
    save([...next], missingTactics)
  }
  function toggleTactic(id: string, owned: boolean) {
    if (!editable) return
    const next = new Set(missingTactics)
    if (owned) next.delete(id)
    else next.add(id)
    save(missing, [...next])
  }

  /**
   * Đặt sở hữu hàng loạt cho một nhóm id tướng: owned=true → bỏ chúng khỏi danh
   * sách THIẾU (chọn hết), owned=false → thêm chúng vào THIẾU (bỏ chọn hết).
   */
  function setGeneralsOwned(ids: string[], owned: boolean) {
    if (!editable) return
    const next = new Set(missing)
    for (const id of ids) {
      if (owned) next.delete(id)
      else next.add(id)
    }
    save([...next], missingTactics)
  }
  function setTacticsOwned(ids: string[], owned: boolean) {
    if (!editable) return
    const next = new Set(missingTactics)
    for (const id of ids) {
      if (owned) next.delete(id)
      else next.add(id)
    }
    save(missing, [...next])
  }

  async function onLogout() {
    // logout best-effort; DÙ máy chủ lỗi vẫn LUÔN xoá phiên cục bộ (I3).
    try {
      await api.logout()
    } catch {
      /* mạng lỗi — token cục bộ đã được client xoá trong finally của logout() */
    } finally {
      clearSession()
    }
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

      {loadState === 'error' && (
        <p role="alert" className="tb-error">
          Không tải được kho. Tải lại trang để thử lại — tạm khoá chỉnh sửa để tránh ghi đè dữ liệu.
        </p>
      )}
      {saveError && <p role="alert" className="tb-error">{saveError}</p>}

      <p className="tb-hint">Mặc định chọn hết — bỏ chọn những cái bạn KHÔNG có.</p>

      <div className="tb-inv-section-head">
        <h3>Tướng <span className="tb-inv-count">({ownedGeneralCount}/{allGeneralIds.length})</span></h3>
        <div className="tb-inv-bulk">
          <button
            type="button"
            data-testid="inv-generals-all"
            disabled={!editable}
            onClick={() => setGeneralsOwned(allGeneralIds, true)}
          >
            Chọn hết
          </button>
          <button
            type="button"
            data-testid="inv-generals-none"
            disabled={!editable}
            onClick={() => setGeneralsOwned(allGeneralIds, false)}
          >
            Bỏ hết
          </button>
        </div>
      </div>

      {generalsByFaction.map(([faction, list]) => {
        const ids = list.map((g) => g.id)
        const ownedInFaction = ids.filter((id) => !missingSet.has(id)).length
        return (
          <div key={faction} className="tb-inv-faction" data-testid={`inv-faction-${faction}`}>
            <div className="tb-inv-faction-head">
              <h4>{faction} <span className="tb-inv-count">({ownedInFaction}/{ids.length})</span></h4>
              <div className="tb-inv-bulk">
                <button
                  type="button"
                  data-testid={`inv-faction-all-${faction}`}
                  disabled={!editable}
                  onClick={() => setGeneralsOwned(ids, true)}
                >
                  Chọn hết
                </button>
                <button
                  type="button"
                  data-testid={`inv-faction-none-${faction}`}
                  disabled={!editable}
                  onClick={() => setGeneralsOwned(ids, false)}
                >
                  Bỏ hết
                </button>
              </div>
            </div>
            <ul className="tb-inv-list">
              {list.map((g) => {
                const owned = !missingSet.has(g.id)
                return (
                  <li key={g.id} data-testid={`inv-general-${g.id}`} className="tb-inv-row">
                    <label className="tb-inv-label">
                      <input
                        type="checkbox"
                        checked={owned}
                        disabled={!editable}
                        onChange={(e) => toggleGeneral(g.id, e.target.checked)}
                      />
                      <GeneralAvatar general={g} size={40} />
                      <span className="tb-inv-name">{g.nameVi}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}

      <div className="tb-inv-section-head">
        <h3>Chiến pháp <span className="tb-inv-count">({ownedTacticCount}/{allTacticIds.length})</span></h3>
        <div className="tb-inv-bulk">
          <button
            type="button"
            data-testid="inv-tactics-all"
            disabled={!editable}
            onClick={() => setTacticsOwned(allTacticIds, true)}
          >
            Chọn hết
          </button>
          <button
            type="button"
            data-testid="inv-tactics-none"
            disabled={!editable}
            onClick={() => setTacticsOwned(allTacticIds, false)}
          >
            Bỏ hết
          </button>
        </div>
      </div>
      <ul className="tb-inv-list">
        {tactics.map((t) => {
          const owned = !missingTacticSet.has(t.id)
          return (
            <li key={t.id} data-testid={`inv-tactic-${t.id}`} className="tb-inv-row">
              <label className="tb-inv-label">
                <input
                  type="checkbox"
                  checked={owned}
                  disabled={!editable}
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
