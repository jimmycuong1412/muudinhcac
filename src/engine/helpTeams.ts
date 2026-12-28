/* ===========================================================================
 * Luật ghép đội giúp (dùng chung cho giao diện và máy chủ): 1–5 đội, một tướng và
 * một chiến pháp chỉ dùng một lần trong cả bộ, chỉ dùng thứ người nhờ đang có.
 * ======================================================================== */

import type { TroopType } from './types'

export const MAX_TEAMS = 5
export const MAX_NOTE = 1000
export const TROOP_TYPES: readonly TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']

export interface HelpMember {
  generalId: string | null
  tactics: [string | null, string | null]
}

export interface HelpTeam {
  formationId: string | null
  troopType: TroopType | null
  /** Luôn đúng 3 ô. */
  members: HelpMember[]
  /** Lời dặn của người giúp cho đội này. */
  note: string
}

/** Những id được phép chọn. */
export interface HelpPool {
  generals: ReadonlySet<string>
  tactics: ReadonlySet<string>
  formations: ReadonlySet<string>
}

export function emptyTeam(): HelpTeam {
  return {
    formationId: null,
    troopType: null,
    members: [0, 1, 2].map(() => ({ generalId: null, tactics: [null, null] })),
    note: '',
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

class Invalid extends Error {}

function fail(message: string): never {
  throw new Invalid(message)
}

/** null/thiếu = để trống; khác thì phải nằm trong tập cho phép và chưa dùng. */
function pick(value: unknown, allowed: ReadonlySet<string>, used: Set<string>, kind: string): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string' || !allowed.has(value)) fail(`Có ${kind} không có trong kho của người nhờ`)
  if (used.has(value)) fail(`Một ${kind} không được dùng hai lần trong cả bộ`)
  used.add(value)
  return value
}

function checkMember(
  raw: unknown,
  pool: HelpPool,
  usedGenerals: Set<string>,
  usedTactics: Set<string>,
): HelpMember {
  if (!isRecord(raw) || !Array.isArray(raw.tactics) || raw.tactics.length !== 2) fail('Dữ liệu đội không hợp lệ')
  const generalId = pick(raw.generalId, pool.generals, usedGenerals, 'tướng')
  const [a, b] = (raw.tactics as unknown[]).map((t) => pick(t, pool.tactics, usedTactics, 'chiến pháp'))
  if (!generalId && (a || b)) fail('Ô chưa chọn tướng thì không gắn chiến pháp')
  return { generalId, tactics: [a, b] }
}

function checkTeam(
  raw: unknown,
  index: number,
  pool: HelpPool,
  usedGenerals: Set<string>,
  usedTactics: Set<string>,
): HelpTeam {
  if (!isRecord(raw) || !Array.isArray(raw.members) || raw.members.length !== 3) fail('Dữ liệu đội không hợp lệ')
  const members = (raw.members as unknown[]).map((m) => checkMember(m, pool, usedGenerals, usedTactics))
  if (!members.some((m) => m.generalId)) fail(`Đội ${index + 1} chưa có tướng nào`)

  const formationId = raw.formationId ?? null
  if (formationId !== null && (typeof formationId !== 'string' || !pool.formations.has(formationId))) {
    fail('Trận pháp không hợp lệ')
  }
  const troopType = raw.troopType ?? null
  if (troopType !== null && !TROOP_TYPES.includes(troopType as TroopType)) fail('Binh chủng không hợp lệ')
  if (typeof raw.note !== 'string' || raw.note.trim().length > MAX_NOTE) {
    fail(`Ghi chú mỗi đội tối đa ${MAX_NOTE} ký tự`)
  }
  return {
    formationId: formationId as string | null,
    troopType: troopType as TroopType | null,
    members,
    note: raw.note.trim(),
  }
}

/** Kiểm tra cả bộ đội; trả bản chỉ gồm các trường đã biết, hoặc câu báo lỗi. */
export function checkTeams(input: unknown, pool: HelpPool): { teams: HelpTeam[] } | { error: string } {
  try {
    if (!Array.isArray(input) || input.length < 1 || input.length > MAX_TEAMS) {
      fail(`Một bộ gồm 1 đến ${MAX_TEAMS} đội`)
    }
    const usedGenerals = new Set<string>()
    const usedTactics = new Set<string>()
    return { teams: (input as unknown[]).map((t, i) => checkTeam(t, i, pool, usedGenerals, usedTactics)) }
  } catch (err) {
    if (err instanceof Invalid) return { error: err.message }
    throw err
  }
}
