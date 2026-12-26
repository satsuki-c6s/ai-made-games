// ハネ: ばねの小型。主人公へまっすぐ来る (コロより速い)
import { walk } from './walk.js';

export default {
  id: 'hane', name: 'ハネ',
  hp: 8, r: 0.4, speed: 3.6, dmg: 5, screws: 1, points: 15,
  boss: false,
  move(ctx, e, dt) { walk(ctx, e, dt); },
};
