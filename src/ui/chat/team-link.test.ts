import { describe, it, expect } from 'vitest'
import { takeTeamLink, teamShareUrl } from './team-link'

const known = new Set(['1-dong-tuoc-1', 'đội 2'])

describe('takeTeamLink', () => {
  it('tách link đội ra khỏi lời nhắn, dù ở đầu, giữa hay cuối', () => {
    const url = teamShareUrl('1-dong-tuoc-1')
    expect(takeTeamLink(url, known)).toEqual({ body: '', teamId: '1-dong-tuoc-1' })
    expect(takeTeamLink(`thử đội này ${url}`, known)).toEqual({ body: 'thử đội này', teamId: '1-dong-tuoc-1' })
    expect(takeTeamLink(`xem ${url} nhé`, known)).toEqual({ body: 'xem nhé', teamId: '1-dong-tuoc-1' })
  })

  it('nhận cả link cũ có dấu #, link từ địa chỉ kia và id có dấu', () => {
    expect(takeTeamLink('https://muudinh.pages.dev/#/doi/1-dong-tuoc-1', known).teamId).toBe('1-dong-tuoc-1')
    expect(takeTeamLink('https://muudinh.pages.dev/doi/1-dong-tuoc-1?v=2', known)).toEqual({ body: '', teamId: '1-dong-tuoc-1' })
    expect(takeTeamLink(teamShareUrl('đội 2'), known).teamId).toBe('đội 2')
  })

  it('link khác, đội lạ hoặc link hỏng thì giữ nguyên chữ', () => {
    for (const text of ['chào', 'https://vidu.com/bai/1', 'https://a.b/doi/khong-co', 'https://a.b/doi/%E0%A4%A']) {
      expect(takeTeamLink(text, known)).toEqual({ body: text, teamId: undefined })
    }
  })
})
