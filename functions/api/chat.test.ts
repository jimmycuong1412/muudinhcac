/**
 * /api/chat: kênh chung, chat riêng, số chưa đọc, xoá tin và luật PIN mặc định.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import * as overview from './chat/index';
import * as room from './chat/[with]';
import * as message from './chat/messages/[id]';
import { onRequestPost as adminPin } from './admin/profiles/[id]/pin';
import { onRequestPost as login } from './login';
import { onRequestPost as changePin } from './me/pin';
import { onRequestPost as createProfileHandler } from './profiles';
import { clearGameData, seedGameData, SOURCE } from '../_lib/test-seed-gamedata';
import { deleteProfile } from '../_lib/profile';

const db = env.DB;
type Handler = PagesFunction<{ DB: D1Database }>;

function call(handler: Handler, request: Request, params: Record<string, string> = {}): Promise<Response> {
  const ctx = { request, params, env: { DB: db } } as unknown as Parameters<Handler>[0];
  return Promise.resolve(handler(ctx));
}

const req = (method: string, token: string | null, body?: unknown, query = '') =>
  new Request(`http://x/api/chat${query}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });

interface Person {
  id: string;
  token: string;
}

async function person(name: string, pin = '5678'): Promise<Person> {
  const res = await call(
    createProfileHandler,
    new Request('http://x/api/profiles', { method: 'POST', body: JSON.stringify({ name, pin }) }),
  );
  const { token } = (await res.json()) as { token: string };
  const row = await db.prepare('SELECT id FROM profiles WHERE name = ?1').bind(name).first<{ id: string }>();
  return { id: row!.id, token };
}

interface Message {
  id: number;
  senderId: string;
  sender: string;
  mine: boolean;
  body: string;
  teamId: string | null;
  at: number;
  deleted: boolean;
}
interface RoomView {
  messages: Message[];
  deleted: number[];
  more: boolean;
  unread: number;
  now: number;
  blocked: string | null;
}
interface Overview {
  needsPin: boolean;
  unread: number;
  rooms: { with: string; name: string | null; unread: number }[];
  members: { id: string; name: string }[];
}

const send = (from: Person, to: string, body: string, teamId?: string) =>
  call(room.onRequestPost, req('POST', from.token, { body, teamId }), { with: to });
const read = (me: Person, to: string, query = '') =>
  call(room.onRequestGet, req('GET', me.token, undefined, query), { with: to });
const view = async (me: Person, to: string, query = '') => (await (await read(me, to, query)).json()) as RoomView;
const list = async (me: Person) => (await (await call(overview.onRequestGet, req('GET', me.token))).json()) as Overview;
const remove = (me: Person, id: number) => call(message.onRequestDelete, req('DELETE', me.token), { id: String(id) });
const sent = async (res: Promise<Response>) => ((await (await res).json()) as { message: Message }).message;
const bodies = (v: RoomView) => v.messages.map((m) => m.body);

/** Đẩy các tin đã gửi về quá khứ để không chạm giới hạn 5 tin / 10 giây. */
const calmDown = () => db.exec('UPDATE chat_messages SET created_at = created_at - 60000');

let lan: Person;
let binh: Person;
let chi: Person;

beforeEach(async () => {
  for (const table of ['chat_reads', 'chat_messages', 'sessions', 'profiles']) await db.exec(`DELETE FROM ${table}`);
  [lan, binh, chi] = [await person('Lan'), await person('Bình'), await person('Chi')];
});

describe('chat: quyền vào', () => {
  it('khách → 401 ở mọi API', async () => {
    const calls = [
      call(overview.onRequestGet, req('GET', null)),
      call(room.onRequestGet, req('GET', null), { with: 'all' }),
      call(room.onRequestPost, req('POST', null, { body: 'x' }), { with: 'all' }),
      call(message.onRequestDelete, req('DELETE', null), { id: '1' }),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(401);
  });

  it('người thứ ba không thấy và không xoá được tin riêng của hai người khác', async () => {
    const m = await sent(send(lan, binh.id, 'bí mật'));
    expect(bodies(await view(lan, binh.id))).toEqual(['bí mật']);
    expect(bodies(await view(binh, lan.id))).toEqual(['bí mật']);

    expect((await view(chi, lan.id)).messages).toEqual([]);
    expect((await view(chi, binh.id)).messages).toEqual([]);
    expect((await view(chi, 'all')).messages).toEqual([]);
    // Đoán tên phòng cũng không được: phần <với> phải là id một thành viên.
    for (const guess of [`${lan.id}:${binh.id}`, `${binh.id}:${lan.id}`]) {
      expect((await read(chi, guess)).status).toBe(404);
    }
    await db.prepare('UPDATE profiles SET is_admin = 1 WHERE id = ?1').bind(chi.id).run();
    expect((await remove(chi, m.id)).status).toBe(404);
    expect((await list(chi)).rooms.map((r) => r.with)).toEqual(['all']);
  });

  it('không nhắn cho chính mình hay người không tồn tại', async () => {
    expect((await send(lan, lan.id, 'x')).status).toBe(404);
    expect((await send(lan, 'khong-co', 'x')).status).toBe(404);
  });
});

describe('chat: gửi và nhận', () => {
  it('kênh chung: mọi người thấy, kèm tên người gửi và tin nào của mình', async () => {
    await send(lan, 'all', '  chào\ncả nhà  ');
    const [m] = (await view(binh, 'all')).messages;
    expect(m).toMatchObject({ sender: 'Lan', senderId: lan.id, mine: false, body: 'chào\ncả nhà', teamId: null, deleted: false });
    expect((await view(lan, 'all')).messages[0].mine).toBe(true);
  });

  it('từ chối tin rỗng, quá 500 ký tự hoặc sai kiểu', async () => {
    for (const body of ['', '   ', 'x'.repeat(501)]) expect((await send(lan, 'all', body)).status).toBe(400);
    expect((await call(room.onRequestPost, req('POST', lan.token, { body: 5 }), { with: 'all' })).status).toBe(400);
    expect((await send(lan, 'all', 'x'.repeat(500))).status).toBe(201);
  });

  it('chia sẻ đội: không cần lời nhắn, đội phải tồn tại', async () => {
    await seedGameData(db, 1000);
    const team = (SOURCE.meta_teams as { id: string }[])[0].id;
    expect(await sent(send(lan, 'all', '', team))).toMatchObject({ body: '', teamId: team });
    expect((await send(lan, 'all', '', 'khong-co')).status).toBe(400);
    await clearGameData(db);
  });

  it('tối đa 5 tin mỗi 10 giây, kể cả gửi cùng lúc; người khác không bị ảnh hưởng', async () => {
    const all = await Promise.all(Array.from({ length: 8 }, (_, i) => send(lan, i % 2 ? 'all' : binh.id, `t${i}`)));
    expect(all.filter((r) => r.status === 201)).toHaveLength(5);
    expect(all.filter((r) => r.status === 429)).toHaveLength(3);
    expect((await send(binh, 'all', 'ok')).status).toBe(201);
    await calmDown();
    expect((await send(lan, 'all', 'ok')).status).toBe(201);
  });

  it('?after= chỉ trả tin mới hơn; ?before= trả 50 tin cũ hơn', async () => {
    const insert = db.prepare("INSERT INTO chat_messages (room, sender_id, body, created_at) VALUES ('all', ?1, ?2, 1)");
    await db.batch(Array.from({ length: 120 }, (_, i) => insert.bind(lan.id, `t${i}`)));

    const latest = await view(binh, 'all');
    expect(bodies(latest)).toEqual(Array.from({ length: 50 }, (_, i) => `t${i + 70}`));
    expect(latest.more).toBe(true);

    const older = await view(binh, 'all', `?before=${latest.messages[0].id}`);
    expect(bodies(older)).toEqual(Array.from({ length: 50 }, (_, i) => `t${i + 20}`));
    const oldest = await view(binh, 'all', `?before=${older.messages[0].id}`);
    expect(oldest.messages).toHaveLength(20);
    expect(oldest.more).toBe(false);

    const last = latest.messages[49].id;
    expect((await view(binh, 'all', `?after=${last}`)).messages).toEqual([]);
    await send(lan, 'all', 'mới');
    expect(bodies(await view(binh, 'all', `?after=${last}`))).toEqual(['mới']);
  });
});

describe('chat: chưa đọc', () => {
  it('đếm từng cuộc trò chuyện, mở ra thì hết; tin của mình không tính', async () => {
    await send(lan, 'all', 'a');
    await send(lan, binh.id, 'b');
    await send(lan, binh.id, 'c');

    const before = await list(binh);
    expect(before.unread).toBe(3);
    expect(before.rooms).toEqual([
      { with: 'all', name: null, unread: 1 },
      { with: lan.id, name: 'Lan', unread: 2 },
    ]);
    expect((await list(lan)).unread).toBe(0);

    // Đang ở kênh chung thì số trả về là của những nơi khác.
    expect((await view(binh, 'all')).unread).toBe(2);
    expect((await list(binh)).unread).toBe(2);
    await view(binh, lan.id);
    expect((await list(binh)).unread).toBe(0);
  });

  it('xem tin cũ hơn không đánh dấu đã đọc; tin đã xoá không tính', async () => {
    const m = await sent(send(lan, 'all', 'a'));
    await view(binh, 'all', `?before=${m.id + 1}`);
    expect((await list(binh)).unread).toBe(1);
    await remove(lan, m.id);
    expect((await list(binh)).unread).toBe(0);
  });

  it('danh sách có đủ thành viên khác để bắt đầu nhắn, xếp cuộc mới nhất lên trước', async () => {
    await send(binh, lan.id, '1');
    await send(chi, lan.id, '2');
    const o = await list(lan);
    expect(o.members).toEqual([{ id: binh.id, name: 'Bình' }, { id: chi.id, name: 'Chi' }]);
    expect(o.rooms.map((r) => r.with)).toEqual(['all', chi.id, binh.id]);
  });
});

describe('chat: xoá tin', () => {
  it('chủ tin xoá: nội dung mất hẳn khỏi dữ liệu, người đang xem biết qua ?since=', async () => {
    const m = await sent(send(lan, 'all', 'lỡ tay'));
    const seen = await view(binh, 'all');
    expect((await remove(lan, m.id)).status).toBe(200);

    const next = await view(binh, 'all', `?after=${m.id}&since=${seen.now}`);
    expect(next.deleted).toEqual([m.id]);
    expect((await view(binh, 'all')).messages[0]).toMatchObject({ id: m.id, body: '', deleted: true });
    const row = await db.prepare('SELECT body, team_id FROM chat_messages WHERE id = ?1').bind(m.id).first();
    expect(row).toEqual({ body: '', team_id: null });
  });

  it('kênh chung: người khác không xoá được, admin thì được', async () => {
    const m = await sent(send(lan, 'all', 'x'));
    expect((await remove(binh, m.id)).status).toBe(403);
    await db.prepare('UPDATE profiles SET is_admin = 1 WHERE id = ?1').bind(binh.id).run();
    expect((await remove(binh, m.id)).status).toBe(200);
  });

  it('chat riêng: người nhận không xoá được tin của người gửi, kể cả là admin', async () => {
    const m = await sent(send(lan, binh.id, 'x'));
    await db.prepare('UPDATE profiles SET is_admin = 1 WHERE id = ?1').bind(binh.id).run();
    expect((await remove(binh, m.id)).status).toBe(403);
    expect((await remove(binh, 999999)).status).toBe(404);
  });

  it('xoá tài khoản thì mất cả tin đã gửi lẫn đã nhận', async () => {
    await send(lan, binh.id, 'x');
    await send(binh, lan.id, 'y');
    await send(lan, 'all', 'z');
    await deleteProfile(db, lan.id);
    expect((await view(binh, 'all')).messages).toEqual([]);
    expect((await list(binh)).rooms.map((r) => r.with)).toEqual(['all']);
    const left = await db.prepare('SELECT COUNT(*) AS n FROM chat_messages').first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});

describe('chat riêng và PIN mặc định', () => {
  it('còn PIN 1234: chỉ dùng được kênh chung', async () => {
    const moi = await person('Mới', '1234');
    expect((await list(moi)).needsPin).toBe(true);
    expect((await send(moi, 'all', 'chào')).status).toBe(201);
    expect((await read(moi, lan.id)).status).toBe(403);
    expect((await send(moi, lan.id, 'x')).status).toBe(403);
  });

  it('không gửi được cho người còn PIN 1234; họ đổi PIN xong thì được', async () => {
    const moi = await person('Mới', '1234');
    expect((await view(lan, moi.id)).blocked).toBe('Mới chưa bật chat riêng');
    const refused = await send(lan, moi.id, 'x');
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'Mới chưa bật chat riêng' });

    await call(changePin, req('POST', moi.token, { oldPin: '1234', newPin: '9999' }));
    expect((await list(moi)).needsPin).toBe(false);
    expect((await view(lan, moi.id)).blocked).toBeNull();
    expect((await send(lan, moi.id, 'x')).status).toBe(201);
  });

  it('bị đặt lại PIN về 1234 thì tin riêng cũ được giấu, kể cả số chưa đọc', async () => {
    await send(binh, lan.id, 'riêng tư');
    expect((await list(lan)).unread).toBe(1);
    await db.prepare('UPDATE profiles SET is_admin = 1 WHERE id = ?1').bind(chi.id).run();
    await call(adminPin, req('POST', chi.token, { pin: '1234' }), { id: lan.id });
    const res = await call(login, new Request('http://x', { method: 'POST', body: JSON.stringify({ name: 'Lan', pin: '1234' }) }));
    const again = { id: lan.id, token: ((await res.json()) as { token: string }).token };

    expect(await list(again)).toMatchObject({ needsPin: true, unread: 0, rooms: [{ with: 'all' }] });
    expect((await view(again, 'all')).unread).toBe(0);
    expect((await read(again, binh.id)).status).toBe(403);
  });
});
