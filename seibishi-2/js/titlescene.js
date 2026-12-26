// 始めの画面の場面 (021): 主人公が円の上を走り、色とりどりのロボットの大群に
// 追われる。createSim(12) で作った S を 1 つ持ち、計算 (step) はしない。
// 毎コマ、主人公と敵の場所と向きだけを書き換えて view に渡す
// (view は遊びの時と同じ物を使う。走りの絵は js/view/player.js が
// 前のコマとの場所の差と S.face から決める)。
// 乱数は種つきの rng だけ (決まった乱数で、毎回同じ並び)。
import { createSim } from './sim.js';
import { makeRng } from './sim/data.js';
import { KINDS } from './sim/kinds/index.js';
import { STAGES } from './sim/stages/index.js';

// 走る円 (035a): 庭は中心 (0,0)・半径 14。港は中心 (3,0)・半径 12
// (海 (x > 22) の上を走らない)。setStage で切り替える。
const CIRC = { yard: { x: 0, z: 0, r: 14 }, port: { x: 3, z: 0, r: 12 } };
const SPEED = 3.2;   // 主人公の速さ (1 秒に 3.2 メートル)
// 大群の内訳 (全部で 70 体)。
const COUNTS = [['koro', 44], ['hane', 12], ['gotsu', 8], ['don', 6]];

export function createTitleSim() {
  const S = createSim(12);
  // 始めの コロ 8 体 (placeFirst) は捨てて、この場面の 70 体で作る。
  S.enemies.length = 0;
  S.spawned.koro = 0;
  S.boxes.length = 0;
  S.items.length = 0;
  // 091c: 始めの画面では赤いボンベを描かない (歩いている主人公の顔をかくす)。
  // 遊びが始まったら (js/main.js が新しい S を作る) 今までどおり 6 本出る。
  S.tanks = [];

  const rng = makeRng(20212);   // 場面の乱数 (遊びの sim とは別の種)
  let circ = CIRC.yard;
  const mobs = [];
  let id = 1;
  for (const [kind, n] of COUNTS) {
    const big = kind === 'gotsu' || kind === 'don';   // 大きい敵は後ろの方へ
    for (let i = 0; i < n; i++) {
      // 主人公より後ろ s = 2.6〜15 メートル、横 -5〜5 メートル。
      const s = big ? 8 + rng() * 7 : 2.6 + rng() * 12.4;
      const lat = (rng() * 2 - 1) * 5;
      const w = 0.7 + rng() * 0.8;          // 前後のゆらぎ (sin) の速さ
      const ph = rng() * Math.PI * 2;       // 前後のゆらぎの位相
      const e = {
        id: id++, kind, x: 0, z: 0, r: KINDS[kind].r,
        hp: KINDS[kind].hp, max: KINDS[kind].hp,
        st: 'walk', vx: 0, vz: 0, hitT: 0,
      };
      S.enemies.push(e);
      mobs.push({ e, s, lat, w, ph, kind });
    }
  }

  // ねじは 40 個、道 (走る円)の上に散らす。工具・体力・大物の絵は出さない。
  S.screws.length = 0;
  for (let i = 0; i < 40; i++) {
    const a = rng() * Math.PI * 2;
    const r = circ.r + (rng() - 0.5) * 3;
    S.screws.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, n: 1 });
  }

  // 035a: 後ろの場面をその場所にする (view は S.stageを見て景色を切り替える)。
  function setStage(id) {
    if (!STAGES[id]) id = 'yard';
    S.stage = id;
    circ = id === 'port' ? CIRC.port : CIRC.yard;
  }

  // 毎コマ: 主人公と敵の場所だけを書き換える (計算はしない)。
  function update(now) {
    const th = now * SPEED / circ.r;                 // 円の角度
    S.player.x = circ.x + Math.cos(th) * circ.r;
    S.player.z = circ.z + Math.sin(th) * circ.r;
    // 向きは進む方 (θ が増える方の接線)。
    S.face.x = -Math.sin(th);
    S.face.z = Math.cos(th);
    for (let i = 0; i < mobs.length; i++) {
      const m = mobs[i];
      const s = m.s + Math.sin(now * m.w + m.ph) * 0.5;   // 時々前後に 0.5 メートル
      const a = th - s / circ.r;                         // 主人公より後ろ
      const r = circ.r + m.lat;
      m.e.x = circ.x + Math.cos(a) * r;
      m.e.z = circ.z + Math.sin(a) * r;
    }
    // 同じ種類どうしは 0.9 メートルより近づけない (世界座標で押し分ける。
    // 乱数は読まない・順は決定的なので、同じ now なら毎回同じ形)。
    for (let iter = 0; iter < 24; iter++) {
      let bad = 0;
      for (let i = 0; i < mobs.length; i++) {
        const a = mobs[i];
        for (let j = i + 1; j < mobs.length; j++) {
          const b = mobs[j];
          if (a.kind !== b.kind) continue;
          let dx = b.e.x - a.e.x, dz = b.e.z - a.e.z;
          let d = Math.hypot(dx, dz);
          if (d >= 0.9) continue;
          bad++;
          if (d < 1e-4) { dx = 1; dz = 0; d = 1; }   // 完全一致の時は決定的にずらす
          const push = (0.9 - d) / 2 / d;
          a.e.x -= dx * push; a.e.z -= dz * push;
          b.e.x += dx * push; b.e.z += dz * push;
        }
      }
      if (bad === 0) break;
    }
  }

  return { S, update, setStage };
}