// 入口。?view=side|front|sheep|cow で動きの部屋 (MOTION.md 9)。
// view が無い時は遊び (RULES 10)。?seed=7 で種 7 (無ければ毎回ちがう種)。
import { createRoom } from './room.js';
import { createGame } from './game.js';

const params = new URLSearchParams(location.search);
const view = params.get('view');
if (view === 'side' || view === 'front' || view === 'sheep' || view === 'cow') {
  window.__game = createRoom(view);
} else {
  let seed = parseInt(params.get('seed'), 10);
  if (!Number.isFinite(seed)) seed = 1 + Math.floor(Math.random() * 1000000000);
  window.__game = createGame(seed);
}