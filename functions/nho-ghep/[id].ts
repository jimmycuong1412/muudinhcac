/**
 * /nho-ghep/:id: link chia sẻ một phiếu nhờ.
 *
 * Trang chính định tuyến bằng dấu # mà ứng dụng nhắn tin không gửi phần sau dấu # lên máy chủ,
 * nên chúng không biết link nói về phiếu nào. Đường dẫn này trả trang nhỏ có mô tả xem trước
 * mang tên người nhờ, rồi trình duyệt chuyển vào /#/nho-ghep/:id. Không cần đăng nhập.
 */
import { findRequest } from '../_lib/help';

interface Env {
  DB: D1Database;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c]);

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = String(params.id);
  const target = `/#/nho-ghep/${encodeURIComponent(id)}`;
  const help = await findRequest(env.DB, id);
  const owner =
    help && (await env.DB.prepare('SELECT name FROM profiles WHERE id = ?1').bind(help.owner_id).first<{ name: string }>());
  // Phiếu đã xoá: vào thẳng trang, ở đó báo lỗi.
  if (!owner) return new Response(null, { status: 302, headers: { Location: target } });

  const { origin, pathname, search } = new URL(request.url);
  // Lời mời nằm ở tiêu đề vì Messenger không hiện dòng mô tả.
  const title = escapeHtml(`Hãy giúp ${owner.name} ghép đội`);
  const description = 'Mưu Định Các – Đội hình meta Mưu Định Thiên Hạ';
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
    <p><a href="${target}" style="color:inherit">${title}</a></p>
    <script>location.replace(${JSON.stringify(target)})</script>
  </body>
</html>
`;
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
};
