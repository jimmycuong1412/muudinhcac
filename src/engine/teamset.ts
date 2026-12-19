import type { Config, GameData } from './types'
import type { Team } from './team'
import { ASSUMED_RULES, type Finding } from './rules'
import { scoreTeam, type ScoreResult } from './score'

export type TeamSet = { teams: Team[] }

function mk(config: Config, rule: string, message: string): Finding {
  return { rule, level: config.rules[rule] ?? 'error', source: ASSUMED_RULES.has(rule) ? 'assumed' : 'confirmed', message }
}

/** Chiến pháp lắp thêm (không tính chiến pháp tự mang) của một đội. */
function learnedIds(team: Team, data: GameData): string[] {
  const out: string[] = []
  for (const s of team.slots) {
    for (const id of s.tacticIds) {
      if (!id) continue
      if (data.byId.tactics.get(id)?.isSelfOnly) continue
      out.push(id)
    }
  }
  return out
}

const generalName = (data: GameData, id: string) => data.byId.generals.get(id)?.nameVi ?? id
const tacticName = (data: GameData, id: string) => data.byId.tactics.get(id)?.nameVi ?? id
const teamList = (idx: number[]) => idx.map((i) => `#${i + 1}`).join(', ')

/** Luật liên đội R13–R15. */
export function checkTeamSet(
  set: TeamSet,
  data: GameData,
  config: Config,
  inventory?: string[],
): Finding[] {
  const out: Finding[] = []
  const gTeams = new Map<string, Set<number>>()
  const tTeams = new Map<string, Set<number>>()
  set.teams.forEach((team, i) => {
    for (const s of team.slots) {
      if (!gTeams.has(s.generalId)) gTeams.set(s.generalId, new Set())
      gTeams.get(s.generalId)!.add(i)
    }
    for (const id of learnedIds(team, data)) {
      if (!tTeams.has(id)) tTeams.set(id, new Set())
      tTeams.get(id)!.add(i)
    }
  })

  if (inventory) {
    const inv = new Set(inventory)
    for (const [id, teams] of gTeams) {
      if (!inv.has(id)) {
        out.push(mk(config, 'R13', `Tướng "${generalName(data, id)}" (đội ${teamList([...teams])}) không có trong kho`))
      }
    }
    for (const [id, teams] of tTeams) {
      if (!inv.has(id)) {
        out.push(mk(config, 'R13', `Chiến pháp "${tacticName(data, id)}" (đội ${teamList([...teams])}) không có trong kho`))
      }
    }
  }

  for (const [id, teams] of gTeams) {
    if (teams.size >= 2) {
      out.push(mk(config, 'R14', `Tướng "${generalName(data, id)}" xuất hiện ở nhiều đội: ${teamList([...teams])}`))
    }
  }

  if (config.tacticExclusiveAcrossTeams !== false) {
    for (const [id, teams] of tTeams) {
      if (teams.size >= 2) {
        out.push(mk(config, 'R15', `Chiến pháp "${tacticName(data, id)}" dùng ở nhiều đội: ${teamList([...teams])}`))
      }
    }
  }
  return out
}

export function scoreTeamSet(
  set: TeamSet,
  data: GameData,
  config: Config,
  opts?: { ignoreTactics?: boolean },
): { teams: ScoreResult[]; total: number } {
  const teams = set.teams.map((t) => scoreTeam(t, data, config, opts))
  return { teams, total: teams.reduce((a, r) => a + r.total, 0) }
}
