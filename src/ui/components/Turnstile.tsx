import { useEffect, useRef } from 'react'

/* Ô captcha Cloudflare Turnstile. Script chỉ được tải khi ô này thực sự hiện. */

interface TurnstileApi {
  render(
    el: HTMLElement,
    opts: {
      sitekey: string
      theme: 'dark'
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': (code: string) => void
    },
  ): string
  reset(widgetId: string): void
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let loading: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      loading = null // lần sau thử tải lại
      script.remove()
      reject(new Error('turnstile'))
    }
    script.src = SCRIPT_SRC
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail())
    script.onerror = fail
    document.head.appendChild(script)
  })
  return loading
}

export interface TurnstileProps {
  siteKey: string
  /** Tăng lên để xin mã mới (mỗi mã chỉ dùng được một lần). */
  round: number
  /** Mã captcha; chuỗi rỗng khi mã hết hạn hoặc lỗi. */
  onToken: (token: string) => void
  /** Cloudflare không xác nhận được trình duyệt; code là mã lỗi của Turnstile. */
  onError: (code: string) => void
  /** Không tải được captcha. */
  onLoadError: () => void
}

export function Turnstile({ siteKey, round, onToken, onError, onLoadError }: TurnstileProps) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const callbacks = useRef({ onToken, onError, onLoadError })

  useEffect(() => {
    callbacks.current = { onToken, onError, onLoadError }
  })

  useEffect(() => {
    let alive = true
    loadTurnstile()
      .then((turnstile) => {
        if (!alive || !box.current) return
        widget.current = turnstile.render(box.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token) => callbacks.current.onToken(token),
          'expired-callback': () => callbacks.current.onToken(''),
          'error-callback': (code) => {
            callbacks.current.onToken('')
            callbacks.current.onError(code)
          },
        })
      })
      .catch(() => {
        if (alive) callbacks.current.onLoadError()
      })
    return () => {
      alive = false
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [siteKey])

  useEffect(() => {
    if (round > 0 && widget.current) window.turnstile?.reset(widget.current)
  }, [round])

  return <div ref={box} data-testid="captcha" />
}
