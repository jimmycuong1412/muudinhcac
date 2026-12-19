import type { Faction, General } from '../../engine/types'
import { assetUrl } from '../assets'

/** Màu nền placeholder theo phe (dùng cho cả thẻ, ô ghép đội, kết quả gợi ý). */
export const FACTION_COLOR: Record<Faction, string> = {
  Ngụy: '#2563eb', // xanh dương — Ngụy
  Thục: '#16a34a', // xanh lá — Thục
  Ngô: '#dc2626', // đỏ — Ngô
  Quần: '#6b7280', // xám — Quần hùng
}

/** Màu trung tính khi không rõ phe. */
const NEUTRAL_COLOR = '#9ca3af'

export function factionColor(faction: Faction | null | undefined): string {
  return faction ? FACTION_COLOR[faction] ?? NEUTRAL_COLOR : NEUTRAL_COLOR
}

export interface GeneralAvatarProps {
  general: Pick<General, 'nameVi' | 'image' | 'faction'>
  /** Cạnh ảnh/placeholder (px). Mặc định 56. */
  size?: number
  className?: string
}

/**
 * Ảnh chân dung tướng, dùng lại ở mọi nơi hiện tướng (thẻ, ô ghép đội, gợi ý — Task 18–19).
 * Có `image` → `<img>`; không có → placeholder chữ cái đầu trên nền màu theo phe.
 */
export function GeneralAvatar({ general, size = 56, className }: GeneralAvatarProps) {
  const { nameVi, image, faction } = general
  const boxStyle: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: 8,
    flex: '0 0 auto',
    objectFit: 'cover',
  }

  if (image) {
    return (
      <img
        src={assetUrl(image)}
        alt={nameVi}
        width={size}
        height={size}
        style={boxStyle}
        className={className}
      />
    )
  }

  const letter = nameVi.trim().charAt(0).toUpperCase()
  return (
    <span
      data-testid="avatar-placeholder"
      aria-label={nameVi}
      title={nameVi}
      className={className}
      style={{
        ...boxStyle,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: factionColor(faction),
        color: '#fff',
        fontWeight: 700,
        fontSize: Math.round(size * 0.45),
        userSelect: 'none',
      }}
    >
      {letter}
    </span>
  )
}
