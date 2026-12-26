// 電気の柵 (085a): 1 辺 13 メートルの正方形の柵に、電気が流れている出来事。
// 数の表:
//   warn 2・dur 14 | 正方形は 1 辺 13 メートル (はみ half 6.5)。
//     prep の時の主人公のまわりにまん中を置く (場のふちから 1 メートルより
//     内側に、正方形が全部入るように動かす)。start で on = true。
//   辺は 4 本 (x = まん中 ± 6.5 と z = まん中 ± 6.5)。
//     敵のまん中から辺の線まで e.r + 0.25 より近い = 触れた。
//   触れた普通の敵: hit(S, e, 55, 'fence')・0.5 秒止まる (当たった時の場所を
//     e.zx / e.zz に覚え、e.zapT (0.5 → 0) の間、毎刻みその場所に戻す)・
//     同じ敵は 0.8 秒に 1 回まで (e.zapCd)。
//   触れた大物: hit(S, e, 60, 'fence')・1 秒に 1 回・止まらない。
//   触れた主人公 (0.6 より近い): hurtPlayer(ctx, 8)・1 秒に 1 回まで。通れる。
//   当たるたびに S.fence.zaps に { x, z, t: 0.2 } (20 個まで。古い物から消す。
//     t は毎刻み減らし、0 で消す)。
//   sfx(S, 'zap', 1, x, z) は 1 秒に 8 回まで (js/audio-fence.js)。
//   棚は気にしない (柵は棚の上も通る)。
// S.fence = { x, z, h, on, zaps } は prep で作り、出来事の終わりに null。
//   (庭の S には始めから名前を足さない。)
import { sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';
import { hit } from '../tools/common.js';
import { isBoss } from '../kinds/roles.js';

const H = 6.5;         // 1 辺の半分 (13 メートルの正方形)
const EDGE = 1;        // 場のふちから何メートルより内側か
const ZAP_D = 0.25;    // 敵のまん中から辺の線までの距
const N_DMG = 55;      // 普通の敵の減り
const N_STOP = 0.5;    // 普通の敵の止まる秒 (e.zapT)
const N_CD = 0.8;      // 同じ敵は 0.8 秒に 1 回まで
const B_DMG = 60;      // 大物の減り
const B_CD = 1.0;      // 大物は 1 秒に 1 回
const P_D = 0.6;       // 主人公から辺の線までの距
const P_DMG = 8;       // 主人公の減り
const P_CD = 1.0;      // 主人公は 1 秒に 1 回まで
const ZAP_T = 0.2;     // 電気の目印の秒数
const ZAP_MAX = 20;    // zaps の最大個数
const SND_CD = 0.125;  // 音の間隔 (1 秒に 8 回まで)

// 点 (px, pz) から 4 本の線分までの距離と、線上の一番近い点。
// (_hit は毎コマ新品を作らない為に使い回す。)
const _hit = { d: 0, x: 0, z: 0 };
function fenceDist(F, px, pz) {
  const h = F.h;
  const x0 = F.x - h, x1 = F.x + h, z0 = F.z - h, z1 = F.z + h;
  let best = Infinity;
  _hit.d = 0; _hit.x = px; _hit.z = pz;
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? x0 : x1;
    const zz = Math.min(Math.max(pz, z0), z1);
    const d = Math.hypot(px - sx, pz - zz);
    if (d < best) { best = d; _hit.x = sx; _hit.z = zz; }
  }
  for (let i = 0; i < 2; i++) {
    const sz = i === 0 ? z0 : z1;
    const xx = Math.min(Math.max(px, x0), x1);
    const d = Math.hypot(px - xx, pz - sz);
    if (d < best) { best = d; _hit.x = xx; _hit.z = sz; }
  }
  _hit.d = best;
}

// 当たるたびに 1 つ。20 個まで (古い物から消す)。
function addZap(F, x, z) {
  F.zaps.push({ x, z, t: ZAP_T });
  if (F.zaps.length > ZAP_MAX) F.zaps.splice(0, F.zaps.length - ZAP_MAX);
}

export default {
  id: 'fence', name: '電気の柵', warn: 2, dur: 14,
  prep(ctx, ev) {
    const { S, stage } = ctx;
    // まん中 = その時の主人公。場のふちから 1 メートルより内側に、
    // 正方形が全部入るように動かす。
    const left = stage.left != null ? stage.left : -stage.half.x;
    const x0 = left + EDGE + H, x1 = stage.half.x - EDGE - H;
    const z0 = -stage.half.z + EDGE + H, z1 = stage.half.z - EDGE - H;
    const cx = Math.min(Math.max(S.player.x, x0), x1);
    const cz = Math.min(Math.max(S.player.z, z0), z1);
    S.fence = { x: cx, z: cz, h: H, on: false, zaps: [] };
  },
  start(ctx, ev) {
    const F = ctx.S.fence;
    if (F) F.on = true;
    ev.snd = 0;
    ev.pCd = 0;
  },
  tick(ctx, ev, dt) {
    const { S } = ctx;
    const F = S.fence;
    if (!F || !F.on) return;
    // zaps: t は毎刻み減らし、0 で消す。
    for (let i = F.zaps.length - 1; i >= 0; i--) {
      F.zaps[i].t -= dt;
      if (F.zaps[i].t <= 0) F.zaps.splice(i, 1);
    }
    ev.snd -= dt;
    if (ev.pCd > 0) ev.pCd -= dt;
    // 敵: 止まっている間は毎刻み、当たった場所に戻す。cool down も減らす。
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.zapT > 0) { e.x = e.zx; e.z = e.zz; e.zapT -= dt; }
      if (e.zapCd > 0) e.zapCd -= dt;
      fenceDist(F, e.x, e.z);
      if (_hit.d >= e.r + ZAP_D || e.zapCd > 0) continue;
      if (isBoss(e.kind)) {
        hit(S, e, B_DMG, 'fence');
        e.zapCd = B_CD;   // 大物は 1 秒に 1 回。止まらない。
      } else {
        hit(S, e, N_DMG, 'fence');
        e.zx = e.x; e.zz = e.z; e.zapT = N_STOP; e.zapCd = N_CD;
      }
      addZap(F, _hit.x, _hit.z);
      if (ev.snd <= 0) { ev.snd = SND_CD; sfx(S, 'zap', 1, _hit.x, _hit.z); }
    }
    // 主人公: 1 秒に 1 回まで。通れる (押し出さない)。
    const p = S.player;
    fenceDist(F, p.x, p.z);
    if (_hit.d < P_D && ev.pCd <= 0) {
      ev.pCd = P_CD;
      hurtPlayer(ctx, P_DMG);
      addZap(F, _hit.x, _hit.z);
      if (ev.snd <= 0) { ev.snd = SND_CD; sfx(S, 'zap', 1, _hit.x, _hit.z); }
    }
  },
  end(ctx, ev) {
    ctx.S.fence = null;
  },
};