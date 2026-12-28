import { useCallback, useEffect, useState } from 'react'
import * as api from '../admin/admin-api'
import type { AdminProfile } from '../admin/admin-api'
import { ProfileActions, errorText, useProfileRun, type RunProfileAction } from '../admin/ProfileActions'
import { matchesQuery } from '../search'

const day = (ms: number) => new Date(ms).toLocaleDateString('vi-VN')

/** Danh sách profile cho admin: đặt PIN, mở khoá, cấp/gỡ admin, xoá. Máy chủ mới là nơi chặn. */
export function AdminProfiles() {
  const [profiles, setProfiles] = useState<AdminProfile[] | null>(null)
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    try {
      setProfiles((await api.listProfiles()).profiles)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  const { notice, error, setError, busy, run } = useProfileRun(load)
  useEffect(() => {
    void load()
  }, [load])

  const shown = (profiles ?? []).filter((p) => matchesQuery(query, p.name))

  return (
    <section className="tb-page">
      <h2>Quản lý profile{profiles && ` (${profiles.length})`}</h2>
      <input
        type="search"
        className="tb-admin-search"
        aria-label="Tìm tên"
        placeholder="Tìm tên…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {notice && <p className="tb-card-meta" role="status">{notice}</p>}
      {error && <p className="tb-error" role="alert">{error}</p>}
      {!profiles && !error && <p className="tb-empty">Đang tải…</p>}
      {profiles && shown.length === 0 && <p className="tb-empty">Không có profile nào khớp.</p>}
      <div className="tb-admin-list">
        {shown.map((p) => (
          <ProfileRow key={p.id} profile={p} busy={busy} run={run} />
        ))}
      </div>
    </section>
  )
}

function ProfileRow({ profile: p, busy, run }: { profile: AdminProfile; busy: boolean; run: RunProfileAction }) {
  return (
    <div className="tb-admin-row" data-testid="profile-row">
      <div className="tb-admin-who">
        <span className="tb-card-name">{p.name}</span>
        {p.isOwner ? (
          <span className="tb-badge">Chủ</span>
        ) : (
          p.isAdmin && <span className="tb-badge">Admin</span>
        )}
        {p.locked && <span className="tb-badge tb-badge-lack">Bị khoá</span>}
        {p.isSelf && <span className="tb-card-meta">(bạn)</span>}
        <div className="tb-card-meta">
          {p.generals} tướng · {p.tactics} chiến pháp · tạo {day(p.createdAt)} · cập nhật {day(p.updatedAt)}
        </div>
      </div>

      <ProfileActions profile={p} busy={busy} run={run} />
    </div>
  )
}
