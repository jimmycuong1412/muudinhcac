import { useEffect, useState } from 'react'
import './ui/ui.css'
import { store, type SeasonMode } from './ui/store'
import { gameData } from './ui/data'
import type { Team, Slot } from './engine/team'
import { Nav, type NavTab } from './ui/Nav'
import { Footer } from './ui/Footer'
import { Generals } from './ui/pages/Generals'
import { GeneralDetail, findGeneral } from './ui/pages/GeneralDetail'
import { Tactics } from './ui/pages/Tactics'
import { TacticDetail, findTactic } from './ui/pages/TacticDetail'
import { Builder, teamFromHash, emptyTeam } from './ui/pages/Builder'
import { TeamSet } from './ui/pages/TeamSet'
import { Compare, type CompareCandidate } from './ui/pages/Compare'
import { Lineups } from './ui/pages/Lineups'
import { MetaTeams } from './ui/pages/MetaTeams'
import { Profile } from './ui/pages/Profile'

type Tab = NavTab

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

/** Dựng một đội từ danh sách tướng (3 tướng đầu): 1–2 hàng trước, 3 hàng sau. */
function teamFromGeneralIds(generalIds: string[]): Team {
  const base = emptyTeam(gameData)
  const blank = (generalId: string, row: 'front' | 'back'): Slot => ({
    generalId,
    row,
    tacticIds: [undefined, undefined],
  })
  const ids = generalIds.slice(0, 3)
  const rows: ('front' | 'back')[] = ['front', 'front', 'back']
  const slots = base.slots.map((s, i) =>
    ids[i] ? blank(ids[i], rows[i]) : s,
  ) as [Slot, Slot, Slot]
  return { ...base, slots }
}

export default function App() {
  // Giải mã hash đúng một lần lúc mount.
  const [boot] = useState(() => initialFromHash())
  const [tab, setTab] = useState<Tab>(boot.tab)
  const [generalId, setGeneralId] = useState<string | null>(null)
  const [tacticId, setTacticId] = useState<string | null>(null)
  // Đội Ghép đội do App giữ → state sống qua việc đổi tab (I1).
  const [team, setTeam] = useState<Team>(boot.team)

  // Trạng thái store phản ứng: mùa / profile / kho / bộ đội đổi → App render lại,
  // nên Nav (chọn mùa, ô profile) và trang So sánh (bộ đội) luôn cập nhật.
  const [snapshot, setSnapshot] = useState(() => store.get())
  useEffect(() => store.subscribe(setSnapshot), [])

  const { inventory, inventoryTactics, seasonMode, profile, teamSet } = snapshot

  const selectedGeneral = generalId ? findGeneral(generalId) : undefined
  const selectedTactic = tacticId ? findTactic(tacticId) : undefined

  // Chọn một tab từ Nav: reset các màn chi tiết để không kẹt ở trang con.
  const selectTab = (next: Tab) => {
    setTab(next)
    if (next === 'generals') setGeneralId(null)
    if (next === 'tactics') setTacticId(null)
  }

  // Các đội ứng viên cho trang So sánh: lấy từ bộ đội đã lưu (store).
  const compareCandidates: CompareCandidate[] = teamSet.teams.map((t, i) => ({
    label: `Đội ${i + 1}`,
    team: t,
  }))

  return (
    <main className="tb-app">
      <Nav
        tab={tab}
        onSelectTab={selectTab}
        seasonMode={seasonMode}
        onSeasonChange={(m: SeasonMode) => store.setSeasonMode(m)}
        profileName={profile?.name ?? null}
      />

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

      {tab === 'compare' && (
        <Compare teams={compareCandidates} data={gameData} config={gameData.config} />
      )}

      {tab === 'lineups' && (
        <Lineups
          data={gameData}
          inventory={inventory}
          onOpenInBuilder={(generalIds) => {
            // Điền 3 tướng đầu của đội mẫu vào Ghép đội (spec §8: điền tướng,
            // ô chiến pháp lắp thêm để trống).
            setTeam(teamFromGeneralIds(generalIds))
            setTab('builder')
          }}
        />
      )}

      {tab === 'metateams' && (
        <MetaTeams inventory={inventory} inventoryTactics={inventoryTactics} />
      )}

      {tab === 'profile' && <Profile store={store} />}

      <Footer />
    </main>
  )
}
