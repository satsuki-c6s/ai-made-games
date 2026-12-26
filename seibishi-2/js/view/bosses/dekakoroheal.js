// でかコロが直った時の絵 (074): js/view/bosses/index.js が毎コマ呼ぶ (合計 4.85 秒)。
// lastheal.js (大かまど) と同じ時間割。t は直ってからの秒。d = { x, z, ry, r }。now は同じコマの時計。
//   0〜0.35: 顔は カメラの方 (yaw 0) へ回り、頭の金色のねじが上 15 (下へ引く力 20) で高く飛び、
//     回りながら落ちて 0.12 しぼんで消える。体は 1 回ちぢんで (0.8) のびる (1.15)。
//   0.35〜1.85: ひとみとまぶたを隠して にっこりの弧 ⌒ (太さ = 白目の半径の 0.28 倍) を出す。
//     ほっぺはそのまま。両方の手を頭の上へ上げて 大きく 3 回振る。体は 3 回 小にはねる。
//   1.85〜2.45: 上へ 1.4 はねながら 1 回転して小さくなる。
//   2.4: 「きらっ」の星 (大きさ 4.5) と 紙ふぶき 24 枚 (赤白黄・2.4 秒)。こわれて飛び散る絵は使わない。
//   目・まぶた・腕は dekakoro.js の hide() が元に戻す (次に大物が出た時)。
import * as THREE from 'three';
import { TAU, GOLDEN } from './dekakoroparts.js';

export const CONF_H = 24;      // 直った時の紙ふぶきの枚数

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function collapse(b, d, t, now) {
  const r = d.r;
  if (!b.dying) {
    b.dying = true;
    b.happyOn = false;                  // にっこりの顔は 0.35 秒から (下で差し替える)
    b.ring.visible = false;
    b.confShrink.count = 0;
    b.shrinkFxT = -1;
    b.streaks[0].visible = false;
    b.streaks[1].visible = false;
    b.streakT = -1;
    b.boltSpin.visible = false;        // 頭のねじは高く飛ぶ (飛び散る絵は使わない)
    b.flySpin.visible = true;
    // ねじの飛び出し (頭の真ん中の world の位置から)。
    b.flyX = d.x;
    b.flyZ = d.z;
    b.flyY = 1.86 * r;
    // 床まで落ちる時刻 (y0 + 15t − 10t² = 0.25 × ねじの大きさ) としぼむ時間。
    const yLand = 0.25 * 0.62 * r;
    b.tLand = (15 + Math.sqrt(225 + 40 * (b.flyY - yLand))) / 40;
  }

  const root = b.root;
  root.visible = true;
  root.position.set(d.x, 0, d.z);
  root.scale.set(r, r, r);
  b.bodyG.rotation.set(0, 0, 0);
  b.bodyG.position.y = 0;
  b.rollG.rotation.x = 0;
  b.lids.position.y = 0;

  // 0.35 秒: ひとみとまぶたを消して、にっこりの弧 ⌒ を出す。
  if (t >= 0.35 && !b.happyOn) {
    b.happyOn = true;
    b.pupils.visible = false;
    b.lids.visible = false;
    b.arcs.visible = true;
  }

  // 飛び散らない飛ぶねじ (解析的に: 上へ 15・下へ引く力 20・1 秒に 3 回転・床で 0.12 しぼむ)。
  if (t <= b.tLand) {
    b.flySpin.position.set(b.flyX, b.flyY + 15 * t - 10 * t * t, b.flyZ);
    b.flySpin.rotation.y = t * TAU * 3;
    b.flySpin.scale.setScalar(1);
  } else if (t <= b.tLand + 0.12) {
    const k = 1 - (t - b.tLand) / 0.12;
    b.flySpin.position.set(b.flyX, 0.25 * 0.62 * r, b.flyZ);
    b.flySpin.rotation.y = b.tLand * TAU * 3;
    b.flySpin.scale.setScalar(k);
  } else {
    b.flySpin.visible = false;
  }

  // 体: 1 回ちぢんで (0.8) のびる (1.15)。向きは従来 → いちばん近い回り方でカメラの方 (yaw 0) へ。
  let sy = 1;
  if (t < 0.35) {
    const u = t / 0.35;
    sy = u < 0.5 ? 1 - 0.4 * u : 0.8 + 0.7 * (u - 0.5);
    root.rotation.y = d.ry * (1 - u);
  } else {
    root.rotation.y = 0;               // 1.85 秒までそのまま
    if (t < 0.55) sy = 1.15 - 0.15 * ((t - 0.35) / 0.2);
  }
  root.scale.set(r, r * sy, r);

  // 0.35〜1.85: 両方の手を頭の上へ上げて 大きく 3 回振る。体は 3 回 小にはねる。
  if (t >= 0.35 && t < 1.85) {
    const u = (t - 0.35) / 1.5;
    const ramp = Math.min(1, u / 0.15);
    b.bodyG.position.y = Math.abs(Math.sin(u * Math.PI * 3)) * 0.12;
    const wave = Math.sin(u * Math.PI * 6) * ramp;
    for (let i = 0; i < 2; i++) {
      b.arms[i].position.y = 1.15;
      b.arms[i].rotation.x = -2.6 * ramp;
      b.arms[i].rotation.z = (i === 0 ? 1 : -1) * 1.2 * wave;
    }
  } else if (t >= 1.85) {
    for (let i = 0; i < 2; i++) {
      b.arms[i].position.y = 0.90;
      b.arms[i].rotation.set(0, 0, 0);
    }
  }

  // 1.85〜2.45: 上へ 1.4 はねながら 1 回転して小さくなる。
  if (t >= 1.85 && t < 2.45) {
    const u = (t - 1.85) / 0.6;
    root.position.y = 1.4 * 4 * u * (1 - u);
    root.rotation.y = TAU * u;         // 直った向き (0) から 1 回転
    const k = 1 - u;
    root.scale.set(r * k, r * k, r * k);
  } else if (t >= 2.45) {
    root.visible = false;
  }

  // 最後の「きらっ」と紙ふぶき (2.4 から: 星 0.45 秒・紙ふぶき 2.4 秒)。
  if (t >= 2.4) {
    const v = (t - 2.4) / 0.45;
    if (v < 1) {
      const s = 4.5 * Math.sin(Math.PI * v);
      b.starW.visible = true;
      b.starY.visible = true;
      b.starW.position.set(d.x, 2.6, d.z);
      b.starY.position.set(d.x, 2.6, d.z);
      b.starW.scale.set(s, s, 1);
      b.starY.scale.set(s * 1.35, s * 1.35, 1);
    } else {
      b.starW.visible = false;
      b.starY.visible = false;
    }
    const w = (t - 2.4) / 2.4;
    const tt = t - 2.4;
    if (w < 1) {
      b.confHeal.count = CONF_H;
      b.confHeal.material.opacity = 1 - w;
      for (let i = 0; i < CONF_H; i++) {
        const a = i * GOLDEN;
        const spd = 3.0 + (i % 5) * 0.7;
        const vy = 4.0 + (i % 7) * 0.5;
        _p.set(d.x + Math.cos(a) * spd * tt,
          2.2 + vy * tt - 4.9 * tt * tt,
          d.z + Math.sin(a) * spd * tt);
        _e.set(tt * (2 + i % 3), tt * 3, a);
        _q.setFromEuler(_e);
        _m.compose(_p, _q, _s.set(1, 1, 1));
        b.confHeal.setMatrixAt(i, _m);
      }
      b.confHeal.instanceMatrix.needsUpdate = true;
    } else {
      b.confHeal.count = 0;
    }
  }
}