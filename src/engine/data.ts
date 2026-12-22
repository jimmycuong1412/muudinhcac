import type { Bond, Config, Formation, General, GameData, Lineup, Tactic } from './types'

export type { GameData }

function arr<T>(raw: Record<string, unknown>, key: string): T[] {
  const v = raw[key]
  if (!Array.isArray(v)) throw new Error(`Dữ liệu thiếu mảng "${key}"`)
  return v as T[]
}

function indexById<T extends { id: string }>(items: T[], label: string): Map<string, T> {
  const m = new Map<string, T>()
  for (const it of items) {
    if (m.has(it.id)) throw new Error(`${label}: id trùng "${it.id}"`)
    m.set(it.id, it)
  }
  return m
}

export function loadGameData(raw: unknown): GameData {
  if (typeof raw !== 'object' || raw === null) throw new Error('Dữ liệu game không hợp lệ')
  const r = raw as Record<string, unknown>
  const generals = arr<General>(r, 'generals')
  const tactics = arr<Tactic>(r, 'tactics')
  const bonds = arr<Bond>(r, 'bonds')
  const formations = arr<Formation>(r, 'formations')
  const lineups = arr<Lineup>(r, 'lineups')
  const config = (r.config ?? {}) as Config

  const g = indexById(generals, 'generals')
  const t = indexById(tactics, 'tactics')
  const b = indexById(bonds, 'bonds')

  for (const gen of generals) {
    if (!t.has(gen.selfTacticId))
      throw new Error(`Tướng "${gen.id}": selfTacticId "${gen.selfTacticId}" không tồn tại`)
    for (const id of gen.bondIds)
      if (!b.has(id)) throw new Error(`Tướng "${gen.id}": bondId "${id}" không tồn tại`)
  }
  for (const bond of bonds)
    for (const id of bond.memberIds)
      if (!g.has(id)) throw new Error(`Liên kết "${bond.id}": memberId "${id}" không tồn tại`)
  for (const l of lineups)
    for (const id of l.generalIds)
      if (!g.has(id)) throw new Error(`Đội "${l.name}": generalId "${id}" không tồn tại`)

  const f = indexById(formations, 'formations')
  for (const l of lineups) {
    for (const group of l.alternates)
      for (const id of group)
        if (!g.has(id)) throw new Error(`Đội "${l.name}": alternates id "${id}" không tồn tại`)
    const lo = l.loadout
    if (lo?.formationId !== undefined && !f.has(lo.formationId))
      throw new Error(`Đội "${l.name}": loadout.formationId "${lo.formationId}" không tồn tại`)
    for (const id of lo?.tacticIds ?? [])
      if (!t.has(id)) throw new Error(`Đội "${l.name}": loadout.tacticIds "${id}" không tồn tại`)
  }

  return { generals, tactics, bonds, formations, lineups, metaTeams: [], metaTeamSets: [], config, byId: { generals: g, tactics: t, bonds: b } }
}
