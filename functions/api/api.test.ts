/**
 * Test API profile (mục 8) — chạy trong @cloudflare/vitest-pool-workers với D1 thật.
 *
 * Gọi trực tiếp các handler onRequest* với context { request, env } (như Pages
 * Functions gọi), dùng env.DB từ cloudflare:test. Migration đã áp trong
 * functions/_lib/test-apply-migrations.ts (beforeAll).
 *
 * Bao gồm cả các test carry-over từ review Task 14:
 *  - thứ tự khoá (isLocked trước verifyPin),
 *  - reset khi hết cửa sổ khoá (gõ sai 1 lần không bị khoá lại),
 *  - lỗi giống nhau cho sai-tên / sai-pin,
 *  - validation đầu vào (tên rỗng, pin không 4 số),
 *  - quy đổi polarity kho (round-trip) + loại id rác.
 */
import { env } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { onRequestGet as signupConfigGet, onRequestPost as createProfileHandler } from './profiles';
import { onRequestPost as loginHandler } from './login';
import { onRequestPost as logoutHandler } from './logout';
import { onRequestGet as meGet, onRequestDelete as meDelete } from './me';
import { onRequestGet as inventoryGet, onRequestPut as inventoryPut } from './me/inventory';
import { onRequestGet as teamSetsGet, onRequestPut as teamSetsPut } from './me/team-sets';
import { onRequestPost as pinHandler } from './me/pin';

import { recordFailedAttempt } from '../_lib/profile';
import { ForbiddenError, requireAdmin, UnauthorizedError } from '../_lib/auth';
import { getValidIds } from '../_lib/gamedata';
import { seedGameData } from '../_lib/test-seed-gamedata';
import { ownedToMissing, missingToOwned, keepValidIds } from '../_lib/inventory';

const db = env.DB;

let GENERAL_IDS: ReadonlySet<string>;
let TACTIC_IDS: ReadonlySet<string>;

beforeAll(async () => {
  await seedGameData(db, Date.now());
  ({ generals: GENERAL_IDS, tactics: TACTIC_IDS } = await getValidIds(db));
});

// ---- tiện ích gọi handler --------------------------------------------------

// Mỗi handler là một PagesFunction. Trong test ta chỉ cần { request, env };
// các field còn lại của EventContext (waitUntil, next, ...) được stub để khớp kiểu.
type Handler = PagesFunction<{ DB: D1Database }>;

function call(handler: Handler, request: Request, vars: Record<string, string> = {}): Promise<Response> {
  const ctx = {
    request,
    env: { ...(env as unknown as { DB: D1Database }), ...vars },
    params: {},
    data: {},
    functionPath: new URL(request.url).pathname,
    waitUntil: () => {},
    passThroughOnException: () => {},
    next: () => Promise.resolve(new Response(null, { status: 404 })),
  } as unknown as Parameters<Handler>[0];
  return Promise.resolve(handler(ctx));
}

function jsonReq(url: string, method: string, body?: unknown, token?: string): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createProfile(name: string, pin: string): Promise<string> {
  const res = await call(createProfileHandler, jsonReq('http://x/api/profiles', 'POST', { name, pin }));
  expect(res.status).toBe(201);
  const data = (await res.json()) as { token: string };
  return data.token;
}

beforeEach(async () => {
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
});

// ---------------------------------------------------------------------------
// 1. tạo → login trả token
// ---------------------------------------------------------------------------
describe('tạo profile + login', () => {
  it('tạo profile trả token (201)', async () => {
    const token = await createProfile('JimmyC', '1234');
    expect(token).toMatch(/^[0-9a-f]{64}$/); // 32 byte hex
  });

  it('login đúng name+pin trả token', async () => {
    await createProfile('JimmyC', '1234');
    const res = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'jimmyc', pin: '1234' }));
    expect(res.status).toBe(200);
    const data = (await res.json()) as { token: string };
    expect(data.token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('tạo profile chỉ với tên thì PIN mặc định là 1234', async () => {
    const created = await call(createProfileHandler, jsonReq('http://x/api/profiles', 'POST', { name: 'ChiCoTen' }));
    expect(created.status).toBe(201);
    const res = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'ChiCoTen', pin: '1234' }));
    expect(res.status).toBe(200);
  });

  it('trùng tên (không phân biệt hoa/thường) → 409', async () => {
    await createProfile('JimmyC', '1234');
    const res = await call(createProfileHandler, jsonReq('http://x/api/profiles', 'POST', { name: 'jimmyc' }));
    expect(res.status).toBe(409);
  });
});

// ---------------------------------------------------------------------------
// 2. sai pin 5 lần → lần 6 báo đang khoá (kể cả khi lần 6 dùng pin ĐÚNG)
// ---------------------------------------------------------------------------
describe('khoá sau 5 lần sai', () => {
  it('sai pin 5 lần → lần 6 (dù đúng pin) vẫn báo đang khoá', async () => {
    await createProfile('Locky', '1234');
    for (let i = 0; i < 5; i++) {
      const res = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'Locky', pin: '0000' }));
      expect(res.status).toBe(401); // sai pin → lỗi chung
    }
    // Lần 6 với PIN ĐÚNG — phải bị chặn vì đang khoá (isLocked trước verifyPin).
    const res6 = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'Locky', pin: '1234' }));
    expect(res6.status).toBe(429);
    const data = (await res6.json()) as { locked: boolean; remainingMs: number };
    expect(data.locked).toBe(true);
    expect(data.remainingMs).toBeGreaterThan(0);
  });

  it('CARRY-OVER: hết cửa sổ khoá rồi gõ SAI 1 lần → KHÔNG bị khoá lại tức thì', async () => {
    const token = await createProfile('Waited', '1234');
    // Khoá profile: ghi nhận 5 lần sai.
    const prof = await db.prepare('SELECT id FROM profiles WHERE name_key = ?1').bind('waited').first<{ id: string }>();
    for (let i = 0; i < 5; i++) await recordFailedAttempt(db, prof!.id);
    // Giả lập "đã qua cửa sổ khoá": đặt locked_until về quá khứ, failed_count vẫn 5.
    await db.prepare('UPDATE profiles SET locked_until = ?2 WHERE id = ?1').bind(prof!.id, Date.now() - 1000).run();

    // Gõ SAI 1 lần sau khi hết khoá: phải là lỗi pin (401), KHÔNG phải khoá (429).
    const res = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'Waited', pin: '0000' }));
    expect(res.status).toBe(401); // không bị re-lock tức thì

    // Và failed_count sau đó phải là 1 (đã reset về 0 rồi +1), không phải 6.
    const row = await db.prepare('SELECT failed_count, locked_until FROM profiles WHERE id = ?1').bind(prof!.id).first<{ failed_count: number; locked_until: number | null }>();
    expect(row!.failed_count).toBe(1);
    expect(row!.locked_until).toBeNull(); // chưa đạt 5 nên chưa khoá lại

    // Và vẫn còn đủ lượt: pin ĐÚNG ngay sau đó phải vào được.
    const ok = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'Waited', pin: '1234' }));
    expect(ok.status).toBe(200);
    void token;
  });
});

// ---------------------------------------------------------------------------
// 3. lỗi giống nhau cho sai-tên vs sai-pin (chống enumeration)
// ---------------------------------------------------------------------------
describe('chống user enumeration', () => {
  it('sai TÊN và sai PIN trả CÙNG message + CÙNG status', async () => {
    await createProfile('RealName', '1234');

    const wrongPin = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'RealName', pin: '0000' }));
    const wrongName = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'NoSuchName', pin: '0000' }));

    expect(wrongPin.status).toBe(401);
    expect(wrongName.status).toBe(wrongPin.status);
    const a = (await wrongPin.json()) as { error: string };
    const b = (await wrongName.json()) as { error: string };
    expect(a.error).toBe(b.error);
  });
});

// ---------------------------------------------------------------------------
// 4. validation đầu vào
// ---------------------------------------------------------------------------
describe('validation đầu vào (tạo profile)', () => {
  it('tên rỗng → 400', async () => {
    const res = await call(createProfileHandler, jsonReq('http://x/api/profiles', 'POST', { name: '', pin: '1234' }));
    expect(res.status).toBe(400);
  });
  it('tên 1 ký tự → 400', async () => {
    const res = await call(createProfileHandler, jsonReq('http://x/api/profiles', 'POST', { name: 'a', pin: '1234' }));
    expect(res.status).toBe(400);
  });
  it('pin không phải 4 chữ số → 400', async () => {
    for (const pin of ['123', '12345', 'abcd', '12a4', '', null]) {
      const res = await call(createProfileHandler, jsonReq('http://x/api/profiles', 'POST', { name: 'ValidName', pin }));
      expect(res.status).toBe(400);
    }
  });
});

// ---------------------------------------------------------------------------
// 5. token sai → 401 trên các route /me/*
// ---------------------------------------------------------------------------
describe('xác thực phiên', () => {
  it('GET /me không token → 401', async () => {
    const res = await call(meGet, jsonReq('http://x/api/me', 'GET'));
    expect(res.status).toBe(401);
  });
  it('GET /me token rác → 401', async () => {
    const res = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, 'deadbeef'));
    expect(res.status).toBe(401);
  });
  it('GET /me token hợp lệ → 200 + đúng tên', async () => {
    const token = await createProfile('Mee', '1234');
    const res = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, token));
    expect(res.status).toBe(200);
    const data = (await res.json()) as { name: string };
    expect(data.name).toBe('Mee');
  });
  it('logout rồi dùng lại token cũ → 401', async () => {
    const token = await createProfile('ByeBye', '1234');
    const out = await call(logoutHandler, jsonReq('http://x/api/logout', 'POST', undefined, token));
    expect(out.status).toBe(200);
    const res = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, token));
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// 6. PUT /me/inventory với id rác → bị loại; polarity round-trip
// ---------------------------------------------------------------------------
describe('kho (inventory)', () => {
  it('tài khoản mới được chọn sẵn tất cả tướng và chiến pháp', async () => {
    const token = await createProfile('NewUser', '1234');
    const get = await call(inventoryGet, jsonReq('http://x/api/me/inventory', 'GET', undefined, token));
    expect(await get.json()).toEqual({ generals: [], tactics: [] }); // THIẾU rỗng = có hết
  });

  it('id rác bị loại khi đọc lại', async () => {
    const token = await createProfile('InvUser', '1234');
    const realGen = [...GENERAL_IDS][0];
    // Gửi theo chiều THIẾU: "thiếu" realGen + 1 id rác.
    const put = await call(inventoryPut, jsonReq('http://x/api/me/inventory', 'PUT', {
      generals: [realGen, 'rac-khong-ton-tai-xxx'],
      tactics: ['tactic-rac-yyy'],
    }, token));
    expect(put.status).toBe(200);

    // Đọc lại: missing chỉ còn id thật, id rác biến mất.
    const get = await call(inventoryGet, jsonReq('http://x/api/me/inventory', 'GET', undefined, token));
    const data = (await get.json()) as { generals: string[]; tactics: string[] };
    expect(data.generals).toContain(realGen);
    expect(data.generals).not.toContain('rac-khong-ton-tai-xxx');
    expect(data.tactics).not.toContain('tactic-rac-yyy');
    // Mọi id trả về đều phải thuộc tập hợp lệ.
    for (const id of data.generals) expect(GENERAL_IDS.has(id)).toBe(true);
    for (const id of data.tactics) expect(TACTIC_IDS.has(id)).toBe(true);
  });

  it('round-trip polarity: PUT missing rỗng → sở hữu hết → GET missing rỗng', async () => {
    const token = await createProfile('AllOwner', '1234');
    const put = await call(inventoryPut, jsonReq('http://x/api/me/inventory', 'PUT', { generals: [], tactics: [] }, token));
    expect(put.status).toBe(200);
    const get = await call(inventoryGet, jsonReq('http://x/api/me/inventory', 'GET', undefined, token));
    const data = (await get.json()) as { generals: string[]; tactics: string[] };
    expect(data.generals).toEqual([]); // không thiếu gì = sở hữu hết
    expect(data.tactics).toEqual([]);
  });

  it('round-trip: missing một tướng cụ thể giữ nguyên qua PUT/GET', async () => {
    const token = await createProfile('PartialOwner', '1234');
    const missingGen = [...GENERAL_IDS][0];
    await call(inventoryPut, jsonReq('http://x/api/me/inventory', 'PUT', { generals: [missingGen], tactics: [] }, token));
    const get = await call(inventoryGet, jsonReq('http://x/api/me/inventory', 'GET', undefined, token));
    const data = (await get.json()) as { generals: string[] };
    expect(data.generals).toEqual([missingGen]);
  });
});

// ---------------------------------------------------------------------------
// 7. không sửa được profile người khác (chỉ chủ phiên)
// ---------------------------------------------------------------------------
describe('chỉ sửa được profile của chính mình', () => {
  it('token của A không đọc/sửa được dữ liệu của B', async () => {
    const tokenA = await createProfile('UserA', '1111');
    const tokenB = await createProfile('UserB', '2222');

    // A đặt kho (thiếu 1 tướng), B đặt kho khác.
    const genA = [...GENERAL_IDS][0];
    const genB = [...GENERAL_IDS][1];
    await call(inventoryPut, jsonReq('http://x/api/me/inventory', 'PUT', { generals: [genA], tactics: [] }, tokenA));
    await call(inventoryPut, jsonReq('http://x/api/me/inventory', 'PUT', { generals: [genB], tactics: [] }, tokenB));

    // Mỗi token chỉ thấy kho của chính nó (id lấy từ phiên, không từ client).
    const meA = (await (await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, tokenA))).json()) as { name: string; inventory: { generals: string[] } };
    const meB = (await (await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, tokenB))).json()) as { name: string; inventory: { generals: string[] } };
    expect(meA.name).toBe('UserA');
    expect(meB.name).toBe('UserB');
    expect(meA.inventory.generals).toEqual([genA]);
    expect(meB.inventory.generals).toEqual([genB]);
  });

  it('token không hợp lệ không PUT được inventory → 401', async () => {
    const res = await call(inventoryPut, jsonReq('http://x/api/me/inventory', 'PUT', { generals: [], tactics: [] }, 'badtoken'));
    expect(res.status).toBe(401);
  });

  it('xoá profile → phiên hết hiệu lực (CASCADE) → token cũ 401', async () => {
    const token = await createProfile('DelMe', '1234');
    const del = await call(meDelete, jsonReq('http://x/api/me', 'DELETE', undefined, token));
    expect(del.status).toBe(200);
    const res = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, token));
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// 8. team-sets + đổi pin
// ---------------------------------------------------------------------------
describe('team-sets', () => {
  it('PUT rồi GET trả lại đúng dữ liệu', async () => {
    const token = await createProfile('TSUser', '1234');
    const sets = [{ name: 'Bộ khai hoang', teams: [] }];
    const put = await call(teamSetsPut, jsonReq('http://x/api/me/team-sets', 'PUT', { teamSets: sets }, token));
    expect(put.status).toBe(200);
    const get = await call(teamSetsGet, jsonReq('http://x/api/me/team-sets', 'GET', undefined, token));
    const data = (await get.json()) as { teamSets: unknown };
    expect(data.teamSets).toEqual(sets);
  });

  it('team-sets quá lớn (>64KB) → 413', async () => {
    const token = await createProfile('BigTS', '1234');
    const big = 'x'.repeat(70 * 1024);
    const res = await call(teamSetsPut, jsonReq('http://x/api/me/team-sets', 'PUT', { teamSets: big }, token));
    expect(res.status).toBe(413);
  });
});

describe('đổi passkey', () => {
  it('đúng pin cũ → đổi được, login bằng pin mới', async () => {
    const token = await createProfile('PinUser', '1234');
    const res = await call(pinHandler, jsonReq('http://x/api/me/pin', 'POST', { oldPin: '1234', newPin: '5678' }, token));
    expect(res.status).toBe(200);
    const login = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'PinUser', pin: '5678' }));
    expect(login.status).toBe(200);
  });

  it('sai pin cũ → 401, không đổi', async () => {
    const token = await createProfile('PinUser2', '1234');
    const res = await call(pinHandler, jsonReq('http://x/api/me/pin', 'POST', { oldPin: '0000', newPin: '5678' }, token));
    expect(res.status).toBe(401);
    // Pin cũ vẫn còn tác dụng.
    const login = await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'PinUser2', pin: '1234' }));
    expect(login.status).toBe(200);
  });

  it('newPin không 4 số → 400', async () => {
    const token = await createProfile('PinUser3', '1234');
    const res = await call(pinHandler, jsonReq('http://x/api/me/pin', 'POST', { oldPin: '1234', newPin: '12' }, token));
    expect(res.status).toBe(400);
  });

  it('I1: sai oldPin 5 lần → bị khoá (429), không còn là pin-oracle vô hạn', async () => {
    const token = await createProfile('OracleGuard', '1234');
    for (let i = 0; i < 4; i++) {
      const r = await call(pinHandler, jsonReq('http://x/api/me/pin', 'POST', { oldPin: '0000', newPin: '5678' }, token));
      expect(r.status).toBe(401); // 4 lần đầu: sai pin
    }
    // Lần thứ 5 sai → đạt ngưỡng khoá → 429.
    const fifth = await call(pinHandler, jsonReq('http://x/api/me/pin', 'POST', { oldPin: '0000', newPin: '5678' }, token));
    expect(fifth.status).toBe(429);
    // Khi đã khoá, kể cả oldPin ĐÚNG cũng bị chặn (isLocked trước verifyPin).
    const whileLocked = await call(pinHandler, jsonReq('http://x/api/me/pin', 'POST', { oldPin: '1234', newPin: '5678' }, token));
    expect(whileLocked.status).toBe(429);
    const data = (await whileLocked.json()) as { locked: boolean };
    expect(data.locked).toBe(true);
  });

  it('I2: đổi pin thành công → phiên KHÁC bị thu hồi, phiên hiện tại vẫn sống', async () => {
    await createProfile('MultiSession', '1234');
    // Hai phiên độc lập của cùng profile (hai lần login).
    const s1 = ((await (await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'MultiSession', pin: '1234' }))).json()) as { token: string }).token;
    const s2 = ((await (await call(loginHandler, jsonReq('http://x/api/login', 'POST', { name: 'MultiSession', pin: '1234' }))).json()) as { token: string }).token;

    // Dùng s1 để đổi pin.
    const change = await call(pinHandler, jsonReq('http://x/api/me/pin', 'POST', { oldPin: '1234', newPin: '5678' }, s1));
    expect(change.status).toBe(200);

    // s1 (phiên hiện tại) vẫn dùng được.
    const meS1 = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, s1));
    expect(meS1.status).toBe(200);
    // s2 (phiên khác) bị thu hồi → 401.
    const meS2 = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, s2));
    expect(meS2.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// 9. unit test helper polarity kho
// ---------------------------------------------------------------------------
describe('inventory helper (polarity)', () => {
  const all = ['a', 'b', 'c', 'd'];
  it('ownedToMissing: missing = all \\ owned', () => {
    expect(ownedToMissing(all, ['a', 'c']).sort()).toEqual(['b', 'd']);
    expect(ownedToMissing(all, all)).toEqual([]);
    expect(ownedToMissing(all, []).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('missingToOwned: owned = all \\ missing, id rác bị bỏ', () => {
    expect(missingToOwned(all, ['b', 'd']).sort()).toEqual(['a', 'c']);
    expect(missingToOwned(all, ['b', 'zzz-rac']).sort()).toEqual(['a', 'c', 'd']);
    expect(missingToOwned(all, []).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('round-trip owned → missing → owned ổn định', () => {
    const owned = ['a', 'd'];
    const missing = ownedToMissing(all, owned);
    expect(missingToOwned(all, missing).sort()).toEqual(owned.slice().sort());
  });
  it('keepValidIds bỏ id rác và id trùng', () => {
    const set = new Set(all);
    expect(keepValidIds(set, ['a', 'a', 'x', 'c']).sort()).toEqual(['a', 'c']);
  });
});

// ---------------------------------------------------------------------------
// 10. cờ admin: requireAdmin + /api/me trả isAdmin
// ---------------------------------------------------------------------------
describe('cờ admin', () => {
  async function makeAdmin(nameKey: string): Promise<void> {
    await db.prepare('UPDATE profiles SET is_admin = 1 WHERE name_key = ?1').bind(nameKey).run();
  }
  const adminReq = (token?: string) => jsonReq('http://x/api/admin', 'GET', undefined, token);

  it('requireAdmin không token → UnauthorizedError', async () => {
    await expect(requireAdmin(adminReq(), env)).rejects.toThrow(UnauthorizedError);
  });

  it('requireAdmin với profile thường → ForbiddenError', async () => {
    const token = await createProfile('Normie', '1234');
    await expect(requireAdmin(adminReq(token), env)).rejects.toThrow(ForbiddenError);
  });

  it('requireAdmin với profile admin → trả profile', async () => {
    const token = await createProfile('Boss', '1234');
    await makeAdmin('boss');
    const profile = await requireAdmin(adminReq(token), env);
    expect(profile.name).toBe('Boss');
    expect(profile.is_admin).toBe(1);
  });

  it('GET /me trả isAdmin:false cho profile thường', async () => {
    const token = await createProfile('Normie', '1234');
    const res = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, token));
    const data = (await res.json()) as { isAdmin: boolean };
    expect(data.isAdmin).toBe(false);
  });

  it('GET /me trả isAdmin:true cho profile admin', async () => {
    const token = await createProfile('Boss', '1234');
    await makeAdmin('boss');
    const res = await call(meGet, jsonReq('http://x/api/me', 'GET', undefined, token));
    const data = (await res.json()) as { isAdmin: boolean };
    expect(data.isAdmin).toBe(true);
  });
});

describe('captcha khi tạo profile (Turnstile)', () => {
  const keys = { TURNSTILE_SITE_KEY: 'site-key', TURNSTILE_SECRET_KEY: 'secret-key' };
  const create = (body: Record<string, unknown>, vars: Record<string, string> = keys) =>
    call(createProfileHandler, jsonReq('http://x/api/profiles', 'POST', { name: 'Capt', pin: '1234', ...body }), vars);
  const profileCount = async () =>
    (await db.prepare('SELECT COUNT(*) AS n FROM profiles').first<{ n: number }>())!.n;
  const siteverify = (success: boolean) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success })));

  afterEach(() => vi.restoreAllMocks());

  it('chỉ bật khi có đủ cả hai khoá; không bao giờ trả khoá bí mật ra ngoài', async () => {
    const config = async (vars: Record<string, string>) =>
      (await call(signupConfigGet, new Request('http://x/api/profiles'), vars)).json();
    expect(await config(keys)).toEqual({ turnstileSiteKey: 'site-key' });
    expect(await config({})).toEqual({ turnstileSiteKey: null });
    expect(await config({ TURNSTILE_SITE_KEY: 'site-key' })).toEqual({ turnstileSiteKey: null });
    expect(await config({ TURNSTILE_SECRET_KEY: 'secret-key' })).toEqual({ turnstileSiteKey: null });
    // Thiếu khoá thì tạo profile như cũ, không đòi captcha.
    expect((await create({}, { TURNSTILE_SECRET_KEY: 'secret-key' })).status).toBe(201);
  });

  it('thiếu mã captcha → 400, không hỏi Cloudflare, không tạo profile', async () => {
    const spy = siteverify(true);
    expect((await create({})).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
    expect(await profileCount()).toBe(0);
  });

  it('mã sai → 400; mã đúng → tạo được, gửi đúng khoá bí mật và mã đi kiểm', async () => {
    siteverify(false);
    expect((await create({ captchaToken: 'bad' })).status).toBe(400);
    expect(await profileCount()).toBe(0);

    vi.restoreAllMocks();
    const spy = siteverify(true);
    expect((await create({ captchaToken: 'good' })).status).toBe(201);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const sent = new URLSearchParams(String((init as RequestInit).body));
    expect([sent.get('secret'), sent.get('response')]).toEqual(['secret-key', 'good']);
  });

  it('không gọi được Cloudflare → 503, không tạo profile', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect((await create({ captchaToken: 'good' })).status).toBe(503);
    expect(await profileCount()).toBe(0);
  });
});
