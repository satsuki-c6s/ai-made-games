// でかコロの絵 (074): 港の途中の大物。ボウリングの玉のようにころがる大きなコロ。
// 朱の大きな球: 下の 3 分の 1 が濃い朱・まわりの白い帯と金のステュッド 10・
// 大きな白目 2 (ひとみ・おこりまぶた)・への字の口と歯 2・ほっぺ 2・
// 丸い足 2・短い腕 2 (丸い手)・頭の金色のねじ。半径 1 で作り (前は +z)、Group に e.r を掛ける。
// 動き: 歩く = 体を左右 10 度にかたむけ ぱふん ぱふん (足がつく时 0.94 倍につぶれる)。
//   ねらう (aim) = 体を後ろに 20 度 そらし、その場で足をばたばた (土けむり)。目は鋭い (まぶたが下がる)。
//   ころがる (roll) = 手と足をたたみ、球ごと e.rollA の向きへ回る (顔も一緒に回る)。
//     後ろに 1 秒に 10 杯の土けむり・床に白い筋 2 本。のけられた敵は 高さ 4 まで飛び
//     ぼんぼりと回り ぽん と着く (絵の演出。残った敵の rollBy 目印から)。
//   止まった時 (roll → walk): 目は 0.5 秒 ぐるぐる。分かれる時 (shrinkT 0.5): 体は
//     1.15 → 1 にはね、赤い紙ふぶきと白い輪。当たった時: 体の色を 1.15 倍に明るく。
// 土けむり・のけられた敵・床の筋・紙ふぶきは js/view/bosses/dekakoroact.js。
// 直った時 (合計 4.85 秒): js/view/bosses/dekakoroheal.js の collapse。
// 描き物の数: 歩き 体 1+ふち 1・帯 1+ふち 1・顔 4・口 1+ふち 1・足 2+ふち 2・腕 2+ふち 2・
//   ねじ 1+ふち 1 = 18。ふちの線 0.045 (できあがり 0.09 メートル)。目・ほっぺには付けない。
import * as THREE from 'three';
import { toon, shell, lineMat } from '../kit.js';
import { boltGeo } from '../kinds/bolt.js';
import {
  D, TAU,
  bodyGeo, bandGeo, eyeGeo, pupilGeo, lidGeo, mouthGeo, cheekGeo,
  footGeo, armGeo, arcGeo, spiralGeo, pinGeo, starGeo, happyGeo,
} from './dekakoroparts.js';
import {
  DUST_N, PIN_N, CONF_S,
  mkConf, putDust, dustTick, spawnPin, pinTick, streakTick, shrinkFx,
} from './dekakoroact.js';
import { collapse, CONF_H } from './dekakoroheal.js';

export default {
  id: 'dekakoro',

  build(scene) {
    const LINE = 0.045;               // ふちの線の太さ (できあがり 0.09 メートル ÷ 2.0)
    const mat = toon().clone();       // 体 (頂点色 × mat.color。当たった時 1.15 倍に明るく)
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    const bodyG = new THREE.Group();  // はねるとかたむく つぶれる 内側
    root.add(bodyG);
    const rollG = new THREE.Group();  // roll で球ごと回る (顔も一緒に)
    bodyG.add(rollG);

    const bg = bodyGeo();
    const body = new THREE.Mesh(bg, mat);
    body.name = 'dkBody';
    body.add(new THREE.Mesh(shell(bg, LINE), lineMat()));
    rollG.add(body);

    const bandg = bandGeo();
    const band = new THREE.Mesh(bandg, mat);
    band.name = 'dkBand';
    band.add(new THREE.Mesh(shell(bandg, LINE), lineMat()));
    rollG.add(band);

    // 白目・ひとみ・まぶた・ほっぺ: ふちの線は付けない (目の物と同じ流儀)。
    const whites = new THREE.Mesh(eyeGeo(), mat);
    whites.name = 'dkWhite';
    rollG.add(whites);
    const pupils = new THREE.Mesh(pupilGeo(), mat);
    pupils.name = 'dkPupil';
    rollG.add(pupils);
    const lids = new THREE.Mesh(lidGeo(), mat);
    lids.name = 'dkLid';
    rollG.add(lids);

    const mg = mouthGeo();
    const mouth = new THREE.Mesh(mg, mat);
    mouth.name = 'dkMouth';
    mouth.add(new THREE.Mesh(shell(mg, LINE), lineMat()));
    rollG.add(mouth);

    const cheeks = new THREE.Mesh(cheekGeo(), mat);
    cheeks.name = 'dkCheek';
    rollG.add(cheeks);

    // にっこりの弧 (直った時) と ぐるぐる (止まった時): 普段は隠し。
    const arcs = new THREE.Mesh(arcGeo(), mat);
    arcs.name = 'dkArc';
    arcs.visible = false;
    rollG.add(arcs);
    const sg = spiralGeo();
    const spirals = [];
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Mesh(sg, mat);
      sp.name = 'dkSpiral';
      sp.position.set(i === 0 ? -0.33 : 0.33, 1.22, 0.84);
      sp.rotation.x = -36 * D;
      sp.visible = false;
      rollG.add(sp);
      spirals.push(sp);
    }

    // 足 ×2 (丸い箱)。aim でその場ばたばた。roll では たたむ (しぼむ)。
    const fg = footGeo();
    const fLine = shell(fg, LINE);    // 左右の足は同じふちを 1 つ使い回す
    const feet = [];
    for (let i = 0; i < 2; i++) {
      const foot = new THREE.Mesh(fg, mat);
      foot.name = 'dkFoot';
      foot.position.set(i === 0 ? -0.40 : 0.40, 0.12, 0.10);
      foot.add(new THREE.Mesh(fLine, lineMat()));
      bodyG.add(foot);
      feet.push(foot);
    }

    // 腕 ×2 (丸棒 + 丸い手)。軸は肩 (±0.98, 0.90, 0.20)。
    const ag = armGeo();
    const aLine = shell(ag, LINE);
    const arms = [];
    for (let i = 0; i < 2; i++) {
      const arm = new THREE.Mesh(ag, mat);
      arm.name = 'dkArm';
      arm.position.set(i === 0 ? -0.98 : 0.98, 0.90, 0.20);
      arm.add(new THREE.Mesh(aLine, lineMat()));
      bodyG.add(arm);
      arms.push(arm);
    }

    // 頭の金色のねじ (size 0.62)。ゆるんで回り、roll では球と一緒に回る。
    const boltTilt = new THREE.Group();
    boltTilt.position.set(0, 1.86, 0);
    const boltSpin = new THREE.Group();
    boltTilt.add(boltSpin);
    const bolg = boltGeo();
    const boltLine = shell(bolg, LINE);   // 直った時飛ぶねじも同じふちを使う
    const bolt = new THREE.Mesh(bolg, mat);
    bolt.name = 'dkBolt';
    bolt.scale.setScalar(0.62);
    bolt.add(new THREE.Mesh(boltLine, lineMat()));
    boltSpin.add(bolt);
    rollG.add(boltTilt);

    // 直った時飛ぶねじ (普段は隠し。world の位置へ置く)。
    const flyTilt = new THREE.Group();
    const flySpin = new THREE.Group();
    flyTilt.add(flySpin);
    const flyBolt = new THREE.Mesh(bolg, mat);
    flyBolt.name = 'dkFlyBolt';
    flyBolt.scale.setScalar(0.62);
    flyBolt.add(new THREE.Mesh(boltLine, lineMat()));
    flySpin.add(flyBolt);
    flyTilt.visible = false;
    scene.add(flyTilt);

    // 土けむり (InstancedMesh 24)。roll の後ろ・aim の足・的の着地。
    const dustIM = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xcfc8ba, transparent: true, opacity: 0.5, depthWrite: false }),
      DUST_N);
    dustIM.count = 0;
    dustIM.frustumCulled = false;
    scene.add(dustIM);
    const dust = [];
    for (let i = 0; i < DUST_N; i++) dust.push({ x: 0, y: 0, z: 0, t0: -1, life: 0.6, sz: 0.3 });

    // roll の時 床の白い筋 2 本。
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false });
    const streakG = new THREE.BoxGeometry(0.16, 0.02, 2.2);
    const streaks = [];
    for (let i = 0; i < 2; i++) {
      const st = new THREE.Mesh(streakG, streakMat);
      st.visible = false;
      scene.add(st);
      streaks.push(st);
    }

    // 分かれた時の白い輪。
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    scene.add(ring);

    // 紙ふぶき: 分かれた時の赤 12 枚・直った時の赤白黄 24 枚。
    const confShrink = mkConf(scene, CONF_S, [0xff5236, 0xe03a24, 0xffd02e]);
    const confHeal = mkConf(scene, CONF_H, [0xff5236, 0xffffff, 0xffd02e]);

    // のけられた敵の絵 ×6 (高さ 4 まで飛び 回り ぽん と着く)。
    const pg = pinGeo();
    const pins = [];
    for (let i = 0; i < PIN_N; i++) {
      const pm = new THREE.Mesh(pg, mat);
      pm.visible = false;
      scene.add(pm);
      pins.push({ mesh: pm, on: false, t0: 0, x: 0, z: 0, dx: 0, dz: 1, puffed: false });
    }

    // 「きらっ」の星 (白 + その後ろに 1.35 倍の黄色)。
    const stg = starGeo();
    const starW = new THREE.Mesh(stg, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const starY = new THREE.Mesh(stg, new THREE.MeshBasicMaterial({
      color: 0xffe98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    starW.visible = false;
    starY.visible = false;
    scene.add(starW, starY);

    return {
      root, bodyG, rollG, mat, whites, pupils, lids, mouth, cheeks, arcs, spirals,
      feet, arms, boltTilt, boltSpin, flyTilt, flySpin,
      dustIM, dust, dustI: 0, dustAcc: 0,
      streaks, streakMat, ring, confShrink, confHeal, pins, pinSeen: new Set(),
      starW, starY,
      seen: false, t0: 0, dying: false, happyOn: false,
      prevSt: 'walk', rollBase: 0, rollX: 0, spiralUntil: -1,
      lidY: 0, tuck: 1,
      flashUntil: 0, lastFlash: -1,
      prevShrink: 0, shrinkFxT: -1, streakT: -1,
      lastNow: -1,
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
    };
  },

  // 生きている時 (e は S.enemies のでかコロ)。
  draw(b, e, now, sim) {
    if (!b.seen) {
      b.seen = true; b.t0 = now; b.dying = false;
      b.prevSt = e.st || 'walk';
      b.prevShrink = e.shrinkT || 0;
      b.spiralUntil = -1; b.rollBase = e.rollA || 0; b.rollX = 0;
      b.lidY = 0; b.tuck = 1; b.streakT = -1; b.shrinkFxT = -1;
      b.pinSeen.clear();
    }
    const dt = b.lastNow < 0 ? 0 : Math.min(0.1, Math.max(0, now - b.lastNow));
    b.lastNow = now;
    const r = e.r;
    const st = e.st || 'walk';
    const root = b.root;
    root.visible = true;
    root.position.set(e.x, 0, e.z);
    // 向き: roll は進む向き・他は主人公の方。
    if (st === 'roll') root.rotation.y = Math.atan2(e.dx, e.dz);
    else root.rotation.y = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);

    // 分かれる時 (shrinkT 0.5): 体は 1.15 → 1 にはね。始めに赤い紙ふぶきと白い輪。
    const shrinkT = e.shrinkT || 0;
    if (shrinkT > 0 && b.prevShrink <= 0) b.shrinkFxT = now;
    b.prevShrink = shrinkT;
    const shrink = shrinkT > 0 ? 1 + 0.15 * (shrinkT / 0.5) : 1;
    root.scale.set(r * shrink, r * shrink, r * shrink);

    const bodyG = b.bodyG, rollG = b.rollG;
    if (st === 'aim') {
      // ねらう: 体を後ろに 20 度 そらす。足をその場ばたばた (土けむり)。まぶたが下がる (鋭い目)。
      bodyG.rotation.set(-20 * D, 0, 0);
      bodyG.position.y = 0;
      bodyG.scale.set(1, 1, 1);
      for (let i = 0; i < 2; i++) b.feet[i].rotation.x = Math.sin(now * 30 + i * Math.PI) * 0.5;
      b.dustAcc += dt;
      while (b.dustAcc > 0.15) {
        b.dustAcc -= 0.15;
        putDust(b, e.x + (b.dustI % 2 ? 0.4 : -0.4) * r, 0.15 * r, e.z + 0.2 * r, 0.22 * r, now);
      }
      b.lidY += (-0.07 - b.lidY) * 0.25;
      b.tuck += (1 - b.tuck) * 0.2;
      b.rollX += (0 - b.rollX) * 0.2;
      rollG.rotation.x = b.rollX;
    } else if (st === 'roll') {
      // ころがる: 手と足をたたみ、球ごと e.rollA の向きへ回る (顔も一緒に)。
      bodyG.rotation.set(0, 0, 0);
      bodyG.position.y = 0;
      bodyG.scale.set(1, 1, 1);
      if (b.prevSt !== 'roll') b.rollBase = e.rollA;
      b.rollX = e.rollA - b.rollBase;
      rollG.rotation.x = b.rollX;
      b.tuck += (0.25 - b.tuck) * 0.25;
      b.lidY += (0 - b.lidY) * 0.25;
      // 後ろに 1 秒に 10 杯の土けむり。
      b.dustAcc += dt;
      while (b.dustAcc > 0.1) {
        b.dustAcc -= 0.1;
        putDust(b, e.x - e.dx * 1.2 * r + Math.sin(now * 37) * 0.4, 0.2 * r,
          e.z - e.dz * 1.2 * r + Math.cos(now * 41) * 0.4, 0.3 * r, now);
      }
    } else {
      // 歩く: 体を左右 10 度にかたむけ ぱふん ぱふん。足がつく时 0.94 倍につぶれる。
      const bounce = Math.abs(Math.sin(now * 4));
      bodyG.position.y = bounce * 0.07;
      bodyG.rotation.z = Math.sin(now * 4) * 10 * D;
      bodyG.rotation.x = 0;
      bodyG.scale.set(1, 0.94 + 0.06 * bounce, 1);
      for (let i = 0; i < 2; i++) b.feet[i].rotation.x = 0;
      b.tuck += (1 - b.tuck) * 0.2;
      b.lidY += (0 - b.lidY) * 0.25;
      b.rollX += (0 - b.rollX) * 0.2;
      rollG.rotation.x = b.rollX;
      // ころがるのをやめて止まった時: 目は 0.5 秒 ぐるぐる。
      if (b.prevSt === 'roll') b.spiralUntil = now + 0.5;
    }
    b.prevSt = st;

    // 手足のたたみ (roll では しぼむ)。まぶたは aim で下がる。
    for (let i = 0; i < 2; i++) {
      b.feet[i].scale.setScalar(b.tuck);
      b.arms[i].scale.setScalar(b.tuck);
    }
    b.lids.position.y = b.lidY;

    // 目: ぐるぐるの時 (止まった直後) は ひとみとまぶたを隠して ぐるぐるを出す。
    const spiral = now < b.spiralUntil;
    b.pupils.visible = !spiral;
    b.lids.visible = !spiral;
    for (let i = 0; i < 2; i++) {
      b.spirals[i].visible = spiral;
      if (spiral) b.spirals[i].rotation.z = now * 12;
    }

    // 頭のねじ: 1 秒に 0.8 回転。
    b.boltSpin.rotation.y = now * TAU * 0.8;

    // 当たった時: 体の色を 1.15 倍に明るく (0.08 秒・1 秒に 3 回まで)。
    if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
      b.lastFlash = now;
      b.flashUntil = now + 0.08;
    }
    b.mat.color.setScalar(now < b.flashUntil ? 1.15 : 1);

    // 床の白い筋 2 本 (roll の間・終わってから 0.4 秒)。
    streakTick(b, st, e, now, r);

    // 分かれた時: 赤い紙ふぶきと白い輪 (shrinkT の始めから 0.5 秒)。
    shrinkFx(b, e, now, r);

    // のけられた敵 (rollBy の目印が残っている物) は 絵で 高さ 4 まで飛び ぽん と着く。
    const es = sim.enemies;
    for (let i = 0; i < es.length; i++) {
      const en = es[i];
      if (en.rollBy === e.id && !b.pinSeen.has(en.id)) {
        b.pinSeen.add(en.id);
        spawnPin(b, en, e, now);
      }
    }
    pinTick(b, now, r);

    // 土けむりの更新。
    dustTick(b, now);
  },

  // 隠す (いない時と、直った絵が終わった時)。次に大物が出た時に 全部元へ戻る。
  hide(b) {
    b.root.visible = false;
    b.flyTilt.visible = false;
    b.starW.visible = false;
    b.starY.visible = false;
    b.pupils.visible = true;
    b.lids.visible = true;
    b.lids.position.y = 0;
    b.arcs.visible = false;
    for (let i = 0; i < 2; i++) {
      b.spirals[i].visible = false;
      b.feet[i].scale.setScalar(1);
      b.feet[i].rotation.set(0, 0, 0);
      b.arms[i].scale.setScalar(1);
      b.arms[i].rotation.set(0, 0, 0);
      b.arms[i].position.y = 0.90;
      b.streaks[i].visible = false;
    }
    b.bodyG.rotation.set(0, 0, 0);
    b.bodyG.position.y = 0;
    b.bodyG.scale.set(1, 1, 1);
    b.rollG.rotation.x = 0;
    b.dustIM.count = 0;
    for (let i = 0; i < DUST_N; i++) b.dust[i].t0 = -1;
    b.confShrink.count = 0;
    b.confHeal.count = 0;
    b.ring.visible = false;
    for (let i = 0; i < PIN_N; i++) { b.pins[i].on = false; b.pins[i].mesh.visible = false; }
    b.pinSeen.clear();
    b.streakMat.opacity = 0.7;
    b.streakT = -1;
    b.shrinkFxT = -1;
    b.spiralUntil = -1;
    b.mat.color.setScalar(1);
    b.seen = false;
    b.dying = false;
    b.happyOn = false;
    b.lidY = 0;
    b.tuck = 1;
    b.rollX = 0;
  },

  // 051l の形: 海へ落ちる時の置き方 (港の wave は Boss を 海へは 出さないが、欠かさない)。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    const root = b.root;
    root.visible = true;
    root.position.set(x, y, z);
    root.rotation.set(pitch, yaw, roll);
    root.scale.set(r, r, r);
  },

  // 海に浮ぶ 笑っている体 (js/view/stages/portwave.js の HAPPY)。
  happyGeo,

  // 直った時 (index.js が毎コマ呼ぶ)。t は直ってからの秒 (0 → 4.85)。
  collapse,
};
