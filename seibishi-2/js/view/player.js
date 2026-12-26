// 主人公の整備士の絵 (ART「主人公」のかたち)。毎コマ新しい物を作らない。
// 013: 絵の形は js/view/playerbuild.js に分けた (buildPlayer)。ここは動きだけ。
//   絵は全部 1.25 倍・二重のふち (内 #2a2230・外 白)・目立つ色・大きな目・
//   足もとの白い輪+緑の輪+やわらかい光。当たる大きさは sim のまま (絵だけ)。
// 動き (前のまま): 歩行の弾みと手足・つま先の上げ・頭の遅れ・手袋の遅れ・
//   体のよじり・呼吸と着地のつぶれ・足もとの土けむり・点滅・取った時の光。
import * as THREE from 'three';
import { layerY } from './layers.js';

export { buildPlayer } from './playerbuild.js';

const C_DUST = 0x6f695e;    // 足もとの土けむり (群れの土けむりと同じ色)
const C_DUSTFADE = 0xb7b0a4; // 土けむりが消える時の床の中間色 (色で薄れる)
const C_PALE = new THREE.Color(0xffe98a);   // 029c: うすい黄 (光の輪の 白 → うすい黄 → 透明)
const colDust = new THREE.Color(C_DUST);
const colDustFade = new THREE.Color(C_DUSTFADE);

// sim の state を描くだけ。計算はしない (view.js の sync から呼ぶ)。
// 021b: 4 つ目の引数は「始めの画面か」 (view が渡す)。true の時だけ
//   外の白いふちと足もとの白い光・緑の輪を消す (遊びの時は今のまま)。
export function syncPlayer(p, sim, now, isTitle) {
  const px = sim.player.x, pz = sim.player.z;
  const dt = Math.min(0.1, Math.max(0, now - p.lastNow));
  p.lastNow = now;
  const moving = Math.abs(px - p.lastPx) + Math.abs(pz - p.lastPz) > 1e-6;
  p.lastPx = px; p.lastPz = pz;

  // 動く向きへ体を向ける (sim.face は動く向き。止まった間は前回の向き)。
  // 034a: 港の波に乗る時だけ sim.player.vY (絵だけ。portwave2.js が置く。ほかの所は 0)。
  // 053: フォークリフトに乗っている間 (sim.ride) は座席の高さ 0.72 に上げる。
  //   落ちる時 (drop) と降りる時 (hop) の高さは js/view/items/lift.js が足す。
  const riding = !!sim.ride;
  p.group.position.set(px, riding ? 0.72 : ((sim.stage === 'port' ? sim.player.vY : 0) || 0), pz);
  p.group.rotation.y = Math.atan2(sim.face.x, sim.face.z);

  // 021b: 始めの画面かどうかが変わった時だけ、隠す物を入れ替える。
  const title = !!isTitle;
  if (p.titleOn !== title) {
    p.titleOn = title;
    for (let i = 0; i < p.whites.length; i++) p.whites[i].visible = !title;
    p.glow.visible = !title;
    p.ringG.visible = !title;
  }

  // 086b: 部品倉庫だけ、足もとの光と輪を動く床の板より上へ (順番はそのまま)。
  if (p.liftStage !== sim.stage) {
    p.liftStage = sim.stage;
    const gy = layerY('glow', sim.stage);
    const ry = layerY('ring', sim.stage);
    p.glow.position.y = gy;
    p.ringW.position.y = ry;
    p.ringG.position.y = ry;
    p.pulse.position.y = ry + 0.005;
    p.pulseRim.position.y = ry + 0.0025;
  }

  // 053: フォークリフトに乗っている間 (sim.ride) は座席に座る (脚を前に曲げ、
  //   手にハンドル。体は進む向き)。歩行のアニメは進めない。高さは上で 0.72。
  if (riding) {
    const ks = Math.min(1, dt * 12);
    p.legs[0].rotation.x += (-1.35 - p.legs[0].rotation.x) * ks;
    p.legs[1].rotation.x += (-1.35 - p.legs[1].rotation.x) * ks;
    p.boots[0].rotation.x += (1.15 - p.boots[0].rotation.x) * ks;
    p.boots[1].rotation.x += (1.15 - p.boots[1].rotation.x) * ks;
    p.boots[0].position.y = -0.32;
    p.boots[1].position.y = -0.32;
    p.arms[0].rotation.x += (-1.15 - p.arms[0].rotation.x) * ks;
    p.arms[1].rotation.x += (-1.15 - p.arms[1].rotation.x) * ks;
    p.arms[0].rotation.z += (-0.3 - p.arms[0].rotation.z) * ks;
    p.arms[1].rotation.z += (0.3 - p.arms[1].rotation.z) * ks;
    p.gloves[0].rotation.x = 0;
    p.gloves[1].rotation.x = 0;
    p.torso.rotation.x += (0.06 - p.torso.rotation.x) * ks;
    p.torso.rotation.y += (0 - p.torso.rotation.y) * ks;
    p.torso.rotation.z += (0 - p.torso.rotation.z) * ks;
    p.torso.position.y = 0;
    p.torso.scale.y += (1 - p.torso.scale.y) * ks;
    p.torso.scale.x += (1 - p.torso.scale.x) * ks;
    p.torso.scale.z = p.torso.scale.x;
    p.head.rotation.x += (0 - p.head.rotation.x) * ks;
    p.head.rotation.y += (0 - p.head.rotation.y) * ks;
    p.box.rotation.z += (0 - p.box.rotation.z) * ks;
  } else {
    // 歩行: 歩いている間だけ位相を進める。止まると手足は元の位置へ戻る。
    if (moving) p.phase += dt * 9;
    const swing = moving ? Math.sin(p.phase) : 0;
    const k = Math.min(1, dt * 12);   // 止まると滑らかに元へ
    p.arms[0].rotation.x += ((swing * 0.7) - p.arms[0].rotation.x) * k;
    p.arms[1].rotation.x += ((-swing * 0.7) - p.arms[1].rotation.x) * k;
    p.legs[0].rotation.x += ((-swing * 0.8) - p.legs[0].rotation.x) * k;
    p.legs[1].rotation.x += ((swing * 0.8) - p.legs[1].rotation.x) * k;
    // つま先の上げ: 前に振った脚の靴だけ先を持ち上げる (歩幅が読める)。
    const f0 = moving ? Math.max(0, swing) : 0;
    const f1 = moving ? Math.max(0, -swing) : 0;
    p.boots[0].rotation.x += ((-0.5 * f0) - p.boots[0].rotation.x) * k;
    p.boots[1].rotation.x += ((-0.5 * f1) - p.boots[1].rotation.x) * k;
    p.boots[0].position.y = -0.32 + f0 * 0.07;
    p.boots[1].position.y = -0.32 + f1 * 0.07;
    // 手袋の遅れ (5 周目): 手袋は腕よりゆっくり追いつく (ふにゃふにゃの大きな手袋)。
    // 世界角度 = 追いついた角度 になる様、腕の現在角度から引いて入れる。
    const kl = Math.min(1, dt * 7);
    p.gloveLag[0] += ((swing * 0.7) - p.gloveLag[0]) * kl;
    p.gloveLag[1] += ((-swing * 0.7) - p.gloveLag[1]) * kl;
    p.gloves[0].rotation.x = p.gloveLag[0] - p.arms[0].rotation.x;
    p.gloves[1].rotation.x = p.gloveLag[1] - p.arms[1].rotation.x;
    // 腕は外にも開く (止まった時も少し開いて、上から橙の手袋が見える。体と重ならない)。
    const out = moving ? 0.17 : 0.13;
    p.arms[0].rotation.z += ((-out) - p.arms[0].rotation.z) * k;
    p.arms[1].rotation.z += ((out) - p.arms[1].rotation.z) * k;
    // 歩いている間は前にかがむ (走りに近い姿勢)。止まると元へ。
    p.torso.rotation.x += ((moving ? 0.1 : 0) - p.torso.rotation.x) * k;
    // 歩くと体がよじる (4 周目): 手足の振りと逆向きに腰からねじる。止まると元へ。
    p.torso.rotation.y += ((moving ? Math.sin(p.phase) * 0.09 : 0) - p.torso.rotation.y) * k;
    // 歩くと体が左右にも揺れる (弾みと合わせて歩幅が読める)。止まると元へ。
    p.torso.rotation.z += ((moving ? Math.sin(p.phase) * 0.05 : 0) - p.torso.rotation.z) * k;
    // 頭は 1 歩に 2 回小さくうなずく。5 周目: 体のよじりに従ってゆっくり揺れる
    //   (頭の遅れ。逆向きに半分従うので体に対して頭が揺れて見える)。止まると元へ。
    p.head.rotation.x += ((moving ? Math.sin(p.phase * 2) * 0.06 : 0) - p.head.rotation.x) * k;
    p.head.rotation.y += ((moving ? -Math.sin(p.phase) * 0.045 : 0) - p.head.rotation.y) * k;
    // 体が弾む (足もとの輪は床のまま)。道具箱はゆっくりゆれる。
    p.torso.position.y = moving ? Math.abs(Math.sin(p.phase)) * 0.07 : 0;
    p.box.rotation.z += ((moving ? Math.sin(p.phase) * 0.12 : 0) - p.box.rotation.z) * k;
    // 呼吸と着地のつぶれ (6 周目): 止まると胸が小さく上下する (0.8 Hz・彫像に
    //   ならない)。歩くと着地 (弾みの底) で潰けて天辺で伸びる (重み)。
    const br = moving ? 0 : Math.sin(now * 5) * 0.012;
    const land = moving ? (1 + Math.cos(p.phase * 2)) * 0.5 : 0;
    const apex = moving ? 1 - land : 0;
    p.torso.scale.y += ((1 + br - land * 0.05 + apex * 0.035) - p.torso.scale.y) * k;
    p.torso.scale.x += ((1 - br * 0.6 + land * 0.045 - apex * 0.025) - p.torso.scale.x) * k;
    p.torso.scale.z = p.torso.scale.x;
  }
  // 足もとの土けむり (6 周目): 足を踏むと同じ刻み (位相が π の倍数を越える)
  //   に粒が 2 つでる。粒は 0.45 秒で広って色で消える (12 粒使い回し)。
  //   053: フォークリフトに乗っている間は出さない (車輪の土けむりは lift.js が出す)。
  if (moving && !riding) {
    const step = Math.floor(p.phase / Math.PI);
    if (step !== p.lastStep) {
      p.lastStep = step;
      for (let s = 0; s < 2; s++) {
        const d = p.dustPool[p.dustNext % 12];
        p.dustNext++;
        d.t = 0.45;
        d.x = px + sim.face.z * (s ? 0.14 : -0.14);
        d.z = pz - sim.face.x * (s ? 0.14 : -0.14);
      }
    }
  }
  let dustAny = false;
  for (let i = 0; i < 12; i++) if (p.dustPool[i].t > 0) { dustAny = true; break; }
  if (dustAny || p.dustOn) {
    for (let i = 0; i < 12; i++) {
      const d = p.dustPool[i];
      if (d.t > 0) {
        d.t = Math.max(0, d.t - dt);
        const u = 1 - d.t / 0.45;
        const r = 0.1 + u * 0.26;
        p.m4.makeScale(r, 1, r).setPosition(d.x, 0, d.z);
        p.col.copy(colDust).lerp(colDustFade, u);
        p.dust.setColorAt(i, p.col);
      } else {
        p.m4.makeScale(0, 0, 0);
      }
      p.dust.setMatrixAt(i, p.m4);
    }
    p.dust.instanceMatrix.needsUpdate = true;
    if (p.dust.instanceColor) p.dust.instanceColor.needsUpdate = true;
    p.dustOn = dustAny;
  }

  // 074a: 当たった後の 0.7 秒は、消さずに白く光る (1 秒に 3 回まで切りかわる)。
  p.group.visible = true;
  const hot = sim.inv > 0 && Math.floor(now * 3) % 2 !== 0;
  if (p.flashes) for (let i = 0; i < p.flashes.length; i++) p.flashes[i].visible = hot;
  // 074a: 当たった瞬間の合図 — 足もとの緑の輪を inv > 0.45 の間だけ赤く
  //   (輪の材料は主人公だけの物。共用の材料は変えない)。
  p.ringG.material.color.setHex(sim.inv > 0.45 ? 0xff5a4a : 0x22b573);

  // ねじを取った時の小さな光 (RULES 10「飛んできて主人公が小さく光る」)。
  // exp が増えた刻みを view が見る (sim は触らない)。新しい sim ではリセット。
  if (p.lastSim !== sim) { p.lastSim = sim; p.lastExp = sim.exp; p.glowT = 0; p.pulseT = 0; p.combo = 1; p.comboT = -9; }
  if (sim.exp > p.lastExp) {
    // A08 6 周目: 1 秒以内の連続で combo が上がり (6 まで)、光りが強くなる。
    p.combo = (now - p.comboT < 1) ? Math.min(6, p.combo + 1) : 1;
    p.comboT = now;
    p.glowT = 0.3; p.pulseT = 0.25;
  }
  p.lastExp = sim.exp;
  const cb = 1 + 0.1 * (p.combo - 1);   // 1 〜 1.5
  // 足もとの光の輪: 0.5 から 1.6 まで広って消える (取った 0.25 秒だけ)。
  if (p.pulseT > 0) {
    p.pulseT = Math.max(0, p.pulseT - dt);
    const u = 1 - p.pulseT / 0.25;
    const r = 0.5 + u * 1.1;
    p.pulse.visible = p.pulseRim.visible = true;
    p.pulse.scale.set(r, r, 1);
    p.pulseRim.scale.set(r * 1.06, r * 1.06, 1);
    p.pulse.material.opacity = Math.min(1, 0.9 * cb) * (1 - u);
    p.pulseRim.material.color.setHex(0xffffff).lerp(C_PALE, Math.min(1, u * 1.8));
    p.pulseRim.material.opacity = Math.min(1, 0.7 * cb) * (1 - u);
  } else if (p.pulse.visible) {
    p.pulse.visible = p.pulseRim.visible = false;
  }
  if (p.glowT > 0) {
    p.glowT = Math.max(0, p.glowT - dt);
    const gl = p.glowT / 0.3;   // 1 → 0 にうしなう
    p.mats.suit.emissive.setRGB(0.4 * gl * cb, 0.3 * gl * cb, 0.02 * gl);
    p.mats.helm.emissive.setRGB(0.3 * gl * cb, 0.22 * gl * cb, 0.01 * gl);
    p.mats.glove.emissive.setRGB(0.35 * gl * cb, 0.2 * gl * cb, 0);
    p.spark.visible = true;
    p.spark.position.y = 1.55 + (1 - gl) * 0.3;
    p.spark.scale.setScalar((0.5 + gl * 0.7) * (1 + 0.08 * (p.combo - 1)));
    p.spark.rotation.y += dt * 7;
  } else if (p.spark.visible) {
    p.mats.suit.emissive.setRGB(0, 0, 0);
    p.mats.helm.emissive.setRGB(0, 0, 0);
    p.mats.glove.emissive.setRGB(0, 0, 0);
    p.spark.visible = false;
  }
}