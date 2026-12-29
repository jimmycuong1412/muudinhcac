import { useState } from 'react'
import { useRememberedChoice } from '../remembered'
import { useKept } from '../route'
import guide from '../../../data/khai-hoang.json'
import { assetUrl } from '../assets'

/* ===========================================================================
 * Trang "Khai hoang": hướng dẫn trích từ file cẩm nang của liên minh
 * (scripts/extract_khai_hoang.py). Nội dung tĩnh; chỉ dấu "đã làm" là lưu
 * trên trình duyệt của người xem.
 * ======================================================================== */

const DONE_KEY = 'tb_khaihoang_done'

function loadDone(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]')
    return new Set(Array.isArray(saved) ? saved.filter((x) => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

const SECTIONS = [
  'Tổng quan',
  ...guide.days.map((d) => d.label),
  'Đội hình',
  'Mốc cấp',
  'Theo mùa',
  'Trang bị',
  'Chú giải',
]

/** "S5–S16 • 2.6 · Mở đất" → "S5–S16". */
const seasonOf = (title: string) => title.split(/\s/, 1)[0]
const SEASONS = [...new Set(guide.seasons.map((b) => seasonOf(b.title)))]

function Blocks({ items }: { items: { title: string; body: string }[] }) {
  return (
    <div className="tb-meta-list">
      {items.map((b) => (
        <article className="tb-card tb-guide-card" key={b.title}>
          <h4>{b.title}</h4>
          <p>{b.body}</p>
        </article>
      ))}
    </div>
  )
}

function Table({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  return (
    <>
      <h3>{title}</h3>
      <div className="tb-table-wrap">
        <table className="tb-table" aria-label={title}>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Overview() {
  const { milestones, switchTeam, prepare } = guide.overview
  return (
    <>
      <Table
        title="Mốc tiến độ tham khảo"
        headers={['Thời điểm', 'Đội 1 / đất', 'Đội 2 / phồn vinh']}
        rows={milestones.map((m) => [m.when, ...m.items])}
      />
      <Table title="Khi nào nên đổi đội?" headers={['Thời điểm', 'Đội dùng']} rows={switchTeam.map((s) => [s.when, s.team])} />
      <h3>Chuẩn bị trước khi vào mùa</h3>
      <ul className="tb-guide-list">
        {prepare.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </>
  )
}

function Checklist({
  day,
  done,
  toggle,
}: {
  day: (typeof guide.days)[number]
  done: Set<string>
  toggle: (key: string) => void
}) {
  const count = day.steps.filter((s) => done.has(`${day.id}:${s.no}`)).length
  return (
    <>
      <h3>{day.title}</h3>
      <p className="tb-card-meta">{day.intro}</p>
      <p>
        Đã xong {count}/{day.steps.length} bước
      </p>
      <ol className="tb-steps">
        {day.steps.map((s) => {
          const key = `${day.id}:${s.no}`
          return (
            <li key={key} className={done.has(key) ? 'tb-step tb-step-done' : 'tb-step'}>
              <label>
                <input type="checkbox" checked={done.has(key)} onChange={() => toggle(key)} />
                <span className="tb-step-body">
                  <span className="tb-card-meta">
                    {s.no}. {s.phase} · {s.when}
                    {s.priority && <span className="tb-badge">Ưu tiên: {s.priority}</span>}
                  </span>
                  <strong>{s.task}</strong>
                  <span className="tb-card-meta">{s.note}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ol>
    </>
  )
}

function Teams() {
  return (
    <div className="tb-meta-list">
      {guide.teams.map((t) => (
        <article className="tb-card tb-meta-card" key={t.title}>
          <header className="tb-meta-head">
            <h3 className="tb-meta-title">{t.title}</h3>
            <span className="tb-card-meta">{t.when}</span>
          </header>
          <div className="tb-meta-members">
            {t.members.map((m) => (
              <div className="tb-meta-member" key={m.name}>
                <div className="tb-meta-member-head">
                  {m.image && <img className="tb-guide-portrait" src={assetUrl(m.image)} alt={m.name} width={44} height={52} loading="lazy" />}
                  <strong>{m.name}</strong>
                </div>
                <ul className="tb-meta-tactics">
                  <li>
                    <span className="tb-meta-tactic-label">CP1</span>
                    <span>{m.tactic1}</span>
                  </li>
                  <li>
                    <span className="tb-meta-tactic-label">CP2</span>
                    <span>{m.tactic2}</span>
                  </li>
                </ul>
                <div className="tb-meta-statplan">Cộng điểm: {m.stats}</div>
                <div className="tb-meta-statplan">Thay thế: {m.alternative}</div>
              </div>
            ))}
          </div>
          <div className="tb-meta-note">
            <strong>Ghi chú</strong>
            <p style={{ margin: 0 }}>{t.note}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

export function KhaiHoang() {
  const [section, setSection] = useKept('khaihoang.section', SECTIONS[0])
  const [season, setSeason] = useRememberedChoice('tb_season_khaihoang', SEASONS, SEASONS[0])
  const [done, setDone] = useState(loadDone)

  const toggle = (key: string) => {
    const next = new Set(done)
    if (!next.delete(key)) next.add(key)
    setDone(next)
    try {
      localStorage.setItem(DONE_KEY, JSON.stringify([...next]))
    } catch {
      // Trình duyệt chặn lưu trữ: vẫn đánh dấu được trong phiên này.
    }
  }

  const day = guide.days.find((d) => d.label === section)

  return (
    <section className="tb-page tb-guide">
      <h2>Khai hoang</h2>
      <p className="tb-card-meta">
        {guide.version}
        <br />
        Nguồn: {guide.source}
      </p>

      <div className="tb-tabs" role="tablist" aria-label="Mục hướng dẫn">
        {SECTIONS.map((s) => (
          <button key={s} type="button" aria-current={section === s ? 'page' : undefined} onClick={() => setSection(s)}>
            {s}
          </button>
        ))}
      </div>

      {section === 'Tổng quan' && <Overview />}
      {day && <Checklist day={day} done={done} toggle={toggle} />}
      {section === 'Đội hình' && <Teams />}
      {section === 'Mốc cấp' && (
        <>
          <p className="tb-card-meta">{guide.levelNote}</p>
          {guide.levels.map((t) => (
            <Table key={t.title} {...t} />
          ))}
        </>
      )}
      {section === 'Theo mùa' && (
        <>
          <h3>Mốc tham khảo theo độ đỏ</h3>
          <div className="tb-tabs" role="group" aria-label="Mùa">
            {SEASONS.map((s) => (
              <button key={s} type="button" aria-current={season === s ? 'page' : undefined} onClick={() => setSeason(s)}>
                {s}
              </button>
            ))}
          </div>
          <Blocks items={guide.seasons.filter((b) => seasonOf(b.title) === season)} />
        </>
      )}
      {section === 'Trang bị' && (
        <>
          <p className="tb-card-meta">Tên hiệu ứng theo bản tham khảo, có thể khác máy chủ VN.</p>
          {guide.equipment.map((t) => (
            <Table key={t.title} {...t} />
          ))}
        </>
      )}
      {section === 'Chú giải' && (
        <>
          <Table
            title="Thuật ngữ"
            headers={['Tiếng Trung', 'Bản dịch', 'Nhóm', 'Ý nghĩa áp dụng']}
            rows={guide.glossary.map((g) => [g.cn, g.vi, g.group, g.meaning])}
          />
        </>
      )}
    </section>
  )
}
