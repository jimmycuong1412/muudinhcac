import { useState } from 'react'
import './ui/ui.css'
import { store } from './ui/store'
import { gameData } from './ui/data'
import type { Team } from './engine/team'
import { Generals } from './ui/pages/Generals'
import { GeneralDetail, findGeneral } from './ui/pages/GeneralDetail'
import { Tactics } from './ui/pages/Tactics'
import { TacticDetail, findTactic } from './ui/pages/TacticDetail'
import { Builder, teamFromHash } from './ui/pages/Builder'

type Tab = 'generals' | 'tactics' | 'builder'

/**
 * Điều hướng bằng state cục bộ. Link chia sẻ nằm ở phần `#` của URL (spec §10):
 * mở trang với hash "#t1...." sẽ mở thẳng trang Ghép đội với đội đã giải mã.
 * Hash hỏng không làm trắng trang — Builder bắt lỗi và báo "link không hợp lệ".
 */
function initialFromHash(): { tab: Tab; team: Team | null } {
  const hash = typeof window !== 'undefined' ? window.location.hash : ''
  if (hash.replace(/^#/, '').startsWith('t1.')) {
    try {
      return { tab: 'builder', team: teamFromHash(hash, gameData) }
    } catch {
      // Hash hỏng: vẫn mở trang Ghép đội để báo lỗi (Builder đọc lại hash).
      return { tab: 'builder', team: null }
    }
  }
  return { tab: 'generals', team: null }
}

export default function App() {
  const boot = initialFromHash()
  const [tab, setTab] = useState<Tab>(boot.tab)
  const [generalId, setGeneralId] = useState<string | null>(null)
  const [tacticId, setTacticId] = useState<string | null>(null)
  const initialHash = typeof window !== 'undefined' ? window.location.hash : ''

  const inventory = store.get().inventory
  const inventoryTactics = store.get().inventoryTactics
  const seasonMode = store.get().seasonMode

  const selectedGeneral = generalId ? findGeneral(generalId) : undefined
  const selectedTactic = tacticId ? findTactic(tacticId) : undefined

  return (
    <main className="tb-app">
      <header className="tb-topbar">
        <strong>Xếp đội Tam Quốc</strong>
        <nav className="tb-nav">
          <button
            aria-current={tab === 'generals' ? 'page' : undefined}
            onClick={() => {
              setTab('generals')
              setGeneralId(null)
            }}
          >
            Tướng
          </button>
          <button
            aria-current={tab === 'tactics' ? 'page' : undefined}
            onClick={() => {
              setTab('tactics')
              setTacticId(null)
            }}
          >
            Chiến pháp
          </button>
          <button
            aria-current={tab === 'builder' ? 'page' : undefined}
            onClick={() => setTab('builder')}
          >
            Ghép đội
          </button>
        </nav>
      </header>

      {tab === 'generals' &&
        (selectedGeneral ? (
          <GeneralDetail
            general={selectedGeneral}
            onBack={() => setGeneralId(null)}
            onSelectGeneral={setGeneralId}
          />
        ) : (
          <Generals inventory={inventory} onSelect={setGeneralId} />
        ))}

      {tab === 'tactics' &&
        (selectedTactic ? (
          <TacticDetail tactic={selectedTactic} onBack={() => setTacticId(null)} />
        ) : (
          <Tactics inventory={inventory} onSelect={setTacticId} />
        ))}

      {tab === 'builder' && (
        <Builder
          data={gameData}
          initialTeam={boot.team ?? undefined}
          initialHash={initialHash}
          seasonMode={seasonMode}
          inventory={inventory}
          inventoryTactics={inventoryTactics}
          onSaveToSet={(team) => {
            // Lưu ở tầng store (phiên hiện tại). Đồng bộ D1 team-sets để dành Task 15.
            const cur = store.get().teamSet
            store.setTeamSet({ teams: [...cur.teams, team] })
            store.setCurrentTeam(team)
          }}
        />
      )}
    </main>
  )
}
