import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { loadGameData } from '../../engine/data'
import type { GameData } from '../../engine/data'
import type { Team } from '../../engine/team'
import { encodeTeam, decodeTeam } from '../../engine/share'
import { scoreTeam } from '../../engine/score'
import { Builder, teamFromHash } from './Builder'
import App from '../../App'

afterEach(cleanup)

/* ---- Dữ liệu test tự dựng (kiểm soát binh chủng chính xác) --------------- */

function general(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    nameVi: id,
    nameCn: id,
    season: 1,
    faction: 'Thục',
    troopTypes: ['Kỵ'],
    quality: 'Cam',
    stats: {
      voLuc: { base: 100, growth: 2 },
      triLuc: { base: 90, growth: 1 },
      thongSoai: { base: 90, growth: 1 },
      tocDo: { base: 80, growth: 1 },
    },
    selfTacticId: `self-${id}`,
    bondIds: [],
    tier: 'T0',
    role: 'DPS',
    roleSource: 'meta',
    image: null,
    needsReview: false,
    ...over,
  }
}

function tactic(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    nameVi: id,
    nameCn: id,
    season: 1,
    type: 'Chủ Động',
    traits: ['Binh Đao'],
    damageStat: 'Võ Lực',
    triggerRate: 0.35,
    troopTypes: ['Kỵ'],
    quality: 'Cam',
    effectMin: 'x',
    effectMax: 'x',
    isSelfOnly: false,
    needsReview: false,
    ...over,
  }
}

function makeData(): GameData {
  const generals = [
    general('a'),
    general('b'),
    general('c'),
    general('tank', { role: 'Tank' }),
  ]
  const tactics = [
    // chiến pháp tự mang cho mỗi tướng
    tactic('self-a', { isSelfOnly: true, type: 'Chỉ Huy', triggerRate: 1 }),
    tactic('self-b', { isSelfOnly: true, type: 'Chỉ Huy', triggerRate: 1 }),
    tactic('self-c', { isSelfOnly: true, type: 'Chỉ Huy', triggerRate: 1 }),
    tactic('self-tank', { isSelfOnly: true, type: 'Chỉ Huy', triggerRate: 1 }),
    // lắp thêm: hợp binh chủng Kỵ
    tactic('ky-ok', { nameVi: 'Thiết Kỵ', troopTypes: ['Kỵ'] }),
    // lắp thêm: SAI binh chủng (chỉ Cung) → R2
    tactic('cung-wrong', { nameVi: 'Cung Sai', troopTypes: ['Cung'] }),
  ]
  const formations = [
    {
      id: 'hinh-nhat',
      nameVi: 'Hình Nhất Trận',
      frontSlots: 3,
      backSlots: 0,
      frontTargetRate: [0.33, 0.34, 0.33],
      backTargetRate: [],
      frontBuff: '',
      backBuff: '',
      unlock: 'mặc định',
      image: null,
    },
  ]
  return loadGameData({
    generals,
    tactics,
    bonds: [],
    formations,
    lineups: [],
    config: {
      tierPoints: { T0: 10, 'T0.3': 8.5, 'T0.5': 7, T1: 5, unranked: 4 },
      weights: {
        power: 40,
        role: 25,
        synergy: 20,
        stability: 10,
        lineupMatch: 5,
        penaltyError: 10,
        penaltyWarn: 3,
      },
      gradeThresholds: { chuanSgk: 85, on: 70, tam: 50 },
      statGapThreshold: 20,
      rules: {
        R1: 'error', R2: 'error', R3: 'warn', R4: 'error', R5: 'warn', R6: 'warn',
        R7: 'hint', R8: 'hint', R9: 'warn', R10: 'hint', R11: 'warn', R12: 'hint',
      },
    },
  })
}

const data = makeData()

/** Đội Kỵ đầy đủ 3 tướng, mỗi tướng đã lắp 1 chiến pháp hợp lệ. */
function baseTeam(): Team {
  return {
    formationId: 'hinh-nhat',
    troopType: 'Kỵ',
    slots: [
      { generalId: 'a', row: 'front', tacticIds: ['ky-ok', undefined] },
      { generalId: 'b', row: 'front', tacticIds: [undefined, undefined] },
      { generalId: 'c', row: 'front', tacticIds: [undefined, undefined] },
    ],
  }
}

describe('Builder page', () => {
  it('(1) lắp chiến pháp sai binh chủng → cảnh báo R2 và điểm giảm', () => {
    const good = baseTeam()
    const bad: Team = {
      ...good,
      slots: [
        { generalId: 'a', row: 'front', tacticIds: ['ky-ok', 'cung-wrong'] },
        good.slots[1],
        good.slots[2],
      ],
    }
    const goodScore = scoreTeam(good, data, data.config).total
    const badScore = scoreTeam(bad, data, data.config).total
    expect(badScore).toBeLessThan(goodScore)

    render(<Builder data={data} initialTeam={bad} />)
    // Cảnh báo R2 hiện trong danh sách cảnh báo.
    const warnings = screen.getByTestId('warnings')
    expect(within(warnings).getByText(/R2/)).toBeInTheDocument()
    expect(within(warnings).getByText(/không dùng được binh chủng/)).toBeInTheDocument()
    // Điểm hiển thị bằng điểm engine cho đội sai (thấp hơn đội đúng).
    const scoreEl = screen.getByTestId('score-total')
    expect(Number(scoreEl.textContent)).toBe(badScore)
    expect(badScore).toBeLessThan(goodScore)
  })

  it('(2) mở link hỏng → báo "link không hợp lệ", không trắng trang', () => {
    render(<Builder data={data} initialHash="#t1.rac-ruoi-khong-hop-le" />)
    expect(screen.getByText(/link không hợp lệ/)).toBeInTheDocument()
    // Trang vẫn render được (không trắng) — vẫn có nút chọn trận hình.
    expect(screen.getByText('Ghép đội')).toBeInTheDocument()
  })

  it('(3) nút chép link tạo đúng chuỗi encode', async () => {
    const team = baseTeam()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })

    render(<Builder data={data} initialTeam={team} />)
    fireEvent.click(screen.getByRole('button', { name: /chép link/i }))

    expect(writeText).toHaveBeenCalledTimes(1)
    const copied: string = writeText.mock.calls[0][0]
    // Link dạng "#" + encodeTeam(team).
    expect(copied).toBe('#' + encodeTeam(team))
    // Giải mã lại ra đúng đội.
    expect(decodeTeam(copied.slice(1), data)).toEqual(team)
  })

  it('(4) state Ghép đội sống qua việc đổi tab (App giữ team)', () => {
    // Đảm bảo không có hash đội (jsdom mặc định là rỗng).
    window.location.hash = ''
    render(<App />)

    // Vào tab Ghép đội.
    fireEvent.click(screen.getByRole('button', { name: 'Ghép đội' }))
    // Đổi binh chủng đội sang "Cung" (mặc định là Kỵ).
    const cung = screen.getByRole('button', { name: 'Cung', pressed: false })
    fireEvent.click(cung)
    expect(screen.getByRole('button', { name: 'Cung' })).toHaveAttribute('aria-pressed', 'true')

    // Sang tab Tướng rồi quay lại Ghép đội.
    fireEvent.click(screen.getByRole('button', { name: 'Tướng' }))
    expect(screen.queryByText('Ghép đội', { selector: 'h2' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ghép đội' }))

    // Binh chủng vẫn là "Cung" → đội không bị mất.
    expect(screen.getByRole('button', { name: 'Cung' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('teamFromHash: hash rỗng → null; hash hỏng → ném để UI bắt', () => {
    expect(teamFromHash('', data)).toBeNull()
    expect(teamFromHash('#', data)).toBeNull()
    expect(() => teamFromHash('#t1.hong', data)).toThrow(/link không hợp lệ/)
    const t = baseTeam()
    expect(teamFromHash('#' + encodeTeam(t), data)).toEqual(t)
  })
})
