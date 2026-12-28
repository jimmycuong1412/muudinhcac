import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'
import { Nav } from './Nav'
import { store } from './store'

afterEach(() => {
  cleanup()
  store.setProfile(null)
  localStorage.clear()
})

const show = () => render(<Nav tab="metateams" onSelectTab={() => {}} onAccount={() => {}} profileName={null} />)
const tabs = () => screen.getAllByRole('button').map((b) => b.textContent)

describe('thanh điều hướng', () => {
  it('khách cũng thấy đủ các mục, kể cả Chiến pháp', () => {
    show()
    expect(tabs()).toEqual(['Meta', 'Tướng', 'Chiến pháp', '5 đội đồng thời', 'Khai hoang', 'đăng nhập'])
  })
})

describe('menu tài khoản', () => {
  const items = ['Kho tướng', 'Kho chiến pháp', 'Nhờ ghép đội', 'Đổi mã PIN', 'Đăng xuất']
  const shown = () => items.filter((name) => screen.queryByRole('button', { name }))
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Khoa' }))

  function showLoggedIn() {
    const onAccount = vi.fn()
    render(<Nav tab="metateams" onSelectTab={() => {}} onAccount={onAccount} profileName="Khoa" />)
    return onAccount
  }

  it('bấm tên mở menu đủ năm mục; bấm lần nữa thì đóng', () => {
    showLoggedIn()
    const name = screen.getByRole('button', { name: 'Khoa' })
    expect(shown()).toEqual([])
    open()
    expect(shown()).toEqual(items)
    expect(name).toHaveAttribute('aria-expanded', 'true')
    open()
    expect(shown()).toEqual([])
  })

  it('chọn mục nào thì báo đúng mục đó và đóng menu', () => {
    const onAccount = showLoggedIn()
    for (const name of items) {
      open()
      fireEvent.click(screen.getByRole('button', { name }))
      expect(shown()).toEqual([])
    }
    expect(onAccount.mock.calls.map((c) => c[0])).toEqual(['generals', 'tactics', 'help', 'pin', 'logout'])
  })

  it('bấm ra ngoài hoặc nhấn Escape thì đóng', () => {
    showLoggedIn()
    open()
    fireEvent.pointerDown(document.body)
    expect(shown()).toEqual([])
    open()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(shown()).toEqual([])
  })
})

describe('Nav: mục Thành viên', () => {
  it('chỉ hiện khi đã đăng nhập', () => {
    show()
    expect(screen.queryByRole('button', { name: 'Thành viên' })).not.toBeInTheDocument()
    cleanup()
    const onSelectTab = vi.fn()
    render(<Nav tab="metateams" onSelectTab={onSelectTab} onAccount={() => {}} profileName="Khoa" />)
    fireEvent.click(screen.getByRole('button', { name: 'Thành viên' }))
    expect(onSelectTab).toHaveBeenCalledWith('members')
  })
})

describe('Nav: mục Chat', () => {
  const chat = (unread: number) => {
    cleanup()
    render(<Nav tab="metateams" onSelectTab={() => {}} onAccount={() => {}} profileName="Khoa" unread={unread} />)
    return screen.getByRole('button', { name: /^Chat/ })
  }

  it('kèm số chưa đọc, quá 99 thì ghi 99+', () => {
    expect(chat(0)).toHaveTextContent(/^Chat$/)
    expect(chat(3)).toHaveTextContent('Chat (3)')
    expect(chat(100)).toHaveTextContent('Chat (99+)')
  })
})

describe('Nav: mục quản lý profile', () => {
  const open = (isAdmin: boolean) => {
    const onAccount = vi.fn()
    render(<Nav tab="metateams" onSelectTab={() => {}} onAccount={onAccount} profileName="Khoa" isAdmin={isAdmin} />)
    fireEvent.click(screen.getByRole('button', { name: /Khoa/ }))
    return onAccount
  }

  it('chỉ admin thấy, bấm thì chọn "manage"', () => {
    const onAccount = open(true)
    fireEvent.click(screen.getByRole('button', { name: 'Quản lý profile' }))
    expect(onAccount).toHaveBeenCalledWith('manage')
  })

  it('người thường không thấy', () => {
    open(false)
    expect(screen.queryByRole('button', { name: 'Quản lý profile' })).not.toBeInTheDocument()
  })
})
