// Nhập dữ liệu từ file meta của liên minh (docx đã giải nén) → JSON tĩnh.
//
// Chạy một lần (xem §4 của thiết kế). Sau lần nhập đầu, các file JSON trong
// `data/` là nguồn chuẩn; muốn cập nhật thì sửa JSON, KHÔNG chạy lại script này
// để tránh ghi đè các chỗ đã sửa tay.
//
//   node scripts/import-docx.mjs            # dùng đường dẫn mặc định
//   node scripts/import-docx.mjs <document.xml>
//
// Xuất `parseMetaDoc(xml)` để test và tái dùng.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, '..')

// Đường dẫn mặc định (docx đã giải nén, xem brief Task 9).
const DEFAULT_XML = 'C:/Users/jimmy/Downloads/mdt_unpacked/word/document.xml'

// ───────────────────────── tiện ích chuỗi ─────────────────────────

/** Bỏ dấu tiếng Việt, viết thường, nối bằng gạch ngang → id ASCII. */
export function slugify(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // bỏ dấu tổ hợp
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function clean(s) {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\u00a0/g, ' ')
    .replace(/^[•\-\s]+/, '') // bỏ gạch đầu dòng / bullet
    .trim()
}

// ───────────────────────── đọc bảng docx ─────────────────────────

/** Lấy text (theo từng paragraph) và các rId ảnh trong một ô bảng. */
function cellContent(tcXml) {
  const imgs = []
  const bre = /r:embed="(rId\d+)"/g
  let b
  while ((b = bre.exec(tcXml))) imgs.push(b[1])

  const paras = []
  const pre = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g
  let pm
  while ((pm = pre.exec(tcXml))) {
    const texts = []
    const tre = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g
    let t
    while ((t = tre.exec(pm[1]))) texts.push(t[1])
    const line = texts.join('')
    if (line.trim()) paras.push(line)
  }
  return { paras, imgs, text: paras.join('\n') }
}

/** Trả về mọi bảng: mỗi bảng là mảng hàng, mỗi hàng là mảng ô {paras, imgs, text}. */
function parseTables(xml) {
  const tables = []
  const tblRe = /<w:tbl>([\s\S]*?)<\/w:tbl>/g
  let tm
  while ((tm = tblRe.exec(xml))) {
    const rows = []
    const rowRe = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g
    let rm
    while ((rm = rowRe.exec(tm[1]))) {
      const cells = []
      const cellRe = /<w:tc>([\s\S]*?)<\/w:tc>/g
      let cm
      while ((cm = cellRe.exec(rm[1]))) cells.push(cellContent(cm[1]))
      rows.push(cells)
    }
    tables.push(rows)
  }
  return tables
}

/** Nhận diện các bảng theo nội dung tiêu đề (vị trí trong file có thể đổi). */
function classifyTables(tables) {
  let core, lineups, tier
  for (const t of tables) {
    const header = (t[0] || []).map((c) => c.text).join(' | ')
    if (/Võ Tướng/.test(header) && /Phe\s*\/\s*Binh Chủng/.test(header)) core = t
    else if (/Tên Đội Hình/.test(header) && /Thành Phần/.test(header)) lineups = t
    else if (/^Tier/.test(header.trim()) && /Sát Thương/.test(header)) tier = t
  }
  return { core, lineups, tier }
}

// ───────────────────────── tách tên tướng ─────────────────────────

/**
 * Tách một dòng ô thành danh sách tên tướng.
 * - "A / B" (hoặc "A／B") → hai tướng (ca "Trương Cáp / Trương Liêu",
 *   "Tào Chân / Tào Chương").
 * - Bỏ dấu bullet / gạch đầu dòng (ca "Từ Hoảng" thiếu bullet vẫn nhận).
 */
function splitGeneralNames(line) {
  const base = clean(line)
  if (!base) return []
  // "/" ngăn cách hai tướng. Dùng cả "/" ASCII lẫn "／" full-width.
  return base
    .split(/\s*[\/／]\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}

// Ánh xạ cột tier list → vai trò.
const ROLE_BY_COL = { 1: 'DPS', 2: 'Tank', 3: 'Support' }

// Thứ hạng tier để "giữ mức cao hơn" khi trùng.
const TIER_RANK = { T0: 0, 'T0.3': 1, 'T0.5': 2, T1: 3 }

/** Chuẩn hoá nhãn tier trong ô đầu hàng ("T0.8-\nT1" → "T1"). */
function normalizeTier(label) {
  const s = clean(label).replace(/\s+/g, ' ')
  if (/^T0\.3/.test(s)) return 'T0.3'
  if (/^T0\.5/.test(s)) return 'T0.5'
  if (/T0\.8|T1/.test(s)) return 'T1'
  if (/^T0\b/.test(s)) return 'T0'
  return null
}

// ───────────────────────── phe & binh chủng ─────────────────────────

const FACTIONS = { Thục: 'Thục', Ngụy: 'Ngụy', Nguỵ: 'Ngụy', Ngô: 'Ngô', Quần: 'Quần' }
const TROOP_MAP = {
  Khiên: 'Khiên',
  Cung: 'Cung',
  Kỵ: 'Kỵ',
  'Thương/Giáo': 'Thương/Giáo',
  Thương: 'Thương/Giáo',
  Giáo: 'Thương/Giáo',
}

/** Phân tích "Thục - Cung/Thương" / "Nguỵ-Khiên/Kỵ" → {faction, troopTypes}. */
function parseFactionTroop(s) {
  const txt = clean(s)
  const m = txt.split(/[-–]/)
  const factionRaw = clean(m[0] || '')
  const faction = FACTIONS[factionRaw] || null
  const troopPart = clean(m.slice(1).join('-'))
  const troopTypes = []
  for (const part of troopPart.split(/[\/／]/)) {
    const key = clean(part)
    const mapped = TROOP_MAP[key]
    if (mapped && !troopTypes.includes(mapped)) troopTypes.push(mapped)
  }
  return { faction, troopTypes }
}

// ───────────────────────── parser chính ─────────────────────────

/**
 * @param {string} xml - nội dung word/document.xml
 * @returns {{generals, tiers, lineups, formations}}
 */
export function parseMetaDoc(xml) {
  const tables = parseTables(xml)
  const { core, lineups: lineupTbl, tier: tierTbl } = classifyTables(tables)

  /** id → bản ghi tướng đang gom. */
  const gmap = new Map()

  function upsert(name, patch) {
    const nameVi = clean(name)
    if (!nameVi) return null
    const id = slugify(nameVi)
    let g = gmap.get(id)
    if (!g) {
      g = {
        id,
        nameVi,
        nameCn: '',
        season: 1,
        faction: null,
        troopTypes: [],
        quality: 'Cam',
        stats: {
          voLuc: { base: 0, growth: 0 },
          triLuc: { base: 0, growth: 0 },
          thongSoai: { base: 0, growth: 0 },
          tocDo: { base: 0, growth: 0 },
        },
        selfTacticId: `self-${id}`,
        bondIds: [],
        tier: null,
        role: 'DPS',
        roleSource: 'suy ra',
        note: '',
        image: null,
        needsReview: true,
      }
      gmap.set(id, g)
    }
    Object.assign(g, patch)
    return g
  }

  // 1) Bảng tier list: tướng + tier + vai trò theo cột.
  const tiers = { T0: [], 'T0.3': [], 'T0.5': [], T1: [] }
  if (tierTbl) {
    for (let r = 1; r < tierTbl.length; r++) {
      const row = tierTbl[r]
      if (!row || !row.length) continue
      const tier = normalizeTier(row[0].text)
      if (!tier) continue
      for (let col = 1; col <= 3; col++) {
        const role = ROLE_BY_COL[col]
        const cell = row[col]
        if (!cell) continue
        for (const para of cell.paras) {
          for (const name of splitGeneralNames(para)) {
            const id = slugify(name)
            if (tiers[tier] && !tiers[tier].includes(id)) tiers[tier].push(id)
            const existing = gmap.get(id)
            // Giữ mức CAO hơn khi một tướng xuất hiện ở nhiều tier (ca Trương Cáp).
            if (existing && existing.tier != null) {
              const keepHigher = TIER_RANK[tier] < TIER_RANK[existing.tier]
              if (keepHigher) {
                existing.tier = tier
                existing.role = role
                existing.roleSource = 'meta'
              }
            } else {
              // needsReview được tính tập trung ở buildDataset theo độ đầy đủ
              // dữ liệu (stats/faction), không đặt cứng ở đây dù đã biết tier.
              upsert(name, { tier, role, roleSource: 'meta' })
            }
          }
        }
      }
    }
  }

  // 2) Bảng tướng cốt lõi: phe, binh chủng, ghi chú, ảnh (rId).
  //    Một ô "Ghi chú" có thể chứa cả thẻ chiến pháp lẫn chân dung → implementer
  //    đã xem từng ảnh và ánh xạ ở data/image-map.json; ở đây chỉ gom rId.
  const coreImgRIds = {} // id → [rId...] theo đúng thứ tự xuất hiện
  if (core) {
    for (let r = 1; r < core.length; r++) {
      const row = core[r]
      if (!row || row.length < 2) continue
      const nameVi = clean(row[0].text)
      if (!nameVi) continue
      const { faction, troopTypes } = parseFactionTroop(row[1].text)
      const note = clean((row[2] && row[2].text) || '')
      const g = upsert(nameVi, {})
      if (faction) g.faction = faction
      if (troopTypes.length) g.troopTypes = troopTypes
      if (note) g.note = note
      // needsReview tính tập trung ở buildDataset (theo stats/faction), không đặt
      // false chỉ vì đã biết tier — tướng vẫn thiếu stats/nameCn thật.
      const imgs = (row[2] && row[2].imgs) || []
      if (imgs.length) coreImgRIds[g.id] = imgs
    }
  }

  // 3) Bảng đội hình mẫu.
  const lineups = []
  if (lineupTbl) {
    for (let r = 1; r < lineupTbl.length; r++) {
      const row = lineupTbl[r]
      if (!row || row.length < 2) continue
      const rawName = clean(row[0].text)
      if (!rawName) continue
      const tm = rawName.match(/\[(T0(?:\.\d)?|T1)\]/i)
      const tier = tm ? normalizeTier(tm[1]) : 'T0'
      const name = rawName.replace(/\[[^\]]*\]\s*/, '').trim()
      const note = clean((row[2] && row[2].text) || '')
      // Thành phần: tách theo "+" hoặc "-"; mỗi vị trí có thể là "A/B" (thay thế).
      const partsRaw = row[1].text
        .split(/\s*[+＋]\s*|\s+[-–]\s+/)
        .map((s) => clean(s))
        .filter(Boolean)
      const generalIds = []
      const alternates = []
      for (const part of partsRaw) {
        const names = part
          .split(/\s*[\/／]\s*/)
          .map((s) => clean(s.replace(/…|\.\.\.$/g, '')))
          .filter(Boolean)
        if (!names.length) continue
        generalIds.push(slugify(names[0]))
        alternates.push(names.slice(1).map((n) => slugify(n)))
        // Đảm bảo mọi tướng trong đội mẫu tồn tại (referential integrity).
        for (const n of names) upsert(n, {})
      }
      lineups.push({ name, tier: tier || 'T0', generalIds, alternates, note })
    }
  }

  const generals = [...gmap.values()]
  return { generals, tiers, lineups, formations: FORMATIONS_STATIC, coreImgRIds }
}

// ───────────────────────── trận hình (8, từ §II text) ─────────────────────────
// Trích thủ công từ đoạn mô tả trận hình trong document (mục I.8). Thứ tự khớp
// thứ tự ảnh minh hoạ trong document (rId7..rId14 → image5,15,10,3,9,2,12,19).

const FORMATIONS_STATIC = [
  {
    id: 'hinh-nhat', nameVi: 'Hình Nhất Trận',
    frontSlots: 3, backSlots: 0, frontTargetRate: [0.33, 0.34, 0.33], backTargetRate: [],
    frontBuff: 'Giảm 8% sát thương nhận vào.', backBuff: '', unlock: 'mặc định', image: null,
  },
  {
    id: 'vo-phong', nameVi: 'Võ Phong Trận',
    frontSlots: 1, backSlots: 2, frontTargetRate: [0.6], backTargetRate: [0.2, 0.2],
    frontBuff: 'Giảm 6% sát thương nhận vào.', backBuff: 'Tăng 12% sát thương gây ra.',
    unlock: 'mặc định', image: null,
  },
  {
    id: 'nhan-hinh', nameVi: 'Nhạn Hình Trận',
    frontSlots: 2, backSlots: 1, frontTargetRate: [0.4, 0.4], backTargetRate: [0.2],
    frontBuff: 'Nhận 20 chỉ số Thống Soái.', backBuff: 'Tăng 15% sát thương gây ra.',
    unlock: 'Điện Quân Vương 7', image: null,
  },
  {
    id: 'phong-thi', nameVi: 'Phong Thi Trận',
    frontSlots: 2, backSlots: 1, frontTargetRate: [0.4, 0.4], backTargetRate: [0.2],
    frontBuff: 'Giảm 5% sát thương nhận vào.', backBuff: 'Nhận 40% hiệu quả liên kích.',
    unlock: 'Điện Quân Vương 7', image: null,
  },
  {
    id: 'truy-hinh', nameVi: 'Trùy Hình Trận',
    frontSlots: 1, backSlots: 2, frontTargetRate: [0.6], backTargetRate: [0.2, 0.2],
    frontBuff: 'Tăng 16% sát thương gây ra.', backBuff: 'Giảm 5% sát thương nhận vào.',
    unlock: 'Điện Quân Vương 7', image: null,
  },
  {
    id: 'ngu-lan', nameVi: 'Ngư Lân Trận',
    frontSlots: 1, backSlots: 2, frontTargetRate: [0.6], backTargetRate: [0.2, 0.2],
    frontBuff: 'Tăng 12% tỉ lệ Né Tránh.',
    backBuff: 'Nhận 8% tỉ lệ Hội Tâm (Binh Đao) và Kỳ Mưu (Trí Lực).',
    unlock: 'Điện Quân Vương 7', image: null,
  },
  {
    id: 'co-hinh', nameVi: 'Cơ Hình Trận',
    frontSlots: 1, backSlots: 2, frontTargetRate: [0.6], backTargetRate: [0.2, 0.2],
    frontBuff: 'Giảm 8% sát thương nhận vào.', backBuff: 'Nhận 25% hiệu quả liên kích.',
    unlock: 'Điện Quân Vương 9', image: null,
  },
  {
    id: 'yen-nguyet', nameVi: 'Yển Nguyệt Trận',
    frontSlots: 2, backSlots: 1, frontTargetRate: [0.4, 0.4], backTargetRate: [0.2],
    frontBuff: 'Tăng 14% sát thương gây ra.', backBuff: 'Giảm 5% sát thương nhận vào.',
    unlock: 'Điện Quân Vương 9', image: null,
  },
]

// Thứ tự ảnh trận hình trong document (rId7..rId14) → id trận hình.
const FORMATION_IMAGE_ORDER = [
  'hinh-nhat', 'vo-phong', 'nhan-hinh', 'phong-thi',
  'truy-hinh', 'ngu-lan', 'co-hinh', 'yen-nguyet',
]

// ───────────────────── config §7 (giá trị khởi đầu) ─────────────────────

const CONFIG = {
  tierPoints: { T0: 10, 'T0.3': 8.5, 'T0.5': 7, T1: 5, unranked: 4 },
  weights: {
    power: 40, role: 25, synergy: 20, stability: 10, lineupMatch: 5,
    penaltyError: 10, penaltyWarn: 3,
  },
  gradeThresholds: { chuanSgk: 85, on: 70, tam: 50 },
  statGapThreshold: 20,
  rules: {
    R1: 'error', R2: 'error', R3: 'warn', R4: 'error', R5: 'warn', R6: 'warn',
    R7: 'hint', R8: 'hint', R9: 'warn', R10: 'hint', R11: 'warn', R12: 'hint',
    R13: 'error', R14: 'error', R15: 'error',
  },
  tacticExclusiveAcrossTeams: true,
  suggestKeepTop: 2000,
  suggestTimeBudgetMs: 3000,
}

// ───────────────── chiến pháp tự mang (để referential integrity) ─────────────────
// Mỗi tướng cần một selfTacticId tồn tại. Chiến pháp đầy đủ do Task 10 nhập từ
// sgmdtx; ở đây sinh bản tối giản, isSelfOnly=true, needsReview=true.

function buildSelfTactics(generals) {
  return generals.map((g) => ({
    id: g.selfTacticId,
    nameVi: `Chiến pháp tự mang: ${g.nameVi}`,
    nameCn: '',
    season: g.season,
    type: 'Chỉ Huy',
    traits: [],
    damageStat: null,
    triggerRate: 1,
    troopTypes: ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ'],
    quality: 'Cam',
    effectMin: '',
    effectMax: '',
    isSelfOnly: true,
    needsReview: true,
  }))
}

// ───────────────────────── main ─────────────────────────

function writeJson(rel, obj) {
  const p = resolve(REPO, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8')
  return p
}

export function buildDataset(xml) {
  const { generals, tiers, lineups, formations } = parseMetaDoc(xml)

  // Chuẩn hoá: mọi tướng meta là S1; selfTacticId đã đặt; bondIds rỗng (Task 10).
  for (const g of generals) {
    g.season = 1
    if (!Array.isArray(g.bondIds)) g.bondIds = []
    // needsReview = true khi dữ liệu còn thiếu: chỉ số đều bằng 0 HOẶC chưa biết
    // phe. Chỉ false khi đã có đủ stats thật và faction — tránh đánh lừa UI/Task 10
    // rằng tướng đã hoàn chỉnh chỉ vì đã biết tier.
    const statsAllZero = ['voLuc', 'triLuc', 'thongSoai', 'tocDo'].every(
      (k) => g.stats[k].base === 0 && g.stats[k].growth === 0,
    )
    g.needsReview = statsAllZero || g.faction == null
  }

  const tactics = buildSelfTactics(generals)
  const bonds = [] // Task 10 / sgmdtx sẽ nhập duyên phận.

  return { generals, tactics, bonds, formations, lineups, tiers, config: CONFIG }
}

async function main() {
  const xmlPath = process.argv[2] || DEFAULT_XML
  const xml = readFileSync(xmlPath, 'utf8')
  const ds = buildDataset(xml)

  writeJson('data/generals.json', ds.generals)
  writeJson('data/tactics.json', ds.tactics)
  writeJson('data/bonds.json', ds.bonds)
  writeJson('data/formations.json', ds.formations)
  writeJson('data/lineups.json', ds.lineups)
  writeJson('data/config.json', ds.config)
  writeJson('data/tiers.json', ds.tiers)

  console.log(`Tướng: ${ds.generals.length}`)
  console.log(`Chiến pháp tự mang: ${ds.tactics.length}`)
  console.log(`Trận hình: ${ds.formations.length}`)
  console.log(`Đội mẫu: ${ds.lineups.length}`)
  console.log(`Tướng chưa xếp tier: ${ds.generals.filter((g) => g.tier == null).length}`)
  console.log(`Tướng cần review: ${ds.generals.filter((g) => g.needsReview).length}`)
}

export { FORMATION_IMAGE_ORDER, CONFIG }

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('import-docx.mjs')) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
