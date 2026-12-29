import { useSyncExternalStore } from 'react'

/* ===========================================================================
 * Cài web ra màn hình chính. Chrome/Edge đưa sẵn hộp cài qua sự kiện `beforeinstallprompt`;
 * iPhone không cho cài bằng nút nên chỉ hướng dẫn; trình duyệt trong Zalo, Messenger không cài được.
 * ======================================================================== */

/** Cách cài trên thiết bị này; null = đã cài rồi hoặc trình duyệt không hỗ trợ. */
export type InstallWay = 'prompt' | 'ios' | 'in-app'

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

let saved: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((fn) => fn())

// Sự kiện tới rất sớm, trước khi giao diện dựng xong, nên phải nghe ngay khi nạp file này.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  saved = e as InstallPromptEvent
  changed()
})
window.addEventListener('appinstalled', () => {
  saved = null
  changed()
})

function isInstalled(): boolean {
  const standalone = (navigator as { standalone?: boolean }).standalone === true
  return standalone || (window.matchMedia?.('(display-mode: standalone)').matches ?? false)
}

export function installWay(): InstallWay | null {
  if (isInstalled()) return null
  if (saved) return 'prompt'
  const ua = navigator.userAgent
  if (/Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram/i.test(ua)) return 'in-app'
  // iPad đời mới tự xưng là máy Mac, chỉ khác ở chỗ có màn hình cảm ứng.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  return null
}

/** Mở hộp cài của trình duyệt. Mỗi sự kiện chỉ dùng được một lần. */
export async function promptInstall(): Promise<void> {
  const event = saved
  saved = null
  await event?.prompt()
  changed()
}

let helpOpen = false

export function showInstallHelp(open: boolean): void {
  helpOpen = open
  changed()
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

export function useInstallHelp(): boolean {
  return useSyncExternalStore(subscribe, () => helpOpen)
}

export function useInstallWay(): InstallWay | null {
  return useSyncExternalStore(subscribe, installWay)
}
