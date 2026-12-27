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
        loading="lazy"
        decoding="async"
        style={boxStyle}
        className={className}
      />
    )
  }

  // Không có ảnh → placeholder nhã: bóng người mờ trên nền tối trung tính,
  // viền nhạt theo phe (không còn khối màu + chữ cái trông như lỗi).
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
        background: 'rgba(148, 163, 184, 0.12)',
        border: `1px solid ${factionColor(faction)}55`,
        color: 'rgba(148, 163, 184, 0.65)',
        userSelect: 'none',
      }}
    >
      <svg
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.42 0-8 2.69-8 6v1h16v-1c0-3.31-3.58-6-8-6Z" />
      </svg>
    </span>
  )
}
