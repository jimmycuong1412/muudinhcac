import { useMemo, useState, useSyncExternalStore } from 'react'
import type { GameData, MetaTeam, TacticChoice } from '../../engine/types'
import { lineupGains, nearestTeams, nextItems, pickTeams, poolOf, type PickedTeam, type Pool } from '../autoTeams'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { toHash } from '../route'
import { store } from '../store'
import { distinctTeams, groupOf } from '../teamTwins'
import { Owned } from './MetaTeams'

/** Mọi món trong bộ đã xếp đều có trong kho. */
const NOTHING_MISSING = new Set<string>()
const MAX_ITEMS = 8
const MAX_NEAREST = 3

/** Đội giữ và đội bỏ, nhớ trên trình duyệt này theo từng mùa. */
interface Choices {
  keep: string[]
  drop: string[]
}

function loadChoices(key: string): Choices {
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Choices> | null
    return { keep: list(saved?.keep), drop: list(saved?.drop) }
  } catch {
    return { keep: [], drop: [] }
  }
}

function useChoices(season: number): [Choices, (next: Choices) => void] {
  const key = `tb_auto_s${season}`
  const [choices, setChoices] = useState(() => loadChoices(key))
  return [
    choices,
    (next) => {
      setChoices(next)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // Trình duyệt chặn lưu trữ: vẫn dùng được, chỉ là không nhớ.
      }
    },
  ]
}

function TeamLink({ team }: { team: MetaTeam }) {
  return <a className="tb-tactic-link" href={toHash({ tab: 'metateams', teamId: team.id })}>{team.nameVi}</a>
}

/** Chiến pháp dùng thật; khác món chính thì ghi thay cho món gì. */
function Tactic({ choice, id, data }: { choice: TacticChoice; id: string | null; data: GameData }) {
  const tactic = id ? data.byId.tactics.get(id) : undefined
  if (!tactic) return <span>{choice.primaryVi}</span>
  return (
    <span>
      <a className="tb-tactic-link" href={toHash({ tab: 'tactics', tacticId: tactic.id })}>
        <Owned id={tactic.id} missing={NOTHING_MISSING}>{tactic.nameVi}</Owned>
      </a>
      {tactic.id !== choice.primaryId && <span className="tb-auto-swap">thay {choice.primaryVi}</span>}
    </span>
  )
}

function TeamCard({
  picked: { team, members },
  data,
  kept,
  onKeep,
  onDrop,
}: {
  picked: PickedTeam
  data: GameData
  kept: boolean
  onKeep: () => void
  onDrop: () => void
}) {
  return (
    <article className="tb-card tb-meta-card tb-open" data-testid="auto-team">
      <header className="tb-meta-head">
        <h3 className="tb-meta-title"><TeamLink team={team} /></h3>
        <span className="tb-badge">{team.tier}</span>
        <span className="tb-meta-formation">Trận pháp: {[team.formation.primaryVi, ...team.formation.alternatesVi].join(' / ')}</span>
        <span className="tb-auto-actions">
          <button type="button" aria-label={`Giữ ${team.nameVi}`} aria-pressed={kept} onClick={onKeep}>
            {kept ? '📌 Đang giữ' : 'Giữ'}
          </button>
          <button type="button" aria-label={`Bỏ ${team.nameVi}`} onClick={onDrop}>Bỏ</button>
        </span>
      </header>
      <div className="tb-meta-members">
        {team.members.map((m, i) => {
          const used = members[i]
          const general = used.generalId ? data.byId.generals.get(used.generalId) : undefined
          return (
            <div key={i} className="tb-meta-member">
              <div className="tb-meta-member-head" data-faction={general?.faction || undefined}>
                <GeneralAvatar general={general ?? { nameVi: m.generalNameVi, image: null, faction: 'Quần' }} size={44} />
                <div className="tb-meta-member-name">
                  <strong>
                    {general ? (
                      <a className="tb-general-link" href={toHash({ tab: 'generals', generalId: general.id })}>
                        <Owned id={general.id} missing={NOTHING_MISSING}>{general.nameVi}</Owned>
                      </a>
                    ) : (
                      m.generalNameVi
                    )}
                  </strong>
                  {general && general.id !== m.generalId && <span className="tb-auto-swap">thay {m.generalNameVi}</span>}
                </div>
              </div>
              <ul className="tb-meta-tactics">
                {[m.tactic1, m.tactic2].map((choice, k) => (
                  <li key={k}>
                    <span className="tb-meta-tactic-label">{`CP${k + 1}`}</span>
                    <Tactic choice={choice} id={used.tactics[k]} data={data} />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </article>
  )
}

function Next({ teams, data, pool, choices, now }: { teams: MetaTeam[]; data: GameData; pool: Pool; choices: Choices; now: number }) {
  // Món giúp ra trận thêm đội đứng trước, rồi tới món chỉ mở thêm lựa chọn.
  const items = useMemo(() => {
    const opening = nextItems(teams, data.generals, pool)
    const gains = lineupGains(teams, data.generals, pool, choices)
    const same = (a: { kind: string; id: string }) => (b: { kind: string; id: string }) => a.kind === b.kind && a.id === b.id
    return [
      ...gains.map((g) => ({ ...g, teams: opening.find(same(g))?.teams ?? [] })),
      ...opening.filter((o) => !gains.some(same(o))).map((o) => ({ ...o, count: 0 })),
    ].slice(0, MAX_ITEMS)
  }, [teams, data, pool, choices])
  const nearest = useMemo(() => nearestTeams(teams, data.generals, pool).slice(0, MAX_NEAREST), [teams, data, pool])
  if (!nearest.length && !items.length) return null
  return (
    <section aria-label="Nên kiếm gì tiếp">
      <h3>Nên kiếm gì tiếp</h3>
      {items.length > 0 ? (
        <>
          <p className="tb-card-meta">Thêm riêng từng món này vào kho thì được gì. Món giúp ra trận thêm đội đứng trước.</p>
          <ul className="tb-auto-next">
            {items.map(({ kind, id, teams: opened, count }) => {
              const general = kind === 'general' ? data.byId.generals.get(id) : undefined
              return (
                <li key={`${kind}:${id}`} className="tb-card">
                  {general && <GeneralAvatar general={general} size={36} />}
                  <div>
                    <strong>
                      <a className="tb-tactic-link" href={toHash(general ? { tab: 'generals', generalId: id } : { tab: 'tactics', tacticId: id })}>
                        <Owned id={id} missing={new Set([id])}>{general?.nameVi ?? data.byId.tactics.get(id)?.nameVi ?? id}</Owned>
                      </a>
                    </strong>
                    <span className="tb-card-meta">
                      {` ${general ? 'tướng' : 'chiến pháp'}`}
                      {opened.length > 0 && ` · mở thêm ${opened.length} đội`}
                    </span>
                    {count > 0 && <span className="tb-auto-gain">{`ra trận từ ${now} lên ${count} đội`}</span>}
                    <div className="tb-auto-opened">
                      {opened.map((t) => (
                        <a key={t.id} className="tb-badge" href={toHash({ tab: 'metateams', teamId: t.id })}>{`${t.nameVi} ${t.tier}`}</a>
                      ))}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <>
          <p className="tb-card-meta">Chưa có món nào chỉ cần thêm một mình là đủ đội. Các đội thiếu ít nhất:</p>
          <ul>
            {nearest.map(({ team, missing }) => (
              <li key={team.id}>
                <TeamLink team={team} /> {team.tier} thiếu {missing.join(', ')}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** Các đội meta ra trận cùng lúc được từ kho của người đang xem. Đặt `key` theo mùa. */
export function AutoTeams({
  data,
  season,
  inventory,
  inventoryTactics,
}: {
  data: GameData
  season: 1 | 2 | 3
  /** id tướng, chiến pháp THIẾU. */
  inventory: string[]
  inventoryTactics: string[]
}) {
  const { profile } = useSyncExternalStore(store.subscribe, store.get)
  const [choices, setChoices] = useChoices(season)
  const teams = useMemo(() => distinctTeams(data.metaTeams).filter((t) => t.season === season), [data, season])
  const pool = useMemo(() => poolOf(data, inventory, inventoryTactics), [data, inventory, inventoryTactics])
  const picked = useMemo(() => pickTeams(teams, data.generals, pool, choices), [teams, data, pool, choices])
  const usable = useMemo(() => teams.filter((t) => !choices.drop.includes(t.id)), [teams, choices])
  // Bỏ hay dùng lại một đội là với mọi cách ghép của nó; không thì bỏ xong cách khác hiện ra ngay.
  const variantIds = (t: MetaTeam) => groupOf(t, data.metaTeams).map((v) => v.id)
  const dropped = teams.filter((t) => choices.drop.includes(t.id) && variantIds(t)[0] === t.id)
  const without = (list: string[], ids: string[]) => list.filter((x) => !ids.includes(x))

  return (
    <>
      {inventory.length === 0 && inventoryTactics.length === 0 && (
        <p className="tb-note">
          {profile
            ? 'Đang tính là bạn có đủ mọi thứ vì bạn chưa chỉnh kho. Bỏ chọn tướng và chiến pháp chưa có trong menu tài khoản để xếp đúng.'
            : 'Đang tính là bạn có đủ mọi thứ. Đăng nhập rồi bỏ chọn tướng và chiến pháp chưa có để xếp đúng kho của bạn.'}
        </p>
      )}
      <p>
        {picked.length > 0
          ? `Xếp được ${picked.length} đội, không trùng tướng hay chiến pháp nào.`
          : 'Kho hiện tại chưa ghép đủ đội meta nào của mùa này.'}
      </p>
      {dropped.length > 0 && (
        <p className="tb-auto-dropped">
          Đã bỏ:{' '}
          {dropped.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={`Dùng lại ${t.nameVi}`}
              onClick={() => setChoices({ ...choices, drop: without(choices.drop, variantIds(t)) })}
            >
              {t.nameVi} ✕
            </button>
          ))}
        </p>
      )}
      <div className="tb-meta-list">
        {picked.map((p) => {
          const { id } = p.team
          const kept = choices.keep.includes(id)
          return (
            <TeamCard
              key={id}
              picked={p}
              data={data}
              kept={kept}
              onKeep={() => setChoices({ ...choices, keep: kept ? without(choices.keep, [id]) : [...choices.keep, id] })}
              onDrop={() => setChoices({ keep: without(choices.keep, variantIds(p.team)), drop: [...choices.drop, ...variantIds(p.team)] })}
            />
          )
        })}
      </div>
      <Next teams={usable} data={data} pool={pool} choices={choices} now={picked.length} />
    </>
  )
}
