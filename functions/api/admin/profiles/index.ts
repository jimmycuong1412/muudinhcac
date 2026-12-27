/** GET /api/admin/profiles — danh sách profile cho admin. Không bao giờ trả salt, hash hay token. */
import { adminRoute, json } from '../../../_lib/http';
import { isLocked, type ProfileRow } from '../../../_lib/profile';

interface Env {
  DB: D1Database;
}

const count = (value: string): number => {
  try {
    const list = JSON.parse(value) as unknown;
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
};

export const onRequestGet = adminRoute<Env>(async ({ env }, admin) => {
  const res = await env.DB.prepare('SELECT * FROM profiles ORDER BY is_owner DESC, is_admin DESC, name_key').all<ProfileRow>();
  const now = Date.now();
  const profiles = (res.results ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    generals: count(p.owned_generals),
    tactics: count(p.owned_tactics),
    locked: isLocked(p, now),
    isAdmin: p.is_admin === 1,
    isOwner: p.is_owner === 1,
    isSelf: p.id === admin.id,
  }));
  return json({ profiles });
});
