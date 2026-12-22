import type { Bond, Config, Formation, General, GameData, Lineup, MetaTeam, MetaTeamSet, Tactic } from './types'

export type { GameData }

function arr<T>(raw: Record<string, unknown>, key: string): T[] {
  const v = raw[key]
  if (!Array.isArray(v)) throw new Error(`Dữ liệu thiếu mảng "${key}"`)
  return v as T[]
}

/** Mảng tùy chọn: thiếu khóa → []; có khóa nhưng không phải mảng → lỗi. */
function optArr<T>(raw: Record<string, unknown>, key: string): T[] {
  return raw[key] === undefined ? [] : arr<T>(raw, key)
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
  const metaTeams = optArr<MetaTeam>(r, 'metaTeams')
  const metaTeamSets = optArr<MetaTeamSet>(r, 'metaTeamSets')
  const config = (r.config ?? {}) as Config

  const g = indexById(generals, 'generals')
  const t = indexById(tactics, 'tactics')
  const b = indexById(bonds, 'bonds')

  for (const gen of generals) {
    // Tướng "stub" (thêm từ tài liệu meta, chưa có dữ liệu chiến pháp tự mang/liên kết):
    // needsReview === true HOẶC selfTacticId rỗng → bỏ qua kiểm tra selfTacticId & bondIds.
    // Tướng thật (không phải stub) vẫn được kiểm tra nghiêm ngặt như trước.
    if (gen.needsReview === true || gen.selfTacticId === '') continue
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

  for (const mt of metaTeams) {
    if (!mt.id) throw new Error('Đội meta thiếu id')
    if (mt.members.length !== 3)
      throw new Error(`Đội meta "${mt.id}": cần đúng 3 tướng, hiện có ${mt.members.length}`)
    for (const m of mt.members)
      if (m.generalId !== null && !g.has(m.generalId))
        throw new Error(`Đội meta "${mt.id}": generalId "${m.generalId}" không tồn tại`)
  }
  for (const ms of metaTeamSets) {
    if (!ms.id) throw new Error('Bộ đội meta thiếu id')
    if (ms.teams.length !== 5)
      throw new Error(`Bộ đội meta "${ms.id}": cần đúng 5 đội, hiện có ${ms.teams.length}`)
  }

  return { generals, tactics, bonds, formations, lineups, metaTeams, metaTeamSets, config, byId: { generals: g, tactics: t, bonds: b } }
}
