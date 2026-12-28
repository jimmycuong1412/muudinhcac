import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { GameData, MetaTeam, MetaTeamMember, TacticChoice, General } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { assetUrl } from '../assets'
import { matchesQuery } from '../search'
import { AdminEditButton, AdminEditModal } from '../admin/AdminEditModal'
import { newMetaTeam } from '../admin/entity-form'
import { useAdmin } from '../admin/useAdmin'
import { toHash } from '../route'

/* ===========================================================================
 * Trang "Đội hình meta": danh mục đội dựng sẵn theo mùa (S1–S3), chỉ hiển thị
 * (không chấm điểm). Mùa do trang tự giữ, không dùng store.seasonMode.
 * ======================================================================== */

export interface TeamOwnership {
  ok: boolean
  missingGeneralNames: string[]
}

export function tacticAvailable(c: TacticChoice, missing: Set<string>): boolean {
  const ids = [c.primaryId, ...c.alternateIds].filter((x): x is string => !!x)
  // Không có id nào (chưa map được) → không chặn.
  if (ids.length === 0) return true
  return ids.some((id) => !missing.has(id))
}

/**
 * Đội "ghép được" khi mọi tướng có id đều không thiếu, và mỗi chiến pháp có
 * ít nhất một lựa chọn (chính hoặc thay thế) không thiếu. id null không chặn.
 */
export function teamOwnership(
  team: MetaTeam,
  missingGenerals: Set<string>,
  missingTactics: Set<string>,
): TeamOwnership {
  const missingGeneralNames = team.members
    .filter((m) => m.generalId !== null && missingGenerals.has(m.generalId))
    .map((m) => m.generalNameVi)
  const tacticsOk = team.members.every(
    (m) => tacticAvailable(m.tactic1, missingTactics) && tacticAvailable(m.tactic2, missingTactics),
  )
  return { ok: missingGeneralNames.length === 0 && tacticsOk, missingGeneralNames }
}

/** Số món còn phải kiếm: tướng chưa có + chiến pháp không còn lựa chọn nào (trùng tính một). */
export function missingCount(
  team: MetaTeam,
  missingGenerals: Set<string>,
  missingTactics: Set<string>,
): number {
  const generals = team.members.filter((m) => m.generalId !== null && missingGenerals.has(m.generalId)).length
  const tactics = new Set(
    team.members
      .flatMap((m) => [m.tactic1, m.tactic2])
      .filter((c) => !tacticAvailable(c, missingTactics))
      .map((c) => c.primaryId ?? c.primaryVi),
  )
  return generals + tactics.size
}

function choiceText(primary: string, alternates: string[]): string {
  return alternates.length ? `${primary} / ${alternates.join(' / ')}` : primary
}

/** Tô xanh thứ đã có, đỏ thứ còn thiếu theo kho; chưa gắn được id thì để nguyên. */
export function Owned({ id, missing, children }: { id: string | null | undefined; missing: Set<string>; children: ReactNode }) {
  if (!id) return <span>{children}</span>
  const has = !missing.has(id)
  return (
    <span className={has ? 'tb-have' : 'tb-lack'} title={has ? 'đã có' : 'còn thiếu'}>
      {children}
    </span>
  )
}

/** "Chính / Thay thế", mỗi lựa chọn tô màu riêng. */
export function TacticNames({ c, missing }: { c: TacticChoice; missing: Set<string> }) {
  const ids = [c.primaryId, ...c.alternateIds]
  return (
    <span>
      {[c.primaryVi, ...c.alternatesVi].map((name, i) => {
        const id = ids[i]
        const label = <Owned id={id} missing={missing}>{name}</Owned>
        return (
          <Fragment key={i}>
            {i > 0 && ' / '}
            {id ? (
              <a className="tb-tactic-link" href={toHash({ tab: 'tactics', tacticId: id })}>
                {label}
              </a>
            ) : (
              label
            )}
          </Fragment>
        )
      })}
    </span>
  )
}

function MemberBlock({
  m,
  data,
  missingGenerals,
  missingTactics,
}: {
  m: MetaTeamMember
  data: GameData
  missingGenerals: Set<string>
  missingTactics: Set<string>
}) {
  const g: General | undefined = m.generalId ? data.byId.generals.get(m.generalId) : undefined
  const avatar = g ?? { nameVi: m.generalNameVi, image: null, faction: 'Quần' as const }
  const extras = [
    m.statPlan && ['Cộng điểm', m.statPlan],
    m.troopTypeVi && ['Binh chủng', m.troopTypeVi],
    m.traitVi && ['Đặc tính', m.traitVi],
    m.thaoLuoc?.length && ['Thao lược', m.thaoLuoc.join(', ')],
    m.uuTienVi && ['Ưu tiên', m.uuTienVi],
  ].filter(Boolean) as [string, string][]
  return (
    <div className="tb-meta-member">
      <div className="tb-meta-member-head" data-faction={g?.faction || undefined}>
        <GeneralAvatar general={avatar} size={44} />
        <div className="tb-meta-member-name">
          <strong>
            <Owned id={m.generalId} missing={missingGenerals}>{m.generalNameVi}</Owned>
          </strong>
          {m.extraNamesVi?.length ? (
            <span className="tb-meta-member-alt">
              {' '}(hoặc{' '}
              {m.extraNamesVi.map((name, i) => (
                <Fragment key={name}>
                  {i > 0 && ', '}
                  <Owned id={data.generals.find((x) => x.nameVi === name)?.id} missing={missingGenerals}>
                    {name}
                  </Owned>
                </Fragment>
              ))}
              )
            </span>
          ) : null}
        </div>
      </div>
      <ul className="tb-meta-tactics">
        <li>
          <span className="tb-meta-tactic-label">CP1</span>
          <TacticNames c={m.tactic1} missing={missingTactics} />
        </li>
        <li>
          <span className="tb-meta-tactic-label">CP2</span>
          <TacticNames c={m.tactic2} missing={missingTactics} />
        </li>
      </ul>
      {extras.length > 0 && (
        <details className="tb-meta-extras">
          <summary>Chi tiết</summary>
          {extras.map(([k, v]) => (
            <div key={k}>
              {k}: {v}
            </div>
          ))}
        </details>
      )}
    </div>
  )
}

export function TeamCard({
  team,
  data,
  missingGenerals,
  missingTactics,
  showSeason = false,
  showMissing = false,
  defaultOpen = false,
  readOnly = false,
}: {
  team: MetaTeam
  data: GameData
  missingGenerals: Set<string>
  missingTactics: Set<string>
  /** Gắn nhãn mùa, dùng khi danh sách trộn nhiều mùa. */
  showSeason?: boolean
  /** Gắn nhãn số món còn thiếu (khi xếp theo độ thiếu). */
  showMissing?: boolean
  /** Trên điện thoại thẻ mặc định chỉ hiện tên tướng; true = mở sẵn chiến pháp. */
  defaultOpen?: boolean
  /** Xem theo kho người khác: không link đội, không nút sửa. */
  readOnly?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const own = teamOwnership(team, missingGenerals, missingTactics)
  const lacking = showMissing ? missingCount(team, missingGenerals, missingTactics) : 0
  const f = team.formation
  const formation = f.primaryId ? data.formations.find((x) => x.id === f.primaryId) : undefined
  return (
    <article className={`tb-card tb-meta-card${open ? ' tb-open' : ''}`} data-testid="meta-team-card">
      <header className="tb-meta-head">
        <h3 className="tb-meta-title">{team.nameVi}</h3>
        {showSeason && <span className="tb-badge">{`S${team.season}`}</span>}
        <span className="tb-badge" data-testid="tier-badge">
          {team.tier}
        </span>
        {team.needsReview && <span className="tb-badge tb-badge-warn">cần rà</span>}
        {lacking > 0 && <span className="tb-badge tb-badge-lack">{`thiếu ${lacking}`}</span>}
        {!readOnly && (
          <a
            className="tb-team-link"
            href={toHash({ tab: 'metateams', teamId: team.id })}
            aria-label={`Link đội ${team.nameVi}`}
            title="Link tới đội này"
          >
            🔗
          </a>
        )}
        <span className="tb-meta-formation">
          {formation?.image && (
            <img src={assetUrl(formation.image)} alt={f.primaryVi} height={24} loading="lazy" />
          )}
          Trận pháp: {choiceText(f.primaryVi, f.alternatesVi)}
        </span>
        {!readOnly && <AdminEditButton kind="meta_teams" entity={team} />}
      </header>
      {team.image && (
        <img className="tb-meta-image" src={assetUrl(team.image)} alt={`Ảnh đội ${team.nameVi}`} loading="lazy" />
      )}
      <div className="tb-meta-members">
        {team.members.map((m, i) => (
          <MemberBlock
            key={i}
            m={m}
            data={data}
            missingGenerals={missingGenerals}
            missingTactics={missingTactics}
          />
        ))}
      </div>
      <button type="button" className="tb-meta-expand" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Ẩn chiến pháp' : 'Xem chiến pháp'}
      </button>
      {team.note && (
        <div className="tb-meta-note">
          <strong>Ghi chú</strong>
          <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{team.note}</p>
        </div>
      )}
    </article>
  )
}

/** Cách chép cũ: vẫn chạy ở nhiều trình duyệt nhúng trong ứng dụng khi Clipboard API bị chặn. */
function copyByTextarea(text: string): boolean {
  const box = document.createElement('textarea')
  box.value = text
  box.readOnly = true
  box.style.position = 'fixed'
  box.style.opacity = '0'
  document.body.appendChild(box)
  box.focus()
  box.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    box.remove()
  }
}

export function CopyLink({ url = window.location.href }: { url?: string }) {
  const [result, setResult] = useState<'idle' | 'copied' | 'manual'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setResult('copied')
    } catch {
      setResult(copyByTextarea(url) ? 'copied' : 'manual')
    }
  }
  return (
    <>
      <button type="button" onClick={copy}>Chép link</button>
      {/* Không tự chép được (và có ứng dụng không có thanh địa chỉ) → đưa link ra để chép tay. */}
      {result === 'manual' && (
        <input
          className="tb-copy-box"
          aria-label="Link để chép"
          readOnly
          autoFocus
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
      <span className="tb-meta-count" role="status">
        {result === 'copied' ? 'Đã chép link' : result === 'manual' ? 'Không tự chép được — hãy chép link trong ô' : ''}
      </span>
    </>
  )
}

export interface MetaTeamsProps {
  data?: GameData
  /** Xem riêng một đội (mở từ link). */
  teamId?: string
  /** id tướng THIẾU. */
  inventory?: string[]
  /** id chiến pháp THIẾU. */
  inventoryTactics?: string[]
  /** Xem theo kho người khác (trang Thành viên): chỉ xem. */
  readOnly?: boolean
}

export function MetaTeams({
  data: dataProp,
  teamId,
  inventory = [],
  inventoryTactics = [],
  readOnly = false,
}: MetaTeamsProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  const [season, setSeason] = useState<1 | 2 | 3>(1)
  const [tier, setTier] = useState('')
  const [query, setQuery] = useState('')
  // Mặc định ẩn các đội còn thiếu tướng/chiến pháp so với kho profile.
  const [hideIncomplete, setHideIncomplete] = useState(true)
  // Xếp theo độ thiếu thì hiện cả đội còn thiếu, nên ô "ẩn" không còn tác dụng.
  const [sort, setSort] = useState<'default' | 'missing'>('default')
  const byMissing = sort === 'missing'
  const hiding = hideIncomplete && !byMissing
  const isAdmin = useAdmin()
  const [newTeam, setNewTeam] = useState<MetaTeam | null>(null)

  const missingGenerals = useMemo(() => new Set(inventory), [inventory])
  const missingTactics = useMemo(() => new Set(inventoryTactics), [inventoryTactics])

  const seasonTeams = useMemo(() => data.metaTeams.filter((t) => t.season === season), [data, season])
  const tiers = useMemo(() => [...new Set(seasonTeams.map((t) => t.tier))], [seasonTeams])

  const matchFilters = seasonTeams.filter(
    (t) =>
      (tier === '' || t.tier === tier) &&
      matchesQuery(query, t.nameVi, ...t.members.map((m) => m.generalNameVi)),
  )
  // Số đội bị ẩn vì thiếu (chỉ tính trong phần đã lọc mùa/hạng/tìm).
  const incompleteCount = matchFilters.filter(
    (t) => !teamOwnership(t, missingGenerals, missingTactics).ok,
  ).length
  const lack = (t: MetaTeam) => missingCount(t, missingGenerals, missingTactics)
  const shown = byMissing
    ? [...matchFilters].sort((a, b) => lack(a) - lack(b))
    : hiding
      ? matchFilters.filter((t) => teamOwnership(t, missingGenerals, missingTactics).ok)
      : matchFilters

  // Mở link một đội từ giữa danh sách dài thì đưa màn hình lên đầu đội đó.
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    if (teamId) top.current?.scrollIntoView?.()
  }, [teamId])

  // Link một đội: hiện đúng đội đó, bỏ qua mọi bộ lọc (kể cả ẩn đội còn thiếu).
  if (teamId) {
    const team = data.metaTeams.find((t) => t.id === teamId)
    return (
      <section className="tb-page tb-meta" ref={top}>
        <h2>Đội hình meta</h2>
        <div className="tb-detail-bar tb-team-bar">
          <a href={toHash({ tab: 'metateams' })}>← Tất cả đội</a>
          {team && <CopyLink key={team.id} />}
        </div>
        {team ? (
          <div className="tb-meta-list">
            <TeamCard
              team={team}
              data={data}
              missingGenerals={missingGenerals}
              missingTactics={missingTactics}
              showSeason
              defaultOpen
            />
          </div>
        ) : (
          <p className="tb-empty">Không tìm thấy đội này — có thể đội đã bị xoá.</p>
        )}
      </section>
    )
  }

  return (
    <section className="tb-page tb-meta">
      {!readOnly && <h2>Đội hình meta</h2>}
      <div className="tb-meta-controls" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <div role="group" aria-label="Mùa">
          {([1, 2, 3] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={season === s}
              onClick={() => {
                setSeason(s)
                setTier('')
              }}
            >
              {`S${s}`}
            </button>
          ))}
        </div>
        <label>
          Hạng{' '}
          <select aria-label="Hạng" value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="">Tất cả</option>
            {tiers.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Xếp theo{' '}
          <select aria-label="Xếp theo" value={sort} onChange={(e) => setSort(e.target.value as 'default' | 'missing')}>
            <option value="default">Mặc định</option>
            <option value="missing">Thiếu ít nhất</option>
          </select>
        </label>
        <input
          type="search"
          aria-label="Tìm đội"
          placeholder="Tìm đội hoặc tướng…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="tb-meta-toggle">
          <input
            type="checkbox"
            checked={hiding}
            disabled={byMissing}
            onChange={(e) => setHideIncomplete(e.target.checked)}
          />
          Ẩn đội còn thiếu
        </label>
      </div>
      <div className="tb-meta-summary">
        <p>
          {shown.length} đội
          {hiding && incompleteCount > 0 && (
            <span className="tb-meta-count"> · đang ẩn {incompleteCount} đội thiếu</span>
          )}
        </p>
        {isAdmin && !readOnly && (
          <button type="button" onClick={() => setNewTeam(newMetaTeam(season, data.metaTeams))}>
            Thêm đội
          </button>
        )}
      </div>
      {!readOnly && byMissing && inventory.length === 0 && inventoryTactics.length === 0 && (
        <p className="tb-note">
          Kho đang tính là bạn có đủ mọi thứ. Đăng nhập rồi bỏ chọn tướng và chiến pháp chưa có
          trong profile để thấy thứ tự.
        </p>
      )}
      {isAdmin && newTeam && (
        <AdminEditModal kind="meta_teams" entity={newTeam} isNew onClose={() => setNewTeam(null)} />
      )}
      <div className="tb-meta-list">
        {shown.map((t) => (
          <TeamCard
            key={t.id}
            team={t}
            data={data}
            missingGenerals={missingGenerals}
            missingTactics={missingTactics}
            showMissing={byMissing}
            readOnly={readOnly}
          />
        ))}
      </div>
    </section>
  )
}
