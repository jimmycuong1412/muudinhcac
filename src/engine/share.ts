import type { GameData } from './types'
import type { Slot, Team } from './team'
import type { TeamSet } from './teamset'

/**
 * Định dạng link chia sẻ (thuần chuỗi, không cần btoa/Buffer):
 *  - Đội:  "t1." + 14 trường nối bằng "." :
 *          formationId, troopType, rồi mỗi slot 4 trường: generalId, row(f|b), tactic1, tactic2
 *          (ô chiến pháp trống = trường rỗng)
 *  - Bộ:   "s1_" + các đội (không có tiền tố) nối bằng "_"
 *  - Mỗi trường được escape: ký tự ngoài [A-Za-z0-9-] → "~" + 4 hex (UTF-16), nên "." "_" "~"
 *    không bao giờ xuất hiện trong dữ liệu → an toàn cho URL fragment.
 */
const BAD = 'link không hợp lệ'
const fail = (why: string): never => {
  throw new Error(`${BAD} (${why})`)
}

const esc = (s: string): string =>
  s.replace(/[^A-Za-z0-9-]/g, (c) => '~' + c.charCodeAt(0).toString(16).padStart(4, '0'))

const unesc = (s: string): string => {
  if (/~(?![0-9a-f]{4})/.test(s) || /[^A-Za-z0-9~-]/.test(s)) fail('ký tự lạ')
  return s.replace(/~([0-9a-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
}

const FIELDS = 2 + 3 * 4

function teamBody(t: Team): string {
  const f = [esc(t.formationId), esc(t.troopType)]
  for (const s of t.slots)
    f.push(esc(s.generalId), s.row === 'front' ? 'f' : 'b', esc(s.tacticIds[0] ?? ''), esc(s.tacticIds[1] ?? ''))
  return f.join('.')
}

function parseBody(body: string, data: GameData): Team {
  const f = body.split('.')
  if (f.length !== FIELDS) fail('thiếu dữ liệu')
  const formationId = unesc(f[0])
  const troopType = unesc(f[1])
  if (!troopType) fail('thiếu loại quân')
  if (!data.formations.some((x) => x.id === formationId)) fail(`trận hình "${formationId}"`)
  const slots: Slot[] = []
  for (let i = 0; i < 3; i++) {
    const [g, r, a, b] = f.slice(2 + i * 4, 6 + i * 4)
    const generalId = unesc(g)
    if (!data.byId.generals.has(generalId)) fail(`tướng "${generalId}"`)
    if (r !== 'f' && r !== 'b') fail('hàng')
    const tac = (x: string): string | undefined => {
      if (x === '') return undefined
      const id = unesc(x)
      if (!data.byId.tactics.has(id)) fail(`chiến pháp "${id}"`)
      return id
    }
    slots.push({ generalId, row: r === 'f' ? 'front' : 'back', tacticIds: [tac(a), tac(b)] })
  }
  return { formationId, troopType, slots: slots as Team['slots'] }
}

export function encodeTeam(team: Team): string {
  return 't1.' + teamBody(team)
}

export function decodeTeam(str: string, data: GameData): Team {
  if (typeof str !== 'string' || !str.startsWith('t1.')) return fail('phiên bản')
  return parseBody(str.slice(3), data)
}

export function encodeTeamSet(set: TeamSet): string {
  return 's1_' + set.teams.map(teamBody).join('_')
}

export function decodeTeamSet(str: string, data: GameData): TeamSet {
  if (typeof str !== 'string' || !str.startsWith('s1_')) return fail('phiên bản')
  const parts = str.slice(3).split('_')
  if (parts.length < 1 || parts.length > 5) fail('số đội')
  return { teams: parts.map((p) => parseBody(p, data)) }
}
