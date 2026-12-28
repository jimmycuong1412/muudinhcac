import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MessageText } from './MessageText'

afterEach(cleanup)

const show = (text: string) => render(<p data-testid="p"><MessageText text={text} /></p>)
const hrefs = () => screen.queryAllByRole('link').map((a) => a.getAttribute('href'))

describe('MessageText', () => {
  it('link ngoài mở tab mới, không lộ trang gốc; chữ xung quanh giữ nguyên', () => {
    show('xem https://vidu.com/bai?a=1&b=2 nhé,\nvà www.youtube.com/watch?v=x')
    expect(screen.getByTestId('p').textContent).toBe('xem https://vidu.com/bai?a=1&b=2 nhé,\nvà www.youtube.com/watch?v=x')
    expect(hrefs()).toEqual(['https://vidu.com/bai?a=1&b=2', 'https://www.youtube.com/watch?v=x'])
    for (const a of screen.getAllByRole('link')) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })

  it('dấu câu dính sau link không thuộc về link', () => {
    show('(https://vidu.com/a). https://vidu.com/b! https://vi.wikipedia.org/wiki/Chu_Du_(tướng)')
    expect(hrefs()).toEqual(['https://vidu.com/a', 'https://vidu.com/b', 'https://vi.wikipedia.org/wiki/Chu_Du_(tướng)'])
  })

  it('link của chính web mở ngay trong trang, kể cả từ địa chỉ kia', () => {
    show(`https://muudinh.pages.dev/nho-ghep/abc https://team-builder-61p.pages.dev/#/tuong/chu-du ${window.location.origin}/doi/x`)
    expect(hrefs()).toEqual(['#/nho-ghep/abc', '#/tuong/chu-du', '#/doi/x'])
    for (const a of screen.getAllByRole('link')) expect(a).not.toHaveAttribute('target')
  })

  it('địa chỉ giả dạng web mình vẫn là link ngoài', () => {
    show('https://muudinh.pages.dev.xau.com/nho-ghep/abc https://muudinh.pages.dev@xau.com/nho-ghep/abc')
    for (const a of screen.getAllByRole('link')) expect(a).toHaveAttribute('target', '_blank')
  })

  it('chỉ nhận http và https', () => {
    show('javascript:alert(1) data:text/html,x ftp://a.b/c https:// chào')
    expect(hrefs()).toEqual([])
  })
})
