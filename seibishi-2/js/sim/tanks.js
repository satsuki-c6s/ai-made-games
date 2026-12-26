// 空気ボンベ (060): 庭 (yard) にだけの赤いボンベ 6 本。主人公がさわると
// 1 秒の「シーッ」の後で「ぽんっ」とはじけ、まわりの敵のねじをまとめて外す。
// はじけは blast.js の safe 爆発 (主人公には当たらない・大物には半分)。
// 計算だけ (three.js・DOM・時計・Math.random 禁止)。ボンベは乱数を使わない。
import { addBlast } from './blast.js';
import { sfx } from './data.js';

const POS = [[-12, -9], [12, -9], [-12, 9], [12, 9], [0, -18], [0, 18]];
const EXTRA = 0.35;     // さわったと見る距さ: 0.5 + 主人公の r + 0.35
const BLAST_R = 3.6;    // はじけの半径
const DMG = 130;        // はじけのdamage (大物には半分。blast.js の決まり)
const HISS_T = 1.0;     // 主人公がさわってからの「シーッ」の秒
const CHAIN_T = 0.25;   // 続けてはじける時の「シーッ」の遅れ
const GONE_T = 25;      // はじけてから空から降りるまでの秒
const DROP_T = 0.6;     // 空から降りる秒

// この刻みにひょっとして 'hiss' になったボンベの覚え (毎刻み使い回す)。
// ひょっとしたばかりの物は、この刻みでは t を減らさない。
const JUST = new Set();

export function initTanks(ctx) {
  const S = ctx.S;
  S.tanks = POS.map((p, i) => ({ id: i + 1, x: p[0], z: p[1], r: 0.5, st: 'ready', t: 0 }));
  S.tankKills = 0;   // ボンベで直った数 (killSweep が from: 'tank' を数える)
  // 060: ボンベのはじけは爆発の仕組み (blast.js) を使う。庭に無い字段を足す。
  if (S.blasts == null) {
    S.blasts = [];
    S.blastKills = 0;
    S.bestChain = 0;
    S.chain = { n: 0, t: 0 };
    S.chainEnd = null;
  }
}

export function tankTick(ctx, dt) {
  const S = ctx.S;
  const ts = S.tanks;
  if (ts == null) return;
  const p = S.player;
  JUST.clear();
  // 1) ready: 主人公が 0.5 + 主人公の r + 0.35 より近くなったら「シーッ」(1.0 秒)。
  //    同時に、半径 3.6 の中のほかの ready なボンベも 0.25 秒おくれて「シーッ」。
  for (let i = 0; i < ts.length; i++) {
    const k = ts[i];
    if (k.st !== 'ready') continue;
    if (Math.hypot(p.x - k.x, p.z - k.z) < 0.5 + p.r + EXTRA) {
      k.st = 'hiss';
      k.t = HISS_T;
      sfx(S, 'hiss', 1, k.x, k.z);
      JUST.add(k);
      chainNear(ctx, k);
    }
  }
  // 2) 残り秒とはじけ (この刻みにひょっとしたばかりの物は減らさない)
  for (let i = 0; i < ts.length; i++) {
    const k = ts[i];
    if (JUST.has(k)) continue;
    if (k.st === 'hiss') {
      k.t -= dt;
      if (k.t <= 0) {
        // 「ぽんっ」: safe はじけ (主人公には当たらない。大物には半分)。
        // from: 'tank' を渡すと killSweep が S.tankKills に数える。
        addBlast(ctx, { x: k.x, z: k.z, r: BLAST_R, dmg: DMG, type: 'safe', wait: 0, from: 'tank' });
        k.st = 'gone';
        k.t = GONE_T;
      }
    } else if (k.st === 'gone') {
      k.t -= dt;
      if (k.t <= 0) { k.st = 'drop'; k.t = DROP_T; }
    } else if (k.st === 'drop') {
      k.t -= dt;
      if (k.t <= 0) { k.st = 'ready'; k.t = 0; }
    }
  }
}

// 「シーッ」の間に、半径 3.6 の中にあるほかの ready なボンベも 0.25 秒おくれて
// 「シーッ」になる (続けてはじける)。遠くのボンベへも、続けて伝わる。
function chainNear(ctx, k) {
  const ts = ctx.S.tanks;
  for (let i = 0; i < ts.length; i++) {
    const o = ts[i];
    if (o === k || o.st !== 'ready') continue;
    if (Math.hypot(o.x - k.x, o.z - k.z) <= BLAST_R) {
      o.st = 'hiss';
      o.t = CHAIN_T;
      sfx(ctx.S, 'hiss', 1, o.x, o.z);
      JUST.add(o);
      chainNear(ctx, o);
    }
  }
}