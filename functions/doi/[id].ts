/** /doi/:id: link chia sẻ một đội meta, xem trước mang tên đội rồi chuyển vào /#/doi/:id. */
import { redirectTo, sharePage } from '../_lib/share-page';

interface Env {
  DB: D1Database;
}

interface Team {
  nameVi: string;
  season: number;
  tier: string;
  members: { generalNameVi: string }[];
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = String(params.id);
  const target = `/#/doi/${encodeURIComponent(id)}`;
  const row = await env.DB.prepare('SELECT data FROM meta_teams WHERE id = ?1').bind(id).first<{ data: string }>();
  if (!row) return redirectTo(target);

  const team = JSON.parse(row.data) as Team;
  return sharePage(request, {
    title: `Đội ${team.nameVi} – ${team.tier}, S${team.season}`,
    description: team.members.map((m) => m.generalNameVi).join(', '),
    target,
  });
};
