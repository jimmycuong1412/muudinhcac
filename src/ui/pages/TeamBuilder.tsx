import { useMemo, useState } from 'react'
import { fillFromMeta } from '../../engine/metaFill'
import type { GameData, MetaTeam } from '../../engine/types'
import {
  checkTeams,
  emptyTeam,
  MAX_NOTE,
  MAX_TEAMS,
  TROOP_TYPES,
  type HelpMember,
  type HelpTeam,
} from '../../engine/helpTeams'
import type { Inventory } from '../api'
import { GeneralAvatar } from '../components/GeneralAvatar'
import { groupByFaction } from '../groupByFaction'
import { visibleGenerals } from '../hiddenGenerals'
import { filterByInventory } from '../store'
import { teamGroups } from '../teamTwins'

/* ===========================================================================
 * Màn ghép đội giúp: chỉ chọn được thứ người nhờ đang có, mỗi thứ một lần.
 * ======================================================================== */

interface Option {
  id: string
  name: string
  group: string
}

/** Ô chọn gom nhóm. Giữ cả lựa chọn đã lưu mà người nhờ không còn. */
function PickSelect({
  label,
  value,
  options,
  used,
  lostName,
  placeholder,
  disabled,
  onChange,
}: {
  label: string
  value: string | null
  options: Option[]
  used: Set<string>
  /** Tên của một id không còn trong kho. */
  lostName: (id: string) => string
  placeholder: string
  disabled?: boolean
  onChange: (id: string | null) => void
}) {
  const shown = options.filter((o) => o.id === value || !used.has(o.id))
  const groups = [...new Set(shown.map((o) => o.group))]
  const lost = value && !options.some((o) => o.id === value)
  return (
    <select aria-label={label} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{placeholder}</option>
      {lost && <option value={value}>{`${lostName(value)} (không còn trong kho)`}</option>}
      {groups.map((group) => (
        <optgroup key={group} label={group}>
          {shown
            .filter((o) => o.group === group)
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  )
}

const isEmpty = (t: HelpTeam) => !t.formationId && !t.troopType && !t.note && t.members.every((m) => !m.generalId)

const tierValue = (tier: string) => Number.parseFloat(tier.replace(/^T/, '')) || 0

export function TeamBuilder({
  data,
  inventory,
  initial,
  onSave,
}: {
  data: GameData
  /** Kho người nhờ, theo chiều THIẾU. */
  inventory: Inventory
  initial: HelpTeam[]
  onSave: (teams: HelpTeam[]) => Promise<unknown>
}) {
  const [teams, setTeams] = useState<HelpTeam[]>(initial)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const generals = useMemo(
    () =>
      groupByFaction(filterByInventory(visibleGenerals(data.generals), inventory.generals)).flatMap(([group, list]) =>
        list.map((g) => ({ id: g.id, name: g.nameVi, group })),
      ),
    [data, inventory],
  )
  const tactics = useMemo(
    () =>
      filterByInventory(data.tactics, inventory.tactics)
        .filter((t) => !t.isSelfOnly)
        .map((t) => ({ id: t.id, name: t.nameVi, group: t.type })),
    [data, inventory],
  )

  const usedGenerals = new Set(teams.flatMap((t) => t.members.map((m) => m.generalId ?? '')))
  const usedTactics = new Set(teams.flatMap((t) => t.members.flatMap((m) => m.tactics.map((x) => x ?? ''))))

  function change(next: HelpTeam[]) {
    setTeams(next)
    setStatus(null)
  }
  const patch = (index: number, p: Partial<HelpTeam>) => change(teams.map((t, i) => (i === index ? { ...t, ...p } : t)))
  const setMember = (index: number, slot: number, member: HelpMember) =>
    patch(index, { members: teams[index].members.map((m, i) => (i === slot ? member : m)) })

  // Thêm nhanh đội meta: điền vào đội trống đầu tiên, hết đội trống thì thêm đội mới.
  const emptyIndex = teams.findIndex(isEmpty)
  const full = emptyIndex < 0 && teams.length >= MAX_TEAMS
  const pool = { generals: new Set(generals.map((g) => g.id)), tactics: new Set(tactics.map((t) => t.id)) }
  const fill = (meta: MetaTeam) => fillFromMeta(meta, data, pool, { generals: usedGenerals, tactics: usedTactics })
  // Đội có nhiều cách ghép: lấy cách thiếu ít nhất.
  const metaOptions = teamGroups(data.metaTeams)
    .map((variants) => variants.map((meta) => ({ meta, ...fill(meta) })).reduce((best, o) => (o.missing < best.missing ? o : best)))
    .sort((a, b) => a.missing - b.missing || tierValue(a.meta.tier) - tierValue(b.meta.tier))
  const seasons = [...new Set(data.metaTeams.map((t) => t.season))].sort()

  function addMeta(id: string) {
    const option = metaOptions.find((o) => o.meta.id === id)
    if (!option || full) return
    const index = emptyIndex < 0 ? teams.length : emptyIndex
    change(emptyIndex < 0 ? [...teams, option.team] : teams.map((t, i) => (i === index ? option.team : t)))
    const missing = option.left.length ? `Còn thiếu: ${option.left.join('; ')}` : 'Đủ cả đội'
    setStatus({ ok: true, text: `Đã thêm Đội ${index + 1} theo “${option.meta.nameVi}”. ${missing}` })
  }

  async function save() {
    const checked = checkTeams(teams, {
      ...pool,
      formations: new Set(data.formations.map((f) => f.id)),
    })
    if ('error' in checked) return setStatus({ ok: false, text: checked.error })
    setSaving(true)
    setStatus(null)
    try {
      await onSave(checked.teams)
      setStatus({ ok: true, text: 'Đã lưu' })
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? e.message : 'Chưa lưu được' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="tb-build">
      {teams.map((team, index) => {
        const title = `Đội ${index + 1}`
        return (
          <section key={index} className="tb-build-team" aria-label={title}>
            <div className="tb-help-build-head">
              <h3>{title}</h3>
              {teams.length > 1 && (
                <button type="button" onClick={() => change(teams.filter((_, i) => i !== index))}>
                  Xoá đội này
                </button>
              )}
            </div>

            <div className="tb-build-row">
              <label>
                Trận pháp
                <select aria-label="Trận pháp" value={team.formationId ?? ''} onChange={(e) => patch(index, { formationId: e.target.value || null })}>
                  <option value="">— chưa chọn —</option>
                  {data.formations.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nameVi}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Binh chủng
                <select
                  aria-label="Binh chủng"
                  value={team.troopType ?? ''}
                  onChange={(e) => patch(index, { troopType: (e.target.value || null) as HelpTeam['troopType'] })}
                >
                  <option value="">— chưa chọn —</option>
                  {TROOP_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="tb-meta-members">
              {team.members.map((m, slot) => {
                const g = m.generalId ? data.byId.generals.get(m.generalId) : undefined
                return (
                  <div key={slot} className="tb-meta-member">
                    <div className="tb-meta-member-head" data-faction={g?.faction || undefined}>
                      {g ? <GeneralAvatar general={g} size={44} /> : <span className="tb-build-empty" aria-hidden="true">?</span>}
                      <PickSelect
                        label={`Tướng ${slot + 1}`}
                        value={m.generalId}
                        options={generals}
                        used={usedGenerals}
                        lostName={(id) => data.byId.generals.get(id)?.nameVi ?? id}
                        placeholder="— chọn tướng —"
                        onChange={(generalId) =>
                          // Bỏ tướng thì bỏ luôn chiến pháp của ô đó.
                          setMember(index, slot, { generalId, tactics: generalId ? m.tactics : [null, null] })
                        }
                      />
                    </div>
                    {m.tactics.map((tacticId, k) => (
                      <label key={k} className="tb-build-tactic">
                        <span className="tb-meta-tactic-label">{`CP${k + 1}`}</span>
                        <PickSelect
                          label={`Chiến pháp ${k + 1} của tướng ${slot + 1}`}
                          value={tacticId}
                          options={tactics}
                          used={usedTactics}
                          lostName={(id) => data.byId.tactics.get(id)?.nameVi ?? id}
                          placeholder="— chọn chiến pháp —"
                          disabled={!m.generalId}
                          onChange={(id) =>
                            setMember(index, slot, {
                              generalId: m.generalId,
                              tactics: k === 0 ? [id, m.tactics[1]] : [m.tactics[0], id],
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                )
              })}
            </div>

            <label className="tb-build-note">
              {`Ghi chú cho ${title}`}
              <textarea
                rows={Math.min(8, Math.max(3, team.note.split('\n').length))}
                maxLength={MAX_NOTE}
                placeholder="Cộng điểm, thứ tự ưu tiên, tướng thay thế…"
                value={team.note}
                onChange={(e) => patch(index, { note: e.target.value })}
              />
            </label>
          </section>
        )
      })}

      {/* Dính ở đáy màn hình: trang dài tới 5 đội vẫn thêm và lưu được ngay. */}
      <div className="tb-build-bar">
        {status &&
          (status.ok ? (
            <p className="tb-have" role="status">{status.text}</p>
          ) : (
            <p className="tb-error" role="alert">{status.text}</p>
          ))}
        <div className="tb-build-actions">
          <select aria-label="Thêm nhanh đội meta" value="" disabled={full} onChange={(e) => addMeta(e.target.value)}>
            <option value="">+ Thêm nhanh đội meta…</option>
            {seasons.map((season) => (
              <optgroup key={season} label={`SS${season}`}>
                {metaOptions
                  .filter((o) => o.meta.season === season)
                  .map(({ meta, missing, team }) => (
                    <option key={meta.id} value={meta.id} disabled={team.members.every((m) => !m.generalId)}>
                      {`${meta.nameVi} · ${meta.tier} · ${missing ? `thiếu ${missing}` : 'đủ'}`}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <button type="button" disabled={teams.length >= MAX_TEAMS} onClick={() => change([...teams, emptyTeam()])}>
            + Thêm đội
          </button>
          <button type="button" className="tb-build-save" disabled={saving} onClick={save}>
            Lưu bộ đội
          </button>
        </div>
      </div>
    </div>
  )
}
