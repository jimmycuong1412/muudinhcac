/** Mô tả các trường sửa được (theo src/engine/types.ts) và chuyển đổi object ↔ form. */
import type { MetaTeam } from '../../engine/types'
import type { EditKind } from './admin-api'

export type FieldType = 'text' | 'textarea' | 'number' | 'bool' | 'select' | 'multi' | 'lines' | 'json' | 'image'

export interface Field {
  /** Đường dẫn trong object, ví dụ `stats.voLuc.base`. */
  path: string
  label: string
  type: FieldType
  options?: readonly string[]
  /** select: giá trị lưu là số. */
  numeric?: boolean
  /** Để trống → null. */
  nullable?: boolean
  /** Để trống → bỏ hẳn khóa. */
  optional?: boolean
}

export type DraftValue = string | boolean | string[]
export type Draft = Record<string, DraftValue>
type Obj = Record<string, unknown>

const SEASONS = ['1', '2', '3']
const TROOPS = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']
const QUALITIES = ['Cam', 'Tím', 'Lam']

const NAME: Field = { path: 'nameVi', label: 'Tên tiếng Việt', type: 'text' }
const NAME_CN: Field = { path: 'nameCn', label: 'Tên tiếng Trung', type: 'text' }
const SEASON: Field = { path: 'season', label: 'Mùa', type: 'select', options: SEASONS, numeric: true }
const REVIEW: Field = { path: 'needsReview', label: 'Cần rà', type: 'bool' }
const IMAGE: Field = { path: 'image', label: 'Đường dẫn ảnh', type: 'image', nullable: true }

const STATS = [
  ['voLuc', 'Võ Lực'],
  ['triLuc', 'Trí Lực'],
  ['thongSoai', 'Thống Soái'],
  ['tocDo', 'Tốc Độ'],
]

export const FIELDS: Record<EditKind, Field[]> = {
  generals: [
    NAME,
    NAME_CN,
    SEASON,
    { path: 'faction', label: 'Phe', type: 'select', options: ['Ngụy', 'Thục', 'Ngô', 'Quần'] },
    { path: 'troopTypes', label: 'Binh chủng', type: 'multi', options: TROOPS },
    { path: 'quality', label: 'Phẩm chất', type: 'select', options: QUALITIES },
    ...STATS.flatMap(([key, label]): Field[] => [
      { path: `stats.${key}.base`, label: `${label} (gốc)`, type: 'number' },
      { path: `stats.${key}.growth`, label: `${label} (tăng/cấp)`, type: 'number' },
    ]),
    { path: 'selfTacticId', label: 'Id chiến pháp tự mang', type: 'text' },
    { path: 'bondIds', label: 'Id duyên phận (mỗi dòng một id)', type: 'lines' },
    { path: 'tier', label: 'Tier', type: 'select', options: ['T0', 'T0.3', 'T0.5', 'T1'], nullable: true },
    { path: 'role', label: 'Vai trò', type: 'select', options: ['DPS', 'Tank', 'Support'] },
    { path: 'roleSource', label: 'Nguồn vai trò', type: 'select', options: ['meta', 'suy ra', 'sửa tay'] },
    { path: 'note', label: 'Ghi chú', type: 'textarea', optional: true },
    IMAGE,
    REVIEW,
  ],
  tactics: [
    NAME,
    NAME_CN,
    SEASON,
    {
      path: 'type',
      label: 'Loại',
      type: 'select',
      options: ['Chỉ Huy', 'Bị Động', 'Chủ Động', 'Đột Kích', 'Trận Pháp', 'Binh Chủng'],
    },
    { path: 'traits', label: 'Đặc tính (mỗi dòng một mục)', type: 'lines' },
    {
      path: 'damageStat',
      label: 'Sát thương theo',
      type: 'select',
      options: ['Võ Lực', 'Trí Lực', 'Cả hai'],
      nullable: true,
    },
    { path: 'triggerRate', label: 'Tỉ lệ phát động (0–1)', type: 'number' },
    { path: 'troopTypes', label: 'Binh chủng', type: 'multi', options: TROOPS },
    { path: 'quality', label: 'Phẩm chất', type: 'select', options: QUALITIES },
    { path: 'effectMin', label: 'Hiệu ứng sơ cấp', type: 'textarea' },
    { path: 'effectMax', label: 'Hiệu ứng mãn cấp', type: 'textarea' },
    { path: 'isSelfOnly', label: 'Chiến pháp tự mang', type: 'bool' },
    REVIEW,
  ],
  meta_teams: [
    NAME,
    SEASON,
    { path: 'seasonSheet', label: 'Sheet mùa', type: 'text' },
    { path: 'index', label: 'Thứ tự', type: 'number' },
    { path: 'tier', label: 'Hạng', type: 'text' },
    { path: 'variantTag', label: 'Biến thể', type: 'text', optional: true },
    { path: 'formation', label: 'Trận pháp (JSON)', type: 'json' },
    { path: 'members', label: 'Thành viên (JSON)', type: 'json' },
    { path: 'note', label: 'Ghi chú', type: 'textarea', optional: true },
    IMAGE,
    REVIEW,
  ],
}

function read(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o as Obj | undefined)?.[k], obj)
}

export function toDraft(entity: object, fields: Field[]): Draft {
  const draft: Draft = {}
  for (const f of fields) {
    const v = read(entity, f.path)
    if (f.type === 'bool') draft[f.path] = v === true
    else if (f.type === 'multi') draft[f.path] = Array.isArray(v) ? (v as string[]) : []
    else if (f.type === 'lines') draft[f.path] = Array.isArray(v) ? v.join('\n') : ''
    else if (f.type === 'json') draft[f.path] = JSON.stringify(v, null, 2) ?? ''
    else draft[f.path] = v === null || v === undefined ? '' : String(v)
  }
  return draft
}

function parse(f: Field, v: DraftValue): unknown {
  if (f.type === 'bool' || f.type === 'multi') return v
  const s = v as string
  if (f.type === 'lines') return s.split('\n').map((x) => x.trim()).filter(Boolean)
  if (f.type === 'json') {
    try {
      return JSON.parse(s) as unknown
    } catch {
      throw new Error(`${f.label}: JSON không hợp lệ`)
    }
  }
  if (f.type === 'number') {
    const n = Number(s)
    if (s.trim() === '' || !Number.isFinite(n)) throw new Error(`${f.label}: phải là số`)
    return n
  }
  if (s === '' && f.nullable) return null
  return f.numeric ? Number(s) : s
}

/**
 * Object để lưu: bản gốc + CHỈ những trường đã đổi, nên khóa ngoài form (vd `effectMinCn`)
 * và khóa vắng mặt được giữ nguyên. Ném Error (thông báo tiếng Việt) nếu nhập sai.
 */
export function applyDraft<T extends object>(entity: T, fields: Field[], draft: Draft): T {
  const out = structuredClone(entity) as Obj
  const initial = toDraft(entity, fields)
  for (const f of fields) {
    const v = draft[f.path]
    if (JSON.stringify(v) === JSON.stringify(initial[f.path])) continue
    const keys = f.path.split('.')
    const last = keys.pop()!
    let target = out
    for (const k of keys) target = (target[k] ??= {}) as Obj
    if (f.optional && v === '') delete target[last]
    else target[last] = parse(f, v)
  }
  return out as T
}

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Lỗi nếu cấu trúc lồng của đội meta thiếu thứ trang công khai đọc tới (máy chủ không
 * kiểm sâu, lưu nhầm sẽ làm vỡ trang của mọi khách). null nếu ổn.
 */
export function metaTeamShapeError(team: MetaTeam): string | null {
  const formation: unknown = team.formation
  if (!isObj(formation) || typeof formation.primaryVi !== 'string' || !Array.isArray(formation.alternatesVi)) {
    return 'Trận pháp: cần primaryVi (chuỗi) và alternatesVi (mảng)'
  }
  const members: unknown = team.members
  if (!Array.isArray(members) || members.length !== 3) return 'Thành viên: cần đúng 3 tướng'
  for (const [i, m] of members.entries()) {
    const at = `Thành viên ${i + 1}`
    if (!isObj(m) || typeof m.generalNameVi !== 'string' || typeof m.statPlan !== 'string') {
      return `${at}: cần generalNameVi và statPlan`
    }
    if (m.generalId !== null && typeof m.generalId !== 'string') return `${at}: generalId phải là chuỗi hoặc null`
    for (const slot of ['tactic1', 'tactic2']) {
      const c = m[slot]
      if (!isObj(c) || typeof c.primaryVi !== 'string' || !Array.isArray(c.alternatesVi) || !Array.isArray(c.alternateIds)) {
        return `${at}: ${slot} cần primaryVi, alternatesVi (mảng), alternateIds (mảng)`
      }
    }
    for (const key of ['extraNamesVi', 'thaoLuoc']) {
      if (m[key] !== undefined && !Array.isArray(m[key])) return `${at}: ${key} phải là mảng`
    }
  }
  return null
}

/** Khung đội meta mới: 3 chỗ trống, id tự sinh. */
export function newMetaTeam(season: 1 | 2 | 3, existing: MetaTeam[]): MetaTeam {
  const choice = () => ({ primaryVi: '', alternatesVi: [], primaryId: null, alternateIds: [] })
  const member = () => ({
    generalId: null,
    generalNameVi: '',
    tactic1: choice(),
    tactic2: choice(),
    statPlan: '',
  })
  return {
    id: `${season}-them-${Date.now().toString(36)}`,
    season,
    seasonSheet: `S${season}`,
    index: Math.max(0, ...existing.filter((t) => t.season === season).map((t) => t.index)) + 1,
    nameVi: '',
    tier: 'T1',
    formation: { primaryVi: '', alternatesVi: [], primaryId: null },
    members: [member(), member(), member()],
    needsReview: false,
  }
}
