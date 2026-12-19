import type { Config, GameData, General, Season, Tactic, TroopType } from './types'
import type { Slot, Team } from './team'
import { activeBonds, teamGenerals } from './team'

export type Finding = {
  rule: string
  level: 'error' | 'warn' | 'hint'
  source: 'confirmed' | 'assumed'
  message: string
}

/** Các luật spec đánh dấu "giả định — cần người chơi xác nhận" (mục 6). */
export const ASSUMED_RULES = new Set(['R4', 'R5', 'R15'])

const DEFAULT_STAT_GAP = 20

type Ctx = {
  team: Team
  data: GameData
  config: Config
  generals: General[]
  /** Các chiến pháp lắp thêm (bỏ undefined), kèm tướng mang nó. */
  installed: { slot: Slot; general: General; tactic: Tactic }[]
  /** Tất cả chiến pháp trong đội: tự mang + lắp thêm. */
  allTactics: Tactic[]
  troopType: TroopType
  season?: Season
}

function finding(ctx: Ctx, rule: string, message: string): Finding {
  const level = ctx.config.rules[rule] ?? 'warn'
  const source: Finding['source'] = ASSUMED_RULES.has(rule) ? 'assumed' : 'confirmed'
  return { rule, level, source, message }
}

function tacticById(data: GameData, id: string): Tactic | undefined {
  return data.byId.tactics.get(id)
}

/** R1: một tướng xuất hiện ≥2 lần. */
function r1(ctx: Ctx): Finding[] {
  const seen = new Map<string, number>()
  for (const s of ctx.team.slots) seen.set(s.generalId, (seen.get(s.generalId) ?? 0) + 1)
  const dups = [...seen.entries()]
    .filter(([, n]) => n >= 2)
    .map(([id]) => ctx.data.byId.generals.get(id)?.nameVi ?? id)
  if (dups.length === 0) return []
  return [finding(ctx, 'R1', `Tướng trùng trong đội: ${dups.join(', ')}`)]
}

/** R2: chiến pháp lắp thêm không hỗ trợ binh chủng của đội. */
function r2(ctx: Ctx): Finding[] {
  const out: Finding[] = []
  for (const { tactic } of ctx.installed) {
    if (!tactic.troopTypes.includes(ctx.troopType)) {
      out.push(
        finding(
          ctx,
          'R2',
          `Chiến pháp "${tactic.nameVi}" không dùng được binh chủng ${ctx.troopType} của đội`,
        ),
      )
    }
  }
  return out
}

/** R3: tướng không dùng được binh chủng của đội. */
function r3(ctx: Ctx): Finding[] {
  const out: Finding[] = []
  for (const g of ctx.generals) {
    if (!g.troopTypes.includes(ctx.troopType)) {
      out.push(finding(ctx, 'R3', `Tướng "${g.nameVi}" không dùng được binh chủng ${ctx.troopType}`))
    }
  }
  return out
}

/** R4: cùng một chiến pháp lắp thêm trên ≥2 tướng. */
function r4(ctx: Ctx): Finding[] {
  const count = new Map<string, Tactic>()
  const dup = new Map<string, Tactic>()
  for (const { tactic } of ctx.installed) {
    if (count.has(tactic.id)) dup.set(tactic.id, tactic)
    else count.set(tactic.id, tactic)
  }
  return [...dup.values()].map((t) =>
    finding(ctx, 'R4', `Chiến pháp "${t.nameVi}" lắp trên nhiều tướng`),
  )
}

/** R5: hơn 1 Chỉ Huy hoặc hơn 1 Trận Pháp trong đội. */
function r5(ctx: Ctx): Finding[] {
  const out: Finding[] = []
  const chiHuy = ctx.allTactics.filter((t) => t.type === 'Chỉ Huy')
  const tranPhap = ctx.allTactics.filter((t) => t.type === 'Trận Pháp')
  if (chiHuy.length > 1) {
    out.push(finding(ctx, 'R5', `Có ${chiHuy.length} chiến pháp Chỉ Huy: ${chiHuy.map((t) => t.nameVi).join(', ')}`))
  }
  if (tranPhap.length > 1) {
    out.push(finding(ctx, 'R5', `Có ${tranPhap.length} Trận Pháp: ${tranPhap.map((t) => t.nameVi).join(', ')}`))
  }
  return out
}

/** R6: lệch hệ — chiến pháp damageStat Trí/Võ lắp cho tướng lệch chỉ số ≥ ngưỡng. */
function r6(ctx: Ctx): Finding[] {
  const threshold = ctx.config.statGapThreshold ?? DEFAULT_STAT_GAP
  const out: Finding[] = []
  for (const { general, tactic } of ctx.installed) {
    const vo = general.stats.voLuc.base
    const tri = general.stats.triLuc.base
    if (tactic.damageStat === 'Trí Lực' && vo - tri >= threshold) {
      out.push(
        finding(
          ctx,
          'R6',
          `Chiến pháp Trí Lực "${tactic.nameVi}" lắp cho tướng Võ cao "${general.nameVi}" (Võ ${vo} > Trí ${tri})`,
        ),
      )
    } else if (tactic.damageStat === 'Võ Lực' && tri - vo >= threshold) {
      out.push(
        finding(
          ctx,
          'R6',
          `Chiến pháp Võ Lực "${tactic.nameVi}" lắp cho tướng Trí cao "${general.nameVi}" (Trí ${tri} > Võ ${vo})`,
        ),
      )
    }
  }
  return out
}

/** R7: duyên phận đã kích (≥2 tướng chung duyên). */
function r7(ctx: Ctx): Finding[] {
  const bonds = activeBonds(ctx.team, ctx.data)
  return bonds.map((b) => finding(ctx, 'R7', `Đã kích duyên "${b.nameVi}"`))
}

/** R8: không có Tank hàng trước (trừ Hình Nhất Trận). Gợi ý, không trừ điểm. */
function r8(ctx: Ctx): Finding[] {
  const formation = ctx.data.formations.find((f) => f.id === ctx.team.formationId)
  if (formation && formation.nameVi.includes('Hình Nhất')) return []
  const frontGenerals = ctx.team.slots
    .filter((s) => s.row === 'front')
    .map((s) => ctx.data.byId.generals.get(s.generalId))
    .filter((g): g is General => !!g)
  const hasTank = frontGenerals.some((g) => g.role === 'Tank')
  if (hasTank) return []
  return [finding(ctx, 'R8', 'Hàng trước không có tướng Tank (vai trò Chống Chịu)')]
}

/** R9: không có nguồn hồi máu (không Support, không chiến pháp Trị Liệu). */
function r9(ctx: Ctx): Finding[] {
  const hasSupport = ctx.generals.some((g) => g.role === 'Support')
  const hasHeal = ctx.allTactics.some((t) => t.traits.includes('Trị Liệu'))
  if (hasSupport || hasHeal) return []
  return [finding(ctx, 'R9', 'Đội không có nguồn hồi máu (tướng Support hoặc chiến pháp Trị Liệu)')]
}

/** Trận hình coi là KHÔNG cần mở khoá khi unlock rỗng hoặc "mặc định". */
function needsUnlock(unlock: string): boolean {
  const u = unlock.trim().toLowerCase()
  return u !== '' && u !== 'mặc định'
}

/** R10: trận hình cần mở khoá (ví dụ Điện Quân Vương 7/9) → nhắc. */
function r10(ctx: Ctx): Finding[] {
  const formation = ctx.data.formations.find((f) => f.id === ctx.team.formationId)
  if (!formation || !needsUnlock(formation.unlock)) return []
  return [finding(ctx, 'R10', `Trận hình "${formation.nameVi}" cần mở khoá: ${formation.unlock}`)]
}

/**
 * R11: tướng hoặc chiến pháp ra ở mùa SAU mùa đang chọn.
 * Chế độ Mùa 2 gồm cả nội dung S1 (spec §10) nên chỉ cảnh báo item có
 * `season > ctx.season` (ví dụ item S2 ở chế độ S1), không cảnh báo S1 ở chế độ S2.
 */
function r11(ctx: Ctx): Finding[] {
  const season = ctx.season
  if (season === undefined) return []
  const out: Finding[] = []
  const seen = new Set<string>()
  for (const g of ctx.generals) {
    if (g.season > season && !seen.has(`g:${g.id}`)) {
      seen.add(`g:${g.id}`)
      out.push(finding(ctx, 'R11', `Tướng "${g.nameVi}" (S${g.season}) không thuộc mùa S${season}`))
    }
  }
  for (const t of ctx.allTactics) {
    if (t.season > season && !seen.has(`t:${t.id}`)) {
      seen.add(`t:${t.id}`)
      out.push(finding(ctx, 'R11', `Chiến pháp "${t.nameVi}" (S${t.season}) không thuộc mùa S${season}`))
    }
  }
  return out
}

/** R12: phần lớn chiến pháp là Chủ Động/Đột Kích → độ ổn định thấp. */
function r12(ctx: Ctx): Finding[] {
  if (ctx.allTactics.length === 0) return []
  const unstable = ctx.allTactics.filter((t) => t.type === 'Chủ Động' || t.type === 'Đột Kích')
  if (unstable.length * 2 <= ctx.allTactics.length) return []
  return [
    finding(
      ctx,
      'R12',
      `Phần lớn chiến pháp là Chủ Động/Đột Kích (${unstable.length}/${ctx.allTactics.length}), độ ổn định thấp`,
    ),
  ]
}

/**
 * Kiểm tra toàn bộ luật trong một đội (R1–R12).
 * Mức mỗi luật đọc từ `config.rules`; `opts.season` kích hoạt R11.
 */
export function checkTeam(
  team: Team,
  data: GameData,
  config: Config,
  opts?: { season?: 1 | 2 },
): Finding[] {
  const generals = teamGenerals(team, data)

  const installed: Ctx['installed'] = []
  for (const slot of team.slots) {
    const g = data.byId.generals.get(slot.generalId)
    if (!g) continue
    for (const id of slot.tacticIds) {
      if (!id) continue
      const t = tacticById(data, id)
      if (t) installed.push({ slot, general: g, tactic: t })
    }
  }

  const allTactics: Tactic[] = []
  for (const g of generals) {
    const self = tacticById(data, g.selfTacticId)
    if (self) allTactics.push(self)
  }
  for (const { tactic } of installed) allTactics.push(tactic)

  const ctx: Ctx = {
    team,
    data,
    config,
    generals,
    installed,
    allTactics,
    troopType: team.troopType as TroopType,
    season: opts?.season,
  }

  return [
    ...r1(ctx),
    ...r2(ctx),
    ...r3(ctx),
    ...r4(ctx),
    ...r5(ctx),
    ...r6(ctx),
    ...r7(ctx),
    ...r8(ctx),
    ...r9(ctx),
    ...r10(ctx),
    ...r11(ctx),
    ...r12(ctx),
  ]
}
