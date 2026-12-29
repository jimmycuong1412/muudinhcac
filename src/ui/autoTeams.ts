import type { GameData, General, MetaTeam } from '../engine/types'
import { groupKey } from './teamTwins'
import { tierRank } from './tier'

/* ===========================================================================
 * Tự xếp các đội meta ra trận cùng lúc từ kho của một người, và gợi ý món nên kiếm.
 * Mỗi tướng, mỗi chiến pháp chỉ dùng một lần trong cả bộ. Truyền vào danh sách đội đã bỏ đội
 * ghi lặp (distinctTeams) của một mùa.
 * ======================================================================== */

const MAX_TEAMS = 5
/** Chặn trường hợp dữ liệu lạ làm duyệt quá lâu; dữ liệu thật chỉ cần vài trăm bước. */
const MAX_STEPS = 200_000

/** Thứ đang có. */
export interface Pool {
  generals: ReadonlySet<string>
  tactics: ReadonlySet<string>
}

/** Kho từ danh sách id còn THIẾU. */
export function poolOf(data: Pick<GameData, 'generals' | 'tactics'>, inventory: string[], inventoryTactics: string[]): Pool {
  const own = (all: { id: string }[], missing: string[]) => {
    const lacks = new Set(missing)
    return new Set(all.map((x) => x.id).filter((id) => !lacks.has(id)))
  }
  return { generals: own(data.generals, inventory), tactics: own(data.tactics, inventoryTactics) }
}

export interface PickedTeam {
  team: MetaTeam
  /** Món dùng thật cho từng vị trí; null = tài liệu ghi tên chưa tra được. */
  members: { generalId: string | null; tactics: [string | null, string | null] }[]
}

type Kind = 'general' | 'tactic'

interface Item {
  kind: Kind
  id: string
}

export interface NextItem extends Item {
  /** Những đội ghép được thêm nhờ món này. */
  teams: MetaTeam[]
}

/** Một ô cần lấp: các món dùng được, món chính đứng đầu. Mỗi đội có 3 ô cho mỗi tướng. */
interface Slot {
  name: string
  items: string[]
}

const item = (kind: Kind, id: string) => `${kind}:${id}`
const idOf = (key: string) => key.slice(key.indexOf(':') + 1)
const itemOf = (key: string): Item => ({ kind: key.startsWith('general:') ? 'general' : 'tactic', id: idOf(key) })

function slotsOf(team: MetaTeam, idByName: Map<string, string>): Slot[] {
  const slot = (kind: Kind, name: string, ids: (string | null | undefined)[]): Slot => ({
    name,
    items: [...new Set(ids.filter((id): id is string => !!id))].map((id) => item(kind, id)),
  })
  return team.members.flatMap((m) => [
    slot('general', m.generalNameVi, [m.generalId, ...(m.extraNamesVi ?? []).map((n) => idByName.get(n))]),
    ...[m.tactic1, m.tactic2].map((c) => slot('tactic', c.primaryVi, [c.primaryId, ...c.alternateIds])),
  ])
}

/** Cho ô `i` một món còn trống, chuyển món của ô khác nếu cần. */
function assign(slots: Slot[], owner: Map<string, number>, i: number, has: (key: string) => boolean, tried = new Set<string>()): boolean {
  for (const key of slots[i].items) {
    if (tried.has(key) || !has(key)) continue
    tried.add(key)
    const current = owner.get(key)
    if (current === undefined || assign(slots, owner, current, has, tried)) {
      owner.set(key, i)
      return true
    }
  }
  return false
}

/** Lấp thêm các ô từ `from`; trả về ô không lấp được. */
function assignFrom(slots: Slot[], owner: Map<string, number>, from: number, has: (key: string) => boolean): Slot[] {
  return slots.slice(from).filter((s, k) => s.items.length > 0 && !assign(slots, owner, from + k, has))
}

/**
 * Chia món cho cả bộ đã chọn sao cho ít phải dùng đồ thay thế nhất: lần lượt lấp từng ô bằng
 * đường đổi món rẻ nhất (chi phí = vị trí món trong danh sách, món chính là 0).
 */
function cheapest(slots: Slot[], has: (key: string) => boolean): (string | null)[] {
  const chosen: (string | null)[] = slots.map(() => null)
  const owner = new Map<string, number>()
  const cost = (i: number, key: string) => slots[i].items.indexOf(key)
  slots.forEach((_, start) => {
    // Bellman-Ford từ ô `start`: đi tới món mới, rồi sang ô đang giữ món đó và được hoàn chi phí cũ.
    const best = new Map<string, { cost: number; slot: number }>()
    const queue: [number, number][] = [[start, 0]]
    while (queue.length) {
      const [i, spent] = queue.shift()!
      for (const key of slots[i].items) {
        if (!has(key) || chosen[i] === key) continue
        const next = spent + cost(i, key)
        if (next >= (best.get(key)?.cost ?? Infinity)) continue
        best.set(key, { cost: next, slot: i })
        const holder = owner.get(key)
        if (holder !== undefined) queue.push([holder, next - cost(holder, key)])
      }
    }
    let end: string | null = null
    for (const [key, b] of best) if (!owner.has(key) && (end === null || b.cost < best.get(end)!.cost)) end = key
    while (end !== null) {
      const { slot } = best.get(end)!
      const previous: string | null = chosen[slot]
      chosen[slot] = end
      owner.set(end, slot)
      end = slot === start ? null : previous
    }
  })
  return chosen
}

const names = (generals: readonly General[]) => new Map(generals.map((g) => [g.nameVi, g.id]))
const owns = (pool: Pool) => (key: string) => (itemOf(key).kind === 'general' ? pool.generals : pool.tactics).has(idOf(key))
/** Điểm chỉ để so hai bộ cùng số đội: tổng hạng thấp hơn là tốt hơn. */
const ranked = (teams: readonly MetaTeam[]) =>
  teams.filter((t) => tierRank(t.tier) < Infinity).sort((a, b) => tierRank(a.tier) - tierRank(b.tier))

/** Id đội được giữ và bị bỏ. */
interface Choices {
  keep?: readonly string[]
  drop?: readonly string[]
}

/** Bộ có nhiều đội nhất (tối đa 5), cùng số đội thì tổng hạng tốt nhất. Đội trong `keep` được xếp trước. */
export function pickTeams(
  teams: readonly MetaTeam[],
  generals: readonly General[],
  pool: Pool,
  { keep = [], drop = [] }: Choices = {},
): PickedTeam[] {
  const idByName = names(generals)
  const has = owns(pool)
  const options = ranked(teams)
    .filter((t) => !drop.includes(t.id))
    .map((team) => ({ team, rank: tierRank(team.tier), slots: slotsOf(team, idByName) }))
    .filter((o) => assignFrom(o.slots, new Map(), 0, has).length === 0)
  type Option = (typeof options)[number]

  const add = (slots: Slot[], owner: Map<string, number>, o: Option) => {
    const next = { slots: [...slots, ...o.slots], owner: new Map(owner) }
    return assignFrom(next.slots, next.owner, slots.length, has).length ? null : next
  }

  let kept: Option[] = []
  let base = { slots: [] as Slot[], owner: new Map<string, number>() }
  for (const id of keep) {
    const o = options.find((x) => x.team.id === id)
    const next = o && kept.length < MAX_TEAMS && !kept.includes(o) ? add(base.slots, base.owner, o) : null
    if (next) {
      kept = [...kept, o!]
      base = next
    }
  }
  const rest = options.filter((o) => !kept.includes(o))

  let best = { picks: [] as Option[], total: Infinity }
  let steps = 0
  const search = (from: number, picks: Option[], total: number, slots: Slot[], owner: Map<string, number>) => {
    if (picks.length > best.picks.length || (picks.length === best.picks.length && total < best.total)) best = { picks, total }
    if (picks.length === MAX_TEAMS) return
    for (let i = from; i < rest.length; i++) {
      if (++steps > MAX_STEPS) return
      // Đội xếp theo hạng tốt dần đến kém, nên phần còn lại không thể tốt hơn mức này.
      const room = Math.min(MAX_TEAMS - picks.length, rest.length - i)
      const most = picks.length + room
      if (most < best.picks.length || (most === best.picks.length && total + room * rest[i].rank >= best.total)) return
      const next = add(slots, owner, rest[i])
      if (next) search(i + 1, [...picks, rest[i]], total + rest[i].rank, next.slots, next.owner)
    }
  }
  search(0, kept, kept.reduce((n, o) => n + o.rank, 0), base.slots, base.owner)

  // Thứ tự của `options`: hạng tốt trước, cùng hạng thì theo tài liệu; giữ hay bỏ không làm đảo chỗ.
  const picks = options.filter((o) => best.picks.includes(o))
  const chosen = cheapest(picks.flatMap((o) => o.slots), has).map((key) => (key === null ? null : idOf(key)))
  let at = 0
  return picks.map(({ team }) => ({
    team,
    members: team.members.map(() => {
      const [generalId, first, second] = chosen.slice(at, (at += 3))
      return { generalId, tactics: [first, second] }
    }),
  }))
}

/** Bỏ những đội đã ghép được bằng ít nhất một cách; còn lại xếp hạng tốt đứng trước. */
function notYet(teams: readonly MetaTeam[], idByName: Map<string, string>, has: (key: string) => boolean): MetaTeam[] {
  const list = ranked(teams)
  const done = new Set(list.filter((t) => !assignFrom(slotsOf(t, idByName), new Map(), 0, has).length).map(groupKey))
  return list.filter((t) => !done.has(groupKey(t)))
}

/** Từng món chưa có mà chỉ cần thêm riêng nó là ghép được thêm đội; món lợi nhất đứng trước. */
export function nextItems(teams: readonly MetaTeam[], generals: readonly General[], pool: Pool): NextItem[] {
  const idByName = names(generals)
  const has = owns(pool)
  const opens = new Map<string, MetaTeam[]>()
  for (const team of notYet(teams, idByName, has)) {
    const slots = slotsOf(team, idByName)
    if (assignFrom(slots, new Map(), 0, has).length !== 1) continue
    for (const key of new Set(slots.flatMap((s) => s.items))) {
      if (has(key) || assignFrom(slots, new Map(), 0, (k) => k === key || has(k)).length) continue
      // Một đội nhiều cách ghép: chỉ kể cách có hạng tốt nhất (đã xếp đứng trước).
      const opened = opens.get(key) ?? []
      if (!opened.some((t) => groupKey(t) === groupKey(team))) opens.set(key, [...opened, team])
    }
  }
  // T0 đáng 10 điểm, mỗi bậc hạng kém đi 3 điểm: hai đội T1 hơn một đội T0.
  const worth = (list: MetaTeam[]) => list.reduce((n, t) => n + Math.max(1, 10 - 3 * tierRank(t.tier)), 0)
  return [...opens]
    .sort((a, b) => worth(b[1]) - worth(a[1]))
    .map(([key, list]) => ({ ...itemOf(key), teams: list }))
}

/**
 * Từng món chưa có mà thêm riêng nó thì ra trận được nhiều đội hơn, kèm số đội khi đó. Khác `nextItems`:
 * đội mới mở mà trùng tướng hay chiến pháp với đội đã xếp thì không giúp gì; ngược lại, món chỉ gỡ chỗ
 * trùng cũng được tính.
 */
export function lineupGains(
  teams: readonly MetaTeam[],
  generals: readonly General[],
  pool: Pool,
  choices: Choices = {},
): (Item & { count: number })[] {
  const now = pickTeams(teams, generals, pool, choices).length
  if (now === MAX_TEAMS) return []
  const idByName = names(generals)
  const has = owns(pool)
  const lacking = new Set(ranked(teams).flatMap((t) => slotsOf(t, idByName).flatMap((s) => s.items)).filter((key) => !has(key)))
  return [...lacking]
    .map((key) => {
      const found = itemOf(key)
      const plus: Pool =
        found.kind === 'general'
          ? { ...pool, generals: new Set([...pool.generals, found.id]) }
          : { ...pool, tactics: new Set([...pool.tactics, found.id]) }
      const picks = pickTeams(teams, generals, plus, choices)
      return { ...found, count: picks.length, rank: picks.reduce((n, p) => n + tierRank(p.team.tier), 0) }
    })
    .filter((x) => x.count > now)
    .sort((a, b) => b.count - a.count || a.rank - b.rank)
    .map(({ kind, id, count }) => ({ kind, id, count }))
}

/** Đội chưa ghép được mà thiếu ít nhất, kèm tên món còn thiếu. */
export function nearestTeams(teams: readonly MetaTeam[], generals: readonly General[], pool: Pool): { team: MetaTeam; missing: string[] }[] {
  const idByName = names(generals)
  const has = owns(pool)
  return notYet(teams, idByName, has)
    .map((team) => ({ team, missing: assignFrom(slotsOf(team, idByName), new Map(), 0, has).map((s) => s.name) }))
    .sort((a, b) => a.missing.length - b.missing.length)
    .filter((x, i, all) => all.findIndex((y) => groupKey(y.team) === groupKey(x.team)) === i)
}
