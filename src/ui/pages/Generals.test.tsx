import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import type { General } from '../../engine/types'
import { Generals } from './Generals'

afterEach(cleanup)

function gen(partial: Partial<General> & Pick<General, 'id' | 'nameVi' | 'nameCn' | 'season' | 'faction'>): General {
  return {
    troopTypes: ['Kỵ'],
    quality: 'Cam',
    stats: {
      voLuc: { base: 100, growth: 2 },
      triLuc: { base: 80, growth: 1 },
      thongSoai: { base: 90, growth: 1.5 },
      tocDo: { base: 70, growth: 1.2 },
    },
    selfTacticId: `self-${partial.id}`,
    bondIds: [],
    tier: 'T0',
    role: 'DPS',
    roleSource: 'meta',
    image: null,
    needsReview: false,
    ...partial,
  }
}

const fixtures: General[] = [
  gen({ id: 'trieu-van', nameVi: 'Triệu Vân', nameCn: '赵云', season: 1, faction: 'Thục', image: 'img/generals/trieu-van.png' }),
  gen({ id: 'quan-vu', nameVi: 'Quan Vũ', nameCn: '关羽', season: 1, faction: 'Thục', image: null }),
  gen({ id: 'khuong-duy', nameVi: 'Khương Duy', nameCn: '姜维', season: 2, faction: 'Thục', image: null }),
]

describe('Generals page', () => {
  it('(1) render danh sách tướng', () => {
    render(<Generals generals={fixtures} />)
    expect(screen.getByText('Triệu Vân')).toBeInTheDocument()
    expect(screen.getByText('Quan Vũ')).toBeInTheDocument()
    expect(screen.getByText('Khương Duy')).toBeInTheDocument()
  })

  it('(2) tab S2 chỉ còn tướng S2', () => {
    render(<Generals generals={fixtures} />)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    expect(screen.getByText('Khương Duy')).toBeInTheDocument()
    expect(screen.queryByText('Triệu Vân')).not.toBeInTheDocument()
    expect(screen.queryByText('Quan Vũ')).not.toBeInTheDocument()
  })

  it('(2c) tab S3 chỉ còn tướng S3', () => {
    const s3 = gen({ id: 'tu-ma-y', nameVi: 'Tư Mã Ý', nameCn: '司马懿', season: 3, faction: 'Ngụy' })
    render(<Generals generals={[...fixtures, s3]} />)
    fireEvent.click(screen.getByRole('button', { name: 'S3' }))
    expect(screen.getAllByTestId('general-card')).toHaveLength(1)
    expect(screen.getByText('Tư Mã Ý')).toBeInTheDocument()
  })

  it('(2b) tướng chia nhóm theo phe, tướng chưa có phe theo mùa, nhóm rỗng không hiện', () => {
    // Dữ liệu thật có faction null.
    const noFaction = null as unknown as General['faction']
    const list = [
      gen({ id: 'luc-ton', nameVi: 'Lục Tốn', nameCn: '', season: 2, faction: noFaction }),
      gen({ id: 'chu-du', nameVi: 'Chu Du', nameCn: '周瑜', season: 1, faction: 'Ngô' }),
      ...fixtures,
      gen({ id: 'tao-thao', nameVi: 'Tào Tháo', nameCn: '曹操', season: 1, faction: 'Ngụy' }),
    ]
    render(<Generals generals={list} />)

    const groups = () => screen.getAllByTestId(/^general-group-/).map((e) => e.getAttribute('data-testid'))
    expect(groups()).toEqual([
      'general-group-Ngụy',
      'general-group-Thục',
      'general-group-Ngô',
      'general-group-Tướng SS2',
    ])
    const thuc = screen.getByTestId('general-group-Thục')
    expect(within(thuc).getByRole('heading', { name: /Thục/ })).toHaveTextContent('(3)')
    expect(within(thuc).getAllByTestId('general-card')).toHaveLength(3)

    // Lọc còn một người → chỉ còn đúng nhóm của người đó.
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'chu du' } })
    expect(groups()).toEqual(['general-group-Ngô'])
  })

  it('(3) gõ "trieu van" (không dấu) lọc ra Triệu Vân', () => {
    render(<Generals generals={fixtures} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'trieu van' } })
    expect(screen.getByText('Triệu Vân')).toBeInTheDocument()
    expect(screen.queryByText('Quan Vũ')).not.toBeInTheDocument()
    expect(screen.queryByText('Khương Duy')).not.toBeInTheDocument()
  })

  it('(4) tướng có ảnh render <img>, tướng image=null render placeholder chữ cái đầu', () => {
    render(<Generals generals={fixtures} />)

    const withImage = screen.getByText('Triệu Vân').closest('[data-testid="general-card"]')!
    const img = within(withImage as HTMLElement).getByRole('img')
    expect(img).toHaveAttribute('src', '/img/generals/trieu-van.png')
    expect(img).toHaveAttribute('alt', 'Triệu Vân')

    const withoutImage = screen.getByText('Quan Vũ').closest('[data-testid="general-card"]')!
    // Không có ảnh → placeholder nhã (icon bóng người), không còn chữ cái.
    const placeholder = within(withoutImage as HTMLElement).getByTestId('avatar-placeholder')
    expect(placeholder).toHaveAttribute('aria-label', 'Quan Vũ')
    expect(placeholder.querySelector('svg')).not.toBeNull()
    expect(placeholder).not.toHaveTextContent('Q')
  })
})
