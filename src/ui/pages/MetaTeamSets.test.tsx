import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import type { MetaTeam, MetaTeamSet } from '../../engine/types'
import { MetaTeamSets as Page, type MetaTeamSetsProps } from './MetaTeamSets'
import { gameData } from '../data'

afterEach(cleanup)

/** Trang mở sẵn ở mục "Xếp từ kho của tôi"; các test ở đây xem mục "Bộ có sẵn". */
function MetaTeamSets(props: MetaTeamSetsProps) {
  return <Page {...props} view="ready" />
}

function mkSet(ids: (string | null)[]): MetaTeamSet {
  return {
    id: 's',
    season: 1,
    nameVi: 'Bộ',
    teams: [0, 1, 2, 3, 4].map((t) => ({
      nameVi: `Đội ${t + 1}`,
      formationVi: 'Hình Quạt',
      members: [0, 1, 2].map((i) => ({
        generalId: t === 0 ? ids[i] ?? null : `x${t}${i}`,
        generalNameVi: t === 0 ? `Tướng ${i}` : `X${t}${i}`,
        tactic1Vi: 'a',
        tactic2Vi: 'b',
      })),
    })),
  }
}

describe('MetaTeamSets page', () => {
  it('S1 có 3 bộ, mỗi bộ 5 đội; S2 có 6 bộ', () => {
    render(<MetaTeamSets data={gameData} />)
    const sets = screen.getAllByTestId('meta-set')
    expect(sets).toHaveLength(3)
    expect(screen.getAllByTestId('meta-set-team')).toHaveLength(15)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    expect(screen.getAllByTestId('meta-set')).toHaveLength(6)
  })
})

function metaTeam(tier: string, ids: string[], formation = 'Hình Chóp', season: 1 | 2 | 3 = 1): MetaTeam {
  const tactic = { primaryVi: 'x', alternatesVi: [], primaryId: null, alternateIds: [] }
  return {
    id: `${tier}-${formation}-${season}`,
    season,
    seasonSheet: 'S',
    index: 1,
    nameVi: 'm',
    tier,
    formation: { primaryVi: formation, alternatesVi: [], primaryId: null },
    needsReview: false,
    members: ids.map((id) => ({ generalId: id, generalNameVi: id, tactic1: tactic, tactic2: tactic, statPlan: '' })),
  }
}

describe('tier của từng đội trong bộ', () => {
  const tiers = () =>
    screen.getAllByTestId('meta-set-team').map((t) => within(t).getByTestId('tier-badge').textContent)

  const show = (metaTeams: MetaTeam[]) =>
    render(<MetaTeamSets data={{ ...gameData, metaTeams, metaTeamSets: [mkSet(['a', 'b', 'c'])] }} />)

  it('lấy từ đội meta cùng mùa có đúng 3 tướng đó (không kể thứ tự); không khớp thì ghi rõ', () => {
    show([metaTeam('T0.5', ['c', 'a', 'b']), metaTeam('T0', ['x10', 'x11', 'x12'], 'Hình Chóp', 2)])
    // Đội 2 chỉ khớp đội meta mùa khác nên không lấy.
    expect(tiers()).toEqual(['T0.5', 'chưa rõ tier', 'chưa rõ tier', 'chưa rõ tier', 'chưa rõ tier'])
  })

  it('nhiều đội cùng 3 tướng: ưu tiên cùng trận pháp, sau đó hạng cao nhất', () => {
    show([
      metaTeam('T0', ['a', 'b', 'c']),
      metaTeam('T1', ['a', 'b', 'c'], 'Hình Quạt'),
      metaTeam('T1.5', ['x10', 'x11', 'x12']),
      metaTeam('T0.5', ['x10', 'x11', 'x12'], 'Cánh Nhạn'),
    ])
    expect(tiers().slice(0, 2)).toEqual(['T1', 'T0.5'])
  })
})

describe('bấm tên tướng ở bộ 5 đội', () => {
  it('mở trang thông tin tướng', () => {
    const [a] = gameData.generals
    const set = mkSet([a.id, null, null])
    set.teams[0].members[0].generalNameVi = a.nameVi
    render(<MetaTeamSets data={{ ...gameData, metaTeamSets: [set] }} />)
    expect(screen.getByRole('link', { name: a.nameVi })).toHaveAttribute('href', `#/tuong/${a.id}`)
    expect(screen.queryByRole('link', { name: 'Tướng 1' })).not.toBeInTheDocument()
  })
})

describe('tô màu theo kho ở bộ 5 đội', () => {
  const [first, second] = gameData.tactics

  function show(inventory: string[], inventoryTactics: string[]) {
    const set = mkSet(['a', 'b', 'c'])
    set.teams[0].members[0] = { ...set.teams[0].members[0], tactic1Vi: `${first.nameVi} / ${second.nameVi}`, tactic2Vi: 'Chưa rõ' }
    set.teams[0].members[1] = { ...set.teams[0].members[1], tactic1Vi: first.nameVi }
    render(
      <MetaTeamSets
        data={{ ...gameData, metaTeamSets: [set] }}
        inventory={inventory}
        inventoryTactics={inventoryTactics}
      />,
    )
  }

  it('tướng và chiến pháp có màu xanh/đỏ, không còn dòng chữ thiếu', () => {
    show(['b'], [first.id])
    expect(screen.getByText('Tướng 0')).toHaveClass('tb-have')
    expect(screen.getByText('Tướng 1')).toHaveClass('tb-lack')
    for (const el of screen.getAllByText(first.nameVi)) expect(el).toHaveClass('tb-lack')
    expect(screen.getByText(second.nameVi)).toHaveClass('tb-have')
    expect(screen.getByText('Chưa rõ')).not.toHaveClass('tb-have', 'tb-lack')
    expect(screen.queryByText(/^thiếu:/)).not.toBeInTheDocument()
  })

  it('không còn nhãn "ghép được" — màu sắc đã thay thế', () => {
    show([], [])
    expect(screen.queryByText('ghép được')).not.toBeInTheDocument()
  })
})
