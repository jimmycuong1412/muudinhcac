import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { hashPin, verifyPin } from './crypto';
import {
  normalizeName,
  createProfile,
  findByNameKey,
  recordFailedAttempt,
  resetFailedAttempts,
  isLocked,
  DuplicateNameError,
  LOCKOUT_MAX_FAILS,
  LOCKOUT_MS,
} from './profile';

const db = env.DB;

beforeEach(async () => {
  // Mỗi test bắt đầu với bảng trống để độc lập.
  await db.exec('DELETE FROM sessions');
  await db.exec('DELETE FROM profiles');
});

describe('normalizeName', () => {
  it('hạ chữ thường, bỏ dấu, xử lý đ → d', () => {
    expect(normalizeName('JimmyC')).toBe('jimmyc');
    expect(normalizeName('jimmyc')).toBe('jimmyc');
    expect(normalizeName('Triệu Vân')).toBe('trieu van');
    expect(normalizeName('Đặng艾')).toBe('dang艾'); // đ→d, giữ chữ Hán
  });

  it('"JimmyC" và "jimmyc" cho cùng name_key', () => {
    expect(normalizeName('JimmyC')).toBe(normalizeName('jimmyc'));
  });
});

describe('crypto: hashPin / verifyPin', () => {
  it('verifyPin đúng cho pin đúng, sai cho pin sai', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await hashPin('1234', salt);
    expect(await verifyPin('1234', salt, hash)).toBe(true);
    expect(await verifyPin('0000', salt, hash)).toBe(false);
  });

  it('cùng pin + salt khác → hash khác', async () => {
    const saltA = crypto.getRandomValues(new Uint8Array(16));
    const saltB = crypto.getRandomValues(new Uint8Array(16));
    const hashA = await hashPin('1234', saltA);
    const hashB = await hashPin('1234', saltB);
    expect(hashA).not.toBe(hashB);
  });

  it('cùng pin + cùng salt → hash giống nhau (ổn định)', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hashA = await hashPin('1234', salt);
    const hashB = await hashPin('1234', salt);
    expect(hashA).toBe(hashB);
  });
});

describe('createProfile', () => {
  it('tạo "JimmyC" rồi "jimmyc" → cái thứ hai bị từ chối trùng name_key', async () => {
    await createProfile(db, { displayName: 'JimmyC', pin: '1234' });
    await expect(
      createProfile(db, { displayName: 'jimmyc', pin: '5678' }),
    ).rejects.toBeInstanceOf(DuplicateNameError);

    // Chỉ có đúng một profile trong DB.
    const row = await db.prepare('SELECT COUNT(*) AS n FROM profiles').first<{ n: number }>();
    expect(row?.n).toBe(1);
  });

  it('profile tạo ra có thể tìm bằng name_key chuẩn hoá và verify được pin', async () => {
    await createProfile(db, { displayName: 'Triệu Vân', pin: '4321' });
    const found = await findByNameKey(db, normalizeName('trieu van'));
    expect(found).not.toBeNull();
    expect(found!.name).toBe('Triệu Vân');
    expect(await verifyPin('4321', found!.pin_salt, found!.pin_hash)).toBe(true);
    expect(await verifyPin('0000', found!.pin_salt, found!.pin_hash)).toBe(false);
  });
});

describe('lockout', () => {
  it('sai 5 lần → bị khoá, locked_until được đặt ~15 phút', async () => {
    const p = await createProfile(db, { displayName: 'Khoa', pin: '1111' });

    let row = await findByNameKey(db, p.name_key);
    for (let i = 0; i < LOCKOUT_MAX_FAILS; i++) {
      expect(isLocked(row!, Date.now())).toBe(false); // chưa khoá cho tới lần thứ 5
      await recordFailedAttempt(db, row!.id);
      row = await findByNameKey(db, p.name_key);
    }

    expect(row!.failed_count).toBe(LOCKOUT_MAX_FAILS);
    expect(row!.locked_until).not.toBeNull();
    const now = Date.now();
    expect(isLocked(row!, now)).toBe(true);
    // locked_until xấp xỉ now + LOCKOUT_MS (cho sai số thực thi).
    expect(row!.locked_until!).toBeGreaterThan(now + LOCKOUT_MS - 5000);
    expect(row!.locked_until!).toBeLessThanOrEqual(now + LOCKOUT_MS + 5000);
  });

  it('vào đúng (reset) → bộ đếm về 0 và hết khoá', async () => {
    const p = await createProfile(db, { displayName: 'Reset', pin: '2222' });
    for (let i = 0; i < LOCKOUT_MAX_FAILS; i++) {
      await recordFailedAttempt(db, p.id);
    }
    let row = await findByNameKey(db, p.name_key);
    expect(isLocked(row!, Date.now())).toBe(true);

    await resetFailedAttempts(db, p.id);
    row = await findByNameKey(db, p.name_key);
    expect(row!.failed_count).toBe(0);
    expect(row!.locked_until).toBeNull();
    expect(isLocked(row!, Date.now())).toBe(false);
  });

  it('sau khi hết thời gian khoá, isLocked trả false', async () => {
    const p = await createProfile(db, { displayName: 'Expire', pin: '3333' });
    for (let i = 0; i < LOCKOUT_MAX_FAILS; i++) {
      await recordFailedAttempt(db, p.id);
    }
    const row = await findByNameKey(db, p.name_key);
    expect(row!.locked_until).not.toBeNull();
    // Mô phỏng "đã qua cửa sổ khoá": now sau locked_until.
    const afterWindow = row!.locked_until! + 1;
    expect(isLocked(row!, afterWindow)).toBe(false);
  });
});
