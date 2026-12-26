// 大タービンが直った時の絵 (071): js/view/bosses/index.js が毎コマ呼ぶ (合計 4.85 秒)。
// t は直ってからの秒。d = { x, z, ry, r } (消えた時の場所と向き・半径)。now は同じコマの時計。
//   0〜0.35: 体はカメラの方 (yaw 0・前は +z) へ向き直り、頭のねじが高く飛ぶ
//     (上へ 15・下へ引く力 20・1 秒に 3 回転・床で 0.12 しぼむ)。
//   0.35〜1.85: ひとみとまぶたを消して、にっこりの弧 ⌒ (太さは白目の半径の 0.28 倍) と
//     ほっぺを出す。羽根がゆっくり回って、ぱたぱたさせる (手を振るかわり)。
//     花びらのように色の紙が舞い上がる。体を左右に 3 回ゆらすのはしない。
//   1.85〜2.45: 上へ 1.4 はねながら 1 回転して小さくなる。
//   2.4: 「きらっ」の星 (大きさ 4.5) と紙ふぶき 90 枚。こわれて飛び散る絵は使わない。
//   目・まぶた・羽根は taabin.js の hide() が元に戻す (次に大物が出た時)。
import {
  TAU, GOLDEN, CONF_N, BLADE_N,
  _m, _q, _e, _p, _s, petalTick,
} from './taabinparts.js';

export function collapse(b, d, t, now) {
  const r = d.r;
  if (!b.dying) {
    b.dying = true;
    b.happyOn = false;                  // にっこりの顔は 0.35 秒から (下で差し替える)
    b.ring.visible = false;
    b.boltSpin.visible = false;        // 頭のねじは高く飛ぶ (飛び散る絵は使わない)
    b.flySpin.visible = true;
    b.windIM.visible = false;
    b.spiral.visible = false;
    b.cloudIM.visible = false;
    for (let k = 0; k < 3; k++) b.rings[k].visible = false;
    b.trailIM.visible = false;
    b.dustIM.visible = false;
    b.blur.visible = false;
    for (let i = 0; i < BLADE_N; i++) b.blades[i].visible = true;
    // ねじの飛び出し (頭のねじの world の位置から)。
    const z0 = -0.16 * r;
    const cs = Math.cos(d.ry), sn = Math.sin(d.ry);
    b.flyX = d.x + z0 * sn;
    b.flyZ = d.z + z0 * cs;
    b.flyY = 1.62 * r;
    // 床まで落ちる時刻 (y0 + 15t − 10t² = 0.25 × ねじの大きさ) としぼむ時間。
    const yLand = 0.25 * 0.5 * r;
    b.tLand = (15 + Math.sqrt(225 + 40 * (b.flyY - yLand))) / 40;
  }

  const root = b.root;
  root.visible = true;
  root.position.set(d.x, 0, d.z);
  b.bodyG.rotation.z = 0;
  b.bodyG.scale.setScalar(1);
  b.pupilG.rotation.z = 0;

  // 0.35 秒: ひとみとまぶたを消して、にっこりの弧 ⌒ を出す (ほっぺは常に見える)。
  if (t >= 0.35 && !b.happyOn) {
    b.happyOn = true;
    b.pupil.visible = false;
    b.lids.visible = false;
    b.happy.visible = true;
  }

  // 飛び散らない飛ぶねじ (解析的に: 上へ 15・下へ引く力 20・1 秒に 3 回転・床で 0.12 しぼむ)。
  if (t <= b.tLand) {
    b.flySpin.position.set(b.flyX, b.flyY + 15 * t - 10 * t * t, b.flyZ);
    b.flySpin.rotation.y = t * TAU * 3;
    b.flySpin.scale.setScalar(1);
  } else if (t <= b.tLand + 0.12) {
    const k = 1 - (t - b.tLand) / 0.12;
    b.flySpin.position.set(b.flyX, 0.25 * 0.5 * r, b.flyZ);
    b.flySpin.rotation.y = b.tLand * TAU * 3;
    b.flySpin.scale.setScalar(k);
  } else {
    b.flySpin.visible = false;
  }

  // 0〜0.35 秒: 体は 1 回ちぢんでのび、いちばん近い回り方でカメラの方 (yaw 0) へ向く。
  let sy = 1;
  if (t < 0.35) {
    const u = t / 0.35;
    sy = u < 0.5 ? 1 - 0.3 * u : 0.7 + 0.6 * (u - 0.5);
    root.rotation.y = d.ry * (1 - u);
  } else {
    root.rotation.y = 0;                 // 1.85 秒までそのまま
  }
  root.scale.set(r, r * sy, r);

  // 0.35〜1.85: 羽根がゆっくり回ってぱたぱた (手を振るかわり)。色の紙が舞い上がる。
  if (t >= 0.35 && t < 1.85) {
    const u = (t - 0.35) / 1.5;
    const ramp = Math.min(1, u / 0.15);
    for (let i = 0; i < BLADE_N; i++) {
      b.bladePivots[i].rotation.y = (i / BLADE_N) * TAU + t * 1.6;
      b.blades[i].rotation.z = Math.sin(t * 11 + i * (TAU / BLADE_N)) * 0.5 * ramp;
    }
  }
  petalTick(b, d, t);

  // 1.85〜2.45: 上へ 1.4 はねながら 1 回転して小さくなる。
  if (t >= 1.85 && t < 2.45) {
    const u = (t - 1.85) / 0.6;
    root.position.y = 1.4 * 4 * u * (1 - u);
    root.rotation.y = TAU * u;           // 直った向き (0) から 1 回転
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
      b.confIM.count = CONF_N;
      b.confIM.material.opacity = 1 - w;
      for (let i = 0; i < CONF_N; i++) {
        const a = i * GOLDEN;
        const spd = 3.0 + (i % 5) * 0.7;
        const vy = 4.0 + (i % 7) * 0.5;
        _p.set(d.x + Math.cos(a) * spd * tt,
          2.2 + vy * tt - 4.9 * tt * tt,
          d.z + Math.sin(a) * spd * tt);
        _e.set(tt * (2 + i % 3), tt * 3, a);
        _q.setFromEuler(_e);
        _m.compose(_p, _q, _s.set(1, 1, 1));
        b.confIM.setMatrixAt(i, _m);
      }
      b.confIM.instanceMatrix.needsUpdate = true;
    } else {
      b.confIM.count = 0;
    }
  }
}