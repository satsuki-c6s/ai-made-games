// 大いかりの絵 (043): くさりの付いた大きないかりをふり回す、6 本足の重機。
// 体は半径 1 で作り (Group に e.r = 2.2 を掛ける。前は +z)。いかりは実寸 (e.ax, e.az に置く)。
// 動く部品の 1 つずつにふちの線 0.041。目・ほっぺ・しずくには付けない。
// 動き (計算は js/sim/kinds/ikari.js。ここでは描くだけ): 歩き (6 本足を 3 本ずつ交互に・
// 体は上下 0.05 左右 0.04・いかりは右後ろへ引きずる) / tell (いかりを高さ 3 へ・体を 0.25
// ひねる・床に当たる輪と矢印と安全の点線) / swing (高さ 0.6 で回る・白から水色の尾・ぐるぐるの目)
// / slam (赤い円の中へ落ちる・床のひび 1.5 秒・stuck は汗の玉) / 当たり (体を 1.15 倍・1 秒に 3 回)
// / 出海 (x = 25 から水しぶきを上げて 1 秒)。飛ばされた敵の回りは kinds/index.js。
// 直った時 (4.85 秒。絵は ikariheal.js): 頭のねじが高く飛び、いかりを旗のように振る。
import * as THREE from 'three';
import { toon, lineMat, shell } from '../kit.js';
import { boltGeo } from '../kinds/bolt.js';
import {
  D, TAU, GOLDEN, LEG_N, CHAIN_N, LINE_N, TRAIL_N, TIP_D,
  C_CHAIN,
  _m, _q, _e, _p, _s,
  thighGeo, shinGeo, footGeo, hullGeo, bandGeo, headGeo,
  whiteGeo, pupilGeo, lidGeo, winchGeo, armGeo,
  anchorGeo, linkGeo, updateChain, buildFloor,
} from './ikariparts.js';
import { buildHeal, collapse } from './ikariheal.js';

const LINE_W = 0.041;      // 動く部品のふちの線の太さ
const ANCHOR_LINE = 0.09;  // いかりのふちの線

export default {
  id: 'ikari',

  build(scene) {
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);
    const bodyG = new THREE.Group();
    root.add(bodyG);
    const bodyMat = toon().clone();   // 体全部 (当たった時 1.15 倍に明るくする)

    // 動く部品 1 つ + ふちの線 (子として付ける)。
    const part = (parent, geo, w) => {
      const m = new THREE.Mesh(geo, bodyMat);
      m.castShadow = true;
      m.add(new THREE.Mesh(shell(geo, w || LINE_W), lineMat()));
      parent.add(m);
      return m;
    };

    // 足 6 本 (もも → すね → 吸盤の足先。3 本ずつ交互に上がる)。
    const legs = [];
    const tg = thighGeo(), sg = shinGeo(), fg = footGeo();
    for (let i = 0; i < LEG_N; i++) {
      const a = (i / LEG_N) * TAU;
      const legG = new THREE.Group();
      legG.position.set(Math.sin(a) * 0.72, 0.66, Math.cos(a) * 0.72);
      legG.rotation.y = a;
      const thighP = new THREE.Group();
      thighP.rotation.x = -25 * D;              // 外へ上へ 25 度
      const thigh = part(thighP, tg);
      thigh.position.set(0, 0, 0.425);
      const knee = new THREE.Group();
      knee.position.set(0, 0, 0.85);
      knee.rotation.x = 25 * D;                 // すねは床へまっすぐ
      const shin = part(knee, sg);
      shin.position.set(0, -0.475, 0);
      const foot = part(knee, fg);
      foot.position.set(0, -1.02, 0);
      legG.add(thighP);
      thighP.add(knee);
      bodyG.add(legG);
      legs.push(legG);
    }

    // 体: 船の胴・帯 (浮き輪 4)・運転席の頭・巻き上げ機・腕。
    const hull = part(bodyG, hullGeo());
    hull.name = 'ikHull';
    const band = part(bodyG, bandGeo());
    band.name = 'ikBand';
    const head = part(bodyG, headGeo());
    head.name = 'ikHead';
    const winch = part(bodyG, winchGeo());
    winch.name = 'ikWinch';
    const armG = new THREE.Group();
    armG.position.set(0.55, 1.75, 0.2);
    armG.rotation.x = -20 * D;                  // 前へ・上へ
    const arm = part(armG, armGeo());
    arm.name = 'ikArm';
    const armTip = new THREE.Object3D();
    armTip.position.set(0, 0, 1.35);
    armG.add(armTip);
    bodyG.add(armG);

    // 目 (ふちの線は付けない): 白目 2・ひとみ 2 (ぐるぐる回す)・まぶた 2。
    const whites = new THREE.Mesh(whiteGeo(), bodyMat);
    whites.name = 'ikWhite';
    bodyG.add(whites);
    const pupilG = new THREE.Group();
    pupilG.position.set(0, 1.98, 0.50);
    const pupils = new THREE.Mesh(pupilGeo(), bodyMat);
    pupils.name = 'ikPupil';
    pupilG.add(pupils);
    bodyG.add(pupilG);
    const lids = new THREE.Mesh(lidGeo(), bodyMat);
    lids.name = 'ikLid';
    bodyG.add(lids);

    // 頭のねじ (金色。大きさ 0.6。ゆるんで回る)。
    const boltSpin = new THREE.Group();
    boltSpin.position.set(0, 2.15, -0.15);
    const bolg = boltGeo();
    const boltLine = shell(bolg, LINE_W);       // 直った時飛ぶねじも同じふちを使う
    const bolt = new THREE.Mesh(bolg, toon());
    bolt.name = 'ikBolt';
    bolt.scale.setScalar(0.6);
    bolt.add(new THREE.Mesh(boltLine, lineMat()));
    boltSpin.add(bolt);
    bodyG.add(boltSpin);

    // いかり (実寸。scene の方。e.ax, e.az に置く。ふちの線 0.09)。
    const ang = anchorGeo();
    const anchorG = new THREE.Group();
    const anchor = new THREE.Mesh(ang, bodyMat);
    anchor.name = 'ikAnchor';
    anchor.castShadow = true;
    anchor.add(new THREE.Mesh(shell(ang, ANCHOR_LINE), lineMat()));
    anchorG.add(anchor);
    anchorG.visible = false;
    scene.add(anchorG);

    // くさり: 銀の玉 14 個 (InstancedMesh) + たるんだ線。
    const chainMat = toon().clone();
    chainMat.vertexColors = false;
    chainMat.color.setHex(C_CHAIN);
    const chainIM = new THREE.InstancedMesh(linkGeo(), chainMat, CHAIN_N);
    chainIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    chainIM.frustumCulled = false;
    chainIM.visible = false;
    scene.add(chainIM);
    const chainLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x6b7686 }));
    chainLine.geometry.setAttribute('position',
      new THREE.BufferAttribute(new Float32Array(LINE_N * 3), 3));
    chainLine.frustumCulled = false;
    chainLine.visible = false;
    scene.add(chainLine);

    // 床の物 (当たる輪・矢印・安全の点線・尾・ひび・土けむり・水しぶき・汗)。
    const floor = buildFloor(scene);
    // 直った時の物 (飛ぶねじ・にっこりの顔・星・紙ふぶき)。
    const heal = buildHeal(scene, bodyG, bodyMat, bolg, boltLine);

    return {
      root, bodyG, legs, bodyMat, armG, armTip, pupilG, pupils, lids, boltSpin,
      anchorG, chainIM, chainLine, ...floor, ...heal,
      seen: false, t0: 0, dying: false, happyOn: false,
      flashUntil: 0, lastFlash: -1, lastSt: '',
      crackT: -1, ringT: -1, dustT: -1,
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
    };
  },

  // 生きている時 (e は S.enemies の大いかり)。
  draw(b, e, now, sim) {
    if (!b.seen) {
      b.seen = true; b.t0 = now; b.dying = false;
      b.lastSt = ''; b.crackT = -1; b.ringT = -1; b.dustT = -1;
    }
    const t = now - b.t0;
    const st = e.st;
    const root = b.root;
    root.visible = true;
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    root.rotation.y = yaw;

    // 出てくる時: 海 (x = 25) から水しぶきを上げて岸へはい上がる (1 秒)。
    if (t < 1) {
      root.position.set(25 + (e.x - 25) * t, -1.0 * (1 - t), e.z);
      b.splashIM.visible = true;
      for (let i = 0; i < 14; i++) {
        const a = i * GOLDEN;
        const ph = (t * 1.6 + i * 0.13) % 1;
        const sp = 1.5 + (i % 4) * 0.5;
        const s = 0.14 * (1 - ph);
        _p.set(root.position.x + Math.cos(a) * sp * ph * 0.7,
          0.1 + (2.2 + (i % 3) * 0.6) * ph - 4.9 * ph * ph,
          root.position.z + Math.sin(a) * sp * ph * 0.7);
        _m.compose(_p, _q.identity(), _s.set(s, s, s));
        b.splashIM.setMatrixAt(i, _m);
      }
      b.splashIM.instanceMatrix.needsUpdate = true;
    } else {
      root.position.set(e.x, 0, e.z);
      b.splashIM.visible = false;
    }
    root.scale.set(e.r, e.r, e.r);

    // 歩き: 体は上下 0.05・左右 0.04。6 本足を 3 本ずつ交互に。
    const walking = st === 'walk' && t >= 1;
    const sp = Math.sin(now * 5);
    b.bodyG.position.y = walking ? Math.abs(sp) * 0.05 : 0;
    b.bodyG.position.x = walking ? Math.sin(now * 2.5) * 0.04 : 0;
    b.bodyG.rotation.x = 0;
    b.bodyG.rotation.y = 0;
    for (let i = 0; i < LEG_N; i++) {
      const lift = walking && (i % 2 === 0 ? sp > 0 : sp < 0) ? Math.abs(sp) * 0.16 : 0;
      b.legs[i].position.y = 0.66 + lift;
    }

    // いかりの場所と高さ (歩きは右後ろへ引きずる。他は e.ax, e.az)。
    let ax = e.ax, az = e.az, ay = 0;
    if (st === 'walk') {
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      ax = e.x + (-fx + fz) * (2.6 / Math.SQRT2);
      az = e.z + (-fz - fx) * (2.6 / Math.SQRT2);
      b.anchorG.rotation.set(0.12, yaw, 0.08);
    } else if (st === 'tell') {
      // いかりを高く上げ (高さ 3)。体を 0.25 ラジアンひねる。
      const u = Math.min(1, Math.max(0, 1 - (e.stT || 0) / 1.1));
      ay = 3 * u;
      b.bodyG.rotation.y = 0.25 * (e.dir || 1) * u;
      b.anchorG.rotation.set(0, yaw, 0);
    } else if (st === 'swing') {
      ay = 0.6;
      b.anchorG.rotation.set(0, Math.atan2(ax - e.x, az - e.z), -0.22 * (e.dir || 1));
    } else if (st === 'slamTell') {
      const u = Math.min(1, Math.max(0, 1 - (e.stT || 0) / 0.9));
      ay = 4 * u;
      b.anchorG.rotation.set(0, yaw, 0);
    } else {
      // slam (stuck の間も含む): 赤い円の中へ落ちる。ささった間、体を引っぱる。
      if (b.lastSt !== 'slam') {
        b.crackT = now;
        b.ringT = now;
        b.dustT = now;
        b.crack.position.set(e.ax, 0.02, e.az);
        b.crack.rotation.y = (e.id % 8) * 0.4;
        b.slamRing.position.set(e.ax, 0.04, e.az);
      }
      const ts = now - b.crackT;
      ay = ts < 0.15 ? 4 * (1 - ts / 0.15) : 0;
      b.anchorG.rotation.set(0.18, yaw, 0.12);
      if (e.stuck > 0) b.bodyG.rotation.x = -0.12;
    }
    b.lastSt = st;
    b.anchorG.position.set(ax, ay, az);
    b.anchorG.visible = true;

    // 床の印 (tell): 当たる輪 + 矢印 + 安全の点線。
    const showRing = st === 'tell';
    b.ringRed.visible = showRing;
    b.ringEdge.visible = showRing;
    b.arrows.visible = showRing;
    b.safeDashes.visible = showRing;
    if (showRing) {
      const rr = (e.ring && e.ring.r0) || 5.0;
      b.ringRed.position.set(e.x, 0.02, e.z);
      b.ringRed.scale.set(rr, rr, 1);
      b.ringEdge.position.set(e.x, 0.025, e.z);
      b.ringEdge.scale.set(rr, rr, 1);
      b.safeDashes.position.set(e.x, 0, e.z);
      const dir = e.dir || 1;
      for (let i = 0; i < 8; i++) {
        const a = now * 1.6 * dir + (i / 8) * TAU;
        _p.set(e.x + Math.cos(a) * TIP_D, 0.06, e.z + Math.sin(a) * TIP_D);
        _e.set(0, dir > 0 ? -a : Math.PI - a, 0);
        _q.setFromEuler(_e);
        _m.compose(_p, _q, _s.set(1, 1, 1));
        b.arrows.setMatrixAt(i, _m);
      }
      b.arrows.instanceMatrix.needsUpdate = true;
    }

    // swing: 尾 (白から水色へ。90 度ぶん) とぐるぐるの目。
    b.trail.visible = st === 'swing';
    if (st === 'swing') {
      const ang = Math.atan2(az - e.z, ax - e.x);
      const pa = b.trail.geometry.attributes.position;
      for (let i = 0; i < TRAIL_N; i++) {
        const u = i / (TRAIL_N - 1);
        const a = ang - (e.dir || 1) * u * (Math.PI / 2);
        const w = 0.4 * (1 - u * 0.7);
        const cA = Math.cos(a), sA = Math.sin(a);
        pa.setXYZ(i * 2, e.x + cA * (TIP_D - w), 0.6, e.z + sA * (TIP_D - w));
        pa.setXYZ(i * 2 + 1, e.x + cA * (TIP_D + w), 0.6, e.z + sA * (TIP_D + w));
      }
      pa.needsUpdate = true;
      b.pupilG.rotation.z = now * 18;
    } else {
      b.pupilG.rotation.z = 0;
    }

    // slam のひび (1.5 秒)・白い輪 (0.4 秒)・土けむり (0.5 秒)。
    if (b.crackT >= 0) {
      const u = (now - b.crackT) / 1.5;
      if (u < 1) {
        b.crack.visible = true;
        b.crack.material.opacity = 0.9 * (1 - u);
        const cs = 0.6 + 0.4 * Math.min(1, u * 5);
        b.crack.scale.set(cs, 1, cs);
      } else {
        b.crack.visible = false;
        b.crackT = -1;
      }
    }
    if (b.ringT >= 0) {
      const u = (now - b.ringT) / 0.4;
      if (u < 1) {
        b.slamRing.visible = true;
        const rs = 1 + 3 * u;
        b.slamRing.scale.set(rs, rs, 1);
        b.slamRing.material.opacity = 0.9 * (1 - u);
      } else {
        b.slamRing.visible = false;
        b.ringT = -1;
      }
    }
    if (b.dustT >= 0) {
      const u = (now - b.dustT) / 0.5;
      if (u < 1) {
        b.dustIM.visible = true;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + e.id;
          const s = (0.25 + 0.3 * u) * (1 - u * 0.4);
          _p.set(b.slamRing.position.x + Math.cos(a) * (0.5 + 2.2 * u),
            0.2 + u * 0.8, b.slamRing.position.z + Math.sin(a) * (0.5 + 2.2 * u));
          _m.compose(_p, _q.identity(), _s.set(s, s, s));
          b.dustIM.setMatrixAt(i, _m);
        }
        b.dustIM.instanceMatrix.needsUpdate = true;
      } else {
        b.dustIM.visible = false;
        b.dustT = -1;
      }
    }

    // stuck の間: 体を引っぱって、汗の玉 (水色のしずく 3 つ) を出す。
    const sweating = st !== 'walk' && e.stuck > 0;
    b.sweatIM.visible = sweating;
    if (sweating) {
      for (let i = 0; i < 3; i++) {
        const ph = (now * 1.4 + i * 0.33) % 1;
        const s = 0.10 * (1 - ph * 0.5);
        _p.set(e.x + (i - 1) * 0.5 * e.r, (2.2 - ph * 1.6) * e.r, e.z + 0.4 * e.r);
        _m.compose(_p, _q.identity(), _s.set(s, s, s));
        b.sweatIM.setMatrixAt(i, _m);
      }
      b.sweatIM.instanceMatrix.needsUpdate = true;
    }

    // 頭のねじ: 1 秒に 0.6 回転 + ゆっくり浮き沈み。
    b.boltSpin.rotation.y = now * TAU * 0.6;
    b.boltSpin.position.y = 2.15 + Math.sin(now * 2.2) * 0.06;

    // くさり: 腕の先からいかりの輪へ (たるんで)。
    root.updateMatrixWorld(true);
    updateChain(b, ax, ay, az);

    // 当たった時: 体の色を 1.15 倍に明るく (0.08 秒・1 秒に 3 回まで)。
    if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
      b.lastFlash = now;
      b.flashUntil = now + 0.08;
    }
    b.bodyMat.color.setScalar(now < b.flashUntil ? 1.15 : 1);
  },

  // 隠す (いない時と、直った絵が終わった時)。
  hide(b) {
    const hideV = [b.root, b.anchorG, b.chainIM, b.chainLine, b.ringRed, b.ringEdge,
      b.arrows, b.safeDashes, b.trail, b.crack, b.slamRing, b.dustIM, b.splashIM,
      b.sweatIM, b.flySpin, b.starW, b.starY];
    for (let i = 0; i < hideV.length; i++) hideV[i].visible = false;
    b.confIM.count = 0;
    b.boltSpin.visible = true;
    b.pupils.visible = true;            // 直った時に消した目を戻す
    b.lids.visible = true;
    b.happyFace.visible = false;
    b.bodyG.position.set(0, 0, 0);
    b.bodyG.rotation.set(0, 0, 0);
    b.bodyMat.color.setScalar(1);
    b.seen = false;
    b.dying = false;
    b.lastSt = '';
    b.crackT = -1;
    b.ringT = -1;
    b.dustT = -1;
  },

  // 直った時 (index.js が毎コマ呼ぶ。絵は js/view/bosses/ikariheal.js が描く)。
  collapse,
};