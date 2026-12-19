// Tải (fetch) các trang chi tiết tướng/chiến pháp của sgmdtx.com và lưu HTML
// gốc vào scripts/.cache/. Chạy MỘT LẦN (xem §4). Có throttle 1 req/giây và
// resume: trang đã có trong cache thì bỏ qua, không tải lại.
//
//   node scripts/fetch-sgmdtx.mjs            # tải theo bản đồ tên mặc định
//
// LƯU Ý: Các trang chi tiết của sgmdtx (/wj/<tên>/ và /zf/<tên>/) được server
// dựng sẵn (SSR) — HTML trả về đã có đủ dữ liệu trong DOM lẫn __NEXT_DATA__,
// nên fetch bằng Node là đủ, không cần headless browser. (Trang danh sách
// /wujiang/ và /zhanfa/ thì dựng phía client, nên script KHÔNG dựa vào chúng;
// danh sách tên lấy sẵn trong scripts/.cache/general-list.json.)

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseGeneralPage, parseTacticPage } from './parse-sgmdtx.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, '..')
const CACHE = resolve(__dirname, '.cache')
const BASE = 'https://www.sgmdtx.com'
const UA = 'Mozilla/5.0 (compatible; team-builder-data-import/1.0)'
const THROTTLE_MS = 1000

mkdirSync(CACHE, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Tên file cache an toàn (không dùng ký tự Trung trong tên file). */
function cacheName(kind, cn) {
  // Dùng mã hex của tên để tránh vấn đề mã hoá tên file trên Windows.
  const hex = Buffer.from(cn, 'utf8').toString('hex')
  return resolve(CACHE, `${kind}-${hex}.html`)
}

let lastFetch = 0
async function fetchThrottled(url) {
  const wait = THROTTLE_MS - (Date.now() - lastFetch)
  if (wait > 0) await sleep(wait)
  lastFetch = Date.now()
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`HTTP ${res.status} cho ${url}`)
  return await res.text()
}

/**
 * Lấy HTML một trang (có resume qua cache). Trả về { html, fromCache }.
 */
export async function getPage(kind, cn) {
  const file = cacheName(kind, cn)
  if (existsSync(file)) {
    return { html: readFileSync(file, 'utf8'), fromCache: true }
  }
  const path = kind === 'wj' ? `/wj/${encodeURIComponent(cn)}/` : `/zf/${encodeURIComponent(cn)}/`
  const html = await fetchThrottled(BASE + path)
  writeFileSync(file, html, 'utf8')
  return { html, fromCache: false }
}

// ─────────── bản đồ id (tên Việt chuẩn trong file meta) → tên Trung ───────────
// Khớp theo phiên âm pinyin của ảnh avatar trong scripts/.cache/general-list.json.
// Tướng nào sgmdtx KHÔNG có (vd Tào Chương 曹彰) để null → sẽ báo needsReview.
export const ID_TO_CN = {
  'gia-cat-luong': '诸葛亮',
  'chu-du': '周瑜',
  'ma-sieu': '马超',
  'trieu-van': '赵云',
  'quan-vu': '关羽',
  'truong-phi': '张飞',
  'truong-giac': '张角',
  'ton-thuong-huong': '孙尚香',
  'lu-bo': '吕布',
  'hoang-trung': '黄忠',
  'quach-gia': '郭嘉',
  'dong-trac': '董卓',
  'vien-thieu': '袁绍',
  'dieu-thuyen': '貂蝉',
  'tao-thao': '曹操',
  'ton-quyen': '孙权',
  'hoang-cai': '黄盖',
  'dai-kieu': '大乔',
  'luu-bi': '刘备',
  'ton-sach': '孙策',
  'ha-hau-uyen': '夏侯渊',
  'trinh-duc': '程昱',
  'truong-cap': '张郃',
  'truong-bao': '张宝',
  'bang-duc': '庞德',
  'thai-su-tu': '太史慈',
  'ly-nho': '李儒',
  'lu-mong': '吕蒙',
  'cam-ninh': '甘宁',
  'dien-vi': '典韦',
  'ha-hau-don': '夏侯惇',
  'tu-thinh': '徐盛',
  'trinh-pho': '程普',
  'chu-thuong': '周仓',
  'tao-nhan': '曹仁',
  'dang-ngai': '邓艾',
  'hoang-nguyet-anh': '黄月英',
  'thai-van-co': '蔡文姬',
  'lo-tuc': '鲁肃',
  'tieu-kieu': '小乔',
  'hoa-da': '华佗',
  'hua-chu': '许褚',
  'truong-lieu': '张辽',
  'vu-cam': '于禁',
  'tu-hoang': '徐晃',
  'tuan-uc': '荀彧',
  'chan-co': '甄洛',
  'trau-thi': '邹氏',
  'ton-kien': '孙坚',
  'nhan-luong': '颜良',
  'van-xu': '文丑',
  'hoa-hung': '华雄',
  'tu-thu': '徐庶',
  'quan-binh': '关平',
  'tao-chan': '曹真',
  'tao-chuong': null, // 曹彰 — sgmdtx không có → giữ stub, needsReview
  'chu-thai': '周泰',
  'tuan-du': '荀攸',
  'gia-hu': '贾诩',
}

// ───────────────────────── chạy chính ─────────────────────────

async function main() {
  const generals = JSON.parse(readFileSync(resolve(REPO, 'data', 'generals.json'), 'utf8'))
  const stats = { generals: 0, genCached: 0, tactics: 0, tacCached: 0, missing: [], errors: [] }
  const tacticsToFetch = new Set()

  for (const g of generals) {
    const cn = ID_TO_CN[g.id]
    if (!cn) {
      stats.missing.push(g.id)
      continue
    }
    try {
      const { html, fromCache } = await getPage('wj', cn)
      stats.generals++
      if (fromCache) stats.genCached++
      const parsed = parseGeneralPage(html)
      if (parsed.selfTacticNameCn) tacticsToFetch.add(parsed.selfTacticNameCn)
      process.stdout.write(`[wj] ${g.id} → ${cn} ${fromCache ? '(cache)' : '(tải)'}\n`)
    } catch (e) {
      stats.errors.push(`${g.id} (${cn}): ${e.message}`)
    }
  }

  for (const cn of tacticsToFetch) {
    try {
      const { html, fromCache } = await getPage('zf', cn)
      stats.tactics++
      if (fromCache) stats.tacCached++
      parseTacticPage(html) // kiểm tra tách được
      process.stdout.write(`[zf] ${cn} ${fromCache ? '(cache)' : '(tải)'}\n`)
    } catch (e) {
      stats.errors.push(`chiến pháp ${cn}: ${e.message}`)
    }
  }

  process.stdout.write('\n─── Tổng kết fetch ───\n')
  process.stdout.write(`Tướng: ${stats.generals} (cache ${stats.genCached})\n`)
  process.stdout.write(`Chiến pháp tự mang: ${stats.tactics} (cache ${stats.tacCached})\n`)
  if (stats.missing.length)
    process.stdout.write(`Không có tên Trung (giữ stub): ${stats.missing.join(', ')}\n`)
  if (stats.errors.length) process.stdout.write(`Lỗi:\n  ${stats.errors.join('\n  ')}\n`)
}

// Chỉ chạy khi gọi trực tiếp.
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('fetch-sgmdtx.mjs')) {
  main().catch((e) => {
    console.error('Fetch thất bại:', e)
    process.exit(1)
  })
}
