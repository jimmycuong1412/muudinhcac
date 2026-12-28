import { closeChatOnPhone } from './screen'

const URLS = /(?:https?:\/\/|www\.)[^\s<>"]+/gi
/** Hai địa chỉ của web. */
const OWN_HOSTS = ['muudinh.pages.dev', 'team-builder-61p.pages.dev']

/** Bỏ dấu câu dính sau link; dấu ")" chỉ bỏ khi link không có "(" tương ứng. */
function trimEnd(url: string): string {
  let end = url.length
  for (; end > 0; end--) {
    const kept = url.slice(0, end)
    const last = kept[end - 1]
    if (last === ')' && kept.split('(').length >= kept.split(')').length) break
    if (!'.,;:!?)]}\'"…'.includes(last)) break
  }
  return url.slice(0, end)
}

/** Đường dẫn trong trang nếu link trỏ về chính web này, để mở ngay mà không phải tải lại hay đăng nhập lại. */
function ownHash(url: URL): string | null {
  if (url.host !== window.location.host && !OWN_HOSTS.includes(url.host)) return null
  if (url.hash.startsWith('#/')) return url.hash
  return /^\/(nho-ghep|doi)\/[^/]+$/.test(url.pathname) ? `#${url.pathname}` : null
}

/** Không dùng URL.parse: trình duyệt điện thoại đời cũ chưa có. */
function parseUrl(text: string): URL | null {
  try {
    return new URL(text)
  } catch {
    return null
  }
}

/** Nội dung tin nhắn: chữ thuần, riêng link thì bấm được. Luôn hiện nguyên địa chỉ để biết sẽ mở gì. */
export function MessageText({ text }: { text: string }) {
  const parts = []
  let from = 0
  for (const match of text.matchAll(URLS)) {
    const shown = trimEnd(match[0])
    const href = /^www\./i.test(shown) ? `https://${shown}` : shown
    const url = parseUrl(href)
    if (!url) continue
    const hash = ownHash(url)
    parts.push(
      text.slice(from, match.index),
      hash ? (
        <a key={match.index} href={hash} onClick={closeChatOnPhone}>{shown}</a>
      ) : (
        <a key={match.index} href={href} target="_blank" rel="noopener noreferrer">
          {shown}
        </a>
      ),
    )
    from = match.index + shown.length
  }
  return <>{parts}{text.slice(from)}</>
}
