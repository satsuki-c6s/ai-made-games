// 遊びの羊と牛の絵 (RULES 6・10・MOTION 8): 動きの部屋と同じ体 (animal.js) と
// 同じ動き (animalMotion.js) を池から使う。動く速さに足を合わせる (dist を渡す)。
// RULES 11: 毎コマ新しい物を作らない。表示する物と向きだけ S の動物から決める。
import * as THREE from 'three';
import { createSheep, createCow } from './animal.js';
import { createAnimalMotion } from './animalMotion.js';
import { crossY } from './ground.js';

const SHEEP_MAX = 20; // 群れ 5〜8 匹が重なる事があるので 2 群れぶん
const COW_MAX = 3;

export function createAnimalView(scene) {
  const pools = {
    sheep: [],
    cow: [],
  };
  // 動きの参数は動きの部屋 (room.js) と同じ物を使う (MOTION 8: 同じ体・同じ動き)。
  // 羊は横切る速さ 2.2 だけ動きの部屋 (0.7) から速い。足の位相は進んだ距離で
  // 進むので、速さに合わせて足が動く (すべらない)。
  // A06: slot ごとに黄金比で位相をずらす → 群れ 1 匹ずつの運び・耳・毛のゆれが
  // ずれる (定数オフセットなのですべらない性質はそのまま。crowd の人と同じ取り方)。
  const PHI = 0.6180339887498949;
  // 五周目: 群れ 1 匹ずつの外見のずれ (毛色・ぶち色)。本物の群れは 1 匹ずつ色が違う。
  // ずれは控えめ (白と生成りのあいだ)。material は色ごとにキャッシュされるので
  // 増えるのは material だけで draw call は変らない (mesh の数そのものは同じ)。
  const WOOL_TINTS = [0xf6f3ea, 0xfbf7ee, 0xefe8d6, 0xf3eee3];
  const PATCH_TINTS = [0x7a4a2a, 0x6a3a20, 0x8a5632];
  const HIDE_TINTS = [0xf2efe6, 0xf7f4ec, 0xeee9dc];
  // 七周目: 耳の大きさも 1 匹ずつ (0.92〜1.08)。本物の群れは 1 匹ずつ耳が違う。
  // 別の irrational で回す (毛色の slot と同じ番号だと揃うのでずらす)。
  const earScale = (i) => 0.92 + 0.16 * ((i * 0.7548776662) % 1);
  // 十二周目: 群れ 1 匹ずつの形のずれをさらに足す (耳の垂れ・鈴の大きさ・
  // 羊は毛の房の並び (woolSeed) と歩幅 (reach)。牛はぶちの並び (patchSeed))。
  // どれも別の irrational で回すので、色・耳・鈴・歩幅が揃って見えない。
  const frac = (x) => x - Math.floor(x);
  const earDroop = (i, off) => 0.90 + 0.20 * frac(i * 0.5698402909 + off);
  const bellScale = (i, off) => 0.92 + 0.16 * frac(i * 0.8191725134 + off);
  for (let i = 0; i < SHEEP_MAX; i++) {
    const s = createSheep({
      wool: WOOL_TINTS[i % WOOL_TINTS.length], earScale: earScale(i),
      woolSeed: 3 + i * 7, earDroop: earDroop(i, 0.13), bellScale: bellScale(i, 0.57),
    });
    s.root.visible = false;
    scene.add(s.root);
    pools.sheep.push({ parts: s, motion: createAnimalMotion(s,
      // 歩幅も 1 匹ずつ (±6%。stride は reach/duty なので運びの長さがずれる。
      // 位相は定数オフセットのままなのですべらない性質はそのまま)
      { speed: 2.2, reach: 0.16 * (0.94 + 0.12 * frac(i * 0.6180339887 + 0.29)),
        swing: 0.06, drop: 0.05, bob: 0.012, baseY: 0.62, phase: (i * PHI) % 1, tailLag: 0.55 }) });
  }
  for (let i = 0; i < COW_MAX; i++) {
    const c = createCow({ patch: PATCH_TINTS[i % PATCH_TINTS.length], hide: HIDE_TINTS[i % HIDE_TINTS.length],
      earScale: earScale(i + 7), patchSeed: 11 + i * 5, earDroop: earDroop(i, 0.61), bellScale: bellScale(i, 0.11) });
    c.root.visible = false;
    scene.add(c.root);
    pools.cow.push({ parts: c, motion: createAnimalMotion(c,
      { speed: 0.8, reach: 0.26, swing: 0.08, drop: 0.06, bob: 0.015, baseY: 1.15, phase: (i * PHI) % 1 }) });
  }
  const slots = new Map(); // 動物の id → { kind, idx, rotY }
  const free = {
    sheep: Array.from({ length: SHEEP_MAX }, (_, i) => i),
    cow: Array.from({ length: COW_MAX }, (_, i) => i),
  };

  // list: S.animals。gy: 地面の高さ (坂)。time: 今の秒 (草食べのゆれ)。
  // rate: 坂の傾き (A07 十三周目: 谷の坂の上げ幅)。渡さない時は crossY の既定
  const seen = new Set(); // 毎コマ新しい物を作らない (RULES 11)
  function updateAnimals(list, time, gy, rate) {
    seen.clear();
    for (const an of list) {
      seen.add(an.id);
      let slot = slots.get(an.id);
      const pool = pools[an.kind];
      if (!slot) {
        const idx = free[an.kind].pop();
        if (idx === undefined) continue; // 池より多くは同時に出ない (RULES 11)
        slot = { kind: an.kind, idx, rotY: Math.PI / 2 };
        slots.set(an.id, slot);
      }
      const entry = pool[slot.idx];
      // RULES 10: 羊は sheep・牛は cow (どちらも userData.id)。池のslotは
      // 別の動物で使い回すので、コマごとに今の id を入れる
      entry.parts.root.name = an.kind;
      entry.parts.root.userData.id = an.id;
      // 進む向きへ向ける (横切る羊・真ん中へ歩く牛)。止まっている牛は前の向き
      if (Math.abs(an.vx) > 0.01) slot.rotY = Math.atan2(an.vx, 0);
      entry.motion.update(time, {
        dist: an.dist,
        // 谷の坂 (A07 三周目): 柵の外から入る羊も坂の高さに乗る。
        // 遊びの帯 (|x| <= 12) は crossY = 0 なので道の真ん中は変らない
        x: an.x, y: gy(an.d) + crossY(an.x, an.d, rate), z: -an.d,
        rotY: slot.rotY,
        graze: an.kind === 'cow' && an.vx === 0,
      });
      entry.parts.root.visible = true;
    }
    // いなくなった動物を池へ戻す
    for (const [id, slot] of slots) {
      if (seen.has(id)) continue;
      pools[slot.kind][slot.idx].parts.root.visible = false;
      free[slot.kind].push(slot.idx);
      slots.delete(id);
    }
  }

  return { updateAnimals };
}