// Kiểm tra dữ liệu game (data/*.json). Dùng: `node scripts/validate-data.mjs`
// → in lỗi, thoát mã 1 nếu có lỗi. Cờ needsReview KHÔNG phải lỗi (chỉ thống kê).
//
// Trường bản gốc tiếng Trung (để so số với bản dịch):
//   tactic: effectMinCn / effectMaxCn   (bản dịch nằm ở effectMin / effectMax)
//   bond:   effectCn                    (bản dịch nằm ở effect)
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const CJK = /[\u3400-\u9fff]/

/** Dãy số theo thứ tự xuất hiện: số nguyên/thập phân, kèm % nếu có (％ toàn góc → %). */
export function extractNumbers(text) {
  if (typeof text !== 'string') return []
  return text.replace(/％/g, '%').match(/\d+(?:\.\d+)?%?/g) ?? []
}

const GENERAL_FIELDS = [
  'id', 'nameVi', 'nameCn', 'season', 'faction', 'troopTypes', 'quality', 'stats',
  'selfTacticId', 'bondIds', 'tier', 'role', 'roleSource', 'needsReview',
]
const TACTIC_FIELDS = [
  'id', 'nameVi', 'nameCn', 'season', 'type', 'traits', 'damageStat', 'triggerRate',
  'troopTypes', 'quality', 'effectMin', 'effectMax', 'isSelfOnly', 'needsReview',
]
const BOND_FIELDS = ['id', 'nameVi', 'memberIds', 'minMembers', 'effect']
const FORMATION_FIELDS = [
  'id', 'nameVi', 'frontSlots', 'backSlots', 'frontTargetRate', 'backTargetRate', 'frontBuff', 'backBuff', 'unlock',
]
const LINEUP_FIELDS = ['name', 'tier', 'generalIds', 'alternates']
const STAT_KEYS = ['voLuc', 'triLuc', 'thongSoai', 'tocDo']

// `tier` và `damageStat` được phép là null nhưng khoá phải tồn tại.
const NULLABLE = new Set(['tier', 'damageStat'])

export function validateData(data) {
  const errors = []
  const err = (kind, id, detail) => errors.push({ kind, id: String(id ?? '?'), detail })
  const list = (k) => (Array.isArray(data?.[k]) ? data[k] : [])
  const generals = list('generals')
  const tactics = list('tactics')
  const bonds = list('bonds')
  const formations = list('formations')
  const lineups = list('lineups')
  for (const k of ['generals', 'tactics', 'bonds', 'formations', 'lineups'])
    if (!Array.isArray(data?.[k])) err('missing-field', k, `thiếu mảng "${k}"`)

  // 1) Trường bắt buộc
  const need = (items, fields, label, idOf) => {
    for (const it of items) {
      for (const f of fields) {
        const v = it?.[f]
        // null chỉ được phép với trường nullable, hoặc bản ghi giữ chỗ đã gắn needsReview
        if (v === undefined || (v === null && !NULLABLE.has(f) && it?.needsReview !== true))
          err('missing-field', idOf(it), `${label}: thiếu trường "${f}"`)
      }
    }
  }
  need(generals, GENERAL_FIELDS, 'general', (x) => x?.id)
  need(tactics, TACTIC_FIELDS, 'tactic', (x) => x?.id)
  need(bonds, BOND_FIELDS, 'bond', (x) => x?.id)
  need(formations, FORMATION_FIELDS, 'formation', (x) => x?.id)
  need(lineups, LINEUP_FIELDS, 'lineup', (x) => x?.name)
  for (const g of generals)
    for (const k of STAT_KEYS)
      if (g.stats && (g.stats[k]?.base === undefined || g.stats[k]?.growth === undefined))
        err('missing-field', g.id, `general: thiếu stats.${k}.base/growth`)

  // 2) Trùng id
  const dup = (items, label, idOf) => {
    const seen = new Set()
    for (const it of items) {
      const id = idOf(it)
      if (seen.has(id)) err('duplicate-id', id, `${label}: id trùng "${id}"`)
      seen.add(id)
    }
  }
  dup(generals, 'generals', (x) => x?.id)
  dup(tactics, 'tactics', (x) => x?.id)
  dup(bonds, 'bonds', (x) => x?.id)
  dup(formations, 'formations', (x) => x?.id)
  dup(lineups, 'lineups', (x) => x?.name)

  // 3) Tham chiếu hỏng
  const ids = (items) => new Set(items.map((x) => x?.id))
  const gIds = ids(generals), tIds = ids(tactics), bIds = ids(bonds), fIds = ids(formations)
  const ref = (owner, label, target, set, targetLabel) => {
    if (target !== undefined && !set.has(target))
      err('broken-ref', owner, `${label} → ${targetLabel} "${target}" không tồn tại`)
  }
  for (const g of generals) {
    ref(g.id, 'selfTacticId', g.selfTacticId, tIds, 'tactic')
    for (const b of g.bondIds ?? []) ref(g.id, 'bondIds', b, bIds, 'bond')
  }
  for (const b of bonds) for (const m of b.memberIds ?? []) ref(b.id, 'memberIds', m, gIds, 'general')
  for (const l of lineups) {
    for (const g of l.generalIds ?? []) ref(l.name, 'generalIds', g, gIds, 'general')
    for (const grp of l.alternates ?? []) for (const g of grp) ref(l.name, 'alternates', g, gIds, 'general')
    ref(l.name, 'loadout.formationId', l.loadout?.formationId, fIds, 'formation')
    for (const t of l.loadout?.tacticIds ?? []) ref(l.name, 'loadout.tacticIds', t, tIds, 'tactic')
  }

  // 4) Số trong bản dịch phải khớp bản gốc
  const cmp = (id, field, vi, cn) => {
    const a = extractNumbers(cn), b = extractNumbers(vi)
    if (a.length !== b.length || a.some((x, i) => x !== b[i]))
      err('number-mismatch', id, `${field}: gốc [${a.join(', ')}] ≠ dịch [${b.join(', ')}]`)
  }
  const checkPair = (id, field, vi, cn) => {
    if (cn === undefined) {
      // Không có bản gốc: nếu đã là tiếng Việt thì không thể xác minh → lỗi; còn tiếng Trung thì chưa dịch.
      if (typeof vi === 'string' && vi !== '' && !CJK.test(vi))
        err('missing-source', id, `${field}: có bản dịch nhưng thiếu bản gốc "${field}Cn"`)
      return
    }
    cmp(id, field, vi, cn)
  }
  for (const t of tactics) {
    checkPair(t.id, 'effectMin', t.effectMin, t.effectMinCn)
    checkPair(t.id, 'effectMax', t.effectMax, t.effectMaxCn)
  }
  for (const b of bonds) checkPair(b.id, 'effect', b.effect, b.effectCn)

  return errors
}

// ---- CLI ----
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data')
  const load = (n) => JSON.parse(readFileSync(resolve(DIR, n), 'utf8'))
  const data = {
    generals: load('generals.json'),
    tactics: load('tactics.json'),
    bonds: load('bonds.json'),
    formations: load('formations.json'),
    lineups: load('lineups.json'),
    config: load('config.json'),
  }
  const errors = validateData(data)
  for (const e of errors) console.error(`[${e.kind}] ${e.id}: ${e.detail}`)
  const review = (a) => a.filter((x) => x.needsReview).length
  const untranslated = data.tactics.filter((t) => CJK.test(t.effectMin) || CJK.test(t.effectMax)).length
  console.log(
    `needsReview: tướng ${review(data.generals)}, chiến pháp ${review(data.tactics)} (không phải lỗi). ` +
      `Chiến pháp còn tiếng Trung: ${untranslated}.`,
  )
  console.log(`${errors.length} lỗi`)
  process.exit(errors.length ? 1 : 0)
}
