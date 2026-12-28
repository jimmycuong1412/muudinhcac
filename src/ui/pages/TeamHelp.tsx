import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { GameData } from '../../engine/types'
import { emptyTeam, type HelpTeam } from '../../engine/helpTeams'
import * as api from '../api'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { CopyLink } from '../components/CopyLink'
import { Owned } from './MetaTeams'
import { TeamBuilder } from './TeamBuilder'

/* ===========================================================================
 * Nhờ ghép đội: phiếu của mình, và trang của một phiếu (mở từ link).
 * Chủ phiếu chỉ xem các bộ đội; người khác ghép bộ của mình.
 * ======================================================================== */

export interface TeamHelpProps {
  data?: GameData
  /** Đang mở một phiếu; không có = danh sách phiếu của mình. */
  helpId?: string
  loggedIn: boolean
  /** Hiện ngay tại link khi chưa đăng nhập, để đăng nhập xong không lạc mất phiếu. */
  loginForm: ReactNode
  onOpen: (id?: string) => void
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra')
const day = (ms: number) => new Date(ms).toLocaleDateString('vi-VN')

export function TeamHelp({ data: dataProp, helpId, loggedIn, loginForm, onOpen }: TeamHelpProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  if (!loggedIn) {
    return (
      <section className="tb-page">
        <h2>Nhờ ghép đội</h2>
        <p className="tb-empty">Đăng nhập để {helpId ? 'xem phiếu nhờ này' : 'tạo phiếu nhờ ghép đội'}.</p>
        {loginForm}
      </section>
    )
  }
  return helpId ? (
    <HelpPage key={helpId} id={helpId} data={data} onOpen={onOpen} />
  ) : (
    <MyRequests onOpen={onOpen} />
  )
}

/** Nút xoá hai bước, tránh bấm nhầm. */
function DeleteButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return <button type="button" onClick={() => setAsking(true)}>{label}</button>
  }
  return (
    <>
      <button type="button" className="tb-danger" onClick={onConfirm}>Xoá hẳn</button>
      <button type="button" onClick={() => setAsking(false)}>Thôi</button>
    </>
  )
}

function MyRequests({ onOpen }: { onOpen: (id?: string) => void }) {
  const [requests, setRequests] = useState<api.HelpRequestSummary[] | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    api.listHelp()
      .then((r) => setRequests(r.requests))
      .catch((e) => setError(message(e)))
  }, [])
  useEffect(load, [load])

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { id } = await api.createHelp(note.trim())
      onOpen(id)
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  async function remove(id: string) {
    setError('')
    try {
      await api.deleteHelp(id)
      load()
    } catch (err) {
      setError(message(err))
    }
  }

  return (
    <section className="tb-page">
      <h2>Nhờ ghép đội</h2>
      <p className="tb-card-meta">Tạo link rồi gửi cho người bạn muốn nhờ. Họ ghép đội từ tướng và chiến pháp bạn đang có.</p>
      <form className="tb-help-form" onSubmit={create}>
        <input
          aria-label="Lời nhắn"
          placeholder="Lời nhắn, ví dụ: cần đội đi S2"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit" disabled={busy}>Tạo link</button>
      </form>
      {error && <p className="tb-error" role="alert">{error}</p>}
      {!requests && !error && <p className="tb-empty">Đang tải…</p>}
      {requests?.length === 0 && <p className="tb-empty">Bạn chưa có phiếu nào.</p>}
      <div className="tb-admin-list">
        {requests?.map((r) => (
          <div key={r.id} className="tb-admin-row">
            <div className="tb-admin-who">
              <span className="tb-card-name">{r.note || '(không lời nhắn)'}</span>
              <span className="tb-card-meta">{day(r.createdAt)}</span>
              <span className={`tb-badge${r.builds ? ' tb-badge-warn' : ''}`}>{r.builds} bộ đội</span>
            </div>
            <div className="tb-admin-actions">
              <button type="button" onClick={() => onOpen(r.id)}>Mở</button>
              <DeleteButton label="Xoá" onConfirm={() => remove(r.id)} />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function HelpPage({ id, data, onOpen }: { id: string; data: GameData; onOpen: (id?: string) => void }) {
  const [view, setView] = useState<api.HelpView | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.getHelp(id)
      .then(setView)
      .catch((e) => setError(message(e)))
  }, [id])
  useEffect(load, [load])

  const missing = useMemo(() => new Set(view?.inventory.generals), [view])
  const missingTactics = useMemo(() => new Set(view?.inventory.tactics), [view])

  async function remove(helperId: string) {
    setError('')
    try {
      await api.deleteHelpBuild(id, helperId)
      load()
    } catch (e) {
      setError(message(e))
    }
  }

  const back = <button type="button" onClick={() => onOpen()}>← Phiếu của tôi</button>

  if (!view) {
    return (
      <section className="tb-page">
        {back}
        {error ? <p className="tb-error" role="alert">{error}</p> : <p className="tb-empty">Đang tải…</p>}
      </section>
    )
  }

  const { request, builds, inventory } = view
  const mine = builds.find((b) => b.isSelf)

  return (
    <section className="tb-page">
      {back}
      <h2>{request.isOwner ? 'Đội ghép giúp bạn' : `Ghép đội giúp: ${request.ownerName}`}</h2>
      {request.note && <p className="tb-help-note">“{request.note}”</p>}
      {error && <p className="tb-error" role="alert">{error}</p>}

      {request.isOwner ? (
        <>
          <div className="tb-detail-bar tb-team-bar">
            {/* Đường dẫn thật (functions/nho-ghep) để Zalo… hiện “Hãy giúp <tên> ghép đội”. */}
            <CopyLink url={`${window.location.origin}/nho-ghep/${encodeURIComponent(id)}`} />
          </div>
          {builds.length === 0 && <p className="tb-empty">Chưa ai ghép. Gửi link cho người bạn muốn nhờ.</p>}
          {builds.map((b) => (
            <section key={b.helperId} className="tb-help-build">
              <div className="tb-help-build-head">
                <h3>{b.helperName}</h3>
                <span className="tb-card-meta">{day(b.updatedAt)}</span>
                <DeleteButton label="Xoá bộ này" onConfirm={() => remove(b.helperId)} />
              </div>
              <div className="tb-meta-list">
                {b.teams.map((t, i) => (
                  <SavedTeam
                    key={i}
                    title={`Đội ${i + 1}`}
                    team={t}
                    data={data}
                    missing={missing}
                    missingTactics={missingTactics}
                  />
                ))}
              </div>
            </section>
          ))}
        </>
      ) : (
        <TeamBuilder
          data={data}
          inventory={inventory}
          initial={mine?.teams ?? [emptyTeam()]}
          onSave={(teams) => api.saveHelpBuild(id, teams)}
        />
      )}
    </section>
  )
}

/** Một đội đã lưu (chỉ xem). Thứ người nhờ không còn thì tô đỏ. */
function SavedTeam({
  title,
  team,
  data,
  missing,
  missingTactics,
}: {
  title: string
  team: HelpTeam
  data: GameData
  missing: Set<string>
  missingTactics: Set<string>
}) {
  const formation = data.formations.find((f) => f.id === team.formationId)
  return (
    <article className="tb-card tb-meta-card tb-open">
      <header className="tb-meta-head">
        <h4 className="tb-meta-title">{title}</h4>
        {team.troopType && <span className="tb-badge">{team.troopType}</span>}
        {formation && <span className="tb-meta-formation">Trận pháp: {formation.nameVi}</span>}
      </header>
      <div className="tb-meta-members">
        {team.members.map((m, i) => {
          if (!m.generalId) return null
          const g = data.byId.generals.get(m.generalId)
          return (
            <div key={i} className="tb-meta-member">
              <div className="tb-meta-member-head" data-faction={g?.faction || undefined}>
                {g && <GeneralAvatar general={g} size={44} />}
                <div className="tb-meta-member-name">
                  <strong>
                    <Owned id={m.generalId} missing={missing}>{g?.nameVi ?? m.generalId}</Owned>
                  </strong>
                </div>
              </div>
              <ul className="tb-meta-tactics">
                {m.tactics.map((tacticId, k) => (
                  <li key={k}>
                    <span className="tb-meta-tactic-label">{`CP${k + 1}`}</span>
                    {tacticId ? (
                      <Owned id={tacticId} missing={missingTactics}>
                        {data.byId.tactics.get(tacticId)?.nameVi ?? tacticId}
                      </Owned>
                    ) : (
                      <span className="tb-card-meta">để trống</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      {team.note && (
        <div className="tb-meta-note">
          <strong>Ghi chú</strong>
          <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{team.note}</p>
        </div>
      )}
    </article>
  )
}
