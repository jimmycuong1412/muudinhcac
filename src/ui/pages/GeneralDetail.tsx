import { useEffect, useRef } from 'react'
import type { GameData, General, MetaTeam } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { useRemembered } from '../remembered'
import { teamGroups } from '../teamTwins'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { GeneralInfo } from '../components/GeneralInfo'
import { AdminEditButton } from '../admin/AdminEditModal'
import { Toggle } from '../components/filters'
import { tierRank } from '../tier'
import { bestVariant, TeamCard, teamOwnership } from './MetaTeams'

export interface GeneralDetailProps {
  general: General
  data?: GameData
  /** id tướng THIẾU. */
  inventory?: string[]
  /** id chiến pháp THIẾU. */
  inventoryTactics?: string[]
  onBack?: () => void
}

/** Đội có dùng tướng này, kể cả ở vai phương án thay thế. */
function usesGeneral(team: MetaTeam, g: General): boolean {
  return team.members.some((m) => m.generalId === g.id || m.extraNamesVi?.includes(g.nameVi))
}

/** Bấm vào một tướng: kỹ năng, số liệu hay dùng, rồi các đội hình meta liên quan (mọi mùa, từ T0 xuống). */
export function GeneralDetail({ general, data: dataProp, inventory = [], inventoryTactics = [], onBack }: GeneralDetailProps) {
  const data = useGameDataOr(dataProp, (d) => d)
  const missingGenerals = new Set(inventory)
  const missingTactics = new Set(inventoryTactics)
  const teams = teamGroups(data.metaTeams)
    .map((variants) => variants.filter((t) => usesGeneral(t, general)))
    .filter((variants) => variants.length > 0)
    // Cùng hạng thì theo mùa, rồi theo thứ tự trong bảng. (|| 0 vì Infinity - Infinity = NaN.)
    .sort(([a], [b]) => (tierRank(a.tier) - tierRank(b.tier) || 0) || a.season - b.season || a.index - b.index)
    .map((variants) => bestVariant(variants, missingGenerals, missingTactics))
  // Mặc định hiện tất cả; bật thì chỉ còn đội ghép được với kho của profile.
  const [hideIncomplete, setHideIncomplete] = useRemembered('tb_hide_general', false)
  const shown = hideIncomplete ? teams.filter((t) => teamOwnership(t, missingGenerals, missingTactics).ok) : teams
  const hidden = teams.length - shown.length

  // Danh sách tướng dài: mở từ cuối trang thì kéo về đầu danh sách đội.
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    top.current?.scrollIntoView?.()
  }, [general.id])

  return (
    <section className="tb-page tb-meta" ref={top}>
      <div className="tb-detail-bar">
        {onBack && (
          <button className="tb-back" onClick={onBack}>
            ← Quay lại
          </button>
        )}
        <AdminEditButton key={general.id} kind="generals" entity={general} />
      </div>

      <div className="tb-detail-head">
        <GeneralAvatar general={general} size={64} />
        <div>
          <h2 style={{ margin: 0 }}>{general.nameVi}</h2>
          <div className="tb-card-meta">
            {teams.length} đội hình meta
            {hidden > 0 && ` · đang ẩn ${hidden} đội thiếu`}
          </div>
        </div>
        {teams.length > 0 && <Toggle label="Ẩn đội còn thiếu" checked={hideIncomplete} onChange={setHideIncomplete} />}
      </div>

      <GeneralInfo general={general} data={data} missingTactics={missingTactics} />

      {teams.length === 0 ? (
        <p className="tb-empty">Chưa có đội hình meta nào dùng tướng này.</p>
      ) : shown.length === 0 ? (
        <p className="tb-empty">Bạn chưa ghép đủ đội nào trong số này.</p>
      ) : (
        <div className="tb-meta-list">
          {shown.map((t) => (
            <TeamCard
              key={t.id}
              first={t}
              data={data}
              missingGenerals={missingGenerals}
              missingTactics={missingTactics}
              showSeason
            />
          ))}
        </div>
      )}
    </section>
  )
}

/** Tra cứu tướng theo id (tiện cho router App). */
export function findGeneral(data: GameData, id: string): General | undefined {
  return data.byId.generals.get(id)
}
