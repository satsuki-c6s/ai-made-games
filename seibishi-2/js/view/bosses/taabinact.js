// 大タービンの動き (071): js/view/bosses/taabin.js から分けた (1 file 400 行の決まり)。
// draw = 生きている時の毎コマの動き・hide = 隠す (いない時と、直った絵が終わった時)。
// 形と小道具は taabinparts.js・直った時の絵は taabinheal.js。
import {
  TAU, FOOT_XZ, LEG_N, BLADE_N, TRAIL_N, DUST_N, RING_N,
  _m, _q, _p, _s,
  windTick, blowTick, putTrail, trailTick, putDust, dustTick,
} from './taabinparts.js';

// 生きている時 (e は S.enemies の大タービン)。
export function drawTaabin(b, e, now, sim) {
  if (!b.seen) {
    b.seen = true; b.t0 = now; b.dying = false;
    b.bladeAng = 0; b.topAng = 0; b.prevNow = now; b.mouthS = 1; b.blowT0 = -1;
    b.trailT = 0; b.dustT = 0; b.trailN = 0;
    for (let i = 0; i < TRAIL_N; i++) b.trlT0[i] = 0;
    for (let i = 0; i < DUST_N; i++) b.dusT0[i] = 0;
    b.lastFlash = -1; b.flashUntil = 0;
  }
  const dt = Math.min(0.1, Math.max(0, now - b.prevNow));
  b.prevNow = now;
  const t = now - b.t0;
  const r = e.r;
  const root = b.root;
  root.visible = true;
  root.position.set(e.x, 0, e.z);
  const st = e.st;

  // 出てくる時: 上 6 から 0.45 秒で落ちて、0.25 秒つぶれて戻る。床に白い輪。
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
    sy = 1 - 0.25 * sn;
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

  // 向き: こまの時は体ごと回る。他は主人公の方へ。
  if (st === 'top') {
    b.topAng += dt * 14;
    root.rotation.y = b.topAng;
  } else {
    root.rotation.y = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
  }

  // 羽根: e.spin の速さで回る。こまの時はぼけた円に見せる。
  b.bladeAng += (e.spin != null ? e.spin : 1) * dt * TAU;
  const blurOn = st === 'top';
  b.blur.visible = blurOn;
  for (let i = 0; i < BLADE_N; i++) {
    b.blades[i].visible = !blurOn;
    b.bladePivots[i].rotation.y = (i / BLADE_N) * TAU + b.bladeAng;
  }

  // 頭のねじ: ゆっくり回って浮き沈み。
  b.boltSpin.rotation.y = now * TAU * 0.6;
  b.boltSpin.position.y = 1.62 + Math.sin(now * 2.2) * 0.05;

  // 足と体: 歩きは 3 本足でよちよち・体が小さくゆれる。
  // こまは足をたたんで (上に・内へ) 体を少し上げる。
  if (st === 'walk') {
    for (let i = 0; i < LEG_N; i++) {
      const lift = Math.max(0, Math.sin(now * 6 + (i / LEG_N) * TAU)) * 0.16;
      _m.compose(_p.set(FOOT_XZ[i][0], 0.17 + lift, FOOT_XZ[i][1]), _q.identity(), _s.set(1, 1, 1));
      b.feetIM.setMatrixAt(i, _m);
      b.feetLineIM.setMatrixAt(i, _m);
    }
    b.bodyG.position.y = Math.abs(Math.sin(now * 6)) * 0.05;
    b.bodyG.rotation.z = Math.sin(now * 3) * 0.05;
  } else if (st === 'top') {
    for (let i = 0; i < LEG_N; i++) {
      const a = (i / LEG_N) * TAU;
      _m.compose(_p.set(Math.sin(a) * 0.30, 0.42, Math.cos(a) * 0.30), _q.identity(), _s.set(1, 1, 1));
      b.feetIM.setMatrixAt(i, _m);
      b.feetLineIM.setMatrixAt(i, _m);
    }
    b.bodyG.position.y = 0.10;
    b.bodyG.rotation.z = 0;
  } else {
    for (let i = 0; i < LEG_N; i++) {
      _m.compose(_p.set(FOOT_XZ[i][0], 0.17, FOOT_XZ[i][1]), _q.identity(), _s.set(1, 1, 1));
      b.feetIM.setMatrixAt(i, _m);
      b.feetLineIM.setMatrixAt(i, _m);
    }
    b.bodyG.position.y = 0;
    b.bodyG.rotation.z = 0;
  }
  b.feetIM.instanceMatrix.needsUpdate = true;
  b.feetLineIM.instanceMatrix.needsUpdate = true;

  // 吸う: 口を大きく開け (1.6 倍)、体が前へかたむく。
  // まわりから白と水色の風の線 24 本がうずを巻いて口へ。床にうすい水色のうずの輪。
  const suckOn = st === 'suck';
  b.mouthS += ((suckOn ? 1.6 : 1) - b.mouthS) * Math.min(1, dt * 8);
  b.mouth.scale.setScalar(b.mouthS);
  b.bodyG.rotation.x += ((suckOn ? 0.16 : 0) - b.bodyG.rotation.x) * Math.min(1, dt * 8);
  b.windIM.visible = suckOn;
  b.spiral.visible = suckOn;
  if (suckOn) {
    const cs = Math.cos(root.rotation.y), sn = Math.sin(root.rotation.y);
    const mz = 0.94 * r;
    windTick(b, e.x, e.z, e.x + mz * sn, 0.74 * r, e.z + mz * cs, now);
    b.spiral.position.set(e.x, 0.05, e.z);
    b.spiral.rotation.y = now * 0.9;
  }

  // ふき飛ばす: 体がふくらんで (1.12 倍)、円の外へ白い風の輪 3 本と丸い雲 10 が一気に広がる。
  const blowOn = st === 'blow';
  if (blowOn && b.blowT0 < 0) b.blowT0 = now;
  if (!blowOn) b.blowT0 = -1;
  let bs = 1;
  if (blowOn) {
    const u = Math.min(1, (now - b.blowT0) / 0.8);
    bs = 1 + 0.12 * Math.min(1, u * 2);
    blowTick(b, e.x, e.z, r, u);
    b.cloudIM.visible = u < 1;
  } else {
    b.cloudIM.visible = false;
    for (let k = 0; k < RING_N; k++) b.rings[k].visible = false;
  }
  b.bodyG.scale.setScalar(bs);

  // こま: 目はぐるぐる。後ろに紫と白の風の尾と土けむり。
  b.pupilG.rotation.z = st === 'top' ? now * 14 : 0;
  const topOn = st === 'top';
  b.trailIM.visible = topOn;
  b.dustIM.visible = topOn;
  if (topOn) {
    const dx = e.dx || 0, dz = e.dz || 0;
    b.trailT -= dt;
    b.dustT -= dt;
    if (b.trailT <= 0) {
      b.trailT = 0.06;
      b.trailN = 1 - b.trailN;
      putTrail(b, e.x - dx * 1.6 * r, 0.9, e.z - dz * 1.6 * r, now, b.trailN === 1);
    }
    if (b.dustT <= 0) {
      b.dustT = 0.09;
      putDust(b, e.x - dx * 1.0 * r, 0.25, e.z - dz * 1.0 * r, now);
    }
  }
  trailTick(b, now);
  dustTick(b, now);

  // 当たった時: 体の色を 1.15 倍に明るくするだけ (0.08 秒・1 秒に 3 回まで)。
  if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
    b.lastFlash = now;
    b.flashUntil = now + 0.08;
  }
  b.mat.color.setScalar(now < b.flashUntil ? 1.15 : 1);
}

// 隠す (いない時と、直った絵が終わった時)。
export function hideTaabin(b) {
  b.root.visible = false;
  b.ring.visible = false;
  b.flySpin.visible = false;
  b.starW.visible = false;
  b.starY.visible = false;
  b.confIM.count = 0;
  b.petalIM.count = 0;
  b.windIM.visible = false;
  b.spiral.visible = false;
  b.cloudIM.visible = false;
  for (let k = 0; k < RING_N; k++) b.rings[k].visible = false;
  b.trailIM.visible = false;
  b.dustIM.visible = false;
  for (let i = 0; i < TRAIL_N; i++) b.trlT0[i] = 0;
  for (let i = 0; i < DUST_N; i++) b.dusT0[i] = 0;
  trailTick(b, 1e9);
  dustTick(b, 1e9);
  b.blur.visible = false;
  for (let i = 0; i < BLADE_N; i++) {
    b.blades[i].visible = true;
    b.blades[i].rotation.z = 0;
  }
  b.bladeAng = 0;
  b.topAng = 0;
  b.mouth.scale.setScalar(1);
  b.pupilG.rotation.z = 0;
  b.pupil.visible = true;
  b.lids.visible = true;
  b.happy.visible = false;
  b.boltSpin.visible = true;
  b.bodyG.position.set(0, 0, 0);
  b.bodyG.rotation.set(0, 0, 0);
  b.bodyG.scale.setScalar(1);
  b.mat.color.setScalar(1);
  b.seen = false;
  b.dying = false;
  b.happyOn = false;
  b.blowT0 = -1;
}