import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import type { General, MetaTeam } from '../../engine/types'
import { gameData } from '../data'
import { GeneralDetail } from './GeneralDetail'

afterEach(cleanup)

const general: General = gameData.generals[0]
const other: General = gameData.generals[1]

const tactic = { primaryVi: 'x', alternatesVi: [], primaryId: null, alternateIds: [] }

function team(
  nameVi: string,
  tier: string,
  member: General,
  over: { season?: 1 | 2 | 3; extraNamesVi?: string[] } = {},
): MetaTeam {
  return {
    id: nameVi,
    season: over.season ?? 1,
    seasonSheet: 'S',
    index: 1,
    nameVi,
    tier,
    formation: { primaryVi: 'Hình Quạt', alternatesVi: [], primaryId: null },
    needsReview: false,
    members: [
      {
        generalId: member.id,
        generalNameVi: member.nameVi,
        tactic1: tactic,
        tactic2: tactic,
        statPlan: 'Toàn Trí',
        extraNamesVi: over.extraNamesVi,
      },
    ],
  }
}

const show = (metaTeams: MetaTeam[], inventory: string[] = []) =>
  render(<GeneralDetail general={general} data={{ ...gameData, metaTeams }} inventory={inventory} />)

const titles = () =>
  screen.queryAllByTestId('meta-team-card').map((c) => within(c).getByRole('heading').textContent)

describe('GeneralDetail', () => {
  it('chỉ hiện đội có tướng này, mọi mùa, xếp từ T0 xuống; không còn thông tin tướng', () => {
    show([
      team('chưa hạng', 'Chưa xếp hạng', general),
      team('một rưỡi', 'T1.5', general),
      team('một', 'T1', general),
      team('nửa trừ', 'T0.5-', general),
      team('không S2', 'T0', general, { season: 2 }),
      team('nửa', 'T0.5', general),
      team('không S1', 'T0', general),
      team('đội người khác', 'T0', other),
    ])
    expect(titles()).toEqual(['không S1', 'không S2', 'nửa', 'nửa trừ', 'một', 'một rưỡi', 'chưa hạng'])
    expect(within(screen.getAllByTestId('meta-team-card')[1]).getByText('S2')).toBeInTheDocument()
    expect(screen.queryByText('Võ Lực')).not.toBeInTheDocument()
    expect(screen.queryByText('Chiến pháp tự mang')).not.toBeInTheDocument()
  })

  it('tướng chỉ là phương án thay thế vẫn được tính; đội thiếu vẫn hiện kèm nhãn', () => {
    show([team('dự bị', 'T0', other, { extraNamesVi: [general.nameVi] })], [other.id])
    expect(titles()).toEqual(['dự bị'])
    expect(screen.getByText(`thiếu: ${other.nameVi}`)).toBeInTheDocument()
  })

  it('nút "Ẩn đội còn thiếu": mặc định hiện tất cả, bật thì chỉ còn đội ghép được', () => {
    show([team('đủ', 'T0', general), team('thiếu', 'T1', other, { extraNamesVi: [general.nameVi] })], [other.id])
    const toggle = screen.getByRole('checkbox', { name: 'Ẩn đội còn thiếu' })
    expect(toggle).not.toBeChecked()
    expect(titles()).toEqual(['đủ', 'thiếu'])

    fireEvent.click(toggle)
    expect(titles()).toEqual(['đủ'])
    expect(screen.getByText(/đang ẩn 1 đội thiếu/)).toBeInTheDocument()

    fireEvent.click(toggle)
    expect(titles()).toEqual(['đủ', 'thiếu'])
  })

  it('ẩn hết vì thiếu thì nói rõ, không báo nhầm là không có đội', () => {
    show([team('thiếu', 'T0', general)], [general.id])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ẩn đội còn thiếu' }))
    expect(titles()).toEqual([])
    expect(screen.getByText('Bạn chưa ghép đủ đội nào trong số này.')).toBeInTheDocument()
    expect(screen.queryByText('Chưa có đội hình meta nào dùng tướng này.')).not.toBeInTheDocument()
  })

  it('không có đội nào thì báo rõ', () => {
    show([team('đội người khác', 'T0', other)])
    expect(titles()).toEqual([])
    expect(screen.getByText('Chưa có đội hình meta nào dùng tướng này.')).toBeInTheDocument()
  })
})
