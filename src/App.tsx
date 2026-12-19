import { useState } from 'react'
import './ui/ui.css'
import { store } from './ui/store'
import { Generals } from './ui/pages/Generals'
import { GeneralDetail, findGeneral } from './ui/pages/GeneralDetail'
import { Tactics } from './ui/pages/Tactics'
import { TacticDetail, findTactic } from './ui/pages/TacticDetail'

type Tab = 'generals' | 'tactics'

/**
 * Điều hướng bằng state cục bộ (Task 13 chưa cần URL thật; link chia sẻ sẽ thêm sau — spec §10).
 */
export default function App() {
  const [tab, setTab] = useState<Tab>('generals')
  const [generalId, setGeneralId] = useState<string | null>(null)
  const [tacticId, setTacticId] = useState<string | null>(null)

  const inventory = store.get().inventory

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
    </main>
  )
}
