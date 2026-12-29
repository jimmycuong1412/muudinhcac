import { useEffect, useMemo, useRef } from 'react'
import type { GameData, General, MetaTeam, Tactic } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { toHash } from '../route'
import { tacticUsage } from '../tacticUsage'
import { teamTags } from '../teamTwins'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { ReviewBadge } from '../components/badges'
import { TacticGroups } from '../components/TacticGroup'
import { AdminEditButton } from '../admin/AdminEditModal'

const WIKI = 'https://wikimdth2.netlify.app/chien-phap/'

export interface TacticDetailProps {
  tactic: Tactic
  metaTeams?: MetaTeam[]
  generals?: General[]
  onBack?: () => void
}

export function TacticDetail({ tactic, metaTeams: metaTeamsProp, generals: generalsProp, onBack }: TacticDetailProps) {
  const metaTeams = useGameDataOr(metaTeamsProp, (d) => d.metaTeams)
  const generals = useGameDataOr(generalsProp, (d) => d.generals)
  const { teams, carriers } = useMemo(() => tacticUsage(metaTeams)(tactic.id), [metaTeams, tactic.id])
  const byId = useMemo(() => new Map(generals.map((g) => [g.id, g])), [generals])
  const sameEffect = tactic.effectMin === tactic.effectMax
  const wikiUrl = tactic.wiki ? `${WIKI}${encodeURIComponent(tactic.wiki)}/` : null

  // Mở từ một thẻ đội ở cuối trang thì vẫn thấy đầu trang chi tiết.
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = top.current
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView?.()
  }, [tactic.id])

  const stats: [string, string][] = [
    ['Loại kích hoạt', tactic.type],
    ['Tỉ lệ phát động', tactic.triggerRate > 0 ? `${Math.round(tactic.triggerRate * 100)}%` : '—'],
    ['Phẩm chất', tactic.quality || '—'],
    ['Mùa', `S${tactic.season}`],
  ]
  if (tactic.damageStat) stats.push(['Sát thương theo', tactic.damageStat])

  return (
    <section className="tb-detail" ref={top}>
      {onBack && (
        <button className="tb-back" onClick={onBack}>
          ← Quay lại
        </button>
      )}
      <AdminEditButton key={tactic.id} kind="tactics" entity={tactic} />

      <h2 style={{ margin: 0 }}>
        {tactic.nameVi} <span className="tb-card-cn">{tactic.nameCn}</span>
      </h2>
      <div className="tb-tactic-tags">
        <TacticGroups traits={tactic.traits} />
        {tactic.isSelfOnly && <span className="tb-card-meta">chiến pháp tự mang</span>}
        <ReviewBadge show={tactic.needsReview} />
      </div>

      <div className="tb-stats">
        {stats.map(([label, value]) => (
          <div key={label} className="tb-stat">
            {label}
            <b>{value}</b>
          </div>
        ))}
      </div>

      <div className="tb-section">
        <h3>{sameEffect ? 'Hiệu ứng' : 'Hiệu ứng sơ cấp'}</h3>
        <p className="tb-tactic-effect">
          {tactic.effectMin ||
            (wikiUrl ? (
              <a href={wikiUrl} target="_blank" rel="noreferrer">
                Đọc mô tả trên MDTH Wiki ↗
              </a>
            ) : (
              'Chưa có mô tả.'
            ))}
        </p>
      </div>

      {!sameEffect && (
        <div className="tb-section">
          <h3>Hiệu ứng mãn cấp</h3>
          <p className="tb-tactic-effect">{tactic.effectMax}</p>
        </div>
      )}

      {tactic.troopTypes.length > 0 && (
        <div className="tb-section">
          <h3>Binh chủng phù hợp</h3>
          <p className="tb-card-meta">{tactic.troopTypes.join(', ')}</p>
        </div>
      )}

      {carriers.length > 0 && (
        <div className="tb-section">
          <h3>Tướng hay mang</h3>
          <div className="tb-carriers">
            {carriers.map(({ generalId, count }) => {
              const g = byId.get(generalId)
              if (!g) return null
              return (
                <a
                  key={generalId}
                  className="tb-carrier"
                  data-testid="tactic-carrier"
                  href={toHash({ tab: 'generals', generalId })}
                >
                  <GeneralAvatar general={g} size={32} />
                  <span>{g.nameVi}</span>
                  <b>×{count}</b>
                </a>
              )
            })}
          </div>
        </div>
      )}

      <div className="tb-section">
        <h3>Đội đang dùng ({teams.length})</h3>
        {teams.length === 0 ? (
          <p className="tb-card-meta">Chưa đội meta nào dùng.</p>
        ) : (
          <ul className="tb-tactic-teams">
            {teams.map((team) => (
              <li key={team.id}>
                <a href={toHash({ tab: 'metateams', teamId: team.id })}>
                  <span>
                    <strong>{team.nameVi}</strong>
                    <span className="tb-card-meta">{team.members.map((m) => m.generalNameVi).join(' · ')}</span>
                    {teamTags(team, metaTeams).map((tag) => <span key={tag} className="tb-card-meta">{tag}</span>)}
                  </span>
                  <span className="tb-badges">
                    <span className="tb-badge">S{team.season}</span>
                    <span className="tb-badge">{team.tier}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {tactic.effectMin && wikiUrl && (
        <p>
          <a href={wikiUrl} target="_blank" rel="noreferrer">
            Xem thêm trên MDTH Wiki ↗
          </a>
        </p>
      )}
    </section>
  )
}

export function findTactic(data: GameData, id: string): Tactic | undefined {
  return data.byId.tactics.get(id)
}
