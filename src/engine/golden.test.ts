import { describe, it, expect } from 'vitest'
import { scoreTeam } from './score'
import { checkTeam } from './rules'
import { buildTeam, miniConfig, miniData, T0_LINEUPS, T1_TEAMS } from './fixtures/mini-data'

const opts = { ignoreTactics: true }
const factionOf = (id: string) => miniData.byId.generals.get(id)!.faction

describe('test vàng chấm điểm', () => {
  it('có ít nhất 2 đội T0 trong fixture', () => {
    expect(T0_LINEUPS.length).toBeGreaterThanOrEqual(2)
  })

  for (const lineup of T0_LINEUPS) {
    const ids = lineup.generalIds as [string, string, string]

    it(`đội T0 "${lineup.name}" ≥ 80 điểm (ignoreTactics)`, () => {
      const r = scoreTeam(buildTeam(ids, 'Khiên'), miniData, miniConfig, opts)
      expect(r.total).toBeGreaterThanOrEqual(80)
    })

    it(`đội T0 "${lineup.name}" cao hơn mọi đội T1 cùng phe`, () => {
      const t0 = scoreTeam(buildTeam(ids, 'Khiên'), miniData, miniConfig, opts).total
      const rivals = T1_TEAMS.filter((t) => t.faction === factionOf(ids[0]))
      expect(rivals.length).toBeGreaterThan(0)
      for (const rival of rivals) {
        const s = scoreTeam(buildTeam(rival.generalIds, 'Khiên'), miniData, miniConfig, opts).total
        expect(t0, `${lineup.name} vs ${rival.name}`).toBeGreaterThan(s)
      }
    })
  }

  it('đội sai binh chủng: R3 là cảnh báo (warn, không phải error) và bị trừ điểm', () => {
    const ids = T0_LINEUPS[0].generalIds as [string, string, string]
    const bad = buildTeam(ids, 'Cung') // tướng Thục mẫu không dùng được Cung
    const findings = checkTeam(bad, miniData, miniConfig)
    expect(findings.some((f) => f.rule === 'R3' && f.level === 'warn')).toBe(true)
    expect(findings.some((f) => f.level === 'error')).toBe(false)
    const good = scoreTeam(buildTeam(ids, 'Khiên'), miniData, miniConfig, opts).total
    expect(scoreTeam(bad, miniData, miniConfig, opts).total).toBeLessThan(good)
  })

  it("chiến pháp không hợp binh chủng đội cho finding mức 'error' (R2)", () => {
    const ids = T0_LINEUPS[0].generalIds as [string, string, string]
    const data = {
      ...miniData,
      byId: { ...miniData.byId, tactics: new Map(miniData.byId.tactics) },
    }
    const t = { ...miniData.byId.tactics.get('self-luu-bi')!, id: 'only-kien', troopTypes: ['Khiên' as const], isSelfOnly: false }
    data.byId.tactics.set(t.id, t)
    const team = buildTeam(ids, 'Kỵ')
    team.slots[0].tacticIds = ['only-kien', undefined]
    const f = checkTeam(team, data, miniConfig)
    expect(f.some((x) => x.rule === 'R2' && x.level === 'error')).toBe(true)
    expect(f.filter((x) => x.level === 'error').every((x) => x.rule === 'R2')).toBe(true)
  })

  it('tướng trùng lặp (R1) là error', () => {
    const team = buildTeam(['luu-bi', 'luu-bi', 'quan-vu'], 'Khiên')
    expect(checkTeam(team, miniData, miniConfig).some((f) => f.rule === 'R1' && f.level === 'error')).toBe(true)
  })
})
