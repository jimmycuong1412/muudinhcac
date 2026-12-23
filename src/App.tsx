import { useEffect, useState } from 'react'
import './ui/ui.css'
import { GameDataProvider, useGameData } from './ui/GameDataContext'
import { store } from './ui/store'
import { useSessionRestore } from './ui/admin/useAdmin'
import { Nav, type NavTab } from './ui/Nav'
import { Footer } from './ui/Footer'
import { Generals } from './ui/pages/Generals'
import { GeneralDetail, findGeneral } from './ui/pages/GeneralDetail'
import { Tactics } from './ui/pages/Tactics'
import { TacticDetail, findTactic } from './ui/pages/TacticDetail'
import { MetaTeams } from './ui/pages/MetaTeams'
import { MetaTeamSets } from './ui/pages/MetaTeamSets'
import { Profile } from './ui/pages/Profile'
import { KhaiHoang } from './ui/pages/KhaiHoang'

type Tab = NavTab

/** Điều hướng bằng state cục bộ (không dùng router). */

export default function App() {
  useSessionRestore()
  return (
    <main className="tb-app">
      <GameDataProvider>
        <AppContent />
      </GameDataProvider>
    </main>
  )
}

/** Phần giao diện chính — chỉ render khi dữ liệu game đã nạp xong. */
function AppContent() {
  const gameData = useGameData()
  const [tab, setTab] = useState<Tab>('metateams')
  const [generalId, setGeneralId] = useState<string | null>(null)
  const [tacticId, setTacticId] = useState<string | null>(null)

  // Trạng thái store phản ứng: mùa / profile / kho / bộ đội đổi → App render lại,
  // nên Nav (chọn mùa, ô profile) và ô profile luôn cập nhật.
  const [snapshot, setSnapshot] = useState(() => store.get())
  useEffect(() => store.subscribe(setSnapshot), [])

  const { inventory, inventoryTactics, profile } = snapshot

  const selectedGeneral = generalId ? findGeneral(gameData, generalId) : undefined
  const selectedTactic = tacticId ? findTactic(gameData, tacticId) : undefined

  // Chọn một tab từ Nav: reset các màn chi tiết để không kẹt ở trang con.
  const selectTab = (next: Tab) => {
    setTab(next)
    if (next === 'generals') setGeneralId(null)
    if (next === 'tactics') setTacticId(null)
  }

  return (
    <>
      <Nav
        tab={tab}
        onSelectTab={selectTab}
        profileName={profile?.name ?? null}
      />

      {tab === 'generals' &&
        (selectedGeneral ? (
          <GeneralDetail
            general={selectedGeneral}
            inventory={inventory}
            inventoryTactics={inventoryTactics}
            onBack={() => setGeneralId(null)}
          />
        ) : (
          <Generals inventory={inventory} onSelect={setGeneralId} />
        ))}

      {tab === 'tactics' &&
        (selectedTactic ? (
          <TacticDetail tactic={selectedTactic} onBack={() => setTacticId(null)} />
        ) : (
          <Tactics inventory={inventoryTactics} onSelect={setTacticId} />
        ))}

      {tab === 'metateams' && (
        <MetaTeams inventory={inventory} inventoryTactics={inventoryTactics} />
      )}

      {tab === 'metateamsets' && (
        <MetaTeamSets inventory={inventory} inventoryTactics={inventoryTactics} />
      )}

      {tab === 'khaihoang' && <KhaiHoang />}

      {tab === 'profile' && <Profile store={store} />}

      <Footer />
    </>
  )
}
