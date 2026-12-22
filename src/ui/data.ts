import { loadGameData } from '../engine/data'
import type { GameData } from '../engine/data'
import rawGenerals from '../../data/generals.json'
import rawTactics from '../../data/tactics.json'
import rawBonds from '../../data/bonds.json'
import rawFormations from '../../data/formations.json'
import rawLineups from '../../data/lineups.json'
import rawMetaTeams from '../../data/meta-teams.json'
import rawMetaTeamSets from '../../data/meta-team-sets.json'
import config from '../../data/config.json'

export { loadGameData }

/**
 * Bản dữ liệu JSON gói sẵn, CHỈ dùng làm fixture cho test. Code chạy thật nạp qua
 * GameDataProvider (`/api/gamedata`) — không import file này (sẽ kéo JSON vào bundle).
 */
export const gameData: GameData = loadGameData({
  generals: rawGenerals,
  tactics: rawTactics,
  bonds: rawBonds,
  formations: rawFormations,
  lineups: rawLineups,
  metaTeams: rawMetaTeams,
  metaTeamSets: rawMetaTeamSets,
  config,
})
export const gameConfig = gameData.config

/** Các export tiện dụng (đã qua loadGameData). */
export const generals = gameData.generals
export const tactics = gameData.tactics
export const bonds = gameData.bonds
export const formations = gameData.formations
export const lineups = gameData.lineups
export const metaTeams = gameData.metaTeams
export const metaTeamSets = gameData.metaTeamSets
export const byId = gameData.byId
