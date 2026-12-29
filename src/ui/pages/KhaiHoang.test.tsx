import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { Nav } from '../Nav'
import { KhaiHoang } from './KhaiHoang'
import guide from '../../../data/khai-hoang.json'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const open = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('dữ liệu khai hoang', () => {
  it('đủ các phần như file cẩm nang, không kèm link Google Sheets', () => {
    expect(guide.days.map((d) => d.steps.length)).toEqual([21, 11, 11, 15])
    expect(guide.teams.map((t) => t.members.length)).toEqual([3, 3, 3])
    expect(guide.teams.every((t) => t.members.every((m) => m.image))).toBe(true)
    expect(JSON.stringify(guide)).not.toMatch(/https?:|HYPERLINK/)
  })
})

describe('trang Khai hoang', () => {
  it('có tab trên thanh điều hướng', () => {
    render(<Nav tab="metateams" onSelectTab={() => {}} onAccount={() => {}} profileName={null} />)
    open('Wiki')
    expect(screen.getByRole('button', { name: 'Khai hoang' })).toBeInTheDocument()
  })

  it('mở ra là Tổng quan; chuyển mục xem được lộ trình, đội hình, mốc cấp, chú giải', () => {
    render(<KhaiHoang />)
    expect(screen.getByText('Mốc tiến độ tham khảo')).toBeInTheDocument()

    open('Ngày 2')
    expect(screen.getAllByRole('checkbox')).toHaveLength(11)
    expect(screen.getByText('Mở Nhạn Hình Trận, đổi đội 1 sang Thương Tân Hỏa.')).toBeInTheDocument()

    open('Đội hình')
    expect(screen.getByRole('img', { name: 'Tả Từ' })).toHaveAttribute('src', '/img/khai-hoang/ta-tu.jpg')
    expect(screen.getByText('Vận Trù Duy Ác')).toBeInTheDocument()

    open('Mốc cấp')
    const day1 = screen.getByRole('table', { name: 'Mốc đánh đất ngày 1' })
    expect(within(day1).getByText('Đủ sao đỏ / cao')).toBeInTheDocument()
    expect(screen.getByText('89.000')).toBeInTheDocument()

    open('Chú giải')
    expect(screen.getByText('菜园董')).toBeInTheDocument()
  })

  it('Theo mùa: chọn mùa nào chỉ hiện mốc của mùa đó', () => {
    render(<KhaiHoang />)
    open('Theo mùa')
    const titles = () => screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(titles()).toHaveLength(4)
    expect(titles()[0]).toBe('S1 • Mở đất · Cấp 1–10')
    open('S3')
    expect(titles()).toEqual(['S3 • Ngày 1 · Đất 6 → 8', 'S3 • Ngày 2 · Đổi chủ lực'])
    open('S5–S16')
    expect(titles()).toHaveLength(5)
  })

  it('Trang bị là mục riêng, đủ bốn bảng như file cẩm nang', () => {
    render(<KhaiHoang />)
    open('Trang bị')
    const rows = (name: string) => within(screen.getByRole('table', { name })).getAllByRole('row').length - 1
    expect(['Chọn thuộc tính theo vai trò', 'Đặc kỹ', 'Cơ chế', 'Diễn Võ S1 – nguyên tắc chọn đội'].map(rows)).toEqual([4, 8, 4, 3])
    expect(screen.getByText('Miễn tước vũ khí trong lượt 2.')).toBeInTheDocument()
    expect(screen.queryByText(/Bấm để mở/)).not.toBeInTheDocument()
  })

  it('đánh dấu bước đã làm được giữ lại trên trình duyệt', () => {
    const first = render(<KhaiHoang />)
    open('Ngày 1')
    expect(screen.getByText('Đã xong 0/21 bước')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    expect(screen.getByText('Đã xong 1/21 bước')).toBeInTheDocument()
    first.unmount()

    render(<KhaiHoang />)
    open('Ngày 1')
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked()
    // Ngày khác có số thứ tự trùng nhưng không bị đánh dấu lây.
    open('Ngày 2')
    expect(screen.getByText('Đã xong 0/11 bước')).toBeInTheDocument()
  })

  it('dữ liệu lưu hỏng thì coi như chưa làm gì', () => {
    localStorage.setItem('tb_khaihoang_done', '{hỏng')
    render(<KhaiHoang />)
    open('Ngày 1')
    expect(screen.getByText('Đã xong 0/21 bước')).toBeInTheDocument()
  })
})
