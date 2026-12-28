import { useEffect, useMemo, useRef, useState } from 'react'
import type { General, Tactic } from '../../engine/types'
import { groupByFaction } from '../groupByFaction'
import { visibleGenerals } from '../hiddenGenerals'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { Turnstile } from '../components/Turnstile'
import { store as sharedStore, type Store } from '../store'
import * as api from '../api'
import type { AccountView } from '../route'
import { clearSession as clearStoreSession } from '../session'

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
  /** Màn hiện khi đã đăng nhập: kho tướng, kho chiến pháp hoặc đổi mã PIN. */
  view?: AccountView
  /** Bấm "Đóng" ở màn đổi mã PIN. */
  onClosePin?: () => void
}

type Mode = 'login' | 'create'

export function Profile({
  store = sharedStore,
  generals: generalsProp,
  tactics: tacticsProp,
  view: requestedView = 'generals',
  onClosePin = () => {},
}: ProfileProps) {
  // Trang quản lý (admin) do App vẽ riêng; ai không phải admin mà tới đây thì về kho tướng.
  const view = requestedView === 'manage' ? 'generals' : requestedView
  const allGenerals = useGameDataOr(generalsProp, (d) => d.generals)
  const generals = useMemo(() => visibleGenerals(allGenerals), [allGenerals])
  const allTactics = useGameDataOr(tacticsProp, (d) => d.tactics)
  // Chiến pháp tự mang đi liền với tướng, không phải thứ để đánh dấu trong kho.
  const tactics = useMemo(() => allTactics.filter((t) => !t.isSelfOnly), [allTactics])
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
    return (
      <InventoryScreen
        store={store}
        name={profile!.name}
        generals={generals}
        tactics={tactics}
        view={view}
        onClosePin={onClosePin}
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
  // Captcha chỉ dành cho tạo profile, và chỉ khi máy chủ đã bật (có siteKey).
  const [siteKey, setSiteKey] = useState<string | null>(null)
  const [captcha, setCaptcha] = useState('')
  const [captchaRound, setCaptchaRound] = useState(0)
  const [captchaError, setCaptchaError] = useState<string | null>(null)

  // Hỏi lại sau mỗi lần tạo không thành, phòng khi lần hỏi trước bị lỗi mạng.
  useEffect(() => {
    if (mode !== 'create') return
    let alive = true
    Promise.resolve(api.getSignupConfig()).then((config) => {
      if (alive) setSiteKey(config?.turnstileSiteKey ?? null)
    }).catch(() => {
      /* không hỏi được — máy chủ vẫn tự kiểm khi tạo */
    })
    return () => { alive = false }
  }, [mode, captchaRound])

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
    if (siteKey && !captcha) return setError('Hãy xác nhận captcha trước khi tạo profile')
    setBusy(true)
    try {
      const r = await api.createProfile({
        name: name.trim(),
        pin,
        ...(siteKey ? { captchaToken: captcha } : {}),
      })
      afterAuth(r.name)
    } catch (err) {
      setError(err instanceof api.ApiError ? err.message : 'Không tạo được profile')
      // Mã captcha chỉ dùng được một lần.
      setCaptcha('')
      setCaptchaRound((n) => n + 1)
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
          onClick={() => { setMode('create'); setCaptcha(''); setCaptchaError(null); reset() }}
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
          {siteKey && (
            <Turnstile
              siteKey={siteKey}
              round={captchaRound}
              onToken={(token) => {
                setCaptcha(token)
                if (token) setCaptchaError(null)
              }}
              onError={(code) =>
                setCaptchaError(
                  `Captcha không xác nhận được trên trình duyệt này (mã ${code}). Hãy mở trang bằng Chrome, Safari hoặc Edge rồi thử lại.`,
                )
              }
              onLoadError={() => setError('Không tải được captcha — kiểm tra mạng rồi tải lại trang')}
            />
          )}
          {captchaError && <p role="alert" className="tb-error">{captchaError}</p>}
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
  view: AccountView
  onClosePin: () => void
}

type LoadState = 'loading' | 'ready' | 'error'

function InventoryScreen({ store, name, generals, tactics, view, onClosePin }: InventoryScreenProps) {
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
    clearStoreSession(store)
  }

  const missingSet = useMemo(() => new Set(missing), [missing])
  const missingTacticSet = useMemo(() => new Set(missingTactics), [missingTactics])
  const editable = loadState === 'ready'

  // Chia theo mùa trước, trong mỗi mùa mới chia theo phe (cùng thứ tự phe với trang Tướng).
  const generalsBySeason = useMemo(
    () =>
      ([1, 2, 3] as const)
        .map((season) => {
          const list = generals.filter((g) => g.season === season)
          // Tiêu đề mùa đã nói "SS mấy", nhóm chưa có phe không cần nhắc lại.
          const factions = groupByFaction(list).map(
            ([key, members]) => [key.startsWith('Tướng SS') ? 'Chưa rõ phe' : key, members] as const,
          )
          return { season, ids: list.map((g) => g.id), factions }
        })
        .filter((s) => s.ids.length > 0),
    [generals],
  )
  const ownedCount = (ids: string[]) => ids.filter((id) => !missingSet.has(id)).length

  const allGeneralIds = useMemo(() => generals.map((g) => g.id), [generals])
  // Đếm trên tướng đang hiện: kho đã lưu có thể còn ghi "thiếu" tướng tạm ẩn.
  const ownedGeneralCount = ownedCount(allGeneralIds)
  const allTacticIds = useMemo(() => tactics.map((t) => t.id), [tactics])
  // Như phía tướng: kho đã lưu có thể còn ghi "thiếu" chiến pháp không liệt kê ở đây.
  const ownedTacticCount = allTacticIds.filter((id) => !missingTacticSet.has(id)).length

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

  if (view === 'pin') {
    return (
      <section className="tb-profile">
        <h2>Đổi mã PIN</h2>
        <ChangePinForm onDone={onClosePin} />
      </section>
    )
  }

  return (
    <section className="tb-profile">
      <h2>{view === 'tactics' ? 'Kho chiến pháp' : 'Kho tướng'} của {name}</h2>

      {loadState === 'error' && (
        <p role="alert" className="tb-error">
          Không tải được kho. Tải lại trang để thử lại — tạm khoá chỉnh sửa để tránh ghi đè dữ liệu.
        </p>
      )}
      {saveError && <p role="alert" className="tb-error">{saveError}</p>}

      <p className="tb-hint">Mặc định chọn hết — bỏ chọn những cái bạn KHÔNG có.</p>

      {view === 'generals' && (
        <>
          <div className="tb-inv-section-head">
            <h3>Tướng <span className="tb-inv-count">({ownedGeneralCount}/{allGeneralIds.length})</span></h3>
            <BulkButtons
              testIdAll="inv-generals-all"
              testIdNone="inv-generals-none"
              disabled={!editable}
              onSet={(owned) => setGeneralsOwned(allGeneralIds, owned)}
            />
          </div>

          {generalsBySeason.map(({ season, ids: seasonIds, factions }) => (
            <div key={season} className="tb-inv-season" data-testid={`inv-season-${season}`}>
              <div className="tb-inv-season-head">
                <h4>SS{season} <span className="tb-inv-count">({ownedCount(seasonIds)}/{seasonIds.length})</span></h4>
                <BulkButtons
                  testIdAll={`inv-season-all-${season}`}
                  testIdNone={`inv-season-none-${season}`}
                  disabled={!editable}
                  onSet={(owned) => setGeneralsOwned(seasonIds, owned)}
                />
              </div>

              {factions.map(([faction, list]) => {
                const ids = list.map((g) => g.id)
                const key = `${season}-${faction}`
                return (
                  <div key={key} className="tb-inv-faction" data-testid={`inv-faction-${key}`}>
                    <div className="tb-inv-faction-head">
                      <h5>{faction} <span className="tb-inv-count">({ownedCount(ids)}/{ids.length})</span></h5>
                      <BulkButtons
                        testIdAll={`inv-faction-all-${key}`}
                        testIdNone={`inv-faction-none-${key}`}
                        disabled={!editable}
                        onSet={(owned) => setGeneralsOwned(ids, owned)}
                      />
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
            </div>
          ))}
        </>
      )}

      {view === 'tactics' && (
        <>
          <div className="tb-inv-section-head">
            <h3>Chiến pháp <span className="tb-inv-count">({ownedTacticCount}/{allTacticIds.length})</span></h3>
            <BulkButtons
              testIdAll="inv-tactics-all"
              testIdNone="inv-tactics-none"
              disabled={!editable}
              onSet={(owned) => setTacticsOwned(allTacticIds, owned)}
            />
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
        </>
      )}
    </section>
  )
}

function BulkButtons({
  testIdAll,
  testIdNone,
  disabled,
  onSet,
}: {
  testIdAll: string
  testIdNone: string
  disabled: boolean
  onSet: (owned: boolean) => void
}) {
  return (
    <div className="tb-inv-bulk">
      <button type="button" data-testid={testIdAll} disabled={disabled} onClick={() => onSet(true)}>
        Chọn hết
      </button>
      <button type="button" data-testid={testIdNone} disabled={disabled} onClick={() => onSet(false)}>
        Bỏ hết
      </button>
    </div>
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
