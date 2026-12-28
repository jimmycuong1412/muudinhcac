import { useEffect, useState, useSyncExternalStore } from 'react'
import type { MetaTeam } from '../../engine/types'
import { useCopy } from '../components/CopyLink'
import { store } from '../store'
import { teamShareUrl } from './team-link'

const NOTICE_MS = 5_000

/** Nút trên thẻ đội: chép link và báo ngắn gọn. Mở chat sau đó thì link nằm sẵn trong ô nhập. */
export function ShareTeam({ team }: { team: MetaTeam }) {
  const { profile, copiedTeamLink } = useSyncExternalStore(store.subscribe, store.get)
  const url = teamShareUrl(team.id)
  const { copy, state, manualBox } = useCopy(url)
  // Số lần bấm; 0 = không hiện lời báo.
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (!shown || state !== 'copied') return
    const timer = setTimeout(() => setShown(0), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [shown, state])

  // Vừa chép đội khác: nhường chỗ cho lời báo của đội đó.
  useEffect(() => {
    if (copiedTeamLink && copiedTeamLink !== url) setShown(0)
  }, [copiedTeamLink, url])

  return (
    <>
      <button
        type="button"
        className="tb-share-button"
        aria-label={`Chia sẻ đội ${team.nameVi}`}
        onClick={() => {
          void copy()
          setShown((n) => n + 1)
          store.set({ copiedTeamLink: url })
        }}
      >
        🔗 Chia sẻ
      </button>
      {shown > 0 && state !== 'idle' && (
        <div className="tb-toast">
          <span role="status">
            {state === 'manual'
              ? 'Không tự chép được, hãy chép link này:'
              : profile
                ? 'Đã chép link. Bạn có thể gửi vào chat hoặc chia sẻ qua kênh khác.'
                : 'Đã chép link. Bạn có thể chia sẻ qua các kênh khác.'}
          </span>
          {state === 'manual' && (
            <>
              {manualBox}
              <button type="button" onClick={() => setShown(0)}>Đóng</button>
            </>
          )}
        </div>
      )}
    </>
  )
}
