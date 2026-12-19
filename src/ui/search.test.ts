import { describe, it, expect } from 'vitest'
import { normalizeText, matchesQuery } from './search'

describe('normalizeText', () => {
  it('bỏ dấu tiếng Việt và hạ chữ thường', () => {
    expect(normalizeText('Triệu Vân')).toBe('trieu van')
    expect(normalizeText('Gia Cát Lượng')).toBe('gia cat luong')
    expect(normalizeText('Đổng Trác')).toBe('dong trac')
  })
  it('tách đ/Đ thành d', () => {
    expect(normalizeText('Đổng Trác')).toBe('dong trac')
    expect(normalizeText('đứng')).toBe('dung')
  })
  it('giữ nguyên chữ Hán', () => {
    expect(normalizeText('赵云')).toBe('赵云')
  })
})

describe('matchesQuery', () => {
  it('khớp tên Việt không dấu', () => {
    expect(matchesQuery('trieu van', 'Triệu Vân', '赵云')).toBe(true)
    expect(matchesQuery('TRIEU', 'Triệu Vân')).toBe(true)
  })
  it('khớp đ/Đ: gõ "dong" ra "Đổng Trác"', () => {
    expect(matchesQuery('dong', 'Đổng Trác', '董卓')).toBe(true)
  })
  it('khớp tên Trung', () => {
    expect(matchesQuery('赵云', 'Triệu Vân', '赵云')).toBe(true)
  })
  it('không khớp khi khác hẳn', () => {
    expect(matchesQuery('tao thao', 'Triệu Vân', '赵云')).toBe(false)
  })
  it('query rỗng luôn khớp', () => {
    expect(matchesQuery('', 'bất kỳ')).toBe(true)
    expect(matchesQuery('   ', 'bất kỳ')).toBe(true)
  })
})
