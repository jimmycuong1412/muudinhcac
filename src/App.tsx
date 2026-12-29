import { useSyncExternalStore } from 'react'
import './ui/ui.css'
import { GameDataProvider, useGameData } from './ui/GameDataContext'
import { store } from './ui/store'
import { useSessionRestore } from './ui/admin/useAdmin'
import { Nav } from './ui/Nav'
import { goBack, navigate, useRoute } from './ui/route'
import { logout } from './ui/session'
import { Footer } from './ui/Footer'
import { InstallHelp } from './ui/components/InstallApp'
import { DefaultPinNotice } from './ui/components/DefaultPinNotice'
import { Generals } from './ui/pages/Generals'
import { GeneralDetail, findGeneral } from './ui/pages/GeneralDetail'
import { Tactics } from './ui/pages/Tactics'
import { TacticDetail, findTactic } from './ui/pages/TacticDetail'
import { MetaTeams } from './ui/pages/MetaTeams'
import { MetaTeamSets } from './ui/pages/MetaTeamSets'
import { Profile } from './ui/pages/Profile'
import { AdminProfiles } from './ui/pages/AdminProfiles'
import { KhaiHoang } from './ui/pages/KhaiHoang'
import { Members } from './ui/pages/Members'
import { TeamHelp } from './ui/pages/TeamHelp'
import { Chat } from './ui/chat/Chat'

/** Điều hướng theo đường dẫn sau dấu # (xem ui/route.ts), không dùng thư viện router. */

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
  const route = useRoute()
  const { tab, generalId, tacticId, teamId } = route

  // Trạng thái store phản ứng: mùa / profile / kho / bộ đội đổi → App render lại,
  // nên Nav (chọn mùa, ô profile) và ô profile luôn cập nhật.
  // useSyncExternalStore đọc lại sau khi đăng ký, nên không lỡ thay đổi xảy ra giữa lúc
  // dựng và lúc đăng ký (vd phiên đăng nhập được khôi phục đúng lúc đó).
  const { inventory, inventoryTactics, profile, pinNotice, chatUnread } = useSyncExternalStore(store.subscribe, store.get)

  const selectedGeneral = generalId ? findGeneral(gameData, generalId) : undefined
  const selectedTactic = tacticId ? findTactic(gameData, tacticId) : undefined

  return (
    <>
      <Nav
        tab={tab}
        onSelectTab={(next) => navigate({ tab: next })}
        profileName={profile?.name ?? null}
        isAdmin={profile?.isAdmin === true}
        unread={chatUnread}
        onAccount={(action) => {
          if (action === 'logout') {
            // Rời màn kho chiến pháp/đổi PIN để lần đăng nhập sau về kho tướng.
            if (tab === 'profile') navigate({ tab: 'profile' })
            void logout(store)
          } else if (action === 'help') {
            navigate({ tab: 'help' })
          } else {
            navigate(action === 'generals' ? { tab: 'profile' } : { tab: 'profile', view: action })
          }
        }}
      />

      {tab === 'generals' &&
        (selectedGeneral ? (
          <GeneralDetail
            general={selectedGeneral}
            inventory={inventory}
            inventoryTactics={inventoryTactics}
            onBack={() => goBack({ tab: 'generals' })}
          />
        ) : (
          <Generals inventory={inventory} onSelect={(id) => navigate({ tab: 'generals', generalId: id })} />
        ))}

      {tab === 'tactics' &&
        (selectedTactic ? (
          <TacticDetail tactic={selectedTactic} onBack={() => goBack({ tab: 'tactics' })} />
        ) : (
          <Tactics inventory={inventoryTactics} onSelect={(id) => navigate({ tab: 'tactics', tacticId: id })} />
        ))}

      {tab === 'metateams' && (
        // key: danh sách và trang một đội là hai mục lịch sử, mỗi mục giữ bộ lọc riêng.
        <MetaTeams key={teamId ?? ''} inventory={inventory} inventoryTactics={inventoryTactics} teamId={teamId} />
      )}

      {tab === 'metateamsets' && (
        <MetaTeamSets inventory={inventory} inventoryTactics={inventoryTactics} />
      )}

      {tab === 'khaihoang' && <KhaiHoang />}

      {tab === 'members' && (
        <Members
          memberId={route.memberId}
          loggedIn={!!profile}
          onOpen={(id) => navigate({ tab: 'members', memberId: id })}
          onLogin={() => navigate({ tab: 'profile' })}
        />
      )}

      {tab === 'help' && (
        <TeamHelp
          helpId={route.helpId}
          loggedIn={!!profile}
          loginForm={<Profile store={store} onClosePin={() => {}} />}
          onOpen={(id) => navigate({ tab: 'help', helpId: id })}
        />
      )}

      {tab === 'profile' &&
        (route.view === 'manage' && profile?.isAdmin ? (
          <AdminProfiles />
        ) : (
          <Profile store={store} view={route.view} onClosePin={() => navigate({ tab: 'profile' })} />
        ))}

      {/* Luôn dựng để chuyển trang không mất cuộc trò chuyện và chữ đang gõ. */}
      {profile && <Chat key={profile.id} page={tab === 'chat'} room={route.chatWith} />}
      {tab === 'chat' && !profile && (
        <section className="tb-page">
          <h2>Chat</h2>
          <p className="tb-empty">Đăng nhập để trò chuyện với các thành viên.</p>
          <button type="button" onClick={() => navigate({ tab: 'profile' })}>Đăng nhập</button>
        </section>
      )}

      <Footer />
      <InstallHelp />

      {profile && pinNotice && (
        <DefaultPinNotice
          onChangePin={() => {
            store.set({ pinNotice: false })
            navigate({ tab: 'profile', view: 'pin' })
          }}
          onClose={() => store.set({ pinNotice: false })}
        />
      )}
    </>
  )
}
