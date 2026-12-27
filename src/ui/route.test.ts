import { describe, it, expect } from 'vitest'
import { parseHash, toHash, type Route } from './route'

const home: Route = { tab: 'metateams' }

describe('parseHash / toHash', () => {
  it('đi và về đúng cho mọi trang', () => {
    const routes: Route[] = [
      home,
      { tab: 'metateams', teamId: 'đội 1/a' },
      { tab: 'generals' },
      { tab: 'generals', generalId: 'trieu-van' },
      { tab: 'tactics' },
      { tab: 'tactics', tacticId: 't1' },
      { tab: 'metateamsets' },
      { tab: 'khaihoang' },
      { tab: 'profile' },
      { tab: 'profile', view: 'tactics' },
      { tab: 'profile', view: 'pin' },
    ]
    for (const r of routes) expect(parseHash(toHash(r))).toEqual(r)
  })

  it('đường dẫn rỗng, lạ hoặc hỏng thì về trang đội hình meta', () => {
    for (const h of ['', '#', '#/', '#/khong-co', '#/tuong/%E0%A4%A', 'abc']) {
      expect(parseHash(h)).toEqual(home)
    }
  })
})

describe('route: quản lý profile', () => {
  it('#/tai-khoan/quan-ly đi về và đọc lại đúng', () => {
    expect(toHash({ tab: 'profile', view: 'manage' })).toBe('#/tai-khoan/quan-ly')
    expect(parseHash('#/tai-khoan/quan-ly')).toEqual({ tab: 'profile', view: 'manage' })
  })
})
