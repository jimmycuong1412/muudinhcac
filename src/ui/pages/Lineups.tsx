import type { GameData, Formation, General } from '../../engine/types'
import { gameData } from '../data'
import { assetUrl } from '../assets'
import { GeneralAvatar } from '../components/GeneralAvatar'

/* ===========================================================================
 * Trang Đội hình mẫu (spec §8, §10.6): liệt kê các đội mẫu trong file meta.
 * Mỗi đội hiện: ẢNH trận hình (loadout.formationId → formation.image qua
 * assetUrl) khi có, các tướng (GeneralAvatar), và — so với kho (inventory =
 * danh sách id CÒN THIẾU) — ghi "thiếu: X, Y" các tướng profile KHÔNG có.
 * Một số đội mẫu có 5 tướng (không chỉ 3) → map theo generalIds, không vỡ.
 * ======================================================================== */

export interface LineupsProps {
  data?: GameData
  /** Id tướng profile KHÔNG có (chiều THIẾU — song song với store.inventory). */
  inventory?: string[]
  /** Mở một đội mẫu trong trang Ghép đội (3 tướng đầu). */
  onOpenInBuilder?: (generalIds: string[]) => void
}

export function Lineups({ data = gameData, inventory = [], onOpenInBuilder }: LineupsProps) {
  const missing = new Set(inventory)
  const generalOf = (id: string): General | undefined => data.byId.generals.get(id)
  const formationOf = (id?: string): Formation | undefined =>
    id ? data.formations.find((f) => f.id === id) : undefined

  return (
    <section className="tb-lineups">
      <h2>Đội hình mẫu</h2>
      <p className="tb-note">
        Các đội mẫu trong file meta của liên minh. Đội nào thiếu tướng so với kho
        của bạn sẽ ghi "thiếu". Bấm để mở trong Ghép đội.
      </p>

      {data.lineups.length === 0 ? (
        <p className="tb-empty">Chưa có đội hình mẫu nào.</p>
      ) : (
        <div className="tb-lineups-list">
          {data.lineups.map((lineup, i) => {
            const formation = formationOf(lineup.loadout?.formationId)
            // Tên tiếng Việt các tướng profile KHÔNG có (fallback về id nếu chưa biết tướng).
            const missingNames = lineup.generalIds
              .filter((id) => missing.has(id))
              .map((id) => generalOf(id)?.nameVi ?? id)

            return (
              <div key={i} className="tb-lineup-card" data-testid="lineup-card">
                <div className="tb-lineup-head">
                  <div className="tb-lineup-title">
                    <strong>{lineup.name}</strong>
                    <span className="tb-badge" data-testid="lineup-tier">
                      {lineup.tier}
                    </span>
                  </div>
                  {onOpenInBuilder && (
                    <button
                      type="button"
                      onClick={() => onOpenInBuilder(lineup.generalIds)}
                    >
                      Mở trong Ghép đội
                    </button>
                  )}
                </div>

                {/* Ảnh trận hình khi loadout có; nếu không có ảnh thì hiện tên trận. */}
                {formation &&
                  (formation.image ? (
                    <img
                      className="tb-lineup-formation-img"
                      src={assetUrl(formation.image)}
                      alt={formation.nameVi}
                      data-testid="lineup-formation-img"
                      width={120}
                    />
                  ) : (
                    <span className="tb-lineup-formation-name" data-testid="lineup-formation-name">
                      {formation.nameVi}
                    </span>
                  ))}

                {/* Các tướng (3 HOẶC 5) — map theo generalIds, không giả định số lượng. */}
                <div className="tb-lineup-generals">
                  {lineup.generalIds.map((id, j) => {
                    const g = generalOf(id)
                    const isMissing = missing.has(id)
                    return (
                      <span
                        key={j}
                        className={isMissing ? 'tb-lineup-general tb-lineup-general-missing' : 'tb-lineup-general'}
                        data-testid="lineup-general"
                        data-general-id={id}
                      >
                        {g ? <GeneralAvatar general={g} size={44} /> : null}
                        <span className="tb-lineup-general-name">{g?.nameVi ?? id}</span>
                      </span>
                    )
                  })}
                </div>

                {missingNames.length > 0 && (
                  <p className="tb-lineup-missing" data-testid="lineup-missing">
                    thiếu: {missingNames.join(', ')}
                  </p>
                )}

                {lineup.note && <p className="tb-lineup-note">{lineup.note}</p>}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
