/**
 * Client API gõ kiểu cho các endpoint profile (Task 15).
 *
 * - Giữ token trong localStorage (khoá `tb_token`), gắn `Authorization: Bearer`
 *   cho mọi lệnh cần phiên.
 * - Non-2xx → ném ApiError mang theo status + message máy chủ. Riêng 429 (đang
 *   khoá) còn mang `locked` và `remainingMs` để UI đếm ngược.
 * - KHÔNG BAO GIỜ log pin hay token.
 *
 * Chiều kho: API trao đổi id CÒN THIẾU (id profile KHÔNG sở hữu). Server tự quy
 * đổi sang/ từ sở hữu. Client giữ nguyên chiều THIẾU (khớp store.inventory).
 */

import type { HelpTeam } from '../engine/helpTeams'

const TOKEN_KEY = 'tb_token'

export class ApiError extends Error {
  readonly status: number
  readonly locked?: boolean
  readonly remainingMs?: number
  constructor(message: string, status: number, extra?: { locked?: boolean; remainingMs?: number }) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.locked = extra?.locked
    this.remainingMs = extra?.remainingMs
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* localStorage không khả dụng — bỏ qua, phiên chỉ sống trong RAM */
  }
}

function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* bỏ qua */
  }
}

interface ErrorBody {
  error?: string
  locked?: boolean
  remainingMs?: number
}

/** Gọi fetch, giải JSON, ném ApiError khi non-2xx. `auth` → gắn Bearer token. */
export async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  // FormData (upload): để trình duyệt tự đặt content-type kèm boundary.
  const form = opts.body instanceof FormData ? opts.body : undefined
  if (opts.body !== undefined && !form) headers['content-type'] = 'application/json'
  if (opts.auth) {
    const token = getToken()
    if (token) headers['authorization'] = `Bearer ${token}`
  }

  let res: Response
  try {
    res = await fetch(path, {
      method: opts.method ?? 'GET',
      headers,
      body: form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    })
  } catch {
    // fetch ném TypeError khi không gọi được máy chủ (mất mạng, DNS, CORS,
    // Function timeout…). Quy về ApiError status 0 với thông báo rõ ràng để
    // UI nhắc người dùng kiểm tra mạng rồi thử lại, thay vì lỗi chung chung.
    throw new ApiError('Không kết nối được máy chủ — kiểm tra mạng rồi thử lại.', 0)
  }

  let data: unknown = null
  const text = await res.text()
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    const body = (data ?? {}) as ErrorBody
    throw new ApiError(body.error ?? `Lỗi máy chủ (${res.status})`, res.status, {
      locked: body.locked,
      remainingMs: body.remainingMs,
    })
  }
  return data as T
}

export interface AuthResult {
  token: string
  name: string
}

export interface Inventory {
  /** Id tướng CÒN THIẾU (không sở hữu). */
  generals: string[]
  /** Id chiến pháp CÒN THIẾU. */
  tactics: string[]
}

export interface MeResult {
  name: string
  inventory: Inventory
  teamSets: unknown
  isAdmin: boolean
}

/** Khoá công khai của captcha; null khi máy chủ chưa bật captcha. */
export async function getSignupConfig(): Promise<{ turnstileSiteKey: string | null }> {
  return request<{ turnstileSiteKey: string | null }>('/api/profiles')
}

/** Tạo profile mới → lưu token, trả { token, name }. */
export async function createProfile(input: {
  name: string
  pin: string
  captchaToken?: string
}): Promise<AuthResult> {
  const r = await request<AuthResult>('/api/profiles', { method: 'POST', body: input })
  setToken(r.token)
  return r
}

/**
 * Đăng nhập → lưu token. Khi profile đang bị khoá, máy chủ trả 429 và hàm này
 * ném ApiError với `locked=true` + `remainingMs` để UI hiện thời gian còn lại.
 */
export async function login(input: { name: string; pin: string }): Promise<AuthResult> {
  const r = await request<AuthResult>('/api/login', { method: 'POST', body: input })
  setToken(r.token)
  return r
}

/** Đăng xuất — xoá phiên máy chủ (best-effort) rồi xoá token cục bộ. */
export async function logout(): Promise<void> {
  try {
    await request<{ ok: boolean }>('/api/logout', { method: 'POST', auth: true })
  } finally {
    clearToken()
  }
}

/** Lấy thông tin chủ phiên (tên, kho THIẾU, các bộ đội hình). */
export function getMe(): Promise<MeResult> {
  return request<MeResult>('/api/me', { auth: true })
}

/** Kho hiện tại theo chiều THIẾU. */
export function getInventory(): Promise<Inventory> {
  return request<Inventory>('/api/me/inventory', { auth: true })
}

/** Lưu kho theo chiều THIẾU (id tướng KHÔNG sở hữu). Tactics tuỳ chọn. */
export function putInventory(missingGenerals: string[], missingTactics: string[] = []): Promise<Inventory> {
  return request<Inventory>('/api/me/inventory', {
    method: 'PUT',
    auth: true,
    body: { generals: missingGenerals, tactics: missingTactics },
  })
}

export interface TeamSetsResult {
  teamSets: unknown
}

export function getTeamSets(): Promise<TeamSetsResult> {
  return request<TeamSetsResult>('/api/me/team-sets', { auth: true })
}

export function putTeamSets(teamSets: unknown): Promise<TeamSetsResult> {
  return request<TeamSetsResult>('/api/me/team-sets', { method: 'PUT', auth: true, body: { teamSets } })
}

/** Một người khác (hoặc chính mình) cùng kho của họ, theo chiều THIẾU. Chỉ xem. */
export interface Member {
  id: string
  name: string
  isSelf: boolean
  inventory: Inventory
}

export function listMembers(): Promise<{ members: Member[] }> {
  return request<{ members: Member[] }>('/api/members', { auth: true })
}

export interface HelpRequestSummary {
  id: string
  note: string
  createdAt: number
  /** Số bộ đội đã được ghép. */
  builds: number
}

export interface HelpBuild {
  helperId: string
  helperName: string
  isSelf: boolean
  updatedAt: number
  teams: HelpTeam[]
}

export interface HelpView {
  request: { id: string; note: string; createdAt: number; ownerName: string; isOwner: boolean }
  /** Kho của người nhờ, theo chiều THIẾU. */
  inventory: Inventory
  builds: HelpBuild[]
}

const helpPath = (id: string) => `/api/help/${encodeURIComponent(id)}`

export function listHelp(): Promise<{ requests: HelpRequestSummary[] }> {
  return request<{ requests: HelpRequestSummary[] }>('/api/help', { auth: true })
}

export function createHelp(note: string): Promise<{ id: string }> {
  return request<{ id: string }>('/api/help', { method: 'POST', auth: true, body: { note } })
}

export function getHelp(id: string): Promise<HelpView> {
  return request<HelpView>(helpPath(id), { auth: true })
}

export function deleteHelp(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(helpPath(id), { method: 'DELETE', auth: true })
}

export function saveHelpBuild(id: string, teams: HelpTeam[]): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`${helpPath(id)}/build`, { method: 'PUT', auth: true, body: { teams } })
}

export function deleteHelpBuild(id: string, helperId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`${helpPath(id)}/builds/${encodeURIComponent(helperId)}`, {
    method: 'DELETE',
    auth: true,
  })
}

/** Đổi passkey (phải nhập đúng pin cũ). */
export function changePin(input: { oldPin: string; newPin: string }): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/me/pin', { method: 'POST', auth: true, body: input })
}
