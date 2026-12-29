import type { MetaTeam } from '../engine/types'

/* ===========================================================================
 * Tài liệu gốc ghi một số đội nhiều lần: một lần đứng riêng, và trong các bộ "4 đội cùng tồn tại".
 * Mỗi đội chỉ hiện một thẻ: bản y hệt thì gộp luôn, bản khác chiến pháp thành một cách ghép để chọn
 * trên thẻ. Dữ liệu vẫn giữ đủ để link cũ mở được
 * và admin sửa được từng đội; sửa cho khác nhau thì hai thẻ tự tách ra.
 * ======================================================================== */

const keys = new WeakMap<MetaTeam, string>()

/** So nội dung, không phụ thuộc thứ tự các ô (đội admin đã sửa có thể lưu khác thứ tự). */
function contentKey(team: MetaTeam): string {
  const known = keys.get(team)
  if (known) return known
  const { season, tier, nameVi, formation, members, note, image } = team
  const key = JSON.stringify([season, tier, nameVi, formation, members, note, image], (_, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  )
  keys.set(team, key)
  return key
}

/** Đội "X • Phối hợp" là một cách ghép khác của đội X. */
const JOINT = ' • Phối hợp'
const baseName = (team: MetaTeam) => (team.nameVi.endsWith(JOINT) ? team.nameVi.slice(0, -JOINT.length) : team.nameVi)

/** Các cách ghép của một đội có cùng khoá: cùng mùa, cùng tên, cùng 3 tướng. */
export const groupKey = (team: MetaTeam) =>
  JSON.stringify([team.season, baseName(team), team.members.map((m) => m.generalId ?? m.generalNameVi).sort()])

interface Twins {
  distinct: MetaTeam[]
  groups: Map<string, MetaTeam[]>
  tagsByKey: Map<string, string[]>
}

const cache = new WeakMap<readonly MetaTeam[], Twins>()

function twinsOf(teams: readonly MetaTeam[]): Twins {
  const known = cache.get(teams)
  if (known) return known
  const twins: Twins = { distinct: [], groups: new Map(), tagsByKey: new Map() }
  for (const team of teams) {
    const key = contentKey(team)
    let tags = twins.tagsByKey.get(key)
    if (!tags) {
      twins.tagsByKey.set(key, (tags = []))
      twins.distinct.push(team)
      const group = groupKey(team)
      twins.groups.set(group, [...(twins.groups.get(group) ?? []), team])
    }
    if (team.variantTag && !tags.includes(team.variantTag)) tags.push(team.variantTag)
  }
  cache.set(teams, twins)
  return twins
}

/** Bỏ các đội ghi lặp, giữ đội đứng trước. */
export function distinctTeams(teams: readonly MetaTeam[]): MetaTeam[] {
  return twinsOf(teams).distinct
}

/** Bản được giữ lại của đội này, khi nó là bản ghi lặp đã gộp (mở từ link cũ). */
export function keptTwin(team: MetaTeam, teams: readonly MetaTeam[]): MetaTeam {
  return distinctTeams(teams).find((t) => contentKey(t) === contentKey(team)) ?? team
}

/** Mỗi phần tử là một đội, gồm các cách ghép của nó theo thứ tự trong tài liệu. */
export function teamGroups(teams: readonly MetaTeam[]): MetaTeam[][] {
  return [...twinsOf(teams).groups.values()]
}

/** Các cách ghép của đội này. */
export function groupOf(team: MetaTeam, teams: readonly MetaTeam[]): MetaTeam[] {
  return twinsOf(teams).groups.get(groupKey(team)) ?? [team]
}

/** Tên ngắn trên nút chọn cách ghép: "Thảo Nguyên Mã • 4 đội cùng tồn tại" → "Thảo Nguyên Mã". */
export function variantLabel(team: MetaTeam, teams: readonly MetaTeam[], index: number): string {
  if (index === 0) return 'Chính'
  const tags = teamTags(team, teams).map((tag) => tag.split(' • ')[0])
  return tags.join(', ') || (team.nameVi.endsWith(JOINT) ? 'Phối hợp' : `Cách ${index + 1}`)
}

/** Nhãn của đội, gồm cả nhãn của những đội ghi lặp giống hệt nó trong `teams`. */
export function teamTags(team: MetaTeam, teams: readonly MetaTeam[]): string[] {
  return twinsOf(teams).tagsByKey.get(contentKey(team)) ?? (team.variantTag ? [team.variantTag] : [])
}
