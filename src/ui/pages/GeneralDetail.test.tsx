import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import type { General, MetaTeam } from '../../engine/types'
import { gameData } from '../data'
import { GeneralDetail } from './GeneralDetail'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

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
  it('chiến pháp hay mang bị ghi lặp thì cộng lại, nhiều nhất đứng trước', () => {
    const tactics = [{ name: 'A', count: 6 }, { name: 'B', count: 5 }, { name: 'B', count: 2 }, { name: 'C', count: 1 }]
    render(
      <GeneralDetail
        general={{ ...general, usage: { wiki: 'x', tactics, troops: '', statPlan: '' } }}
        data={{ ...gameData, metaTeams: [] }}
      />,
    )
    const heading = screen.getByRole('heading', { name: 'Chiến pháp hay mang' })
    expect(heading.nextElementSibling).toHaveTextContent('B (7), A (6), C (1)')
  })

  it('chỉ hiện đội có tướng này, mọi mùa, xếp từ T0 xuống; không hiện chỉ số tướng', () => {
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

  it('tướng chỉ là phương án thay thế vẫn được tính; đội thiếu vẫn hiện, tướng thiếu tô đỏ', () => {
    show([team('dự bị', 'T0', other, { extraNamesVi: [general.nameVi] })], [other.id])
    expect(titles()).toEqual(['dự bị'])
    expect(screen.getByText(other.nameVi)).toHaveClass('tb-lack')
    expect(screen.queryByText(/^thiếu:/)).not.toBeInTheDocument()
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

describe('GeneralDetail: tiêu đề', () => {
  it('chỉ có tên tiếng Việt, không có tên tiếng Trung', () => {
    show([])
    expect(general.nameCn).not.toBe('')
    expect(screen.queryByText(general.nameCn)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(general.nameVi)
  })
})

describe('GeneralDetail: thông tin tướng', () => {
  const known = gameData.tactics.find((t) => !t.isSelfOnly)!
  const skill = {
    ...known,
    id: 'self-thu',
    nameVi: 'Kỹ Năng Thử',
    type: 'Chỉ Huy' as const,
    triggerRate: 0.55,
    effectMin: 'Mô tả thử.',
    effectMax: 'Mô tả thử.',
    isSelfOnly: true,
  }
  const data = {
    ...gameData,
    metaTeams: [],
    byId: { ...gameData.byId, tactics: new Map([...gameData.byId.tactics, [skill.id, skill]]) },
    tactics: [...gameData.tactics, skill],
  }
  const full: General = {
    ...general,
    selfTacticId: skill.id,
    usage: {
      wiki: 'cao-cao',
      tactics: [
        { name: known.nameVi, count: 14 },
        { name: 'Tên Lạ', count: 2 },
      ],
      troops: 'Thuẫn Binh (7)',
      statPlan: 'Toàn Trí (24)',
    },
  }
  const info = (g: General, inventoryTactics: string[] = []) => {
    render(<GeneralDetail general={g} data={data} inventoryTactics={inventoryTactics} />)
    return screen.queryByTestId('general-info')
  }

  it('hiện kỹ năng: tên dẫn tới trang chiến pháp, loại, tỉ lệ, mô tả', () => {
    const box = within(info(full)!)
    expect(box.getByRole('link', { name: 'Kỹ Năng Thử' })).toHaveAttribute('href', '#/chien-phap/self-thu')
    expect(box.getByText(/Chỉ Huy · 55%/)).toBeInTheDocument()
    expect(box.getByText('Mô tả thử.')).toBeInTheDocument()
  })

  it('chiến pháp hay mang: có số lần, mục trùng tên được dẫn link và tô màu theo kho', () => {
    const box = within(info(full, [known.id])!)
    const link = box.getByRole('link', { name: known.nameVi })
    expect(link).toHaveAttribute('href', `#/chien-phap/${known.id}`)
    expect(box.getByText(known.nameVi)).toHaveClass('tb-lack')
    expect(box.getByText(/\(14\)/)).toBeInTheDocument()
    expect(box.getByText('Tên Lạ')).toBeInTheDocument()
    expect(box.queryByRole('link', { name: 'Tên Lạ' })).not.toBeInTheDocument()
  })

  it('binh chủng, cộng điểm và link nguồn', () => {
    const box = within(info(full)!)
    expect(box.getByText('Thuẫn Binh (7)')).toBeInTheDocument()
    expect(box.getByText('Toàn Trí (24)')).toBeInTheDocument()
    expect(box.getByRole('link', { name: /MDTH Wiki/ })).toHaveAttribute(
      'href',
      'https://wikimdth2.netlify.app/tuong/cao-cao/',
    )
  })

  it('không có kỹ năng và số liệu thì không hiện khung trống', () => {
    expect(info({ ...general, selfTacticId: '', usage: undefined })).not.toBeInTheDocument()
  })
})
