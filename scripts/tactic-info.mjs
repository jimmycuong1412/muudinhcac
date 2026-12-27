/**
 * Điền số liệu + mô tả chiến pháp từ data/tactic-info.json.
 *
 *   node scripts/tactic-info.mjs apply          ghi vào data/tactics.json
 *   node scripts/tactic-info.mjs sql > out.sql  SQL cập nhật D1
 *   npx wrangler d1 execute team-builder --local --file=out.sql   (hoặc --remote)
 *
 * Chỉ đụng chiến pháp CHƯA có mô tả, nên không đè nội dung admin đã sửa.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Các trường sẽ ghi cho một mục; trường nào mục không có thì không đụng tới. */
function fields({ type, traits, triggerRate, quality, effect, wiki }) {
  return {
    type,
    traits,
    ...(wiki && { wiki }),
    ...(triggerRate !== undefined && { triggerRate }),
    ...(quality !== undefined && { quality }),
    // Chỉ nhận chữ chép đúng từ trong game, không tự diễn đạt lại.
    ...(effect && { effectMin: effect, effectMax: effect }),
  }
}

export function applyTacticInfo(tactics, info) {
  return tactics.map((t) => (info[t.id] && !t.effectMin ? { ...t, ...fields(info[t.id]) } : t))
}

const text = (value) => `'${String(value).replaceAll("'", "''")}'`

export function buildUpdateStatements(info, now) {
  const bump =
    `INSERT INTO gamedata_meta (id, version) VALUES (1, ${now}) ` +
    'ON CONFLICT(id) DO UPDATE SET version = MAX(excluded.version, version + 1);'
  const updates = Object.entries(info).map(([id, entry]) => {
    const pairs = Object.entries(fields(entry)).map(([key, value]) => {
      const sql = Array.isArray(value)
        ? `json(${text(JSON.stringify(value))})`
        : typeof value === 'number'
          ? String(value)
          : text(value)
      return `'$.${key}', ${sql}`
    })
    return (
      `UPDATE tactics SET data = json_set(data, ${pairs.join(', ')}), ` +
      'updated_at = (SELECT version FROM gamedata_meta WHERE id = 1) ' +
      `WHERE id = ${text(id)} AND COALESCE(json_extract(data, '$.effectMin'), '') = '';`
    )
  })
  return [bump, ...updates]
}

function main(command) {
  const url = (name) => new URL(`../data/${name}`, import.meta.url)
  const info = JSON.parse(readFileSync(url('tactic-info.json'), 'utf8'))
  if (command === 'sql') {
    process.stdout.write(buildUpdateStatements(info, Date.now()).join('\n') + '\n')
    return
  }
  if (command !== 'apply') throw new Error('Dùng: node scripts/tactic-info.mjs apply|sql')
  const tactics = JSON.parse(readFileSync(url('tactics.json'), 'utf8'))
  const next = applyTacticInfo(tactics, info)
  writeFileSync(url('tactics.json'), (JSON.stringify(next, null, 2) + '\n').replaceAll('\n', '\r\n'))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv[2])
