import { loadGameData } from '../engine/data'
import type { GameData } from '../engine/data'
import generals from '../../data/generals.json'
import tactics from '../../data/tactics.json'
import bonds from '../../data/bonds.json'
import formations from '../../data/formations.json'
import lineups from '../../data/lineups.json'
import config from '../../data/config.json'

/** Dữ liệu game đã gói sẵn, qua loadGameData (kiểm tra toàn vẹn tham chiếu). */
export const gameData: GameData = loadGameData({ generals, tactics, bonds, formations, lineups, config })
export const gameConfig = gameData.config
