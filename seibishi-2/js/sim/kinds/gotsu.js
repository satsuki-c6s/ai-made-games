// ゴツ: ごつの小型。主人公へまっすぐ来る (のろいが堅い)
import { walk } from './walk.js';

export default {
  id: 'gotsu', name: 'ゴツ',
  hp: 70, r: 0.8, speed: 2, dmg: 10, screws: 4, points: 50,
  boss: false,
  move(ctx, e, dt) { walk(ctx, e, dt); },
};
