import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import { Nav } from './Nav'
import { store } from './store'

afterEach(() => {
  cleanup()
  store.setProfile(null)
  localStorage.clear()
})

const show = () => render(<Nav tab="metateams" onSelectTab={() => {}} profileName={null} />)
const tabs = () => screen.getAllByRole('button').map((b) => b.textContent)

describe('thanh điều hướng', () => {
  it('khách và người thường không thấy mục Chiến pháp', () => {
    store.setProfile({ id: 'k', name: 'k', isAdmin: false })
    show()
    expect(tabs()).toEqual(['Đội hình meta', 'Tướng', '5 đội đồng thời', 'Khai hoang', 'đăng nhập'])
  })

  it('admin thấy Chiến pháp ở đúng chỗ cũ; đăng xuất thì ẩn lại', () => {
    store.setProfile({ id: 'a', name: 'a', isAdmin: true })
    show()
    expect(tabs()).toEqual(['Đội hình meta', 'Tướng', 'Chiến pháp', '5 đội đồng thời', 'Khai hoang', 'đăng nhập'])
    act(() => store.setProfile(null))
    expect(screen.queryByRole('button', { name: 'Chiến pháp' })).not.toBeInTheDocument()
  })
})
