import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, waitFor } from '@testing-library/react'

vi.mock('../api', () => ({ getMe: vi.fn(), getToken: vi.fn() }))

import * as api from '../api'
import { createStore } from '../store'
import { useSessionRestore } from './useAdmin'

afterEach(cleanup)
beforeEach(() => vi.resetAllMocks())

function Probe({ store }: { store: ReturnType<typeof createStore> }) {
  useSessionRestore(store)
  return null
}

const me = (isAdmin: boolean) => ({ name: 'n', inventory: { generals: ['g'], tactics: ['t'] }, teamSets: [], isAdmin })

describe('useSessionRestore', () => {
  it('còn token + là admin → khôi phục profile và kho sau khi tải lại trang', async () => {
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getMe).mockResolvedValue(me(true))
    const store = createStore()
    render(<Probe store={store} />)
    await waitFor(() => expect(store.get().profile).toEqual({ id: 'n', name: 'n', isAdmin: true }))
    expect(store.get().inventory).toEqual(['g'])
    expect(store.get().inventoryTactics).toEqual(['t'])
  })

  it('người thường cũng được giữ đăng nhập sau khi tải lại, không có quyền admin', async () => {
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getMe).mockResolvedValue(me(false))
    const store = createStore()
    render(<Probe store={store} />)
    await waitFor(() => expect(store.get().profile).toEqual({ id: 'n', name: 'n', isAdmin: false }))
    expect(store.get().inventory).toEqual(['g'])
    expect(store.get().inventoryTactics).toEqual(['t'])
  })

  it('token hết hạn (getMe lỗi) → vẫn là khách', async () => {
    vi.mocked(api.getToken).mockReturnValue('tok')
    vi.mocked(api.getMe).mockRejectedValue(new Error('401'))
    const store = createStore()
    render(<Probe store={store} />)
    await waitFor(() => expect(api.getMe).toHaveBeenCalled())
    expect(store.get().profile).toBeNull()
  })

  it('không có token → không gọi /api/me', () => {
    vi.mocked(api.getToken).mockReturnValue(null)
    render(<Probe store={createStore()} />)
    expect(api.getMe).not.toHaveBeenCalled()
  })
})
