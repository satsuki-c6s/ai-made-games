// つかみクレーン (RULES 4): 歩くだけ (腕を開く閉じるは描画側)。
// 大物: 押されない・磁石で遅くならない・置き直さない (boss: true)。
import { walk } from './walk.js';

export default {
  id: 'mid', name: 'つかみクレーン',
  hp: 900, r: 1.6, speed: 2.6, dmg: 20, screws: 30, points: 1000,
  boss: true,
  move(ctx, e, dt) { walk(ctx, e, dt); },
};
