// 敵の絵の表 (006)。1 種 1 file (js/view/kinds/)。js/view.js から buildKinds / syncKinds。
// S.enemies を 1 回だけ見て、絵の表にある種類だけ draw を呼ぶ。
// 遊びの計算 (js/sim) は読まない (sim の state を描くだけ)。
// 009c: 金色のねじ (js/view/kinds/bolt.js) は全部の敵で 1 つの Batch。
// ここが作り、毎コマ begin / end を呼び、束の中に bolt として draw へ渡す。
// 021a: 直ったロボの飛ばすねじ (js/view/fixed.js) も同じ束に足すので、
//   上限を 220 → 420 にした (敵 200 + 直った 120 の分)。
// 034: K.extra … 敵のかいた後・end の前に 1 回呼ぶ手伝い (港の落ちたロボ用。
//   js/view/stages/portwave.js が build の時に置く。無い時は呼ばない)。
// 039: 直ったロボの表 FIXED をここから出す (js/view/fixed.js が作る)。
//   1 行 { mod, max, boltSz, boltY } を足すと「直った絵」も出る。
//   boltSz: 頭のねじの大きさ (putBolt と同じ)。boltY: 頭の高さ (e.r を掛ける)。
import { Batch } from '../kit.js';
import { boltGeo, flyLift } from './bolt.js';
import koro from './koro.js';
import hane from './hane.js';
import gotsu from './gotsu.js';
import don from './don.js';
import baku from './baku.js';
import bara from './bara.js';
import mini from './mini.js';
import bis from './bis.js';
import mogu from './mogu.js';
import tate from './tate.js';   // 076: タテ (大きな盾。部品倉庫の extra)
import nao from './nao.js';    // 078: ナオ (一輪車の修理ロボ。発電所の屋上の extra)

const LIST = [koro, hane, gotsu, don, baku, bara, mini, bis, mogu, tate, nao];

// 055: split … 直ったら分かれる種 (bara)。にっこりの体ではなく、
//   js/view/fixed.js が「輪 2 つが横へ転がる + レモン色の星」を描く。
export const FIXED = [
  { mod: koro, max: 120, boltSz: 0.95, boltY: 2.1 },
  { mod: hane, max: 120, boltSz: 0.72, boltY: 1.5 },
  { mod: gotsu, max: 120, boltSz: 0.80, boltY: 2.7 },
  { mod: don, max: 120, boltSz: 0.95, boltY: 1.6 },
  { mod: baku, max: 80, boltSz: 0.75, boltY: 2.5 },
  { mod: bara, max: 90, boltSz: 0.85, boltY: 3.42, split: true },
  { mod: mini, max: 200, boltSz: 0.60, boltY: 1.92 },
  { mod: bis, max: 40, boltSz: 0.80, boltY: 2.1 },   // 057: ビス
  { mod: mogu, max: 50, boltSz: 0.75, boltY: 2.40 }, // 059: モグ
  { mod: tate, max: 80, boltSz: 0.36, boltY: 1.60 }, // 076: タテ (直ると盾が飛び去る)
  { mod: nao, max: 12, boltSz: 0.34, boltY: 1.94 }, // 078: ナオ (同時に 6 体まで)
];

export function buildKinds(scene) {
  const bolt = new Batch(scene, boltGeo(), { max: 420, line: 0.09, shadow: false });
  const list = [];
  const byId = {};
  for (let i = 0; i < LIST.length; i++) {
    const ent = { mod: LIST[i], bundle: LIST[i].build(scene) };
    ent.bundle.bolt = bolt;
    // 043: 束 (Batch) の一覧を build の時に集めておく (吹き飛びの回しに使う)。
    ent.batches = [];
    for (const k in ent.bundle) {
      if (ent.bundle[k] instanceof Batch) ent.batches.push(ent.bundle[k]);
    }
    list.push(ent);
    byId[LIST[i].id] = ent;
  }
  // 051g: 非常ベルの目印 (frzOn/frzAt/frzEnd は syncKinds が使う)。
  return { list, byId, bolt, extra: null, frzOn: false, frzAt: 0, frzEnd: null };
}

// 043: 吹き飛びの回し角を束全部にセットする (通常是 0 に戻す)。
function setKnock(ent, v) {
  const bs = ent.batches;
  for (let i = 0; i < bs.length; i++) bs[i].yawAdd = v;
}

// 053: はね飛ばし (e.flyT > 0) — 体は山なり (flyLift) へ上がり、飛ぶ向きへ
//   yawAdd、前回り (pitchAdd = u × 3π = 1 回と半分) を束全部にセットする。
//   通常是 0 に戻す。丸い目は js/view/items/liftfly.js が描く。
function setFlight(ent, h, yaw, pitch) {
  const bs = ent.batches;
  for (let i = 0; i < bs.length; i++) {
    bs[i].yAdd = h;
    bs[i].yawAdd = yaw;
    bs[i].pitchAdd = pitch;
  }
}

// 051g: 非常ベル — S.freeze > 0 の間、普通の敵は止まった時の形で止まる。
//   動きの時計 (now) を止まった刻み (frzAt) で止める (足ぶみ・羽根の回り・
//   頭のねじの回り・体のゆれが、止まった時の形で止まる)。体は 1.06 倍。
//   残り 0.8 秒は体が左右へ 0.05 ずつ、1 秒に 14 回ふるえる。
//   止まりが終わったら 0.1 秒で元の大きさと動きにもどす。
//   e.r / e.x は描いている間だけ借りて、すぐにもどす (sim の state は変えない)。
export function syncKinds(K, sim, now) {
  const fz = (sim.freeze || 0) > 0;
  if (fz) {
    if (!K.frzOn) { K.frzOn = true; K.frzAt = now; }
  } else if (K.frzOn) {
    K.frzOn = false;
    K.frzEnd = now;
  }
  let bs = 1;   // 体の大きさ (止まり終わり 0.1 秒で 1.06 → 1)
  if (!fz && K.frzEnd != null) {
    const u = (now - K.frzEnd) / 0.1;
    if (u >= 1) K.frzEnd = null;
    else bs = 1 + 0.06 * (1 - u);
  }
  const shake = fz && sim.freeze <= 0.8;
  const t = fz ? K.frzAt : now;
  K.bolt.begin();
  for (let i = 0; i < K.list.length; i++) K.list[i].mod.begin(K.list[i].bundle);
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const ent = K.byId[es[i].kind];
    if (ent != null) {
      // 043: 大いかりに飛ばされた敵 (e.knockT > 0) はくるくる回って飛ぶ。
      const kn = es[i].knockT > 0;
      if (kn) setKnock(ent, (es[i].knockDur - es[i].knockT) * 12);
      // 053: フォークリフトではね飛ばした敵 (e.flyT > 0) は山なりへ上がり前回りする。
      const fly = es[i].flyT > 0;
      if (fly) {
        const e = es[i];
        const u = 1 - e.flyT / e.flyD;
        const yawF = Math.atan2(e.flyX, e.flyZ);
        const yawP = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
        let dy = yawF - yawP;
        if (dy > Math.PI) dy -= Math.PI * 2;
        if (dy < -Math.PI) dy += Math.PI * 2;
        setFlight(ent, flyLift(e), dy, u * Math.PI * 3);
      }
      if (fz || bs !== 1) {
        const e = es[i];
        const or = e.r, ox = e.x;
        e.r = or * (fz ? 1.06 : bs);
        if (shake) e.x = ox + 0.05 * Math.sin(now * 87.9646 + e.id * 1.7);
        ent.mod.draw(ent.bundle, e, t, sim);
        e.r = or;
        e.x = ox;
      } else {
        ent.mod.draw(ent.bundle, es[i], now, sim);
      }
      if (kn) setKnock(ent, 0);
      if (fly) setFlight(ent, 0, 0, 0);
    }
  }
  // 034: 港の落ちたロボなど (束まだ終えていない。portwave.js が置く)。
  if (K.extra != null) K.extra(K, sim, now);
  for (let i = 0; i < K.list.length; i++) K.list[i].mod.end(K.list[i].bundle);
  K.bolt.end();
}