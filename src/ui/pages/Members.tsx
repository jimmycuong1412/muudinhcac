import { useCallback, useEffect, useMemo, useState } from 'react'
import type { GameData } from '../../engine/types'
import * as adminApi from '../admin/admin-api'
import type { AdminProfile } from '../admin/admin-api'
import { ProfileActions, errorText, useProfileRun } from '../admin/ProfileActions'
import { useAdmin } from '../admin/useAdmin'
import * as api from '../api'
import type { Member } from '../api'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { groupByFaction } from '../groupByFaction'
import { visibleGenerals } from '../hiddenGenerals'
import { matchesQuery } from '../search'
import { filterByInventory, store } from '../store'
import { MetaTeams } from './MetaTeams'

/* ===========================================================================
 * Trang "Thành viên": xem tướng, chiến pháp và đội meta ghép được của người khác.
 * Kho chỉ xem — máy chủ không có lệnh ghi kho người khác. Admin có thêm nút đặt PIN và xoá.
 * ======================================================================== */

export interface MembersProps {
  data?: GameData
  /** Đang xem một người; không có = danh sách. */
  memberId?: string
  loggedIn: boolean
  onOpen: (id?: string) => void
  onLogin: () => void
}

type View = 'teams' | 'generals' | 'tactics'

const VIEWS: { id: View; label: string }[] = [
  { id: 'teams', label: 'Đội ghép được' },
  { id: 'generals', label: 'Tướng' },
  { id: 'tactics', label: 'Chiến pháp' },
]

/** Mở khung chat nổi với một người. */
const openChat = (memberId: string) => store.set({ chatOpen: true, chatRoom: memberId })

export function Members({ data: dataProp, memberId, loggedIn, onOpen, onLogin }: MembersProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    // Đăng xuất thì bỏ luôn dữ liệu đã tải.
    setMembers(null)
    setError('')
    if (!loggedIn) return
    let alive = true
    api.listMembers()
      .then((r) => alive && setMembers(r.members))
      .catch((e) => alive && setError(e instanceof Error ? e.message : 'Có lỗi xảy ra'))
    return () => {
      alive = false
    }
  }, [loggedIn])

  // Quyền quản lý từng người (chủ, chính mình) chỉ API admin mới cho biết.
  const isAdmin = useAdmin()
  const manage = isAdmin && loggedIn && !memberId
  const [profiles, setProfiles] = useState<AdminProfile[]>([])
  const loadProfiles = useCallback(async () => {
    try {
      setProfiles((await adminApi.listProfiles()).profiles)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  useEffect(() => {
    if (manage) void loadProfiles()
  }, [manage, loadProfiles])
  const admin = useProfileRun(async () => {
    try {
      setMembers((await api.listMembers()).members)
    } catch (e) {
      setError(errorText(e))
    }
    await loadProfiles()
  })

  // Đếm đúng những gì trang kho của họ hiện: không tính tướng tạm ẩn và chiến pháp tự mang.
  const generals = useMemo(() => visibleGenerals(data.generals), [data])
  const tactics = useMemo(() => data.tactics.filter((t) => !t.isSelfOnly), [data])

  if (!loggedIn) {
    return (
      <section className="tb-page">
        <h2>Thành viên</h2>
        <p className="tb-empty">Đăng nhập để xem kho của các thành viên.</p>
        <button type="button" onClick={onLogin}>Đăng nhập</button>
      </section>
    )
  }

  const selected = memberId ? members?.find((m) => m.id === memberId) : undefined

  if (memberId) {
    return (
      <section className="tb-page">
        <button type="button" onClick={() => onOpen()}>← Thành viên</button>
        {error && <p className="tb-error" role="alert">{error}</p>}
        {!members && !error && <p className="tb-empty">Đang tải…</p>}
        {members && !selected && <p className="tb-empty">Không tìm thấy thành viên này.</p>}
        {selected && (
          <MemberView key={selected.id} member={selected} data={data} generals={generals} tactics={tactics} />
        )}
      </section>
    )
  }

  const shown = (members ?? []).filter((m) => matchesQuery(query, m.name))

  return (
    <section className="tb-page">
      <h2>Thành viên{members && ` (${members.length})`}</h2>
      <input
        type="search"
        className="tb-admin-search"
        aria-label="Tìm tên"
        placeholder="Tìm tên…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {manage && admin.notice && <p className="tb-card-meta" role="status">{admin.notice}</p>}
      {manage && admin.error && <p className="tb-error" role="alert">{admin.error}</p>}
      {error && <p className="tb-error" role="alert">{error}</p>}
      {!members && !error && <p className="tb-empty">Đang tải…</p>}
      {members && shown.length === 0 && <p className="tb-empty">Không có thành viên nào khớp.</p>}
      <div className="tb-admin-list">
        {shown.map((m) => {
          const g = filterByInventory(generals, m.inventory.generals).length
          const t = filterByInventory(tactics, m.inventory.tactics).length
          const profile = manage ? profiles.find((p) => p.id === m.id) : undefined
          return (
            <div key={m.id} className="tb-member-item">
              {/* Bấm đâu trên thẻ cũng mở kho (CSS kéo nút phủ cả thẻ), trừ nút nhắn riêng nằm trên. */}
              <div className="tb-admin-row tb-member-row" data-testid="member-row">
                <button type="button" className="tb-admin-who tb-member-open" onClick={() => onOpen(m.id)}>
                  <span className="tb-card-name">{m.name}</span>
                  {m.isSelf && <span className="tb-card-meta">(bạn)</span>}
                  {g === generals.length && t === tactics.length && (
                    <span className="tb-badge tb-badge-warn">Chưa chỉnh kho</span>
                  )}
                </button>
                {!m.isSelf && (
                  <button
                    type="button"
                    className="tb-member-chat"
                    aria-label={`Nhắn riêng ${m.name}`}
                    title="Nhắn riêng"
                    onClick={() => openChat(m.id)}
                  >
                    💬
                  </button>
                )}
                <span className="tb-card-meta">{g} tướng · {t} chiến pháp</span>
              </div>
              {/* Tài khoản chủ: máy chủ từ chối, không cần nút quản lý. */}
              {profile && !m.isSelf && !profile.isOwner && (
                <ProfileActions profile={profile} busy={admin.busy} run={admin.run} only={['pin', 'delete']} />
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function MemberView({
  member,
  data,
  generals,
  tactics,
}: {
  member: Member
  data: GameData
  generals: GameData['generals']
  tactics: GameData['tactics']
}) {
  const [view, setView] = useState<View>('teams')
  const ownedGenerals = filterByInventory(generals, member.inventory.generals)
  const ownedTactics = filterByInventory(tactics, member.inventory.tactics)

  return (
    <>
      <div className="tb-member-head">
        <h2>
          {member.name} <span className="tb-card-meta">(chỉ xem)</span>
        </h2>
        {!member.isSelf && (
          <button type="button" onClick={() => openChat(member.id)}>
            Nhắn riêng
          </button>
        )}
      </div>
      <div className="tb-tabs" role="group" aria-label="Xem">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-current={view === v.id ? 'page' : undefined} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>

      {view === 'teams' && (
        <MetaTeams
          data={data}
          inventory={member.inventory.generals}
          inventoryTactics={member.inventory.tactics}
          readOnly
        />
      )}

      {view === 'generals' &&
        groupByFaction(ownedGenerals).map(([group, list]) => (
          <div key={group} className="tb-group">
            <h3 className="tb-group-title">
              {group} <span className="tb-inv-count">({list.length})</span>
            </h3>
            <div className="tb-grid">
              {list.map((g) => (
                <div key={g.id} className="tb-card" data-testid="member-general" data-faction={g.faction || undefined}>
                  <GeneralAvatar general={g} />
                  <span className="tb-card-name">{g.nameVi}</span>
                </div>
              ))}
            </div>
          </div>
        ))}

      {view === 'tactics' && (
        <div className="tb-grid">
          {ownedTactics.map((t) => (
            <div key={t.id} className="tb-card" data-testid="member-tactic">
              <span className="tb-card-name">{t.nameVi}</span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
