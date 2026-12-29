import { useMemo } from 'react'
import type { GameData, General, MetaTeam, MetaTeamSet, MetaTeamSetTeam, MetaTeamSetTeamMember, TacticChoice } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { useTeamSeason } from '../remembered'
import { useKept } from '../route'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { tierRank } from '../tier'
import { AutoTeams } from './AutoTeams'
import { GeneralLink, Owned, TacticNames } from './MetaTeams'

/* ===========================================================================
 * Trang "5 đội đồng thời": xếp từ kho của người xem (AutoTeams), hoặc các bộ 5 đội dựng sẵn
 * theo mùa (S1–S3), chỉ hiển thị.
 * Mùa do trang tự giữ. Bộ chỉ lưu chiến pháp dạng chữ nên tra theo tên để tô màu.
 * ======================================================================== */

/**
 * Bộ 5 đội không ghi hạng: lấy từ đội meta cùng mùa có đúng 3 tướng đó (admin sửa hạng
 * ở đội meta là đổi theo). Nhiều đội trùng thì ưu tiên cùng trận pháp, rồi hạng cao nhất.
 */
export function setTeamTier(team: MetaTeamSetTeam, season: number, metaTeams: MetaTeam[]): string | null {
  const key = (ids: (string | null)[]) => (ids.every(Boolean) ? [...ids].sort().join('|') : null)
  const want = key(team.members.map((m) => m.generalId))
  if (!want) return null
  const otherFormation = (t: MetaTeam) => (t.formation.primaryVi === team.formationVi ? 0 : 1)
  const [best] = metaTeams
    .filter((t) => t.season === season && key(t.members.map((m) => m.generalId)) === want)
    .sort((x, y) => otherFormation(x) - otherFormation(y) || (tierRank(x.tier) - tierRank(y.tier) || 0))
  return best?.tier ?? null
}

const nameKey = (s: string) => s.normalize('NFC').trim().toLowerCase()

/** "A / B" là hai phương án thay nhau; tên không tra được thì để id trống (không tô màu). */
function setTactic(text: string, idByName: Map<string, string>): TacticChoice {
  const names = idByName.has(nameKey(text)) ? [text] : text.split('/').map((s) => s.trim())
  const [primaryVi, ...alternatesVi] = names
  return {
    primaryVi,
    alternatesVi,
    primaryId: idByName.get(nameKey(primaryVi)) ?? null,
    alternateIds: alternatesVi.map((n) => idByName.get(nameKey(n)) ?? ''),
  }
}

interface Kho {
  missing: Set<string>
  missingTactics: Set<string>
  idByName: Map<string, string>
}

function Member({ m, data, missing, missingTactics, idByName }: { m: MetaTeamSetTeamMember; data: GameData } & Kho) {
  const g: General | undefined = m.generalId ? data.byId.generals.get(m.generalId) : undefined
  const avatar = g ?? { nameVi: m.generalNameVi, image: null, faction: null }
  return (
    <div className="tb-meta-member">
      <div className="tb-meta-member-head">
        <GeneralAvatar general={avatar as General} size={44} />
        <div className="tb-meta-member-name">
          <strong>
            <GeneralLink id={m.generalId} data={data}>
              <Owned id={m.generalId} missing={missing}>{m.generalNameVi}</Owned>
            </GeneralLink>
          </strong>
        </div>
      </div>
      <ul className="tb-meta-tactics">
        <li>
          <span className="tb-meta-tactic-label">CP1</span>
          <TacticNames c={setTactic(m.tactic1Vi, idByName)} missing={missingTactics} />
        </li>
        <li>
          <span className="tb-meta-tactic-label">CP2</span>
          <TacticNames c={setTactic(m.tactic2Vi, idByName)} missing={missingTactics} />
        </li>
      </ul>
    </div>
  )
}

function SetCard({ set, data, ...kho }: { set: MetaTeamSet; data: GameData } & Kho) {
  return (
    <article className="tb-card tb-meta-set" data-testid="meta-set">
      <header className="tb-meta-head">
        <h3 className="tb-meta-title">{set.nameVi}</h3>
      </header>
      {set.teams.map((t, i) => {
        const tier = setTeamTier(t, set.season, data.metaTeams)
        return (
          <section key={i} className="tb-set-team" data-testid="meta-set-team">
            <div className="tb-set-team-head">
              <h4>{t.nameVi}</h4>
              <span className="tb-badge" data-testid="tier-badge">
                {tier ?? 'chưa rõ tier'}
              </span>
              <span className="tb-card-meta">Trận pháp: {t.formationVi}</span>
            </div>
            <div className="tb-meta-members">
              {t.members.map((m, j) => (
                <Member key={j} m={m} data={data} {...kho} />
              ))}
            </div>
          </section>
        )
      })}
      {set.note && (
        <div className="tb-meta-note">
          <strong>Ghi chú</strong>
          <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{set.note}</p>
        </div>
      )}
    </article>
  )
}

export interface MetaTeamSetsProps {
  data?: GameData
  /** id tướng THIẾU. */
  inventory?: string[]
  /** id chiến pháp THIẾU. */
  inventoryTactics?: string[]
  /** Mục mở sẵn. */
  view?: 'mine' | 'ready'
}

// Giữ một mảng duy nhất để không phải xếp lại đội ở mỗi lần vẽ.
const NONE: string[] = []

export function MetaTeamSets({ data: dataProp, inventory = NONE, inventoryTactics = NONE, view: firstView = 'mine' }: MetaTeamSetsProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  const [season, setSeason] = useTeamSeason()
  const [view, setView] = useKept<'mine' | 'ready'>('sets.view', firstView)
  const missing = useMemo(() => new Set(inventory), [inventory])
  const missingTactics = useMemo(() => new Set(inventoryTactics), [inventoryTactics])
  const idByName = useMemo(() => new Map(data.tactics.map((t) => [nameKey(t.nameVi), t.id])), [data])
  const shown = useMemo(() => data.metaTeamSets.filter((s) => s.season === season), [data, season])

  return (
    <section className="tb-page tb-meta">
      <h2>5 đội đồng thời</h2>
      <div className="tb-tabs" role="group" aria-label="Xem">
        {([['mine', 'Xếp từ kho của tôi'], ['ready', 'Bộ có sẵn']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Mùa">
        {([1, 2, 3] as const).map((s) => (
          <button key={s} type="button" aria-pressed={season === s} onClick={() => setSeason(s)}>
            {`S${s}`}
          </button>
        ))}
      </div>
      {view === 'mine' ? (
        <AutoTeams key={season} data={data} season={season} inventory={inventory} inventoryTactics={inventoryTactics} />
      ) : (
        <>
          <p>{shown.length} bộ</p>
          <div className="tb-meta-list">
            {shown.map((s) => (
              <SetCard key={s.id} set={s} data={data} missing={missing} missingTactics={missingTactics} idByName={idByName} />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
