// Trích 22 ảnh nhúng từ docx đã giải nén → public/img/, gán ảnh↔tướng/trận hình.
//
//   node scripts/extract-images.mjs            # đường dẫn mặc định
//   node scripts/extract-images.mjs <mdt_unpacked/word>
//
// Việc gán ảnh KHÔNG đoán mò: implementer đã MỞ TỪNG ẢNH và xác định nội dung
// (xem data/image-map.json + báo cáo Task 9). Tóm tắt những gì đã thấy:
//   - 8 ảnh trận hình (image5,15,10,3,9,2,12,19) theo thứ tự trong document.
//   - 6 ảnh CHÂN DUNG tướng: image1=Gia Cát Lượng, image6=Chu Du, image7=Mã Siêu,
//     image11=Triệu Vân, image4=Tôn Quyền, image8=Tào Tháo.
//   - 7 ảnh là THẺ CHIẾN PHÁP (không phải chân dung): image14 (GCL), image16 (Chu Du),
//     image20 (Tôn Quyền), image18 (Tào Tháo + thẻ duyên "Hổ Vệ Thần Uy"),
//     image13 (Lưu Bị), image22 (Quan Vũ), image21 (Trương Phi).
//   - image17 = banner quảng cáo SGK (không gán tướng).
//   Đổng Trác, Điêu Thuyền, Lưu Bị, Quan Vũ, Trương Phi → KHÔNG có chân dung trong file.

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FORMATION_IMAGE_ORDER } from './import-docx.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, '..')
const DEFAULT_WORD = 'C:/Users/jimmy/Downloads/mdt_unpacked/word'

// Ảnh trận hình: tên file → id trận hình (thứ tự = thứ tự trong document).
const FORMATION_IMAGES = {
  'image5.png': FORMATION_IMAGE_ORDER[0],  // Hình Nhất
  'image15.png': FORMATION_IMAGE_ORDER[1], // Võ Phong
  'image10.png': FORMATION_IMAGE_ORDER[2], // Nhạn Hình
  'image3.png': FORMATION_IMAGE_ORDER[3],  // Phong Thi
  'image9.png': FORMATION_IMAGE_ORDER[4],  // Trùy Hình
  'image2.png': FORMATION_IMAGE_ORDER[5],  // Ngư Lân
  'image12.png': FORMATION_IMAGE_ORDER[6], // Cơ Hình
  'image19.png': FORMATION_IMAGE_ORDER[7], // Yển Nguyệt
}

// Ảnh chân dung tướng: tên file → generalId (đã xem từng ảnh để xác định).
const PORTRAIT_IMAGES = {
  'image1.png': 'gia-cat-luong',
  'image6.png': 'chu-du',
  'image7.png': 'ma-sieu',
  'image11.png': 'trieu-van',
  'image4.png': 'ton-quyen',
  'image8.png': 'tao-thao',
}

// Ảnh là thẻ chiến pháp của tướng (không phải chân dung) — ghi lại để minh bạch,
// không dùng làm ảnh tướng.
const TACTIC_CARD_IMAGES = {
  'image14.png': 'gia-cat-luong',
  'image16.png': 'chu-du',
  'image20.png': 'ton-quyen',
  'image18.png': 'tao-thao', // kèm thẻ duyên "Hổ Vệ Thần Uy" (Tào Tháo+Hứa Chử+Điển Vi)
  'image13.png': 'luu-bi',
  'image22.png': 'quan-vu',
  'image21.png': 'truong-phi',
}

const BANNER_IMAGES = { 'image17.png': 'banner' }

async function loadSharp() {
  try {
    const m = await import('sharp')
    return m.default
  } catch {
    return null
  }
}

function readJson(rel) {
  return JSON.parse(readFileSync(resolve(REPO, rel), 'utf8'))
}
function writeJson(rel, obj) {
  const p = resolve(REPO, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8')
}

async function main() {
  const wordDir = process.argv[2] || DEFAULT_WORD
  const mediaDir = join(wordDir, 'media')
  const sharp = await loadSharp()

  const genDir = resolve(REPO, 'public/img/generals')
  const fmtDir = resolve(REPO, 'public/img/formations')
  mkdirSync(genDir, { recursive: true })
  mkdirSync(fmtDir, { recursive: true })

  const imageMap = {} // tên file ảnh → { kind, target }
  const notes = []

  // Trận hình.
  for (const [file, fmtId] of Object.entries(FORMATION_IMAGES)) {
    const src = join(mediaDir, file)
    const dst = join(fmtDir, `${fmtId}.png`)
    if (!existsSync(src)) { notes.push(`THIẾU ${file}`); continue }
    copyFileSync(src, dst)
    imageMap[file] = { kind: 'formation', target: fmtId, out: `img/formations/${fmtId}.png` }
  }

  // Chân dung tướng: nén về ~256px bề ngang nếu có sharp (brief §4: chân dung >400KB).
  for (const [file, genId] of Object.entries(PORTRAIT_IMAGES)) {
    const src = join(mediaDir, file)
    const dst = join(genDir, `${genId}.png`)
    if (!existsSync(src)) { notes.push(`THIẾU ${file}`); continue }
    if (sharp) {
      await sharp(src).resize({ width: 256, withoutEnlargement: true }).png({ quality: 90 }).toFile(dst)
    } else {
      copyFileSync(src, dst)
    }
    imageMap[file] = { kind: 'portrait', target: genId, out: `img/generals/${genId}.png` }
  }

  // Thẻ chiến pháp & banner: ghi vào map nhưng không xuất ra public (không phải chân dung).
  for (const [file, genId] of Object.entries(TACTIC_CARD_IMAGES)) {
    imageMap[file] = { kind: 'tactic-card', target: genId, out: null }
  }
  for (const [file, name] of Object.entries(BANNER_IMAGES)) {
    imageMap[file] = { kind: 'banner', target: name, out: null }
  }

  // Mọi ảnh còn lại → unknown (không nên còn cái nào).
  for (let i = 1; i <= 22; i++) {
    const f = `image${i}.png`
    if (!imageMap[f]) imageMap[f] = { kind: 'unknown', target: null, out: null }
  }

  writeJson('data/image-map.json', imageMap)

  // Gán trường `image` cho generals.json.
  const generals = readJson('data/generals.json')
  const portraitByGen = {}
  for (const [, info] of Object.entries(imageMap))
    if (info.kind === 'portrait') portraitByGen[info.target] = info.out
  let genImgCount = 0
  for (const g of generals) {
    g.image = portraitByGen[g.id] || null
    if (g.image) genImgCount++
  }
  writeJson('data/generals.json', generals)

  // Gán trường `image` cho formations.json.
  const formations = readJson('data/formations.json')
  const imgByFmt = {}
  for (const [, info] of Object.entries(imageMap))
    if (info.kind === 'formation') imgByFmt[info.target] = info.out
  for (const f of formations) f.image = imgByFmt[f.id] || null
  writeJson('data/formations.json', formations)

  console.log(`Ảnh trận hình: ${Object.values(imageMap).filter((i) => i.kind === 'formation').length}`)
  console.log(`Ảnh chân dung tướng: ${genImgCount}`)
  console.log(`Thẻ chiến pháp (không xuất): ${Object.values(imageMap).filter((i) => i.kind === 'tactic-card').length}`)
  console.log(`Banner: ${Object.values(imageMap).filter((i) => i.kind === 'banner').length}`)
  console.log(`sharp: ${sharp ? 'có (nén chân dung 256px)' : 'KHÔNG — copy nguyên'}`)
  if (notes.length) console.log('Ghi chú:', notes.join('; '))
}

main().catch((e) => { console.error(e); process.exit(1) })
