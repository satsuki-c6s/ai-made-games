// 大かまどが直った時の絵 (025・025b): js/view/bosses/index.js が毎コマ呼ぶ (合計 4.85 秒)。
// t は直ってからの秒。d = { x, z, ry, r } (消えた時の場所と向き・半径)。now は同じコマの時計。
//   0〜0.35: 頭の金色のねじが上 15 (下へ引く力 20) で高く飛び、体は 1 回ちぢんでのびる。
//     体の向きは、いちばん近い回り方でカメラの方 (yaw 0・前は +z) へなめらかに回る。
//   0.35〜1.85: ひとみとまぶたを隠してにっこりの顔 (弧 ⌒ 2 つ + にっこりの口) を出す。
//     口の火はやさしい黄色 #ffe08a。両方のこぶしを頭の横の高さ (肩を 0.35 上げる) まで
//     上げて左右に大きく 3 回振る (こぶしの動く幅は体の半径の 0.6 倍)。体は 3 回はずむ。
//     煙突から白い丸い煙が 3 つ「ぽっぽっぽっ」と出る (0.45・0.85・1.25 秒)。
//   1.85〜2.45: 上へ 1.4 はねながら 1 回転して小さくなる。
//   2.4: 「きらっ」の星 (大きさ 4.5) と紙ふぶき 90 枚 (2.4 秒)。こわれて飛び散る絵は使わない。
//   目・まぶた・腕は last.js の hide() が元に戻す (次に大物が出た時)。
import {
  TAU, GOLDEN, C_FIRE_CALM, PUFF_T, CONF_N, putSmoke, smokeTick,
  _m, _q, _e, _p, _s,
} from './lastparts.js';

export function collapse(b, d, t, now) {
  const r = d.r;
  if (!b.dying) {
    b.dying = true;
    b.happyOn = false;                  // にっこりの顔は 0.35 秒から (下で差し替える)
    b.ring.visible = false;
    b.boltSpin.visible = false;       // 頭のねじは高く飛ぶ (飛び散る絵は使わない)
    b.flySpin.visible = true;
    b.fireCalm = true;
    // ねじの飛び出し (頭のふたの真ん中の world の位置から)。
    const z0 = -0.10 * r;
    const cs = Math.cos(d.ry), sn = Math.sin(d.ry);
    b.flyX = d.x + z0 * sn;
    b.flyZ = d.z + z0 * cs;
    b.flyY = 2.46 * r;
    b.lastX = d.x; b.lastZ = d.z; b.lastR = r;   // 「ぽっぽっぽっ」の煙の場所
    // 床まで落ちる時刻 (y0 + 15t − 10t² = 0.25 × ねじの大きさ) としぼむ時間。
    const yLand = 0.25 * 0.60 * r;
    b.tLand = (15 + Math.sqrt(225 + 40 * (b.flyY - yLand))) / 40;
    b.puffN = 0;
  }

  const root = b.root;
  root.visible = true;
  root.position.set(d.x, 0, d.z);
  root.scale.set(r, r, r);
  b.bodyG.position.x = 0;
  b.bodyG.scale.setScalar(1);
  b.lids.position.y = 0;

  // 0.35 秒: ひとみとまぶたを消して、にっこりの顔 (弧 ⌒ 2 つ + にっこりの口) を出す。
  if (t >= 0.35 && !b.happyOn) {
    b.happyOn = true;
    b.face.geometry = b.hfg;              // 白目は残って、ひとみの代わりに弧 ⌒
    b.faceLine.geometry = b.hfgLine;
    b.lids.visible = false;              // おこり顔のまぶたは隠す
  }

  // 飛び散らない飛ぶねじ (解析的に: 上へ 15・下へ引く力 20・1 秒に 3 回転・床で 0.12 しぼむ)。
  if (t <= b.tLand) {
    b.flySpin.position.set(b.flyX, b.flyY + 15 * t - 10 * t * t, b.flyZ);
    b.flySpin.rotation.y = t * TAU * 3;
    b.flySpin.scale.setScalar(1);
  } else if (t <= b.tLand + 0.12) {
    const k = 1 - (t - b.tLand) / 0.12;
    b.flySpin.position.set(b.flyX, 0.25 * 0.60 * r, b.flyZ);
    b.flySpin.rotation.y = b.tLand * TAU * 3;
    b.flySpin.scale.setScalar(k);
  } else {
    b.flySpin.visible = false;
  }

  // 体: 1 回ちぢんで (0.8) のびる (1.15)。
  let sy = 1;
  if (t < 0.35) {
    // 1 回ちぢんで (0.8) のびる (1.15)。向きは従来 → いちばん近い回り方でカメラの方 (yaw 0) へ。
    const u = t / 0.35;
    sy = u < 0.5 ? 1 - 0.4 * u : 0.8 + 0.7 * (u - 0.5);
    root.rotation.y = d.ry * (1 - u);
  } else {
    root.rotation.y = 0;                 // 1.85 秒までそのまま
    if (t < 0.55) sy = 1.15 - 0.15 * ((t - 0.35) / 0.2);
  }
  root.scale.set(r, r * sy, r);

  // 0.35〜1.85: 両方のこぶしを頭の横の高さ (肩を 0.35 上げる) まで上げて左右に大きく 3 回振る。
  // こぶしの動く幅は体の半径の 0.6 倍 (rotation.z の幅 π/2 でこぶしの左右の幅 0.6)。
  // 体は 3 回はずむ。煙突から白い丸い煙が 3 つ「ぽっぽっぽっ」と出る。
  if (t >= 0.35 && t < 1.85) {
    const u = (t - 0.35) / 1.5;
    const ramp = Math.min(1, u / 0.15);
    b.bodyG.position.y = Math.abs(Math.sin(u * Math.PI * 3)) * 0.12;
    const wave = Math.sin(u * Math.PI * 6) * ramp;
    for (let i = 0; i < 2; i++) {
      b.arms[i].position.y = 1.60;
      b.arms[i].rotation.x = -2.3 * ramp;
      b.arms[i].rotation.z = (i === 0 ? 1 : -1) * 1.5 * wave;
    }
    while (b.puffN < 3 && t > PUFF_T[b.puffN]) {
      putSmoke(b, null, now, true);
      b.puffN++;
    }
  } else if (t >= 1.85) {
    for (let i = 0; i < 2; i++) {
      b.arms[i].position.y = 1.25;
      b.arms[i].rotation.set(0, 0, 0);
    }
  }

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

  // 口の火: 赤からやさしい黄色 #ffe08a へ (やさしくゆらぐ)。
  b.fireMat.color.setHex(C_FIRE_CALM).multiplyScalar(1 + 0.15 * Math.sin(t * 6));

  // 煙 (歩き煙は止まり、「ぽっぽっぽっ」の煙だけが続く)。
  smokeTick(b, now);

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