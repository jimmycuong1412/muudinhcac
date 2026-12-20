import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { loadGameData } from '../../engine/data'
import type { GameData } from '../../engine/data'
import type { Team } from '../../engine/team'
import { suggestTeamSets } from '../../engine/suggest'
import type { SuggestFn } from './TeamSet'
import { TeamSet } from './TeamSet'

afterEach(cleanup)

/* ===========================================================================
 * Test trang Bộ đội hình (Task 18). KHÔNG spawn worker thật trong jsdom:
 * tiêm một `suggest` giả (đồng bộ) qua prop để test điều khiển kết quả trực
 * tiếp. Worker thật chỉ là lớp vận chuyển; logic do engine `suggestTeamSets`
 * lo, nên fake chạy chính engine đó cho sát thực tế mà vẫn đồng bộ.
 * ======================================================================== */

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

function selfTactic(id: string) {
  return {
    id: `self-${id}`,
    nameVi: `self-${id}`,
    nameCn: `self-${id}`,
    season: 1,
    type: 'Chỉ Huy',
    traits: ['Binh Đao'],
    damageStat: 'Võ Lực',
    triggerRate: 1,
    troopTypes: ['Kỵ'],
    quality: 'Cam',
    effectMin: 'x',
    effectMax: 'x',
    isSelfOnly: true,
    needsReview: false,
  }
}

/** 7 tướng → đủ cho 2 đội (6 tướng) + 1 dư. */
function makeData(): GameData {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  const generals = ids.map((id) => general(id))
  const tactics = ids.map((id) => selfTactic(id))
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
      suggestTimeBudgetMs: 3000,
      suggestKeepTop: 2000,
      rules: {
        R1: 'error', R2: 'error', R3: 'warn', R4: 'error', R5: 'warn', R6: 'warn',
        R7: 'hint', R8: 'hint', R9: 'warn', R10: 'hint', R11: 'warn', R12: 'hint',
      },
    },
  })
}

const data = makeData()

/** Fake suggest đồng bộ chạy chính engine (thay cho worker). */
const fakeSuggest: SuggestFn = async (req) =>
  suggestTeamSets(req.inventory, req.k, data, req.config, {
    locked: req.locked,
    timeBudgetMs: req.timeBudgetMs,
  })

/** Lấy danh sách generalId của tất cả các đội đang hiện trên màn hình. */
function renderedTeamGeneralIds(): string[][] {
  return screen
    .getAllByTestId(/^suggested-team-\d+$/)
    .map((el) =>
      within(el)
        .getAllByTestId('team-general')
        .map((g) => g.getAttribute('data-general-id') ?? ''),
    )
}

describe('TeamSet page (Bộ đội hình)', () => {
  it('(1) chọn k=2, bấm gợi ý → 2 đội không trùng tướng + tướng dư', async () => {
    render(
      <TeamSet data={data} seasonMode={1} inventory={[]} inventoryTactics={[]} suggest={fakeSuggest} />,
    )

    // Chọn k = 2.
    fireEvent.change(screen.getByLabelText(/số đội/i), { target: { value: '2' } })
    // Bấm gợi ý.
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))

    // Chờ 2 đội hiện ra.
    await screen.findByTestId('suggested-team-0')
    const teams = renderedTeamGeneralIds()
    expect(teams).toHaveLength(2)

    // Mỗi đội đúng 3 tướng.
    expect(teams[0]).toHaveLength(3)
    expect(teams[1]).toHaveLength(3)

    // KHÔNG trùng tướng giữa các đội.
    const all = teams.flat()
    expect(new Set(all).size).toBe(all.length)

    // 7 tướng, dùng 6 → 1 tướng dư hiện trong danh sách leftover.
    const leftover = screen.getByTestId('leftover')
    expect(within(leftover).getAllByTestId('leftover-general')).toHaveLength(1)
  })

  it('(2) khoá 1 đội rồi gợi ý lại → đội khoá giữ nguyên tướng (và truyền qua opts.locked)', async () => {
    // Spy ghi lại tham số `locked` của mỗi lần gọi để chứng minh luồng khoá→gợi ý lại.
    const calls: Array<{ k: number; locked?: Team[] }> = []
    const spySuggest: SuggestFn = async (req) => {
      calls.push({ k: req.k, locked: req.locked })
      return suggestTeamSets(req.inventory, req.k, data, req.config, {
        locked: req.locked,
        timeBudgetMs: req.timeBudgetMs,
      })
    }

    render(
      <TeamSet data={data} seasonMode={1} inventory={[]} inventoryTactics={[]} suggest={spySuggest} />,
    )

    fireEvent.change(screen.getByLabelText(/số đội/i), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    await screen.findByTestId('suggested-team-0')

    const before = renderedTeamGeneralIds()
    const lockedGenerals = before[0]
    // Lần gọi đầu KHÔNG có đội khoá.
    expect(calls[0].locked ?? []).toHaveLength(0)

    // Khoá đội 0.
    const team0 = screen.getByTestId('suggested-team-0')
    fireEvent.click(within(team0).getByRole('button', { name: /khoá/i }))

    // Gợi ý lại.
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    await screen.findByTestId('suggested-team-0')

    // Lần gọi thứ hai PHẢI truyền đúng đội đã khoá qua opts.locked.
    expect(calls).toHaveLength(2)
    expect(calls[1].locked).toBeDefined()
    expect(calls[1].locked!.map((t) => t.slots.map((s) => s.generalId))).toContainEqual(
      lockedGenerals,
    )

    const after = renderedTeamGeneralIds()
    // Đội khoá (vị trí 0) giữ NGUYÊN tướng trong kết quả mới.
    expect(after[0]).toEqual(lockedGenerals)
  })

  it('(3) kho thiếu cho k → báo số đội tối đa, không crash', async () => {
    // Chỉ 4 tướng khả dụng (coi 3 tướng là MISSING) → tối đa 1 đội khi k=2.
    render(
      <TeamSet
        data={data}
        seasonMode={1}
        inventory={['e', 'f', 'g']}
        inventoryTactics={[]}
        suggest={fakeSuggest}
      />,
    )

    fireEvent.change(screen.getByLabelText(/số đội/i), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    await screen.findByTestId('max-teams')

    // Hiện số đội tối đa = 1 (4 tướng chỉ ghép được 1 đội).
    const maxTeams = screen.getByTestId('max-teams')
    expect(maxTeams.textContent).toMatch(/1/)
    // Không trắng trang — tiêu đề vẫn còn.
    expect(screen.getByRole('heading', { name: /bộ đội hình/i })).toBeInTheDocument()
  })

  it('(M1) polarity: tướng trong missing list KHÔNG xuất hiện ở đội gợi ý lẫn leftover', async () => {
    // 'a' nằm trong danh sách MISSING → phải bị loại khỏi tướng KHẢ DỤNG.
    // Spy ghi lại `inventory` (chiều KHẢ DỤNG) mà page gửi xuống suggest.
    let sentInventory: string[] = []
    const spySuggest: SuggestFn = async (req) => {
      sentInventory = req.inventory
      return suggestTeamSets(req.inventory, req.k, data, req.config, {
        locked: req.locked,
        timeBudgetMs: req.timeBudgetMs,
      })
    }

    render(
      <TeamSet data={data} seasonMode={1} inventory={['a']} inventoryTactics={[]} suggest={spySuggest} />,
    )

    fireEvent.change(screen.getByLabelText(/số đội/i), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    await screen.findByTestId('suggested-team-0')

    // 1) Chiều đã đổi: 'a' (MISSING) KHÔNG nằm trong inventory gửi xuống engine;
    //    các tướng còn lại thì CÓ. Lật filterByInventory → assert này đỏ.
    expect(sentInventory).not.toContain('a')
    expect(sentInventory).toEqual(expect.arrayContaining(['b', 'c', 'd', 'e', 'f', 'g']))

    // 2) 'a' không xuất hiện trong bất kỳ đội gợi ý nào…
    const inTeams = renderedTeamGeneralIds().flat()
    expect(inTeams).not.toContain('a')
    // …cũng không trong danh sách tướng dư (leftover chỉ gồm tướng khả dụng).
    const leftoverIds = screen
      .getByTestId('leftover')
      .querySelectorAll('[data-testid="leftover-general"]')
    const leftoverGeneralIds = Array.from(leftoverIds).map((el) => el.getAttribute('data-general-id'))
    expect(leftoverGeneralIds).not.toContain('a')
  })

  it('(M3) đổi k sau khi khoá → xoá khoá (không truyền locked ngoài pool)', async () => {
    const calls: Array<{ k: number; locked?: Team[] }> = []
    const spySuggest: SuggestFn = async (req) => {
      calls.push({ k: req.k, locked: req.locked })
      return suggestTeamSets(req.inventory, req.k, data, req.config, {
        locked: req.locked,
        timeBudgetMs: req.timeBudgetMs,
      })
    }

    render(
      <TeamSet data={data} seasonMode={1} inventory={[]} inventoryTactics={[]} suggest={spySuggest} />,
    )

    fireEvent.change(screen.getByLabelText(/số đội/i), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    await screen.findByTestId('suggested-team-0')

    // Khoá đội 0.
    const team0 = screen.getByTestId('suggested-team-0')
    fireEvent.click(within(team0).getByRole('button', { name: /khoá/i }))
    expect(within(team0).getByRole('button', { name: /mở khoá/i })).toBeInTheDocument()

    // Đổi k (1) → khoá PHẢI bị xoá.
    fireEvent.change(screen.getByLabelText(/số đội/i), { target: { value: '1' } })
    // Gợi ý lại: lần gọi mới KHÔNG được truyền đội khoá cũ.
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    await screen.findByTestId('suggested-team-0')

    const last = calls[calls.length - 1]
    expect(last.k).toBe(1)
    expect(last.locked ?? []).toHaveLength(0)
  })

  it('(M2) approximate:true → hiện nhãn "gần đúng"', async () => {
    const approxSuggest: SuggestFn = async () => ({
      best: { teams: [] },
      alternatives: [],
      leftover: [],
      maxTeams: 0,
      approximate: true,
    })

    render(
      <TeamSet data={data} seasonMode={1} inventory={[]} inventoryTactics={[]} suggest={approxSuggest} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    const label = await screen.findByTestId('approximate-label')
    expect(label.textContent).toMatch(/gần đúng/i)
  })

  it('(M2) mở đội sang Ghép đội → gọi onOpenInBuilder với đúng đội', async () => {
    const opened: Team[] = []
    render(
      <TeamSet
        data={data}
        seasonMode={1}
        inventory={[]}
        inventoryTactics={[]}
        suggest={fakeSuggest}
        onOpenInBuilder={(t) => opened.push(t)}
      />,
    )

    fireEvent.change(screen.getByLabelText(/số đội/i), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /gợi ý/i }))
    await screen.findByTestId('suggested-team-0')

    const team0 = screen.getByTestId('suggested-team-0')
    const team0Ids = within(team0)
      .getAllByTestId('team-general')
      .map((g) => g.getAttribute('data-general-id'))

    fireEvent.click(within(team0).getByRole('button', { name: /mở trong ghép đội/i }))

    expect(opened).toHaveLength(1)
    expect(opened[0].slots.map((s) => s.generalId)).toEqual(team0Ids)
  })
})
