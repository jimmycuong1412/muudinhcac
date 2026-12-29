import { describe, it, expect, afterEach, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import manifest from '../../../public/manifest.webmanifest?raw'
import { showInstallHelp } from '../install'
import { InstallApp, InstallHelp } from './InstallApp'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'

afterEach(() => {
  cleanup()
  act(() => {
    window.dispatchEvent(new Event('appinstalled'))
    showInstallHelp(false)
  })
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'matchMedia')
})

const device = (userAgent: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
const button = () => screen.queryByRole('button', { name: /Cài ứng dụng/ })

describe('Cài ứng dụng', () => {
  it('trình duyệt không hỗ trợ thì không có nút', () => {
    render(<InstallApp />)
    expect(button()).not.toBeInTheDocument()
  })

  it('trình duyệt cho cài thì bấm là mở hộp cài; cài xong thì nút ẩn', async () => {
    render(<InstallApp />)
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn(async () => {}) })
    act(() => void window.dispatchEvent(event))
    expect(event.defaultPrevented).toBe(true)
    await act(async () => void fireEvent.click(button()!))
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(button()).not.toBeInTheDocument()
  })

  it('iPhone: hướng dẫn thêm vào màn hình chính; mở trong ứng dụng đã cài thì ẩn', () => {
    device(IPHONE)
    render(<><InstallApp /><InstallHelp /></>)
    fireEvent.click(button()!)
    expect(screen.getByRole('dialog')).toHaveTextContent('Thêm vào MH chính')
    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    cleanup()
    window.matchMedia = ((query: string) => ({ matches: query.includes('standalone') })) as typeof window.matchMedia
    render(<InstallApp />)
    expect(button()).not.toBeInTheDocument()
  })

  it('mở trong Zalo hoặc Messenger thì nhắc mở bằng trình duyệt', () => {
    device(`${IPHONE} Zalo iOS/600`)
    render(<><InstallApp /><InstallHelp /></>)
    fireEvent.click(button()!)
    expect(screen.getByRole('dialog')).toHaveTextContent('Chrome hoặc Safari')
  })

  it('khai báo ứng dụng hợp lệ, có đủ cỡ biểu tượng', () => {
    const { name, display, icons } = JSON.parse(manifest)
    expect([name, display]).toEqual(['Mưu Định Các', 'standalone'])
    expect(icons.map((i: { sizes: string }) => i.sizes)).toEqual(['192x192', '512x512', '512x512'])
  })
})
