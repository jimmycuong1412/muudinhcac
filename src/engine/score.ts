import type { Config, GameData, General, TacticType, TroopType } from './types'
import type { Team } from './team'
import { activeBonds, teamGenerals } from './team'
import { checkTeam, type Finding } from './rules'

export interface ScoreResult {
  total: number
  parts: {
    power: number
    role: number
    synergy: number
    stability: number
    lineupMatch: number
  }
  penalties: Finding[]
  breakdown: string[]
  grade: string
}

/**
 * Tỉ lệ cấu trúc của mô hình chấm điểm (mục 7). Đây là ĐỊNH NGHĨA công thức,
 * không phải số chỉnh được: độ lớn tuyệt đối của mỗi phần lấy từ `config.weights`,
 * còn các tỉ lệ dưới đây chia phần đó ra các mảnh con. Tổng mỗi nhóm = 1.
 */
const RATIO = {
  // Độ phủ vai trò: Tank 10, DPS 10, hồi máu 5 (tổng 25)
  role: { tank: 10 / 25, dps: 10 / 25, heal: 5 / 25 },
  // Gắn kết: cùng phe 8/3, binh chủng 6/2, duyên 6 (tổng 20)
  synergy: {
    factionFull: 8 / 20,
    factionPartial: 3 / 20,
    troopFull: 6 / 20,
    troopPartial: 2 / 20,
    bond: 6 / 20,
  },
  // Khớp đội mẫu: ≥3 tướng → 5 (đầy), 2 tướng → 3 (một phần)
  lineup: { full: 5 / 5, partial: 3 / 5 },
} as const

/** Chiến pháp luôn tính tỉ lệ phát động = 1.0 vì chắc chắn kích. */
const ALWAYS_ON: ReadonlySet<TacticType> = new Set(['Chỉ Huy', 'Bị Động'])

/** Chiến pháp được coi là "gây sát thương" cho phần Độ phủ vai trò (DPS). */
function isDamageTactic(damageStat: string | null): boolean {
  return damageStat === 'Võ Lực' || damageStat === 'Trí Lực' || damageStat === 'Cả hai'
}

function tierPoints(config: Config, g: General): number {
  if (g.tier === null) return config.tierPoints.unranked
  return config.tierPoints[g.tier]
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** Binh chủng chung lợi nhất cho cả 3 tướng (khi đội chưa chọn binh chủng). */
function bestSharedTroopType(generals: General[]): TroopType | undefined {
  const all: TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']
  // Binh chủng mà cả 3 tướng đều dùng được; nếu nhiều, lấy cái đầu theo thứ tự.
  for (const tt of all) {
    if (generals.every((g) => g.troopTypes.includes(tt))) return tt
  }
  // Không có binh chủng chung cho cả 3 → lấy binh chủng được nhiều tướng dùng nhất.
  let best: TroopType | undefined
  let bestCount = -1
  for (const tt of all) {
    const c = generals.filter((g) => g.troopTypes.includes(tt)).length
    if (c > bestCount) {
      bestCount = c
      best = tt
    }
  }
  return best
}

/**
 * Chấm điểm một đội theo tier list + độ phủ vai trò (mục 7).
 * `ignoreTactics`: bỏ phần Độ ổn định và mọi phạt theo chiến pháp, rồi quy
 * thang điểm còn lại về 100.
 */
export function scoreTeam(
  team: Team,
  data: GameData,
  config: Config,
  opts?: { ignoreTactics?: boolean },
): ScoreResult {
  const ignoreTactics = opts?.ignoreTactics ?? false
  const w = config.weights
  const generals = teamGenerals(team, data)
  const breakdown: string[] = []

  // Binh chủng dùng để chấm: của đội, hoặc (khi chưa chọn) binh chủng chung lợi nhất.
  const chosenTroop = (team.troopType || '') as TroopType
  const troopType: TroopType | undefined =
    chosenTroop && chosenTroop.length > 0 ? chosenTroop : bestSharedTroopType(generals)

  // Gom chiến pháp lắp thêm + tự mang (dùng cho role/stability).
  const installedTactics = []
  for (const slot of team.slots) {
    for (const id of slot.tacticIds) {
      if (!id) continue
      const t = data.byId.tactics.get(id)
      if (t) installedTactics.push(t)
    }
  }
  const selfTactics = generals
    .map((g) => data.byId.tactics.get(g.selfTacticId))
    .filter((t): t is NonNullable<typeof t> => !!t)
  const allTactics = [...selfTactics, ...installedTactics]

  // ---- Phần 1: Sức mạnh tướng --------------------------------------------
  const avgTier = generals.reduce((s, g) => s + tierPoints(config, g), 0) / generals.length
  const power = round1((avgTier / 10) * w.power)
  breakdown.push(
    `Được điểm vì sức mạnh tướng: trung bình điểm tier ${round1(avgTier)}/10 → ${power}/${w.power}`,
  )

  // ---- Phần 2: Độ phủ vai trò --------------------------------------------
  const hasTank = generals.some((g) => g.role === 'Tank')
  const dpsGenerals = generals.some((g) => g.role === 'DPS')
  const damageTacticCount = allTactics.filter((t) => isDamageTactic(t.damageStat)).length
  const hasDps = dpsGenerals || damageTacticCount >= 2
  const hasHeal =
    generals.some((g) => g.role === 'Support') ||
    allTactics.some((t) => t.traits.includes('Trị Liệu'))
  const roleFrac =
    (hasTank ? RATIO.role.tank : 0) +
    (hasDps ? RATIO.role.dps : 0) +
    (hasHeal ? RATIO.role.heal : 0)
  const role = round1(roleFrac * w.role)
  {
    const got: string[] = []
    const missed: string[] = []
    ;(hasTank ? got : missed).push('Tank')
    ;(hasDps ? got : missed).push('DPS')
    ;(hasHeal ? got : missed).push('hồi máu')
    if (got.length) breakdown.push(`Được điểm vì độ phủ vai trò có: ${got.join(', ')}`)
    if (missed.length) breakdown.push(`Mất điểm vì thiếu vai trò: ${missed.join(', ')}`)
    breakdown.push(`Độ phủ vai trò: ${role}/${w.role}`)
  }

  // ---- Phần 3: Gắn kết ----------------------------------------------------
  const factions = new Set(generals.map((g) => g.faction))
  const sameFaction = factions.size === 1
  // Số tướng cùng phe nhiều nhất (để phân biệt 3/3 với 2/3).
  const factionCounts = new Map<string, number>()
  for (const g of generals) factionCounts.set(g.faction, (factionCounts.get(g.faction) ?? 0) + 1)
  const maxFaction = Math.max(...factionCounts.values())

  const troopUsable = troopType
    ? generals.filter((g) => g.troopTypes.includes(troopType)).length
    : 0
  const bonds = activeBonds(team, data)

  let synFrac = 0
  const synGot: string[] = []
  if (sameFaction) {
    synFrac += RATIO.synergy.factionFull
    synGot.push('cùng phe 3/3')
  } else if (maxFaction >= 2) {
    synFrac += RATIO.synergy.factionPartial
    synGot.push('cùng phe 2/3')
  }
  if (troopUsable >= 3) {
    synFrac += RATIO.synergy.troopFull
    synGot.push('cả 3 tướng hợp binh chủng')
  } else if (troopUsable === 2) {
    synFrac += RATIO.synergy.troopPartial
    synGot.push('2/3 tướng hợp binh chủng')
  }
  if (bonds.length >= 1) {
    synFrac += RATIO.synergy.bond
    synGot.push(`kích duyên (${bonds.map((b) => b.nameVi).join(', ')})`)
  }
  const synergy = round1(synFrac * w.synergy)
  if (synGot.length) breakdown.push(`Được điểm vì gắn kết: ${synGot.join('; ')}`)
  breakdown.push(`Gắn kết: ${synergy}/${w.synergy}`)

  // ---- Phần 4: Độ ổn định (bỏ khi ignoreTactics) --------------------------
  let stability = 0
  if (!ignoreTactics) {
    // 9 ô chiến pháp = 3 tướng × (1 tự mang + 2 lắp thêm).
    const rates: number[] = []
    for (const g of generals) {
      const self = data.byId.tactics.get(g.selfTacticId)
      rates.push(self ? (ALWAYS_ON.has(self.type) ? 1 : self.triggerRate) : 0)
    }
    for (const slot of team.slots) {
      for (const id of slot.tacticIds) {
        const t = id ? data.byId.tactics.get(id) : undefined
        rates.push(t ? (ALWAYS_ON.has(t.type) ? 1 : t.triggerRate) : 0)
      }
    }
    const avgRate = rates.reduce((s, r) => s + r, 0) / rates.length
    stability = round1(avgRate * w.stability)
    breakdown.push(
      `Độ ổn định: trung bình tỉ lệ phát động ${round1(avgRate)} của 9 ô → ${stability}/${w.stability}`,
    )
  }

  // ---- Phần 5: Khớp đội hình mẫu -----------------------------------------
  const teamIds = new Set(generals.map((g) => g.id))
  let bestMatch = 0
  for (const lineup of data.lineups) {
    // Mỗi "ô" của đội mẫu khớp nếu tướng chính HOẶC một tướng thay thế có trong đội.
    let matched = 0
    const alts = lineup.alternates ?? []
    for (let i = 0; i < lineup.generalIds.length; i++) {
      const main = lineup.generalIds[i]
      const altGroup = alts[i] ?? []
      if (teamIds.has(main) || altGroup.some((a) => teamIds.has(a))) matched++
    }
    if (matched > bestMatch) bestMatch = matched
  }
  let lineupFrac = 0
  if (bestMatch >= 3) lineupFrac = RATIO.lineup.full
  else if (bestMatch === 2) lineupFrac = RATIO.lineup.partial
  const lineupMatch = round1(lineupFrac * w.lineupMatch)
  if (bestMatch >= 2) {
    breakdown.push(`Được điểm vì khớp đội mẫu: trùng ${bestMatch} tướng → ${lineupMatch}/${w.lineupMatch}`)
  } else {
    breakdown.push(`Mất điểm vì không khớp đội mẫu nào (${lineupMatch}/${w.lineupMatch})`)
  }

  // ---- Phạt theo luật -----------------------------------------------------
  const allFindings = checkTeam(team, data, config)
  // Chỉ Lỗi và Cảnh báo trừ điểm; Gợi ý KHÔNG BAO GIỜ trừ (ví dụ R8).
  let penalties = allFindings.filter((f) => f.level === 'error' || f.level === 'warn')
  if (ignoreTactics) {
    // Bỏ các phạt phát sinh từ chiến pháp lắp thêm (R2, R4, R5, R6, R12).
    const TACTIC_RULES = new Set(['R2', 'R4', 'R5', 'R6', 'R12'])
    penalties = penalties.filter((f) => !TACTIC_RULES.has(f.rule))
  }
  let penaltyTotal = 0
  for (const f of penalties) {
    const p = f.level === 'error' ? w.penaltyError : w.penaltyWarn
    penaltyTotal += p
    breakdown.push(`Mất điểm vì ${f.rule} (${f.level}): ${f.message} (−${p})`)
  }

  // ---- Tổng + quy thang --------------------------------------------------
  const parts = { power, role, synergy, stability, lineupMatch }
  let raw = power + role + synergy + stability + lineupMatch

  if (ignoreTactics) {
    // Max khi bỏ ổn định = power+role+synergy+lineup; quy về 100.
    const maxNoTactics = w.power + w.role + w.synergy + w.lineupMatch
    const scale = maxNoTactics > 0 ? 100 / maxNoTactics : 0
    raw = raw * scale
    // Phạt tính trên thang gốc rồi quy đổi cùng tỉ lệ để nhất quán với thang 100.
    raw = raw - penaltyTotal * scale
    breakdown.push(`(Chưa tính chiến pháp — quy thang ${round1(maxNoTactics)} về 100)`)
  } else {
    raw = raw - penaltyTotal
  }

  const total = Math.max(0, round1(raw))

  // ---- Xếp loại -----------------------------------------------------------
  const gt = config.gradeThresholds ?? { chuanSgk: 85, on: 70, tam: 50 }
  let grade: string
  if (total >= gt.chuanSgk) grade = 'Chuẩn SGK'
  else if (total >= gt.on) grade = 'Ổn'
  else if (total >= gt.tam) grade = 'Tạm'
  else grade = 'Cần sửa'

  breakdown.push(
    'Ghi chú: điểm phản ánh mức độ khớp với meta của liên minh, không phải sức mạnh thật trong trận.',
  )

  return { total, parts, penalties, breakdown, grade }
}
