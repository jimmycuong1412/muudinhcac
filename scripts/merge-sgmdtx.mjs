// Ghép dữ liệu đã tách từ cache sgmdtx vào các file JSON chuẩn:
//   - data/generals.json : chỉ số thật, phe, binh chủng (nếu meta trống),
//                          selfTacticId (trỏ chiến pháp thật), bondIds.
//                          GIỮ NGUYÊN trường `image` (Task 9 đã làm ảnh).
//   - data/tactics.json  : thay 59 stub self-tactic bằng chiến pháp tự mang
//                          thật khi sgmdtx có; giữ stub (needsReview) khi không.
//   - data/bonds.json    : duyên phận (thành viên thuộc roster + minMembers + hiệu ứng).
//
// Chạy sau fetch-sgmdtx.mjs. Idempotent: đọc cache, ghi lại JSON.
// LƯU Ý: mùa (season) giữ nguyên = 1 cho mọi tướng meta (xem §4.5); nhãn mùa
// của sgmdtx chỉ lưu tham khảo ở `seasonLabelCn` trên chiến pháp nếu cần.

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseGeneralPage, parseTacticPage, damageStatFromTraits } from './parse-sgmdtx.mjs'
import { ID_TO_CN } from './fetch-sgmdtx.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, '..')
const CACHE = resolve(__dirname, '.cache')
const DATA = resolve(REPO, 'data')

const cn2hex = (cn) => Buffer.from(cn, 'utf8').toString('hex')
const readJson = (name) => JSON.parse(readFileSync(resolve(DATA, name), 'utf8'))
const writeJson = (name, obj) =>
  writeFileSync(resolve(DATA, name), JSON.stringify(obj, null, 2) + '\n', 'utf8')

function genCacheFile(cn) {
  return resolve(CACHE, `wj-${cn2hex(cn)}.html`)
}
function tacCacheFile(cn) {
  return resolve(CACHE, `zf-${cn2hex(cn)}.html`)
}

function run() {
  const generals = readJson('generals.json')
  const stubTactics = readJson('tactics.json') // 59 stub self-<id>
  const report = {
    withStats: 0,
    withFaction: 0,
    flippedReview: 0,
    realSelfTactics: 0,
    stubKept: [],
    bonds: 0,
    missingCn: [],
  }

  // CN → id để ghép thành viên duyên về roster.
  const cnToId = new Map()
  for (const [id, cn] of Object.entries(ID_TO_CN)) if (cn) cnToId.set(cn, id)

  // Gom chiến pháp tự mang thật + duyên.
  const realTactics = [] // {id,...} thay cho stub
  const bondMap = new Map() // bondNameCn → {nameCn, members:Set<id>, effect}

  for (const g of generals) {
    const cn = ID_TO_CN[g.id]
    if (!cn) {
      report.missingCn.push(g.id)
      continue // giữ stub self-tactic + needsReview
    }
    const gf = genCacheFile(cn)
    if (!existsSync(gf)) {
      report.missingCn.push(g.id)
      continue
    }
    const p = parseGeneralPage(readFileSync(gf, 'utf8'))

    // Chỉ số thật.
    g.stats = p.stats
    g.nameCn = cn
    if (p.stats.voLuc.base > 0) report.withStats++

    // Phe: lấy từ sgmdtx nếu meta chưa có.
    if (p.faction) {
      g.faction = p.faction
      report.withFaction++
    }

    // Binh chủng: GIỮ meta nếu đã có; chỉ điền từ sgmdtx khi meta trống.
    if ((!g.troopTypes || g.troopTypes.length === 0) && p.troopTypes.length) {
      g.troopTypes = p.troopTypes
    }

    // Chiến pháp tự mang thật (thay stub self-<id>, GIỮ id cũ để không vỡ tham chiếu).
    if (p.selfTacticNameCn) {
      const tf = tacCacheFile(p.selfTacticNameCn)
      if (existsSync(tf)) {
        const t = parseTacticPage(readFileSync(tf, 'utf8'))
        realTactics.push(buildTactic(g.selfTacticId, p.selfTacticNameCn, t, true))
        report.realSelfTactics++
      }
    }

    // Duyên phận.
    for (const b of p.bonds) {
      if (!bondMap.has(b.nameCn)) {
        bondMap.set(b.nameCn, { nameCn: b.nameCn, members: new Set(), effect: b.effect })
      }
      const entry = bondMap.get(b.nameCn)
      for (const mcn of b.memberNamesCn) {
        const id = cnToId.get(mcn)
        if (id) entry.members.add(id)
      }
    }

    // needsReview = false CHỈ khi có stats thật VÀ phe.
    const statsReal = g.stats.voLuc.base > 0
    if (statsReal && g.faction) {
      g.needsReview = false
      report.flippedReview++
    }
  }

  // ─── Lắp lại tactics.json: chiến pháp tự mang thật + stub còn lại ───
  const realById = new Map(realTactics.map((t) => [t.id, t]))
  const mergedTactics = stubTactics.map((stub) => {
    if (realById.has(stub.id)) return realById.get(stub.id)
    report.stubKept.push(stub.id)
    return stub // giữ stub (needsReview=true)
  })

  // ─── bonds.json ───
  // Tên duyên là tiếng Trung; Hán-Việt máy chưa có nên id suy từ mã hex (ổn
  // định theo tên) để không trùng. Người liên minh có thể đặt lại nameVi sau.
  const bonds = []
  const usedBondIds = new Set()
  for (const { nameCn, members, effect } of bondMap.values()) {
    const memberIds = [...members]
    if (memberIds.length === 0) continue // không có thành viên nào trong roster → bỏ
    let id = 'bond-' + cn2hex(nameCn).slice(0, 10)
    while (usedBondIds.has(id)) id += 'x'
    usedBondIds.add(id)
    bonds.push({
      id,
      nameVi: nameCn, // tên Trung tạm, cần người liên minh đối chiếu Hán-Việt
      nameCn,
      memberIds,
      minMembers: 2,
      effect,
    })
  }
  report.bonds = bonds.length
  const bondByMember = new Map()
  for (const b of bonds)
    for (const mid of b.memberIds) {
      if (!bondByMember.has(mid)) bondByMember.set(mid, [])
      bondByMember.get(mid).push(b.id)
    }
  for (const g of generals) g.bondIds = bondByMember.get(g.id) ?? []

  writeJson('generals.json', generals)
  writeJson('tactics.json', mergedTactics)
  writeJson('bonds.json', bonds)

  // In report.
  const log = (s) => process.stdout.write(s + '\n')
  log('─── Ghép dữ liệu sgmdtx ───')
  log(`Tướng có chỉ số thật: ${report.withStats}`)
  log(`Tướng có phe (từ sgmdtx): ${report.withFaction}`)
  log(`needsReview → false: ${report.flippedReview}`)
  log(`Chiến pháp tự mang thật: ${report.realSelfTactics} / stub giữ lại: ${report.stubKept.length} (${report.stubKept.join(', ')})`)
  log(`Duyên phận: ${report.bonds}`)
  if (report.missingCn.length) log(`Không khớp tên Trung: ${report.missingCn.join(', ')}`)
}

// ───────────────────────── dựng object Tactic (§5) ─────────────────────────

function buildTactic(id, nameCn, parsed, isSelfOnly) {
  const triggerRate =
    parsed.triggerRate != null
      ? parsed.triggerRate
      : parsed.type === 'Chỉ Huy' || parsed.type === 'Bị Động'
        ? 1
        : 0
  return {
    id,
    nameVi: hanVietFallback(nameCn), // tên tạm (Hán-Việt máy / tên Trung) — mọi tên chiến pháp mặc định needsReview
    nameCn,
    season: 1,
    type: parsed.type ?? 'Chỉ Huy',
    traits: parsed.traits ?? [],
    damageStat: parsed.damageStat ?? damageStatFromTraits(parsed.traits ?? []),
    triggerRate,
    troopTypes: parsed.troopTypes?.length
      ? parsed.troopTypes
      : ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ'],
    quality: 'Cam', // sgmdtx không có phẩm chất; đối chiếu sanmou-wiki sau
    effectMin: parsed.effectMin ?? '',
    effectMax: parsed.effectMax ?? '',
    isSelfOnly,
    needsReview: true, // §4.3: mọi tên chiến pháp mặc định needsReview
  }
}

// Tạm để tên tiếng Trung làm nameVi khi chưa có Hán-Việt chuẩn. Người trong
// liên minh sẽ đối chiếu (mọi chiến pháp đã needsReview=true).
function hanVietFallback(cn) {
  return cn
}

run()
