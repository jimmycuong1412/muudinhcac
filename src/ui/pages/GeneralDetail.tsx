import type { GameData, General } from '../../engine/types'
import { useGameDataOr } from '../GameDataContext'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { ReviewBadge, AssumedRoleBadge } from '../components/badges'
import { AdminEditButton } from '../admin/AdminEditModal'

export interface GeneralDetailProps {
  general: General
  data?: GameData
  onBack?: () => void
  /** Mở trang chi tiết một tướng khác (ví dụ thành viên duyên phận). */
  onSelectGeneral?: (id: string) => void
}

const STAT_LABELS: { key: keyof General['stats']; label: string }[] = [
  { key: 'voLuc', label: 'Võ Lực' },
  { key: 'triLuc', label: 'Trí Lực' },
  { key: 'thongSoai', label: 'Thống Soái' },
  { key: 'tocDo', label: 'Tốc Độ' },
]

export function GeneralDetail({ general, data, onBack, onSelectGeneral }: GeneralDetailProps) {
  const { byId, lineups: allLineups } = useGameDataOr(data, (d) => d)
  const selfTactic = byId.tactics.get(general.selfTacticId)
  const bonds = general.bondIds.map((id) => byId.bonds.get(id)).filter((b): b is NonNullable<typeof b> => !!b)
  const lineups = allLineups.filter((l) => l.generalIds.includes(general.id))

  return (
    <section className="tb-detail">
      {onBack && (
        <button className="tb-back" onClick={onBack}>
          ← Về danh sách
        </button>
      )}
      <AdminEditButton key={general.id} kind="generals" entity={general} />

      <div className="tb-detail-head">
        <GeneralAvatar general={general} size={96} />
        <div>
          <h2 style={{ margin: 0 }}>
            {general.nameVi} <span className="tb-card-cn">{general.nameCn}</span>
          </h2>
          <div className="tb-card-meta">
            {general.faction} · {general.role} · {general.tier ?? 'chưa xếp'} · {general.quality} ·{' '}
            {general.troopTypes.join(', ')}
          </div>
          <div className="tb-badges">
            <ReviewBadge show={general.needsReview} />
            <AssumedRoleBadge general={general} />
          </div>
        </div>
      </div>

      <div className="tb-stats">
        {STAT_LABELS.map(({ key, label }) => {
          const s = general.stats[key]
          return (
            <div className="tb-stat" key={key}>
              {label}
              <b>{s.base}</b>
              <small className="tb-card-meta">tăng {s.growth}/cấp</small>
            </div>
          )
        })}
      </div>

      <div className="tb-section">
        <h3>Chiến pháp tự mang</h3>
        {selfTactic ? (
          <div>
            <b>{selfTactic.nameVi}</b> ({selfTactic.type}) — phát động {Math.round(selfTactic.triggerRate * 100)}%
            <p className="tb-card-meta" style={{ marginTop: 4 }}>
              {selfTactic.effectMax || selfTactic.effectMin}
            </p>
          </div>
        ) : (
          <p className="tb-card-meta">Chưa có dữ liệu.</p>
        )}
      </div>

      <div className="tb-section">
        <h3>Duyên phận</h3>
        {bonds.length === 0 ? (
          <p className="tb-card-meta">Không có.</p>
        ) : (
          <ul>
            {bonds.map((b) => (
              <li key={b.id}>
                <b>{b.nameVi}</b> — {b.effect}
                <div className="tb-card-meta">
                  Thành viên:{' '}
                  {b.memberIds.map((id, i) => {
                    const m = byId.generals.get(id)
                    const name = m?.nameVi ?? id
                    return (
                      <span key={id}>
                        {i > 0 && ', '}
                        {m && onSelectGeneral ? (
                          <button className="tb-link" onClick={() => onSelectGeneral(id)}>
                            {name}
                          </button>
                        ) : (
                          name
                        )}
                      </span>
                    )
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {general.note && (
        <div className="tb-section">
          <h3>Ghi chú meta</h3>
          <p className="tb-card-meta">{general.note}</p>
        </div>
      )}

      <div className="tb-section">
        <h3>Đội mẫu có tướng này</h3>
        {lineups.length === 0 ? (
          <p className="tb-card-meta">Không có.</p>
        ) : (
          <ul>
            {lineups.map((l) => (
              <li key={l.name}>
                <b>{l.name}</b> ({l.tier}) —{' '}
                {l.generalIds
                  .map((id) => byId.generals.get(id)?.nameVi ?? id)
                  .join(', ')}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** Tra cứu tướng theo id (tiện cho router App). */
export function findGeneral(data: GameData, id: string): General | undefined {
  return data.byId.generals.get(id)
}
