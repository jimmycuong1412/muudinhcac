import { useState } from 'react'
import './ui/ui.css'
import { store } from './ui/store'
import { gameData } from './ui/data'
import type { Team } from './engine/team'
import { Generals } from './ui/pages/Generals'
import { GeneralDetail, findGeneral } from './ui/pages/GeneralDetail'
import { Tactics } from './ui/pages/Tactics'
import { TacticDetail, findTactic } from './ui/pages/TacticDetail'
import { Builder, teamFromHash, emptyTeam } from './ui/pages/Builder'
import { TeamSet } from './ui/pages/TeamSet'

type Tab = 'generals' | 'tactics' | 'builder' | 'teamset'

/**
 * Điều hướng bằng state cục bộ. Link chia sẻ nằm ở phần `#` của URL (spec §10):
 * mở trang với hash "#t1...." sẽ mở thẳng trang Ghép đội với đội đã giải mã.
 * Hash hỏng không làm trắng trang — báo "link không hợp lệ". Giải mã hash MỘT LẦN
 * lúc mount (không chạy lại mỗi render), kết quả giữ trong state của App.
 */
function initialFromHash(): { tab: Tab; team: Team; hashError: string | null } {
  const hash = typeof window !== 'undefined' ? window.location.hash : ''
  if (hash.replace(/^#/, '').startsWith('t1.')) {
    try {
      const team = teamFromHash(hash, gameData)
      return { tab: 'builder', team: team ?? emptyTeam(gameData), hashError: null }
    } catch (e) {
      return {
        tab: 'builder',
        team: emptyTeam(gameData),
        hashError: e instanceof Error ? e.message : String(e),
      }
    }
  }
  return { tab: 'generals', team: emptyTeam(gameData), hashError: null }
}

export default function App() {
  // Giải mã hash đúng một lần lúc mount.
  const [boot] = useState(() => initialFromHash())
  const [tab, setTab] = useState<Tab>(boot.tab)
  const [generalId, setGeneralId] = useState<string | null>(null)
  const [tacticId, setTacticId] = useState<string | null>(null)
  // Đội Ghép đội do App giữ → state sống qua việc đổi tab (I1).
  const [team, setTeam] = useState<Team>(boot.team)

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
          <button
            aria-current={tab === 'teamset' ? 'page' : undefined}
            onClick={() => setTab('teamset')}
          >
            Bộ đội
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
          team={team}
          onTeamChange={setTeam}
          hashError={boot.hashError}
          seasonMode={seasonMode}
          inventory={inventory}
          inventoryTactics={inventoryTactics}
          onSaveToSet={(t) => {
            // Lưu ở tầng store (phiên hiện tại). Đồng bộ D1 team-sets để dành Task 15.
            const cur = store.get().teamSet
            store.setTeamSet({ teams: [...cur.teams, t] })
            store.setCurrentTeam(t)
          }}
        />
      )}

      {tab === 'teamset' && (
        <TeamSet
          data={gameData}
          seasonMode={seasonMode}
          inventory={inventory}
          inventoryTactics={inventoryTactics}
          onOpenInBuilder={(t) => {
            // Chuyển đội gợi ý sang Ghép đội: App giữ `team` nên sống qua đổi tab.
            setTeam(t)
            setTab('builder')
          }}
        />
      )}
    </main>
  )
}
