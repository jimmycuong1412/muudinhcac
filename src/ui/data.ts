import { loadGameData } from '../engine/data'
import type { GameData } from '../engine/data'
import rawGenerals from '../../data/generals.json'
import rawTactics from '../../data/tactics.json'
import rawBonds from '../../data/bonds.json'
import rawFormations from '../../data/formations.json'
import rawLineups from '../../data/lineups.json'
import config from '../../data/config.json'

/** Dữ liệu game đã gói sẵn, qua loadGameData (kiểm tra toàn vẹn tham chiếu). */
export const gameData: GameData = loadGameData({
  generals: rawGenerals,
  tactics: rawTactics,
  bonds: rawBonds,
  formations: rawFormations,
  lineups: rawLineups,
  config,
})
export const gameConfig = gameData.config

/** Các export tiện dụng cho tầng UI (đã qua loadGameData). */
export const generals = gameData.generals
export const tactics = gameData.tactics
export const bonds = gameData.bonds
export const formations = gameData.formations
export const lineups = gameData.lineups
export const byId = gameData.byId
