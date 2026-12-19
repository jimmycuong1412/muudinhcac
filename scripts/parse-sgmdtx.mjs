// Tách HTML trang chi tiết của sgmdtx.com → JSON theo §5 của thiết kế.
//
// Trang sgmdtx là ứng dụng Next.js dựng phía trình duyệt, nên HTML đưa vào
// đây là HTML ĐÃ DỰNG (rendered DOM), không phải HTML tĩnh từ máy chủ. Script
// fetch (fetch-sgmdtx.mjs) chịu trách nhiệm lấy HTML đã dựng và lưu cache.
//
// Xuất:
//   parseGeneralPage(html) → { nameCn, faction, troopTypes, season,
//                              stats:{voLuc,triLuc,thongSoai,tocDo}, selfTacticNameCn,
//                              bonds:[{nameCn, memberNamesCn[], effect}] }
//   parseTacticPage(html)  → { nameCn, type, triggerRate, traits, damageStat,
//                              troopTypes, effectMin, effectMax, effectRaw }
//
// Các lớp CSS của sgmdtx bị băm (hashed) và đổi theo build, nên bộ tách bám vào
// NHÃN tiếng Trung ổn định (武力, 适应兵种, 发动概率…) chứ không bám lớp CSS.

import { JSDOM } from 'jsdom'

// ───────────────────────── bảng ánh xạ ─────────────────────────

/** Phe (国家) Trung → Việt. */
const FACTION_MAP = {
  魏: 'Ngụy',
  蜀: 'Thục',
  吴: 'Ngô',
  群: 'Quần',
}

/** Binh chủng Trung → Việt. Chấp nhận cả dạng có hậu tố "兵". */
const TROOP_MAP = {
  盾: 'Khiên',
  盾兵: 'Khiên',
  枪: 'Thương/Giáo',
  长枪: 'Thương/Giáo',
  长枪兵: 'Thương/Giáo',
  戟: 'Thương/Giáo',
  戟兵: 'Thương/Giáo',
  弓: 'Cung',
  弓兵: 'Cung',
  弩: 'Cung',
  弩兵: 'Cung',
  骑: 'Kỵ',
  骑兵: 'Kỵ',
}

/** Loại chiến pháp (战法类型) Trung → Việt theo §5. */
const TACTIC_TYPE_MAP = {
  指挥: 'Chỉ Huy',
  被动: 'Bị Động',
  主动: 'Chủ Động',
  追击: 'Đột Kích',
  阵法: 'Trận Pháp',
  兵种: 'Binh Chủng',
}

/** Đặc tính (战法特性) Trung → Việt. */
const TRAIT_MAP = {
  兵刃: 'Binh Đao',
  谋略: 'Mưu Lược',
  辅助: 'Phụ Trợ',
  防御: 'Phòng Ngự',
  防护: 'Phòng Ngự',
  治疗: 'Trị Liệu',
  治療: 'Trị Liệu',
  控制: 'Khống Chế',
  增益: 'Tăng Ích',
  减益: 'Giảm Ích',
  文武: 'Văn Võ',
  特殊: 'Đặc Thù',
}

// Loại có tỉ lệ phát động cố định 100% (xem §5).
const ALWAYS_FULL_RATE = new Set(['Chỉ Huy', 'Bị Động'])

// ───────────────────────── tiện ích DOM ─────────────────────────

function textTrim(s) {
  return String(s ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Tìm phần tử lá (không con) có text đúng bằng `label`. */
function findLabelEl(root, label) {
  const all = root.querySelectorAll('*')
  for (const el of all) {
    if (el.children.length === 0 && textTrim(el.textContent) === label) return el
  }
  return null
}

/**
 * Giá trị đi liền sau một nhãn trong cùng một khối "stack".
 * Bố cục sgmdtx: một div chứa [icon] + <p>nhãn</p> + <p/div>giá trị.
 * Trả về text của phần tử anh/em kế tiếp nhãn (bỏ qua icon).
 */
function valueAfterLabel(root, label) {
  const labelEl = findLabelEl(root, label)
  if (!labelEl) return null
  // Phần tử anh em kế nhãn trong cùng cha.
  let sib = labelEl.nextElementSibling
  while (sib) {
    const t = textTrim(sib.textContent)
    if (t) return t
    sib = sib.nextElementSibling
  }
  // Dự phòng: giá trị nằm ở phần tử anh em của CHA nhãn.
  const parent = labelEl.parentElement
  if (parent) {
    let psib = parent.nextElementSibling
    while (psib) {
      const t = textTrim(psib.textContent)
      if (t) return t
      psib = psib.nextElementSibling
    }
  }
  return null
}

/** Mảng text các "chip" (MuiChip-label) trong root, theo thứ tự xuất hiện. */
function chipTexts(root) {
  return Array.from(root.querySelectorAll('.MuiChip-label, [class*="MuiChip-label"]'))
    .map((e) => textTrim(e.textContent))
    .filter(Boolean)
}

// ───────────────────────── chỉ số tướng ─────────────────────────

/**
 * Tách một chỉ số dạng "113 (2.55)" → { base: 113, growth: 2.55 }.
 * Có thể kèm icon/ngoặc kiểu khác; chỉ lấy hai số đầu.
 */
function parseStatValue(text) {
  if (!text) return { base: 0, growth: 0 }
  const nums = text.match(/[0-9]+(?:\.[0-9]+)?/g)
  if (!nums || nums.length === 0) return { base: 0, growth: 0 }
  return {
    base: Number(nums[0]),
    growth: nums.length > 1 ? Number(nums[1]) : 0,
  }
}

// ───────────────────────── parse tướng ─────────────────────────

/**
 * Tách HTML trang chi tiết tướng.
 * @param {string} html HTML đã dựng của trang /wj/<tên>/
 */
export function parseGeneralPage(html) {
  const dom = new JSDOM(html)
  const doc = dom.window.document
  const main = doc.querySelector('main') || doc.body

  // Tên Trung: ưu tiên <title> "张辽-三国谋定天下", bỏ hậu tố.
  let nameCn = ''
  const title = textTrim(doc.querySelector('title')?.textContent)
  if (title) nameCn = title.split('-')[0].trim()

  // Chip phe / binh chủng / mùa.
  const chips = chipTexts(main)
  let faction = null
  const troopTypes = []
  let season = null
  for (const c of chips) {
    if (FACTION_MAP[c] && !faction) faction = FACTION_MAP[c]
    else if (TROOP_MAP[c]) {
      const v = TROOP_MAP[c]
      if (!troopTypes.includes(v)) troopTypes.push(v)
    } else if (/^s\d+$/i.test(c) && season == null) {
      season = c.toLowerCase()
    }
  }

  // Chỉ số: nhãn 武力/统帅/智力/先攻.
  const stats = {
    voLuc: parseStatValue(valueAfterLabel(main, '武力')),
    thongSoai: parseStatValue(valueAfterLabel(main, '统帅')),
    triLuc: parseStatValue(valueAfterLabel(main, '智力')),
    tocDo: parseStatValue(valueAfterLabel(main, '先攻')),
  }

  // Chiến pháp tự mang: nhãn 自带战法 → tên chiến pháp kế tiếp.
  let selfTacticNameCn = null
  const selfLabel = findLabelEl(main, '自带战法')
  if (selfLabel && selfLabel.parentElement) {
    // Tên thường là <p> đầu tiên trong cùng khối, khác nhãn.
    const block = selfLabel.parentElement
    const ps = Array.from(block.querySelectorAll('p'))
    for (const p of ps) {
      const t = textTrim(p.textContent)
      if (t && t !== '自带战法' && t !== '查看战法') {
        selfTacticNameCn = t
        break
      }
    }
  }

  // Duyên phận: khối sau tiêu đề 缘分.
  const bonds = []
  const bondHeader = Array.from(main.querySelectorAll('h4,h5,h6,p,span')).find(
    (e) => textTrim(e.textContent) === '缘分',
  )
  if (bondHeader) {
    const container = bondHeader.parentElement || main
    // Mỗi duyên có một tiêu đề (h6) kèm aria-label = hiệu ứng, và danh sách avatar.
    const bondTitles = Array.from(container.querySelectorAll('h6, [aria-label]')).filter((e) => {
      const t = textTrim(e.textContent)
      const al = e.getAttribute && e.getAttribute('aria-label')
      // Tiêu đề duyên: có aria-label mô tả hiệu ứng và text ngắn (tên duyên).
      return al && t && t.length <= 12 && t !== '缘分'
    })
    const seen = new Set()
    for (const t of bondTitles) {
      const bondName = textTrim(t.textContent)
      if (seen.has(bondName)) continue
      seen.add(bondName)
      const effect = textTrim(t.getAttribute('aria-label'))
      // Thành viên: avatar trong cùng khối duyên (cha gần nhất chứa các <a href="/wj/...">).
      const bondBox = t.closest('.MuiStack-root') || t.parentElement
      let members = []
      if (bondBox) {
        // Lên một cấp để bắt cả danh sách avatar nằm cạnh tiêu đề.
        const scope = bondBox.parentElement || bondBox
        members = Array.from(scope.querySelectorAll('a[href*="/wj/"] img, a[href*="/wj/"] span'))
          .map((n) => textTrim(n.getAttribute && n.getAttribute('alt')) || textTrim(n.textContent))
          .filter(Boolean)
        // Khử trùng lặp, giữ thứ tự.
        members = [...new Set(members)]
      }
      bonds.push({ nameCn: bondName, memberNamesCn: members, effect })
    }
  }

  return { nameCn, faction, troopTypes, season, stats, selfTacticNameCn, bonds }
}

// ───────────────────────── parse chiến pháp ─────────────────────────

/** Suy damageStat từ danh sách đặc tính (đã dịch sang tiếng Việt). */
export function damageStatFromTraits(traits) {
  const has = (v) => traits.includes(v)
  if (has('Văn Võ')) return 'Cả hai'
  const binh = has('Binh Đao')
  const muu = has('Mưu Lược')
  if (binh && muu) return 'Cả hai'
  if (binh) return 'Võ Lực'
  if (muu) return 'Trí Lực'
  return null
}

/**
 * Tách HTML trang chi tiết chiến pháp.
 * @param {string} html HTML đã dựng của trang /zf/<tên>/
 */
export function parseTacticPage(html) {
  const dom = new JSDOM(html)
  const doc = dom.window.document
  const main = doc.querySelector('main') || doc.body

  let nameCn = ''
  const title = textTrim(doc.querySelector('title')?.textContent)
  if (title) nameCn = title.split('-')[0].trim()

  // Loại: nhãn 战法类型.
  const typeCn = valueAfterLabel(main, '战法类型')
  const type = TACTIC_TYPE_MAP[typeCn] ?? null

  // Tỉ lệ phát động: nhãn 发动概率, dạng "100%".
  const rateTxt = valueAfterLabel(main, '发动概率')
  let triggerRate = null
  if (rateTxt) {
    const m = rateTxt.match(/([0-9]+(?:\.[0-9]+)?)\s*%/)
    if (m) triggerRate = Number(m[1]) / 100
  }
  if (triggerRate == null && type && ALWAYS_FULL_RATE.has(type)) triggerRate = 1

  // Đặc tính: nhãn 战法特性. Có thể nhiều, phân tách bởi dấu/khoảng trắng.
  const traits = []
  const traitCn = valueAfterLabel(main, '战法特性')
  if (traitCn) {
    for (const part of traitCn.split(/[\s、,，/|]+/)) {
      const p = part.trim()
      if (TRAIT_MAP[p] && !traits.includes(TRAIT_MAP[p])) traits.push(TRAIT_MAP[p])
    }
  }
  const damageStat = damageStatFromTraits(traits)

  // Binh chủng phù hợp: khối sau nhãn 适应兵种 — các tên binh chủng (bỏ emoji).
  const troopTypes = []
  const tzLabel = findLabelEl(main, '适应兵种')
  if (tzLabel) {
    const scope = tzLabel.closest('.MuiStack-root') || tzLabel.parentElement || main
    const leaves = Array.from(scope.querySelectorAll('*')).filter((e) => e.children.length === 0)
    for (const e of leaves) {
      const t = textTrim(e.textContent)
      if (TROOP_MAP[t]) {
        const v = TROOP_MAP[t]
        if (!troopTypes.includes(v)) troopTypes.push(v)
      }
    }
  }
  // Dự phòng: quét toàn bộ chip nếu nhãn không tìm được.
  if (troopTypes.length === 0) {
    for (const c of chipTexts(main)) {
      if (TROOP_MAP[c]) {
        const v = TROOP_MAP[c]
        if (!troopTypes.includes(v)) troopTypes.push(v)
      }
    }
  }

  // Mô tả hiệu ứng: nhãn 战法说明. Dạng có "A->B" = sơ cấp -> mãn cấp.
  let effectRaw = ''
  const effHeader = Array.from(main.querySelectorAll('h4,h5,h6')).find(
    (e) => textTrim(e.textContent) === '战法说明',
  )
  if (effHeader) {
    const block = effHeader.parentElement || main
    const p = Array.from(block.querySelectorAll('p')).find((x) => textTrim(x.textContent).length > 8)
    if (p) effectRaw = textTrim(p.textContent)
  }
  const { effectMin, effectMax } = splitLevels(effectRaw)

  return {
    nameCn,
    type,
    triggerRate,
    traits,
    damageStat,
    troopTypes,
    effectMin,
    effectMax,
    effectRaw,
  }
}

/**
 * Tách mô tả có "A->B" thành sơ cấp (lấy vế trái) và mãn cấp (lấy vế phải).
 * Giữ nguyên mọi con số. Nếu không có "->", hai cấp bằng nhau.
 */
export function splitLevels(text) {
  if (!text) return { effectMin: '', effectMax: '' }
  // Chuẩn hoá các kiểu mũi tên.
  const norm = text.replace(/[→⟶]|-&gt;/g, '->')
  if (!norm.includes('->')) return { effectMin: norm, effectMax: norm }
  // Mỗi cụm "x->y": token là số kèm đơn vị (%, số thập phân). Vế trái = sơ cấp,
  // vế phải = mãn cấp. Chỉ ăn đúng token số hai bên mũi tên, không nuốt chữ xung quanh.
  const TOKEN = String.raw`[0-9]+(?:\.[0-9]+)?%?`
  const re = new RegExp(`(${TOKEN})->(${TOKEN})`, 'g')
  const effectMin = norm.replace(re, (_, a) => a)
  const effectMax = norm.replace(re, (_, _a, b) => b)
  return { effectMin, effectMax }
}
