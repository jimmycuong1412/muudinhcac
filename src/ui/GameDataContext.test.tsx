import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { GameData } from '../engine/data'

vi.mock('./data-remote', () => ({ fetchGameData: vi.fn() }))

import { fetchGameData } from './data-remote'
import { GameDataProvider, useGameData } from './GameDataContext'
import { gameData } from './data'

afterEach(cleanup)
beforeEach(() => {
  vi.resetAllMocks()
})

function Probe() {
  const data: GameData = useGameData()
  return <p>số tướng: {data.generals.length}</p>
}

function renderProbe() {
  return render(
    <GameDataProvider>
      <Probe />
    </GameDataProvider>,
  )
}

describe('GameDataProvider', () => {
  it('đang tải → hiện "Đang tải", chưa render children', () => {
    vi.mocked(fetchGameData).mockReturnValue(new Promise(() => {}))
    renderProbe()
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải…')
    expect(screen.queryByText(/số tướng/)).toBeNull()
  })

  it('lỗi → báo lỗi + "Thử lại"; bấm thì gọi lại fetch và render khi thành công', async () => {
    vi.mocked(fetchGameData).mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(gameData)
    renderProbe()
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được dữ liệu')
    expect(screen.queryByText(/số tướng/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))

    expect(await screen.findByText(`số tướng: ${gameData.generals.length}`)).toBeInTheDocument()
    expect(fetchGameData).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('tải xong → render children với data', async () => {
    vi.mocked(fetchGameData).mockResolvedValue(gameData)
    renderProbe()
    expect(await screen.findByText(`số tướng: ${gameData.generals.length}`)).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('useGameData ngoài provider → ném lỗi', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Probe />)).toThrow(/GameDataProvider/)
    spy.mockRestore()
  })
})
