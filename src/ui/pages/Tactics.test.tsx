import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import type { MetaTeam, Tactic } from '../../engine/types'
import { gameData } from '../data'
import { Tactics } from './Tactics'
import { TacticDetail } from './TacticDetail'
import { Generals } from './Generals'

afterEach(cleanup)

describe('nhãn ô lọc theo kho', () => {
  it('mỗi trang gọi đúng thứ đang lọc', () => {
    render(<Tactics tactics={gameData.tactics} metaTeams={[]} />)
    expect(screen.getByRole('checkbox', { name: 'Chỉ chiến pháp tôi có' })).toBeInTheDocument()
    cleanup()
    render(<Generals generals={gameData.generals} />)
    expect(screen.getByRole('checkbox', { name: 'Chỉ tướng tôi có' })).toBeInTheDocument()
  })
})

const tactic = (id: string, over: Partial<Tactic> = {}): Tactic => ({
  id,
  nameVi: id,
  nameCn: '',
  season: 1,
  type: 'Chủ Động',
  traits: ['Binh Đao'],
  damageStat: null,
  triggerRate: 0.4,
  troopTypes: [],
  quality: 'Cam',
  effectMin: `mô tả ${id}`,
  effectMax: `mô tả ${id}`,
  isSelfOnly: false,
  needsReview: false,
  ...over,
})

const [g1, g2] = gameData.generals
const slot = (id: string) => ({ primaryVi: id, primaryId: id, alternatesVi: [], alternateIds: [] })
const team = (id: string, members: [string, string, string][]): MetaTeam => ({
  ...gameData.metaTeams[0],
  id,
  nameVi: `Đội ${id}`,
  tier: 'T0',
  members: members.map(([generalId, a, b]) => ({
    ...gameData.metaTeams[0].members[0],
    generalId,
    generalNameVi: gameData.byId.generals.get(generalId)!.nameVi,
    tactic1: slot(a),
    tactic2: slot(b),
  })),
})

const tactics = [
  tactic('Ít Dùng', { traits: ['Trị Liệu'] }),
  tactic('Hay Dùng'),
  tactic('Chưa Dùng', { season: 3 }),
  tactic('A > B > C'),
  tactic('A\nB'),
]
const teams = [
  team('t1', [[g1.id, 'Hay Dùng', 'Ít Dùng'], [g2.id, 'Hay Dùng', 'x']]),
  team('t2', [[g1.id, 'Hay Dùng', 'x']]),
]

const names = () =>
  screen.queryAllByTestId('tactic-card').map((c) => c.querySelector('.tb-card-name')!.textContent)

describe('danh sách chiến pháp', () => {
  it('xếp theo số đội meta dùng và ghi số đội trên thẻ', () => {
    render(<Tactics tactics={tactics} metaTeams={teams} />)
    expect(names()).toEqual(['Hay Dùng', 'Ít Dùng', 'Chưa Dùng'])
    const [first] = screen.getAllByTestId('tactic-card')
    expect(within(first).getByTestId('tactic-uses')).toHaveTextContent('2')
    expect(first).toHaveTextContent('mô tả Hay Dùng')
  })

  it('không liệt kê chiến pháp tự mang của tướng', () => {
    render(<Tactics tactics={[...tactics, tactic('Tự Mang', { isSelfOnly: true })]} metaTeams={teams} />)
    expect(names()).toEqual(['Hay Dùng', 'Ít Dùng', 'Chưa Dùng'])
    expect(screen.getByText(/^3 chiến pháp/)).toBeInTheDocument()
  })

  it('lọc theo nhóm, theo mùa S3 và theo có trong meta', () => {
    render(<Tactics tactics={tactics} metaTeams={teams} />)
    fireEvent.click(screen.getByRole('button', { name: 'Trị Liệu' }))
    expect(names()).toEqual(['Ít Dùng'])
    fireEvent.click(screen.getByRole('button', { name: 'Mọi nhóm' }))
    fireEvent.click(screen.getByRole('button', { name: 'S3' }))
    expect(names()).toEqual(['Chưa Dùng'])
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chỉ chiến pháp có trong meta' }))
    expect(names()).toEqual(['Hay Dùng', 'Ít Dùng'])
  })
})

describe('chi tiết chiến pháp', () => {
  it('liệt kê tướng hay mang, đội đang dùng và link wiki', () => {
    render(<TacticDetail tactic={{ ...tactics[1], wiki: 'swift-remedy' }} metaTeams={teams} generals={gameData.generals} />)
    const carriers = screen.getAllByTestId('tactic-carrier')
    expect(carriers.map((c) => c.textContent)).toEqual([`${g1.nameVi}×2`, `${g2.nameVi}×1`])
    expect(carriers[0]).toHaveAttribute('href', `#/tuong/${g1.id}`)
    expect(screen.getByRole('heading', { name: 'Đội đang dùng (2)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Đội t1/ })).toHaveAttribute('href', '#/doi/t1')
    expect(screen.getByRole('link', { name: /MDTH Wiki/ })).toHaveAttribute(
      'href',
      'https://wikimdth2.netlify.app/chien-phap/swift-remedy/',
    )
    expect(screen.getByText('mô tả Hay Dùng')).toBeInTheDocument()
  })

  it('chưa có mô tả thì mục Hiệu ứng dẫn sang mô tả trên wiki', () => {
    render(
      <TacticDetail
        tactic={tactic('Trống', { effectMin: '', effectMax: '', wiki: 'swift-remedy' })}
        metaTeams={teams}
        generals={gameData.generals}
      />,
    )
    const links = screen.getAllByRole('link', { name: /MDTH Wiki/ })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAccessibleName(/Đọc mô tả trên MDTH Wiki/)
    expect(links[0]).toHaveAttribute('href', 'https://wikimdth2.netlify.app/chien-phap/swift-remedy/')
    expect(screen.queryByText('Chưa có mô tả.')).not.toBeInTheDocument()
  })

  it('chiến pháp chưa có mô tả, chưa đội nào dùng', () => {
    render(
      <TacticDetail
        tactic={tactic('Trống', { effectMin: '', effectMax: '', triggerRate: 0, quality: '' as Tactic['quality'] })}
        metaTeams={teams}
        generals={gameData.generals}
      />,
    )
    expect(screen.getByText('Chưa có mô tả.')).toBeInTheDocument()
    expect(screen.getByText('Chưa đội meta nào dùng.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /MDTH Wiki/ })).not.toBeInTheDocument()
  })
})
