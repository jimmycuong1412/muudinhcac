import type { MetaTeam, Tactic } from '../engine/types'
import { teamGroups } from './teamTwins'

export interface TacticUsage {
  teams: MetaTeam[]
  /** Tướng mang chiến pháp này trong các đội meta, nhiều nhất đứng trước. */
  carriers: { generalId: string; count: number }[]
}

const EMPTY: TacticUsage = { teams: [], carriers: [] }

/** Chỉ tính lựa chọn chính, không tính chiến pháp thay thế. */
export function tacticUsage(metaTeams: readonly MetaTeam[]): (id: string) => TacticUsage {
  const byId = new Map<string, { teams: Set<MetaTeam>; counts: Map<string, number> }>()
  for (const variants of teamGroups(metaTeams)) {
    // Một đội nhiều cách ghép chỉ đếm một lần, với cách đầu tiên có dùng chiến pháp đó.
    const counted = new Set<string>()
    for (const team of variants) {
      for (const member of team.members) {
        for (const id of [member.tactic1.primaryId, member.tactic2.primaryId]) {
          if (!id) continue
          const entry = byId.get(id) ?? { teams: new Set<MetaTeam>(), counts: new Map<string, number>() }
          byId.set(id, entry)
          if (!counted.has(id)) entry.teams.add(team)
          counted.add(id)
          const carrier = `${id} ${member.generalId}`
          if (member.generalId && !counted.has(carrier)) {
            entry.counts.set(member.generalId, (entry.counts.get(member.generalId) ?? 0) + 1)
          }
          counted.add(carrier)
        }
      }
    }
  }
  return (id) => {
    const entry = byId.get(id)
    if (!entry) return EMPTY
    return {
      teams: [...entry.teams].sort(
        (a, b) => a.season - b.season || a.tier.localeCompare(b.tier, 'vi', { numeric: true }),
      ),
      carriers: [...entry.counts]
        .map(([generalId, count]) => ({ generalId, count }))
        .sort((a, b) => b.count - a.count),
    }
  }
}

/** Dòng ký hiệu nhập nhầm từ tài liệu ("A > B > C"), không phải tên một chiến pháp. */
export function isTacticName(t: Pick<Tactic, 'nameVi'>): boolean {
  return !/[>\n]/.test(t.nameVi)
}
