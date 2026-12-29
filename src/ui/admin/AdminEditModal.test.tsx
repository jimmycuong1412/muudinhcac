import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import type { General, MetaTeam, Tactic } from '../../engine/types'
import { gameData } from '../data'
import { store } from '../store'
import { GameDataReloadContext } from '../GameDataContext'
import { MetaTeams } from '../pages/MetaTeams'
import { Generals } from '../pages/Generals'
import { GeneralDetail } from '../pages/GeneralDetail'
import { Tactics } from '../pages/Tactics'
import { TacticDetail } from '../pages/TacticDetail'
import { AdminEditModal, type EditTarget } from './AdminEditModal'
import { metaTeamShapeError } from './entity-form'

const fetchMock = vi.fn()
const reload = vi.fn(async () => {})

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  fetchMock.mockReset()
  reload.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  localStorage.setItem('tb_token', 'test-token')
})
afterEach(() => {
  cleanup()
  store.setProfile(null)
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const asAdmin = () => store.setProfile({ id: 'a', name: 'a', isAdmin: true })

const tactic: Tactic = gameData.tactics[0]
const general: General = gameData.generals[0]
const team: MetaTeam = gameData.metaTeams[0]

function renderModal(props: Parameters<typeof AdminEditModal>[0]) {
  return render(
    <GameDataReloadContext.Provider value={reload}>
      <AdminEditModal {...props} />
    </GameDataReloadContext.Provider>,
  )
}

const save = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body as string)

const pages: [string, () => React.ReactElement][] = [
  ['MetaTeams', () => <MetaTeams data={gameData} />],
  ['Generals', () => <Generals generals={gameData.generals} />],
  ['GeneralDetail', () => <GeneralDetail general={general} data={gameData} />],
  ['Tactics', () => <Tactics tactics={gameData.tactics} metaTeams={[]} />],
  ['TacticDetail', () => <TacticDetail tactic={tactic} metaTeams={[]} generals={[]} />],
]

describe('nút quản trị', () => {
  it('nút "Thêm đội" nằm cùng hàng với dòng đếm đội, không còn ở trên bộ lọc', () => {
    asAdmin()
    render(<MetaTeams data={gameData} />)
    const row = screen.getByRole('button', { name: 'Thêm đội' }).parentElement!
    expect(row).toHaveTextContent(/\d+ đội/)
    expect(row).not.toContainElement(screen.getByRole('group', { name: 'Mùa' }))
  })

  it.each(pages)('%s: không phải admin → không có nút Sửa/Thêm đội', (_name, page) => {
    store.setProfile({ id: 'k', name: 'k', isAdmin: false })
    render(page())
    expect(screen.queryByRole('button', { name: /^Sửa/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Thêm đội' })).toBeNull()
  })

  it.each(pages)('%s: admin → có nút Sửa, bấm thì mở form', (_name, page) => {
    asAdmin()
    render(page())
    fireEvent.click(screen.getAllByRole('button', { name: /^Sửa/ })[0])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('đăng xuất → nút biến mất', async () => {
    asAdmin()
    render(<TacticDetail tactic={tactic} metaTeams={[]} generals={[]} />)
    expect(screen.getByRole('button', { name: /^Sửa/ })).toBeInTheDocument()
    store.setProfile(null)
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Sửa/ })).toBeNull())
  })
})

describe('AdminEditModal', () => {
  it('đổi 1 trường + Lưu → PUT đúng URL, token, body; rồi reload và đóng', async () => {
    fetchMock.mockResolvedValue(reply({}))
    const onClose = vi.fn()
    renderModal({ kind: 'tactics', entity: tactic, onClose })
    change('Tên tiếng Việt', 'Tên mới')
    save()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`/api/admin/gamedata/tactics/${tactic.id}`)
    expect(init.method).toBe('PUT')
    expect(init.headers.authorization).toBe('Bearer test-token')
    expect(sentBody()).toEqual({ ...tactic, nameVi: 'Tên mới' })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('tướng: không đổi gì → body y hệt bản gốc; sửa chỉ số ghi vào stats lồng', async () => {
    fetchMock.mockImplementation(async () => reply({}))
    const first = renderModal({ kind: 'generals', entity: general, onClose: vi.fn() })
    save()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(sentBody()).toEqual(general)
    first.unmount()
    fetchMock.mockClear()

    renderModal({ kind: 'generals', entity: general, onClose: vi.fn() })
    change('Võ Lực (gốc)', '123')
    change('Tier', '')
    save()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(sentBody().stats.voLuc).toEqual({ base: 123, growth: general.stats.voLuc.growth })
    expect(sentBody().tier).toBeNull()
  })

  it('nút ✕ ở góc đóng form, không ghi gì', () => {
    const onClose = vi.fn()
    renderModal({ kind: 'meta_teams', entity: team, isNew: true, onClose })
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(onClose).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('422 → hiện thông báo máy chủ, không đóng, không reload', async () => {
    fetchMock.mockResolvedValue(reply({ error: 'Dữ liệu không hợp lệ: thử' }, 422))
    const onClose = vi.fn()
    renderModal({ kind: 'tactics', entity: tactic, onClose })
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('Dữ liệu không hợp lệ: thử')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('lưu được nhưng tải lại lỗi → báo rõ là đã lưu', async () => {
    fetchMock.mockResolvedValue(reply({}))
    reload.mockRejectedValueOnce(new Error('503'))
    const onClose = vi.fn()
    renderModal({ kind: 'tactics', entity: tactic, onClose })
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('Đã lưu')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('JSON hỏng hoặc số trống → báo lỗi, không gọi máy chủ', () => {
    renderModal({ kind: 'meta_teams', entity: team, onClose: vi.fn() })
    change('Thành viên (JSON)', '[{')
    save()
    expect(screen.getByRole('alert')).toHaveTextContent('Thành viên')
    change('Thành viên (JSON)', JSON.stringify(team.members))
    change('Thứ tự', '')
    save()
    expect(screen.getByRole('alert')).toHaveTextContent('Thứ tự')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('mọi đội đang có đều qua được kiểm tra cấu trúc', () => {
    expect(gameData.metaTeams.map(metaTeamShapeError).filter(Boolean)).toEqual([])
  })

  it('thành viên thiếu chiến pháp (làm vỡ trang công khai) → chặn, không gọi máy chủ', () => {
    renderModal({ kind: 'meta_teams', entity: team, onClose: vi.fn() })
    const [first, ...rest] = team.members
    change('Thành viên (JSON)', JSON.stringify([{ ...first, tactic1: undefined }, ...rest]))
    save()
    expect(screen.getByRole('alert')).toHaveTextContent('tactic1')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each<[string, EditTarget]>([
    ['generals', { kind: 'generals', entity: general }],
    ['teams', { kind: 'meta_teams', entity: team }],
  ])('%s: tải ảnh lên (multipart) rồi Lưu url vào image', async (folder, target) => {
    const { entity } = target
    const url = `img/r2/${folder}/${entity.id}.png`
    fetchMock.mockResolvedValueOnce(reply({ key: `${folder}/${entity.id}.png`, url }))
    fetchMock.mockResolvedValueOnce(reply({}))
    renderModal({ ...target, onClose: vi.fn() })
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Tải ảnh lên'), { target: { files: [file] } })
    await waitFor(() => expect(screen.getByLabelText('Đường dẫn ảnh')).toHaveValue(url))

    const [uploadUrl, init] = fetchMock.mock.calls[0]
    expect(uploadUrl).toBe('/api/admin/upload')
    expect(init.method).toBe('POST')
    expect(init.headers.authorization).toBe('Bearer test-token')
    // Trình duyệt tự đặt content-type kèm boundary.
    expect(init.headers['content-type']).toBeUndefined()
    const form = init.body as FormData
    expect(form.get('kind')).toBe(folder)
    expect(form.get('id')).toBe(entity.id)
    expect((form.get('file') as File).name).toBe('a.png')

    save()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).image).toBe(url)
  })

  it('chiến pháp không có ô tải ảnh', () => {
    renderModal({ kind: 'tactics', entity: tactic, onClose: vi.fn() })
    expect(screen.queryByLabelText('Tải ảnh lên')).toBeNull()
  })

  it.each<[string, EditTarget]>([
    ['tướng', { kind: 'generals', entity: general }],
    ['chiến pháp', { kind: 'tactics', entity: tactic }],
  ])('%s: chỉ sửa, không có nút Xóa', (_name, target) => {
    renderModal({ ...target, onClose: vi.fn() })
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xóa' })).toBeNull()
  })

  it('Xóa (đội meta): phải xác nhận; đồng ý → DELETE + reload', async () => {
    fetchMock.mockResolvedValue(reply({ ok: true }))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const onClose = vi.fn()
    renderModal({ kind: 'meta_teams', entity: team, onClose })
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }))
    expect(fetchMock).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`/api/admin/gamedata/meta_teams/${team.id}`)
    expect(init.method).toBe('DELETE')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('Thêm đội: mùa đang chọn, đủ 3 thành viên, bắt buộc có tên, không có nút Xóa', async () => {
    asAdmin()
    fetchMock.mockResolvedValue(reply({}))
    // Vài đội là đủ: dựng cả danh sách làm test này quá giờ khi máy bận.
    const metaTeams = gameData.metaTeams.filter((t) => t.season === 2).slice(0, 3)
    render(<MetaTeams data={{ ...gameData, metaTeams }} />)
    fireEvent.click(screen.getByRole('button', { name: 'S2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm đội' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByRole('button', { name: 'Xóa' })).toBeNull()

    save()
    expect(screen.getByRole('alert')).toHaveTextContent('Tên')
    change('Tên tiếng Việt', 'Đội mới')
    save()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    const body = sentBody()
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/admin/gamedata/meta_teams/${body.id}`)
    expect(body).toMatchObject({ season: 2, seasonSheet: 'S2', nameVi: 'Đội mới' })
    expect(body.id).toMatch(/^[a-z0-9][a-z0-9_-]{0,99}$/)
    expect(body.members).toHaveLength(3)
  })

  it('đội có ảnh → thẻ đội hiện ảnh', () => {
    const data = { ...gameData, metaTeams: [{ ...team, image: 'img/r2/teams/x.png' }] }
    render(<MetaTeams data={data} />)
    expect(screen.getByRole('img', { name: `Ảnh đội ${team.nameVi}` })).toHaveAttribute(
      'src',
      '/img/r2/teams/x.png',
    )
  })
})
