// コロ: 玉に 1 つ目の小型。主人公へまっすぐ来る
import { walk } from './walk.js';

export default {
  id: 'koro', name: 'コロ',
  hp: 10, r: 0.45, speed: 2.2, dmg: 5, screws: 1, points: 10,
  boss: false,                       // 大物なら true (押されない・磁石で遅くならない・置き直さない)
  move(ctx, e, dt) { walk(ctx, e, dt); },
};
