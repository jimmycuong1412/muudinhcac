/* ===========================================================================
 * Điền nhanh một đội meta bằng những gì người nhờ đang có và chưa dùng ở đội khác.
 * Thiếu thì để trống ô đó và kể ra; có lựa chọn thay thế thì dùng lựa chọn thay thế.
 * ======================================================================== */

import { emptyTeam, MAX_NOTE, type HelpMember, type HelpTeam } from './helpTeams'
import type { GameData, MetaTeam, MetaTeamMember, TacticChoice, TroopType } from './types'

/** File meta ghi binh chủng kèm biệt danh ("Khinh Kỵ Phá Thuẫn…") → chỉ đọc hai chữ đầu. */
const TROOPS: Record<string, TroopType> = {
  'Trọng Thuẫn': 'Khiên',
  'Kiếm Thuẫn': 'Khiên',
  'Mâu Binh': 'Thương/Giáo',
  'Trường Thương': 'Thương/Giáo',
  'Nỏ Binh': 'Cung',
  'Trường Cung': 'Cung',
  'Trọng Kỵ': 'Kỵ',
  'Khinh Kỵ': 'Kỵ',
}

export function troopTypeOf(vi: string | undefined): TroopType | null {
  return TROOPS[(vi ?? '').split(/\s+/).slice(0, 2).join(' ')] ?? null
}

export interface MetaFill {
  team: HelpTeam
  /** Thứ còn thiếu, để báo cho người ghép. */
  left: string[]
  /** Số tướng + chiến pháp người nhờ không có (hoặc đội khác đã dùng). */
  missing: number
}

interface Ids {
  generals: ReadonlySet<string>
  tactics: ReadonlySet<string>
}

export function fillFromMeta(
  meta: MetaTeam,
  data: Pick<GameData, 'generals' | 'formations'>,
  /** Kho người nhờ. */
  pool: Ids,
  /** Thứ các đội khác trong bộ đã dùng. */
  used: Ids,
): MetaFill {
  const names = new Map(data.generals.map((g) => [g.nameVi, g.id]))
  const taken = new Set<string>()
  const left: string[] = []
  let missing = 0

  /** Ứng viên đầu tiên người nhờ còn; `null` nếu đội này đã dùng mất, `undefined` nếu không có. */
  const take = (candidates: (string | null | undefined)[], kind: keyof Ids) => {
    const free = candidates.filter((id): id is string => !!id && pool[kind].has(id) && !used[kind].has(id))
    if (!free.length) return undefined
    const id = free.find((x) => !taken.has(x))
    if (id) taken.add(id)
    return id ?? null
  }
  const has = (c: TacticChoice) => [c.primaryId, ...c.alternateIds]

  function fill(m: MetaTeamMember): HelpMember {
    const generalId = take([m.generalId, ...[m.generalNameVi, ...(m.extraNamesVi ?? [])].map((n) => names.get(n))], 'generals')
    const choices = [m.tactic1, m.tactic2]
    if (!generalId) {
      if (generalId === undefined) {
        missing += 1 + choices.filter((c) => !has(c).some((id) => id && pool.tactics.has(id) && !used.tactics.has(id))).length
        left.push(`${m.generalNameVi} (kèm ${choices.map((c) => c.primaryVi).join(', ')})`)
      }
      return { generalId: null, tactics: [null, null] }
    }
    const [a, b] = choices.map((c) => {
      const id = take(has(c), 'tactics')
      if (id === undefined) {
        missing += 1
        left.push(c.primaryVi)
      }
      return id ?? null
    })
    return { generalId, tactics: [a, b] }
  }

  const team = emptyTeam()
  team.members = team.members.map((empty, i) => (meta.members[i] ? fill(meta.members[i]) : empty))

  const formation = data.formations.find((f) => f.id === meta.formation.primaryId)
  team.formationId = formation?.id ?? null
  team.troopType = troopTypeOf(meta.members.find((m) => m.troopTypeVi)?.troopTypeVi)

  const lines = [`Theo đội meta: ${meta.nameVi} (${meta.tier})`]
  if (!formation && meta.formation.primaryVi) lines.push(`Trận pháp: ${meta.formation.primaryVi}`)
  team.members.forEach((m, i) => {
    const plan = meta.members[i]?.statPlan
    const name = data.generals.find((g) => g.id === m.generalId)?.nameVi
    if (name && plan) lines.push(`${name} — cộng ${plan}`)
  })
  team.note = lines.join('\n').slice(0, MAX_NOTE)

  return { team, left, missing }
}
