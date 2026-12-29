import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { GameData, MetaTeam, MetaTeamMember, TacticChoice, General } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { ShareTeam } from '../chat/ShareTeam'
import { teamShareUrl } from '../chat/team-link'
import { CopyLink } from '../components/CopyLink'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { assetUrl } from '../assets'
import { matchesQuery } from '../search'
import { AdminEditButton, AdminEditModal } from '../admin/AdminEditModal'
import { newMetaTeam } from '../admin/entity-form'
import { useAdmin } from '../admin/useAdmin'
import { nextItems, poolOf } from '../autoTeams'
import { useRemembered, useTeamSeason } from '../remembered'
import { toHash, useKept } from '../route'
import { store } from '../store'
import { groupOf, keptTwin, teamGroups, teamTags, variantLabel } from '../teamTwins'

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

/** Tên tướng dẫn sang trang thông tin; tướng chưa có trong dữ liệu thì chỉ là chữ. */
export function GeneralLink({ id, data, children }: { id: string | null | undefined; data: GameData; children: ReactNode }) {
  if (!id || !data.byId.generals.has(id)) return <>{children}</>
  return (
    <a className="tb-general-link" href={toHash({ tab: 'generals', generalId: id })}>
      {children}
    </a>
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
            <GeneralLink id={m.generalId} data={data}>
              <Owned id={m.generalId} missing={missingGenerals}>{m.generalNameVi}</Owned>
            </GeneralLink>
          </strong>
          {m.extraNamesVi?.length ? (
            <span className="tb-meta-member-alt">
              {' '}(hoặc{' '}
              {m.extraNamesVi.map((name, i) => {
                const id = data.generals.find((x) => x.nameVi === name)?.id
                return (
                  <Fragment key={name}>
                    {i > 0 && ', '}
                    <GeneralLink id={id} data={data}>
                      <Owned id={id} missing={missingGenerals}>{name}</Owned>
                    </GeneralLink>
                  </Fragment>
                )
              })}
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

interface TeamCardProps {
  data: GameData
  missingGenerals: Set<string>
  missingTactics: Set<string>
  /** Gắn nhãn mùa, dùng khi danh sách trộn nhiều mùa. */
  showSeason?: boolean
  /** Gắn nhãn số món còn thiếu (khi xếp theo độ thiếu). */
  showMissing?: boolean
  /** Trên điện thoại thẻ mặc định chỉ hiện tên tướng; true = mở sẵn chiến pháp. */
  defaultOpen?: boolean
  /** Xem theo kho người khác: không nút chia sẻ, không nút sửa. */
  readOnly?: boolean
}

/** Cách ghép nên hiện trước: cách đầu tiên ghép được với kho, không có thì cách chính. */
export function bestVariant(variants: MetaTeam[], missingGenerals: Set<string>, missingTactics: Set<string>): MetaTeam {
  return variants.find((t) => teamOwnership(t, missingGenerals, missingTactics).ok) ?? variants[0]
}

/** Thẻ một đội. Đội có nhiều cách ghép thì chọn ngay trên thẻ. Đặt `key` theo `first`. */
export function TeamCard({ first, ...rest }: { first: MetaTeam } & TeamCardProps) {
  const variants = groupOf(first, rest.data.metaTeams)
  const [id, setId] = useKept(`variant.${first.id}`, first.id)
  const team = variants.find((t) => t.id === id) ?? keptTwin(first, rest.data.metaTeams)
  return (
    <VariantCard {...rest} team={team} cardId={variants[0].id}>
      {variants.length > 1 && (
        <div className="tb-meta-variants" role="group" aria-label="Cách ghép">
          <span>Cách ghép:</span>
          {variants.map((t, i) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t === team}
              onClick={() => setId(t.id)}
            >
              {variantLabel(t, rest.data.metaTeams, i)}
            </button>
          ))}
        </div>
      )}
    </VariantCard>
  )
}

function VariantCard({
  team,
  cardId,
  children,
  data,
  missingGenerals,
  missingTactics,
  showSeason = false,
  showMissing = false,
  defaultOpen = false,
  readOnly = false,
}: { team: MetaTeam; cardId: string; children: ReactNode } & TeamCardProps) {
  const [open, setOpen] = useKept(`team.${cardId}.open`, defaultOpen)
  const tags = teamTags(team, data.metaTeams)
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
        {!readOnly && <ShareTeam team={team} />}
        <span className="tb-meta-formation">
          {formation?.image && (
            <img src={assetUrl(formation.image)} alt={f.primaryVi} height={24} loading="lazy" />
          )}
          Trận pháp: {choiceText(f.primaryVi, f.alternatesVi)}
        </span>
        {!readOnly && <AdminEditButton kind="meta_teams" entity={team} />}
        {tags.length > 0 && <p className="tb-meta-tags">{tags.map((tag) => <span key={tag}>{tag}</span>)}</p>}
        {children}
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
  const [season, setSeason] = useTeamSeason()
  const [chosenTier, setTier] = useKept('meta.tier', '')
  const [query, setQuery] = useKept('meta.query', '')
  // Món đang xem ở hàng "Nên kiếm"; đổi bộ lọc thì thôi.
  const [wanted, setWanted] = useKept<string | null>('meta.wanted', null)
  // Mặc định ẩn các đội còn thiếu tướng/chiến pháp so với kho profile. Xem kho người khác thì nhớ riêng.
  const [hideIncomplete, setHideIncomplete] = useRemembered(readOnly ? 'tb_hide_member' : 'tb_hide_meta', true)
  // Xếp theo độ thiếu thì hiện cả đội còn thiếu, nên ô "ẩn" không còn tác dụng.
  const [sort, setSort] = useKept<'default' | 'missing'>('meta.sort', 'default')
  const byMissing = sort === 'missing'
  const hiding = hideIncomplete && !byMissing
  const isAdmin = useAdmin()
  const [newTeam, setNewTeam] = useState<MetaTeam | null>(null)

  const missingGenerals = useMemo(() => new Set(inventory), [inventory])
  const missingTactics = useMemo(() => new Set(inventoryTactics), [inventoryTactics])

  // Mỗi phần tử là một đội với các cách ghép của nó.
  const seasonTeams = useMemo(() => teamGroups(data.metaTeams).filter(([t]) => t.season === season), [data, season])
  const tiers = useMemo(() => [...new Set(seasonTeams.flat().map((t) => t.tier))], [seasonTeams])
  // Mùa có thể đã đổi ở trang khác; hạng không có trong mùa này thì coi như không lọc.
  const tier = tiers.includes(chosenTier) ? chosenTier : ''

  const lack = (t: MetaTeam) => missingCount(t, missingGenerals, missingTactics)
  const complete = (t: MetaTeam) => teamOwnership(t, missingGenerals, missingTactics).ok
  // Với mỗi đội, chỉ xét các cách ghép khớp bộ lọc rồi chọn cách hiện trước.
  const matchFilters = seasonTeams
    .map((variants) =>
      variants.filter(
        (t) =>
          (tier === '' || t.tier === tier) &&
          matchesQuery(query, t.nameVi, ...teamTags(t, data.metaTeams), ...t.members.map((m) => m.generalNameVi)),
      ),
    )
    .filter((variants) => variants.length > 0)
    .map((variants) =>
      byMissing
        ? variants.reduce((best, t) => (lack(t) < lack(best) ? t : best))
        : bestVariant(variants, missingGenerals, missingTactics),
    )
  // Số đội bị ẩn vì thiếu (chỉ tính trong phần đã lọc mùa/hạng/tìm).
  const incompleteCount = matchFilters.filter((t) => !complete(t)).length
  const loggedIn = useSyncExternalStore(store.subscribe, () => store.get().profile !== null)
  const suggest = loggedIn && !readOnly && inventory.length + inventoryTactics.length > 0
  const items = useMemo(
    () =>
      suggest
        ? nextItems(
            seasonTeams.flat().filter((t) => tier === '' || t.tier === tier),
            data.generals,
            poolOf(data, inventory, inventoryTactics),
          ).map((i) => ({
            ...i,
            name: (i.kind === 'general' ? data.byId.generals.get(i.id) : data.byId.tactics.get(i.id))?.nameVi ?? i.id,
          }))
        : [],
    [suggest, seasonTeams, tier, data, inventory, inventoryTactics],
  )
  const [allItems, setAllItems] = useState(false)
  const wantedItem = items.find((i) => i.id === wanted)
  const shown = wantedItem
    ? wantedItem.teams
    : byMissing
      ? [...matchFilters].sort((a, b) => lack(a) - lack(b))
      : hiding
        ? matchFilters.filter(complete)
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
          {team && <CopyLink key={team.id} url={teamShareUrl(team.id)} />}
        </div>
        {team ? (
          <div className="tb-meta-list">
            <TeamCard
              key={team.id}
              first={team}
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
                setWanted(null)
              }}
            >
              {`S${s}`}
            </button>
          ))}
        </div>
        <label>
          Hạng{' '}
          <select aria-label="Hạng" value={tier} onChange={(e) => (setTier(e.target.value), setWanted(null))}>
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
          onChange={(e) => (setQuery(e.target.value), setWanted(null))}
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
      {items.length > 0 && (
        <div className="tb-next-strip" role="group" aria-label="Nên kiếm">
          <span>Nên kiếm:</span>
          {items.slice(0, allItems ? 8 : 3).map((i) => (
            <button
              key={`${i.kind}:${i.id}`}
              type="button"
              aria-pressed={i === wantedItem}
              title={`Xem ${i.teams.length} đội ghép được nếu có thêm ${i.name}`}
              onClick={() => setWanted(i === wantedItem ? null : i.id)}
            >
              <Owned id={i.id} missing={i === wantedItem ? new Set() : new Set([i.id])}>{i.name}</Owned>
              {` +${i.teams.length} đội`}
            </button>
          ))}
          {items.length > 3 && (
            <button type="button" className="tb-link" onClick={() => setAllItems(!allItems)}>
              {allItems ? 'Thu gọn' : 'Xem thêm'}
            </button>
          )}
        </div>
      )}
      <div className="tb-meta-summary">
        <p>
          {wantedItem ? `${shown.length} đội ghép được nếu có thêm ${wantedItem.name}` : `${shown.length} đội`}
          {!wantedItem && hiding && incompleteCount > 0 && (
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
            first={t}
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
