// Registers all non-chess-engine modes.
import { puzzleImpl } from './puzzles.js';
import { kungfuImpl } from './kungfu.js';
import { lobbyImpl } from '../net/lobby.js';
import { questImpl } from './quest.js';
import { tdImpl } from './td.js';
import { rogueImpl } from './rogue.js';
import { soulsImpl } from '../arena/souls.js';
import { warImpl, surviveImpl } from '../arena/war.js';
export function registerAllModes(IMPL) {
  IMPL.mate = puzzleImpl; IMPL.kungfu = kungfuImpl; IMPL.lobby = lobbyImpl; IMPL.souls = soulsImpl; IMPL.war = warImpl; IMPL.survive = surviveImpl; IMPL.quest = questImpl; IMPL.td = tdImpl; IMPL.rogue = rogueImpl;
}
