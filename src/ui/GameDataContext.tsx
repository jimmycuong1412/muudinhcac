import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { GameData } from '../engine/data'
import { fetchGameData } from './data-remote'

const GameDataContext = createContext<GameData | null>(null)

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: GameData }

/** Nạp dữ liệu game một lần; chỉ render children khi đã có dữ liệu. */
export function GameDataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    fetchGameData().then(
      (data) => {
        if (alive) setState({ status: 'ready', data })
      },
      (err) => {
        console.error(err)
        if (alive) setState({ status: 'error' })
      },
    )
    return () => {
      alive = false
    }
  }, [attempt])

  if (state.status === 'loading') {
    return (
      <p className="tb-empty" role="status">
        Đang tải…
      </p>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="tb-empty">
        <p role="alert" className="tb-error">
          Không tải được dữ liệu
        </p>
        <button
          type="button"
          onClick={() => {
            setState({ status: 'loading' })
            setAttempt((n) => n + 1)
          }}
        >
          Thử lại
        </button>
      </div>
    )
  }

  return <GameDataContext.Provider value={state.data}>{children}</GameDataContext.Provider>
}

/**
 * Giá trị `override` nếu được truyền (test), ngược lại lấy từ context qua `select`.
 * Ném khi không có cả hai.
 */
export function useGameDataOr<T>(override: T | undefined, select: (data: GameData) => T): T {
  const data = useContext(GameDataContext)
  if (override !== undefined) return override
  if (!data) throw new Error('useGameData phải được dùng bên trong <GameDataProvider>')
  return select(data)
}

/** Dữ liệu game đã nạp. Ném nếu dùng ngoài <GameDataProvider>. */
export function useGameData(): GameData {
  return useGameDataOr<GameData>(undefined, (data) => data)
}
