/**
 * Captcha Cloudflare Turnstile cho việc tạo profile.
 *
 * TURNSTILE_SITE_KEY là khoá công khai (wrangler.toml [vars]); TURNSTILE_SECRET_KEY
 * là khoá bí mật (nạp bằng `wrangler pages secret put`, KHÔNG ghi vào repo).
 * Chỉ bật khi có ĐỦ cả hai; thiếu một thì coi như chưa cấu hình.
 */
export interface TurnstileEnv {
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export function captchaSiteKey(env: TurnstileEnv): string | null {
  return env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY ? env.TURNSTILE_SITE_KEY : null;
}

/** 'unavailable' = không hỏi được Cloudflare: từ chối tạo, không cho qua. */
export async function verifyCaptcha(secret: string, token: string): Promise<'ok' | 'failed' | 'unavailable'> {
  try {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }).toString(),
    });
    if (!res.ok) return 'unavailable';
    const body = (await res.json()) as { success?: boolean };
    return body.success === true ? 'ok' : 'failed';
  } catch {
    return 'unavailable';
  }
}
