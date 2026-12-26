// つかみクレーンの絵 (024): 頭のねじがゆるんだ、おもちゃのようなロボット。
// 橙の大きなクレーンロボット: キャタピラの足 2 つ・橙の胴・後ろのおもり (斜めの帯)・
// 大きな白目・黄色い回転灯の角 2 本・つめ 3 本の腕 2 本・頭の後ろに回る金色のねじ。
// 半径 1 の大きさで作り (前は +z)、Group に e.r (1.6) を掛ける。丸い箱は RoundedBoxGeometry。
// 動き (Walk): 体は |sin(now×4)|×0.08 はね、sin(now×4)×0.05 かたむく。
//   腕は左右が交互に前後 (±0.35)。つめは 1.2 秒に 1 回開いて (外へ 0.7) 閉じる (0.12)。
//   主人公まで 4 より近い時は 2 本とも前へ伸ばし、つめは 0.35 秒に 1 回速く開け閉め。
// 当たった時: 真っ白にせず、体の色を 1.18 倍に明るくする (0.08 秒・1 秒に 3 回まで)。
// 出てくる時: 上 6 から 0.45 秒で落ち、着いた時 0.25 秒つぶれて (高さ 0.75 倍) 戻る。床に白い輪。
// 直った時 (合計 2.4 秒 + 紙ふぶき 1.4 秒。js/view/bosses/index.js が collapse と呼ぶ):
//   0〜0.35: 頭の金色のねじが上へ初めの速さ 11 (下へ引く力 20) で飛び、回りながら落ちて消える。
//     体は 1 回ちぢんで (0.8) のびる (1.15)。
//   0.35〜1.85: カメラの方を向いて目がにっこり (kinds と同じ弧 ⌒)。右の腕を上げて 3 回振る。
//     体は小さく 3 回はずむ。
//   1.85〜2.4: 上へ 1.2 はねながら 1 回転して小さくなる。最後に「きらっ」の星 (3.2) と紙ふぶき 40 枚。
// 描き物の数: 歩き 24 (足 1+ふち 1・体 1+ふち 1・顔 1・回転灯 1・ねじ 1+ふち 1・
//   腕の棒 2+ふち 2・つめ 6+ふち 6) + 床の白い輪 1。ふちの線 0.056 (できあがり 0.09 メートル)。
//   目・回転灯の小さな物には付けない (体の線だけで足りる)。
import * as THREE from 'three';
import { toon, shell, lineMat } from '../kit.js';
import { boltGeo } from '../kinds/bolt.js';
import { D, TAU, GOLDEN, C_BEACON, feetGeo, bodyGeo, faceGeo, arcGeo, rodGeo, clawGeo, beaconGeo, starGeo } from './midparts.js';

export default {
  id: 'mid',

  build(scene) {
    const LINE = 0.056;               // ふちの線の太さ (できあがり 0.09 メートル ÷ 1.6)
    const mat = toon().clone();          // 体 (頂点色 × mat.color。当たった時 1.18 倍に明るく)
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    const fg = feetGeo();
    const feet = new THREE.Mesh(fg, mat);
    feet.name = 'feet';
    feet.castShadow = true;
    feet.add(new THREE.Mesh(shell(fg, LINE), lineMat()));
    root.add(feet);

    const bodyG = new THREE.Group();    // はねるとかたむく内側
    root.add(bodyG);
    const bg = bodyGeo();
    const body = new THREE.Mesh(bg, mat);
    body.name = 'body';
    bodyG.add(body);
    body.add(new THREE.Mesh(shell(bg, LINE), lineMat()));
    const face = new THREE.Mesh(faceGeo(), mat);
    face.name = 'face';
    bodyG.add(face);
    const arc = new THREE.Mesh(arcGeo(), mat);
    arc.name = 'arc';
    arc.visible = false;
    bodyG.add(arc);

    const beaconMat = new THREE.MeshBasicMaterial({ color: C_BEACON });
    const beacon = new THREE.Mesh(beaconGeo(), beaconMat);
    beacon.name = 'beacon';
    bodyG.add(beacon);

    // 頭の後ろの大きな金色のねじ (ゆるんで回り・ゆっくり浮き沈み)。
    const boltTilt = new THREE.Group();
    boltTilt.position.set(0, 2.40, -0.30);
    boltTilt.rotation.x = -14 * D;      // 後ろへ 14 度
    const boltSpin = new THREE.Group();
    boltTilt.add(boltSpin);
    const bolg = boltGeo();
    const boltLine = shell(bolg, LINE);   // 直った時飛ぶねじも同じふちを使う
    const bolt = new THREE.Mesh(bolg, mat);
    bolt.name = 'bolt';
    bolt.scale.setScalar(0.62);
    bolt.add(new THREE.Mesh(boltLine, lineMat()));
    boltSpin.add(bolt);
    bodyG.add(boltTilt);

    // 腕 左右 2 本 (肩の玉は体の束に入っている。棒 + つめ 3 本がここで動く)。
    const arms = [];
    const clawPivots = [];
    const rodG = rodGeo();
    const rodLine = shell(rodG, LINE);      // 左右の腕は同じふちを 1 つ使い回す
    const clawG = clawGeo();
    const clawLine = shell(clawG, LINE);    // つめ 6 本も同じふちを 1 つ使い回す
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const arm = new THREE.Group();
      arm.position.set(side * 0.98, 1.55, 0.15);
      const rod = new THREE.Mesh(rodG, mat);
      rod.name = 'rod';
      rod.add(new THREE.Mesh(rodLine, lineMat()));
      arm.add(rod);
      const hub = new THREE.Group();
      hub.position.set(0, 0, 1.42);
      arm.add(hub);
      const pivots = [];
      for (let j = 0; j < 3; j++) {
        const holder = new THREE.Group();
        holder.rotation.z = (j / 3) * TAU;   // つめは 120 度ずつ
        hub.add(holder);
        const piv = new THREE.Group();
        piv.position.set(0, 0.16, 0);
        holder.add(piv);
        const claw = new THREE.Mesh(clawG, mat);
        claw.name = 'claw';
        claw.position.set(0, 0, 0.31);
        claw.add(new THREE.Mesh(clawLine, lineMat()));
        piv.add(claw);
        pivots.push(piv);
      }
      clawPivots.push(pivots);
      bodyG.add(arm);
      arms.push(arm);
    }

    // 直った時飛ぶねじ (普段は隠し。world の位置へ置く)。
    const flyTilt = new THREE.Group();
    flyTilt.rotation.x = -14 * D;
    const flySpin = new THREE.Group();
    flyTilt.add(flySpin);
    const flyBolt = new THREE.Mesh(bolg, mat);
    flyBolt.name = 'flyBolt';
    flyBolt.scale.setScalar(0.62);
    flyBolt.add(new THREE.Mesh(boltLine, lineMat()));
    flySpin.add(flyBolt);
    flyTilt.visible = false;
    scene.add(flyTilt);

    // 出てくる時の床の白い輪。
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;
    scene.add(ring);

    // 「きらっ」の星 (白 + その後ろに 1.35 倍の黄色)。
    const sg = starGeo();
    const starW = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const starY = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
      color: 0xffe98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    starW.visible = false;
    starY.visible = false;
    scene.add(starW, starY);

    // 紙ふぶき 40 枚 (直った時の最後に。色は 6 色を回す)。
    const conf = [];
    const cg = new THREE.PlaneGeometry(0.16, 0.11);
    const palette = [0xff5a3c, 0xffd02e, 0x37b6ff, 0x7ad46b, 0xff8cc0, 0xffffff];
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({
        color: palette[i % 6], side: THREE.DoubleSide, transparent: true }));
      m.visible = false;
      scene.add(m);
      conf.push(m);
    }

    return {
      root, bodyG, feet, face, arc, mat, beaconMat,
      boltTilt, boltSpin, arms, clawPivots,
      flyTilt, flySpin, ring, starW, starY, conf,
      seen: false, t0: 0, dying: false,
      armX: [0.15, 0.15],
      flashUntil: 0, lastFlash: -1,
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
    };
  },

  // 生きている時 (e は S.enemies のつかみクレーン)。
  draw(b, e, now, sim) {
    if (!b.seen) { b.seen = true; b.t0 = now; b.dying = false; }
    const t = now - b.t0;
    const r = e.r;
    const root = b.root;
    root.visible = true;
    root.position.set(e.x, 0, e.z);
    root.rotation.y = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    root.scale.set(r, r, r);

    // 出てくる時: 上 6 から 0.45 秒で落ちて (着地は速づく)、0.25 秒つぶれて戻る。床に白い輪。
    let sy = 1, sxz = 1;
    if (t < 0.45) {
      const u = t / 0.45;
      root.position.y = 6 * (1 - u * u);
      b.ring.visible = true;
      b.ring.position.set(e.x, 0.03, e.z);
      const rs = r * (0.6 + 0.9 * u);
      b.ring.scale.set(rs, rs, rs);
      b.ring.material.opacity = 0.85;
    } else if (t < 0.7) {
      const v = (t - 0.45) / 0.25;
      const sn = Math.sin(Math.PI * v);
      sy = 1 - 0.25 * sn;               // 高さ 0.75 倍までつぶれて戻る
      sxz = 1 + 0.12 * sn;
      b.ring.visible = true;
      b.ring.position.set(e.x, 0.03, e.z);
      const rs = r * (1.5 + 0.5 * v);
      b.ring.scale.set(rs, rs, rs);
      b.ring.material.opacity = 0.85 * (1 - v);
    } else {
      b.ring.visible = false;
    }
    root.scale.set(r * sxz, r * sy, r * sxz);

    // 歩き: 体はねて左右にかたむく (足は動かない)。
    b.bodyG.position.y = Math.abs(Math.sin(now * 4)) * 0.08;
    b.bodyG.rotation.z = Math.sin(now * 4) * 0.05;

    // 腕: 左右が交互に前後。主人公まで 4 より近い時は 2 本とも前へ伸ばす。
    const dx = sim.player.x - e.x, dz = sim.player.z - e.z;
    const near = dx * dx + dz * dz < 16;
    const swing = Math.sin(now * 2.6) * 0.35;
    for (let i = 0; i < 2; i++) {
      const target = near ? 0 : 0.15 + (i === 0 ? swing : -swing);
      b.armX[i] += (target - b.armX[i]) * 0.18;
      b.arms[i].rotation.x = b.armX[i];
    }

    // つめ: 1.2 秒に 1 回開いて (外へ 0.7) 閉じる (0.12)。近い時は 0.35 秒に 1 回。
    const period = near ? 0.35 : 1.2;
    const f = 0.5 - 0.5 * Math.cos(TAU * (now / period));
    const ang = 0.12 - 0.82 * f;        // 閉 (+0.12) → 開 (−0.7)
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 3; j++) b.clawPivots[i][j].rotation.x = ang;
    }

    // 頭のねじ: 1 秒に 0.8 回転 + ゆっくり浮き沈み。
    b.boltSpin.rotation.y = now * TAU * 0.8;
    b.boltTilt.position.y = 2.40 + Math.sin(now * 2.2) * 0.07;

    // 回転灯: 1 秒に 1.5 回明るくなる。
    const pulse = 0.7 + 0.8 * (0.5 + 0.5 * Math.sin(now * TAU * 1.5));
    b.beaconMat.color.setRGB(pulse, 0.353 * pulse, 0.235 * pulse);

    // 当たった時: 真っ白にせず、体の色を 1.18 倍に明るく (0.08 秒・1 秒に 3 回まで)。
    if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
      b.lastFlash = now;
      b.flashUntil = now + 0.08;
    }
    b.mat.color.setScalar(now < b.flashUntil ? 1.18 : 1);
  },

  // 隠す (いない時と、直った絵が終わった時)。
  hide(b) {
    b.root.visible = false;
    b.ring.visible = false;
    b.flyTilt.visible = false;
    b.starW.visible = false;
    b.starY.visible = false;
    b.face.visible = true;
    b.arc.visible = false;
    b.boltTilt.visible = true;
    for (let i = 0; i < b.conf.length; i++) b.conf[i].visible = false;
    b.seen = false;
    b.dying = false;
    b.armX[0] = b.armX[1] = 0.15;
    b.mat.color.setScalar(1);
  },

  // 直った時 (index.js が毎コマ呼ぶ)。t は直ってからの秒 (0 → 3.85)。
  // d = { x, z, ry, r } (消えた時の場所と向き・半径)。
  collapse(b, d, t) {
    const r = d.r;
    if (!b.dying) {
      b.dying = true;
      b.face.visible = false;           // にっこりは 0.35 秒から (弧は後で出す)
      b.boltTilt.visible = false;
      b.flyTilt.visible = true;
      b.ring.visible = false;
      // ねじの飛び出し (頭の後ろのworldの位置から)。
      const z0 = -0.30 * r;
      const cs = Math.cos(d.ry), sn = Math.sin(d.ry);
      b.flyX = d.x + z0 * sn;
      b.flyZ = d.z + z0 * cs;
      b.flyY = 2.40 * r;
      // 床まで落ちる時刻 (y0 + 11t − 10t² = 0.25 × ねじの大きさ) としぼむ時間。
      const yLand = 0.25 * 0.62 * r;
      b.tLand = (11 + Math.sqrt(121 + 40 * (b.flyY - yLand))) / 20;
    }

    const root = b.root;
    root.visible = true;
    root.position.set(d.x, 0, d.z);
    root.scale.set(r, r, r);
    b.bodyG.rotation.z = 0;
    b.bodyG.position.y = 0;

    // 飛び散るねじ (解析的に: 上へ 11・下へ引く力 20・1 秒に 3 回転・床で 0.12 しぼむ)。
    if (t <= b.tLand) {
      b.flyTilt.position.set(b.flyX, b.flyY + 11 * t - 10 * t * t, b.flyZ);
      b.flySpin.rotation.y = t * TAU * 3;
      b.flyTilt.scale.setScalar(1);
    } else if (t <= b.tLand + 0.12) {
      const k = 1 - (t - b.tLand) / 0.12;
      b.flyTilt.position.set(b.flyX, 0.25 * 0.62 * r, b.flyZ);
      b.flySpin.rotation.y = b.tLand * TAU * 3;
      b.flyTilt.scale.setScalar(k);
    } else {
      b.flyTilt.visible = false;
    }

    // 体と腕と目。
    let sy = 1;
    if (t < 0.35) {
      // 1 回ちぢんで (高さ 0.8) のびる (1.15)。向きは従来 → カメラの方へ。
      const u = t / 0.35;
      sy = u < 0.5 ? 1 - 0.4 * u : 0.8 + 0.7 * (u - 0.5);
      root.rotation.y = d.ry * (1 - u);
    } else if (t < 0.55) {
      sy = 1.15 - 0.15 * ((t - 0.35) / 0.2);
      root.rotation.y = 0;
    } else {
      root.rotation.y = 0;
    }
    if (t >= 1.85 && t < 2.4) root.rotation.y = TAU * ((t - 1.85) / 0.55);

    if (t >= 0.35 && t < 1.85) {
      // にっこり + 右の腕を高く上げて 3 回大きく振る + 体は小さく 3 回はずむ。
      const u = (t - 0.35) / 1.5;
      const ramp = Math.min(1, u / 0.15);
      b.arc.visible = true;
      b.bodyG.position.y = Math.abs(Math.sin(u * Math.PI * 3)) * 0.12;
      b.arms[0].rotation.x = -2.3 * ramp;
      b.arms[0].rotation.z = 0.55 * Math.sin(u * Math.PI * 6) * ramp;
      b.arms[1].rotation.x = 0.15;
      b.arms[1].rotation.z = 0;
    } else if (t >= 1.85) {
      b.arc.visible = true;
      b.arms[0].rotation.x = 0.15;
      b.arms[0].rotation.z = 0;
      b.arms[1].rotation.x = 0.15;
      b.arms[1].rotation.z = 0;
    }

    // 最後: 上へ 1.2 はねながら 1 回転して小さくなる。
    if (t >= 1.85 && t < 2.4) {
      const u = (t - 1.85) / 0.55;
      root.position.y = 1.2 * 4 * u * (1 - u);
      const k = 1 - u;
      root.scale.set(r * k, r * k, r * k);
    } else if (t >= 2.4) {
      root.visible = false;
    }

    // 「きらっ」と紙ふぶき (2.4 から: 星 0.45 秒・紙ふぶき 1.4 秒)。
    if (t >= 2.4) {
      const v = (t - 2.4) / 0.45;
      if (v < 1) {
        const s = 3.2 * Math.sin(Math.PI * v);
        b.starW.visible = true;
        b.starY.visible = true;
        b.starW.position.set(d.x, 1.8, d.z);
        b.starY.position.set(d.x, 1.8, d.z);
        b.starW.scale.set(s, s, 1);
        b.starY.scale.set(s * 1.35, s * 1.35, 1);
      } else {
        b.starW.visible = false;
        b.starY.visible = false;
      }
      const w = (t - 2.4) / 1.4;
      if (w < 1) {
        const tt = t - 2.4;
        for (let i = 0; i < b.conf.length; i++) {
          const m = b.conf[i];
          const a = i * GOLDEN;
          const sp = 2.2 + (i % 5) * 0.55;
          const vy = 3.2 + (i % 7) * 0.45;
          m.visible = true;
          m.position.set(
            d.x + Math.cos(a) * sp * tt,
            1.5 + vy * tt - 4.9 * tt * tt,
            d.z + Math.sin(a) * sp * tt);
          m.rotation.set(tt * (2 + i % 3), tt * 3, a);
          m.material.opacity = 1 - w;
        }
      } else {
        for (let i = 0; i < b.conf.length; i++) b.conf[i].visible = false;
      }
    }
  },
};
