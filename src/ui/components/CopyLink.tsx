import { useState } from 'react'

/** Cách chép cũ: vẫn chạy ở nhiều trình duyệt nhúng trong ứng dụng khi Clipboard API bị chặn. */
function copyByTextarea(text: string): boolean {
  const box = document.createElement('textarea')
  box.value = text
  box.readOnly = true
  box.style.position = 'fixed'
  box.style.opacity = '0'
  document.body.appendChild(box)
  box.focus()
  box.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    box.remove()
  }
}

/** `copy` phải được gọi thẳng trong lúc bấm nút, nếu không trình duyệt chặn. `manualBox` là ô chép tay khi không tự chép được. */
export function useCopy(url: string) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setState('copied')
    } catch {
      setState(copyByTextarea(url) ? 'copied' : 'manual')
    }
  }
  const manualBox = state === 'manual' && (
    <input
      className="tb-copy-box"
      aria-label="Link để chép"
      readOnly
      autoFocus
      value={url}
      onFocus={(e) => e.target.select()}
    />
  )
  return { copy, state, manualBox }
}

export function CopyLink({ url = window.location.href }: { url?: string }) {
  const { copy, state, manualBox } = useCopy(url)
  return (
    <>
      <button type="button" onClick={copy}>Chép link</button>
      {/* Có ứng dụng không có thanh địa chỉ, nên phải đưa link ra để chép tay. */}
      {manualBox}
      <span className="tb-meta-count" role="status">
        {state === 'copied' ? 'Đã chép link' : state === 'manual' ? 'Không tự chép được — hãy chép link trong ô' : ''}
      </span>
    </>
  )
}
