import { describe, it, expect, vi } from 'vitest'

vi.mock('./api', () => ({ logout: vi.fn() }))

import * as api from './api'
import { logout } from './session'
import { createStore } from './store'

describe('logout', () => {
  it('máy chủ lỗi vẫn xoá phiên và kho ở trình duyệt', async () => {
    vi.mocked(api.logout).mockRejectedValue(new Error('mất mạng'))
    const store = createStore({
      profile: { id: 'a', name: 'a', isAdmin: false },
      inventory: ['g'],
      inventoryTactics: ['t'],
    })
    await logout(store)
    expect(store.get()).toMatchObject({ profile: null, inventory: [], inventoryTactics: [] })
  })
})
