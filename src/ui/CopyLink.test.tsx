import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { CopyLink } from './components/CopyLink'

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(navigator, 'clipboard')
  Reflect.deleteProperty(document, 'execCommand')
})

const clipboard = (writeText: () => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

/** Giả cách chép cũ; ghi lại chữ đang được chọn lúc chép. */
function oldCopy(result: boolean) {
  const copied: string[] = []
  const exec = vi.fn(() => {
    const box = document.activeElement as HTMLTextAreaElement
    copied.push(box.value.slice(box.selectionStart, box.selectionEnd))
    return result
  })
  Object.defineProperty(document, 'execCommand', { value: exec, configurable: true })
  return copied
}

const click = () => fireEvent.click(screen.getByRole('button', { name: 'Chép link' }))

describe('Chép link', () => {
  it('Clipboard API bị từ chối thì chép bằng cách cũ, không để lại ô tạm', async () => {
    clipboard(() => Promise.reject(new DOMException('denied', 'NotAllowedError')))
    const copied = oldCopy(true)
    render(<CopyLink />)
    click()
    expect(await screen.findByText('Đã chép link')).toBeInTheDocument()
    expect(copied).toEqual([window.location.href])
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('trình duyệt không có Clipboard API cũng chép được', async () => {
    oldCopy(true)
    render(<CopyLink />)
    click()
    expect(await screen.findByText('Đã chép link')).toBeInTheDocument()
  })

  it('cả hai cách đều hỏng thì hiện link trong ô được bôi sẵn để chép tay', async () => {
    oldCopy(false)
    render(<CopyLink />)
    click()
    const box = (await screen.findByRole('textbox', { name: 'Link để chép' })) as HTMLInputElement
    expect(box).toHaveValue(window.location.href)
    expect(box.selectionEnd).toBe(box.value.length)
    expect(screen.getByRole('status')).toHaveTextContent('Không tự chép được')
  })
})
