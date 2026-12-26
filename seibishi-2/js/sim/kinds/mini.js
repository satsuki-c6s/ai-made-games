// ミニ: バラ (054) が直された時に分かれる小さい体。主人公へまっすぐ来る (コロと同じ)。
// はじき出されている間 (jetT > 0) は歩かない (walk.js が見る)。hp は出た時刻の倍率を掛ける
// (js/sim/kinds/bara.js の spawnMini が作る)。
import { walk } from './walk.js';

export default {
  id: 'mini', name: 'ミニ',
  hp: 12, r: 0.30, speed: 3.6, dmg: 5, screws: 1, points: 5,
  boss: false,
  move(ctx, e, dt) { walk(ctx, e, dt); },
};