import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { gameData } from '../data'
import { store } from '../store'
import { ShareTeam } from './ShareTeam'

const team = gameData.metaTeams[0]
const url = `${window.location.origin}/doi/${encodeURIComponent(team.id)}`
const writeText = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  writeText.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  store.setProfile(null)
  Reflect.deleteProperty(navigator, 'clipboard')
})

const share = async () => {
  render(<ShareTeam team={team} />)
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: `Chia sẻ đội ${team.nameVi}` })))
}

describe('Chia sẻ đội', () => {
  it('bấm là chép link, báo ngắn gọn rồi tự ẩn; không có ô gửi', async () => {
    store.setProfile({ id: 'k', name: 'Khoa', isAdmin: false })
    await share()
    expect(writeText).toHaveBeenCalledWith(url)
    expect(screen.getByRole('status')).toHaveTextContent('Đã chép link. Bạn có thể gửi vào chat hoặc chia sẻ qua kênh khác.')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(store.get().copiedTeamLink).toBe(url)
    act(() => void vi.advanceTimersByTime(6000))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('khách không có chat nên lời báo không nhắc tới', async () => {
    await share()
    expect(screen.getByRole('status')).toHaveTextContent('Đã chép link. Bạn có thể chia sẻ qua các kênh khác.')
  })

  it('chép đội khác thì lời báo cũ nhường chỗ, không đè lên nhau', async () => {
    const other = gameData.metaTeams[1]
    render(<ShareTeam team={other} />)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: `Chia sẻ đội ${other.nameVi}` })))
    await share()
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('không tự chép được thì hiện link để chép tay, không tự ẩn', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    await share()
    expect(screen.getByRole('textbox', { name: 'Link để chép' })).toHaveValue(url)
    act(() => void vi.advanceTimersByTime(60_000))
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
