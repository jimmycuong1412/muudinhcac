import type { GameData, Tactic } from '../../engine/types'
import { ReviewBadge } from '../components/badges'
import { AdminEditButton } from '../admin/AdminEditModal'

export interface TacticDetailProps {
  tactic: Tactic
  onBack?: () => void
}

export function TacticDetail({ tactic, onBack }: TacticDetailProps) {
  const sameEffect = tactic.effectMin === tactic.effectMax
  return (
    <section className="tb-detail">
      {onBack && (
        <button className="tb-back" onClick={onBack}>
          ← Về danh sách
        </button>
      )}
      <AdminEditButton key={tactic.id} kind="tactics" entity={tactic} />

      <h2 style={{ margin: 0 }}>
        {tactic.nameVi} <span className="tb-card-cn">{tactic.nameCn}</span>
      </h2>
      <div className="tb-card-meta">
        {tactic.type} · {tactic.quality} · {tactic.traits.join(', ')}
        {tactic.isSelfOnly ? ' · chiến pháp tự mang' : ''}
      </div>
      <div className="tb-badges">
        <ReviewBadge show={tactic.needsReview} />
      </div>

      <div className="tb-stats">
        <div className="tb-stat">
          Tỉ lệ phát động
          <b>{Math.round(tactic.triggerRate * 100)}%</b>
        </div>
        <div className="tb-stat">
          Sát thương theo
          <b>{tactic.damageStat ?? '—'}</b>
        </div>
      </div>

      <div className="tb-section">
        <h3>Binh chủng phù hợp</h3>
        <p className="tb-card-meta">{tactic.troopTypes.join(', ') || '—'}</p>
      </div>

      <div className="tb-section">
        <h3>Hiệu ứng sơ cấp</h3>
        <p className="tb-card-meta">{tactic.effectMin}</p>
      </div>

      {!sameEffect && (
        <div className="tb-section">
          <h3>Hiệu ứng mãn cấp</h3>
          <p className="tb-card-meta">{tactic.effectMax}</p>
        </div>
      )}
    </section>
  )
}

export function findTactic(data: GameData, id: string): Tactic | undefined {
  return data.byId.tactics.get(id)
}
