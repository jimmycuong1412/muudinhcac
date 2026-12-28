/** /nho-ghep/:id: link chia sẻ một phiếu nhờ, xem trước mang tên người nhờ rồi chuyển vào /#/nho-ghep/:id. */
import { findRequest } from '../_lib/help';
import { redirectTo, sharePage } from '../_lib/share-page';

interface Env {
  DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = String(params.id);
  const target = `/#/nho-ghep/${encodeURIComponent(id)}`;
  const help = await findRequest(env.DB, id);
  const owner =
    help && (await env.DB.prepare('SELECT name FROM profiles WHERE id = ?1').bind(help.owner_id).first<{ name: string }>());
  if (!owner) return redirectTo(target);

  return sharePage(request, {
    title: `Hãy giúp ${owner.name} ghép đội`,
    description: 'Mưu Định Các – Đội hình meta Mưu Định Thiên Hạ',
    target,
  });
};
