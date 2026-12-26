// タテ (075): 大きな盾を前に持ったロボ。前からの工具はほとんど効かない。
//   向き (e.face) は出た時 (最初の刻み) 主人公の向き。毎刻み、主人公の方へ
//   1 秒に 1.2 ラジアンまで回る (回るのが遅いので、回りこめば直せる)。
//   歩くのは、いつもの walk と同じ (向きと関係なく主人公へ)。
//   盾 (guard): 主人公がいる向きと e.face の差が 70 度より小さく、src が
//   neji・spana・drone・jisyaku の時だけ dmg × 0.15 を返す (tools/common.js の hit が使う)。
//   ほかの src (den・tekkotsu・押し出しポンプ・箱・ボンベ・フォークリフト…) は全部通る。
//   盾で受けた時: e.guardT = 0.12 (絵のため。毎刻み減らす)・S.blocks + 1
//   (始めて使う時に作る。庭の S には足さない)・sfx 'guard' は同じ敵で 0.3 秒に 1 回まで。
import { walk } from './walk.js';
import { sfx } from '../data.js';

const TURN = 1.2;                    // 向きが回る速さ (ラジアン/秒)
const GUARD = (70 * Math.PI) / 180;  // 盾のはば (ラジアン。差がこれより小さい時だけ受ける)
const BLOCK = 0.15;                 // 盾で受けた時の damage の掛け数
const SFX_T = 0.3;                  // 同じ敵の 'guard' の音の間隔 (秒)
const BLOCK_SRC = { neji: 1, spana: 1, drone: 1, jisyaku: 1 };

export default {
  id: 'tate', name: 'タテ',
  hp: 42, r: 0.62, speed: 1.9, dmg: 9, screws: 3, points: 25,
  boss: false,
  move(ctx, e, dt) {
    const S = ctx.S;
    // 向き: 出た時は主人公の向き。その後、主人公の方へ 1 秒に 1.2 ラジアンまで。
    if (e.face == null) e.face = Math.atan2(S.face.z, S.face.x);
    const want = Math.atan2(S.player.z - e.z, S.player.x - e.x);
    let d = want - e.face;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const max = TURN * dt;
    e.face += d > max ? max : d < -max ? -max : d;
    // 盾の光と 'guard' の音の間隔の残り秒 (毎刻み減らす)。
    if (e.guardT > 0) e.guardT = Math.max(0, e.guardT - dt);
    if (e.guardSfx > 0) e.guardSfx = Math.max(0, e.guardSfx - dt);
    walk(ctx, e, dt);
  },
  // 盾: 主人公がいる向きと e.face の差が 70 度より小さく、src が工具の時だけ
  // dmg × 0.15 を返す (hit がその数を体力に入れる)。ほかは元の数 (全部通る)。
  guard(S, e, dmg, src) {
    if (!BLOCK_SRC[src]) return dmg;
    if (e.face == null) return dmg;
    const ang = Math.atan2(S.player.z - e.z, S.player.x - e.x);
    let d = ang - e.face;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) >= GUARD) return dmg;
    e.guardT = 0.12;
    S.blocks = (S.blocks ?? 0) + 1;
    if (!(e.guardSfx > 0)) {
      e.guardSfx = SFX_T;
      sfx(S, 'guard', 1, e.x, e.z);
    }
    return dmg * BLOCK;
  },
};
