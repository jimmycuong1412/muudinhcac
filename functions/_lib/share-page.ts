/**
 * Trang nhỏ cho link chia sẻ (/nho-ghep/:id, /doi/:id).
 *
 * Trang chính định tuyến bằng dấu # mà ứng dụng nhắn tin không gửi phần sau dấu # lên máy chủ,
 * nên chúng không biết link nói về gì. Trang này có mô tả xem trước riêng, rồi trình duyệt chuyển
 * vào `target`. Không cần đăng nhập.
 */
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Thứ được chia sẻ không còn: vào thẳng trang, ở đó báo lỗi. */
export const redirectTo = (target: string) => new Response(null, { status: 302, headers: { Location: target } });

/**
 * `target` là đường dẫn trong trang, id trong đó phải qua encodeURIComponent.
 * Messenger không hiện dòng mô tả, nên điều quan trọng đặt ở `title`.
 */
export function sharePage(request: Request, page: { title: string; description: string; target: string }): Response {
  const { origin, pathname, search } = new URL(request.url);
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const meta = (property: string, content: string) => `<meta property="${property}" content="${content}" />`;

  const html = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    ${meta('og:type', 'website')}
    ${meta('og:site_name', 'Mưu Định Các')}
    ${meta('og:locale', 'vi_VN')}
    ${meta('og:url', escapeHtml(origin + pathname + search))}
    ${meta('og:title', title)}
    ${meta('og:description', description)}
    ${meta('og:image', `${escapeHtml(origin)}/og-v2.jpg`)}
    ${meta('og:image:width', '1200')}
    ${meta('og:image:height', '630')}
    <meta name="twitter:card" content="summary_large_image" />
  </head>
  <body style="background:#0f1115;color:#e8eaed;font-family:system-ui,sans-serif">
    <p><a href="${page.target}" style="color:inherit">${title}</a></p>
    <script>location.replace(${JSON.stringify(page.target)})</script>
  </body>
</html>
`;
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
