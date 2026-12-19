import type { General } from '../../engine/types'

/** Nhãn "cần soát" khi dữ liệu chưa chắc. */
export function ReviewBadge({ show }: { show: boolean }) {
  if (!show) return null
  return <span className="tb-badge tb-badge-warn">cần soát</span>
}

/** Nhãn "vai trò ước đoán" khi vai trò được suy ra từ chiến pháp (roleSource === 'suy ra'). */
export function AssumedRoleBadge({ general }: { general: Pick<General, 'roleSource'> }) {
  if (general.roleSource !== 'suy ra') return null
  return <span className="tb-badge tb-badge-warn">vai trò ước đoán</span>
}
