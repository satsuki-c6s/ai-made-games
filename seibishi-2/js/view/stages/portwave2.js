// 港の大波の毎コマの動き (034・034a)。物は portwave.js が作り、ここで動かす。
// syncPortWave(W, sim, now) を js/view/stages/port.js の sync から呼ぶ。
// 毎コマ新品の物は作らない (alloc-test が検査する)。
import {
  SEA_Y, X_SEA, X_L, X0, X1, FRONT_V, MOUND_T, FLOOD_T, MOUND_H, MOUND_R,
  FALL_T, FALL_DX, FLOAT_T, FLOAT_DX, FLOAT_SHRINK,
  RING_MAX, DROP_MAX, FLOW_N, IMP_N, G_DROP, ARROW_Z, HAPPY,
  SLAB_N, CREST_N, FOOT_N, SPRAY_N, TRAIL_L, TRAIL_FADE,
  X_RISE, RISE_D, SINK_D, RIDE_T, RIDE_LIFT_P,
  cl01, spawnDrop, _m, _p, _s, _qi, _q, _qa, _c, XAX, ZAX,
} from './portwave.js';

export function syncPortWave(W, sim, now) {
  W.now = now;
  const dt = now - W.lastNow;
  W.lastNow = now;
  W.uWave.value = now;   // 034b: 水壁のシェーダーの時刻 (後ろの端のうねる線)
  const w = sim.wave;

  // --- 警告の時に引く薄い水と、流れる筋 (034a: 薄い水の帯は無くした。筋は残す) ---
  let left = -999, right = -999;
  if (w != null) {
    if (w.phase === 'warn' && w.t >= MOUND_T) {
      left = X_SEA - (X_SEA - X_L) * cl01((w.t - MOUND_T) / FLOOD_T);
      right = X_SEA;
    } else if (w.phase === 'run') {
      left = w.x; right = X1;
    }
  }
  W.flow.visible = right - left > 4;
  if (W.flow.visible) {
    const wd = right - left;
    for (let i = 0; i < FLOW_N; i++) {
      const L = 2 + (i % 3);
      const span = wd - L - 1.2;
      const z = -30 + i * 2.6;
      const x = left + 0.6 + ((i * 5.37 + now * 9) % (span > 0.5 ? span : 0.5));
      _p.set(x + L / 2, 0.13, z);
      _s.set(L, 1, 1);
      _m.compose(_p, _qi, _s);
      W.flow.setMatrixAt(i, _m);
    }
    W.flow.instanceMatrix.needsUpdate = true;
  }

  // --- 034a: 本物の大波 (水壁 + 頭の泡 + 足の泡 + 飛沫) ---
  const running = w != null && w.phase === 'run';
  let base = 0;
  if (running) {
    const rise = cl01((w.x - X_RISE) / RISE_D);    // -15.5 から 0.2 秒で立ち上がる
    const sink = cl01((w.x - X_SEA) / SINK_D);     // 海 (x>22) に入る時 0.25 秒で低くなる
    base = rise * (1 - sink);
    W.trailX = w.x;
    // 海に入る時: 大きな白い飛沫 30 (1 回だけ)。
    if (w.x > X_SEA && !W.sunk) {
      W.sunk = true;
      W.sinkT = now;
      for (let j = 0; j < 30; j++) {
        const z = -30 + j * 2.1;
        spawnDrop(W, X_SEA + 0.4 + (j % 3) * 0.7, 0.3, z,
          9 + (j % 5) * 1.3, 2.2, 0.8, 0.26 + (j % 3) * 0.09);
      }
    }
    if (w.x < -10) { W.sunk = false; W.sinkT = -1; }   // 次の波の支度
  }
  const waveVis = running && base > 0.02;
  W.waveWall.visible = waveVis;
  W.crestFoam.visible = waveVis;
  W.footFoam.visible = waveVis;
  W.spray.visible = waveVis;
  if (waveVis) {
    const shrink = cl01(base * 2);   // 海に入る時に shrink して消える
    // 水壁: 24 枚。高さは 1 + 0.12 sin(z 0.7 + 時間 5) でゆらす。
    for (let i = 0; i < SLAB_N; i++) {
      const z = -32 + (i + 0.5) * (64 / SLAB_N);
      const hs = base * (1 + 0.12 * Math.sin(z * 0.7 + now * 5));
      _p.set(w.x, 0, z);
      _s.set(1, hs, 1);
      _m.compose(_p, _qi, _s);
      W.waveWall.setMatrixAt(i, _m);
    }
    W.waveWall.instanceMatrix.needsUpdate = true;
    // 頭の泡: 60 個 (x+0.6・高さ 2.1)。z へ引きのばして隙間なく詰め込む。
    const cfz = 64 / CREST_N;
    const cpk = cfz * 0.575;
    for (let i = 0; i < CREST_N; i++) {
      const z = -32 + (i + 0.5) * cfz;
      const r = 0.30 + ((i * 37) % 13) / 13 * 0.32;
      const hs = base * (1 + 0.12 * Math.sin(z * 0.7 + now * 5));
      const jy = (2.1 + Math.sin(i * 7.3) * 0.24) * hs;
      const jx = w.x + 0.6 + Math.sin(i * 3.1) * 0.16;
      _p.set(jx, jy, z);
      _s.set(r * shrink, r * (0.85 + 0.3 * ((i * 11) % 7) / 7) * shrink, cpk * shrink);
      _m.compose(_p, _qi, _s);
      W.crestFoam.setMatrixAt(i, _m);
    }
    W.crestFoam.instanceMatrix.needsUpdate = true;
    // 前の足の泡: 50 個 (x+0.6・高さ 0.15)。
    const ffz = 64 / FOOT_N;
    const fpk = ffz * 0.575;
    for (let i = 0; i < FOOT_N; i++) {
      const z = -32 + (i + 0.5) * ffz;
      const r = 0.22 + ((i * 41) % 11) / 11 * 0.18;
      const jy = 0.15 + Math.sin(i * 5.7) * 0.06;
      const jx = w.x + 0.6 + Math.sin(i * 2.3) * 0.2;
      _p.set(jx, jy, z);
      _s.set(r * shrink, r * 0.8 * shrink, fpk * shrink);
      _m.compose(_p, _qi, _s);
      W.footFoam.setMatrixAt(i, _m);
    }
    W.footFoam.instanceMatrix.needsUpdate = true;
    // 飛沫: 40 個。前 (x+0.6 から +3.4) へ放物線 (高くは 2 メートル) で飛ぶ。
    for (let i = 0; i < SPRAY_N; i++) {
      const age = (now * 1.3 + i * 0.618034) % 1;
      const x = w.x + 0.6 + 3.4 * age;
      const y = 0.15 + 1.85 * 4 * age * (1 - age);
      const z = -30 + ((i * 53) % 61) + Math.sin(i * 2.7 + now) * 0.8;
      const r = (0.08 + ((i * 31) % 9) / 9 * 0.08) * (1 - age * 0.5) * shrink;
      _p.set(x, y, z);
      _s.set(r, r, r);
      _m.compose(_p, _qi, _s);
      W.spray.setMatrixAt(i, _m);
    }
    W.spray.count = SPRAY_N;
    W.spray.instanceMatrix.needsUpdate = true;
  } else {
    W.spray.count = 0;
  }

  // --- 034a: 背後の水路 (波の背後 9 メートル。通過後 0.8 秒で消える) ---
  let trailA = 0;
  if (W.sinkT >= 0) trailA = 1 - cl01((now - W.sinkT) / TRAIL_FADE);
  else if (running && base > 0) trailA = 1;   // 波が立ち上がってから水路が出る
  W.trail.visible = trailA > 0.01;
  if (W.trail.visible) {
    W.trail.position.x = W.trailX - TRAIL_L / 2;
    W.trailMat.uniforms.uNow.value = now;
    W.trailMat.uniforms.uFade.value = trailA;
  }

  // --- 034a: 主人公は波に乗る (絵だけ +0.5。player.js が sim.player.vY を読む) ---
  if (sim.player != null) {
    let pl = 0;
    if (w != null && w.push > 0) {
      const pt = w.push;
      let r1 = (RIDE_T - pt) / 0.12;
      if (r1 > 1) r1 = 1;
      const r2 = pt / 0.18;
      const ramp = r1 < r2 ? r1 : r2;
      if (ramp > 0) pl = RIDE_LIFT_P * ramp;
    }
    sim.player.vY = pl;
  }

  // --- 警告の時に盛り上がる海 (0〜0.8 秒)。引く時に 0.3 秒でしぼむ ---
  let k = 0;
  if (w != null && w.phase === 'warn') {
    k = w.t < MOUND_T ? cl01(w.t / MOUND_T) : Math.max(0, 1 - (w.t - MOUND_T) / 0.3);
  }
  W.mound.visible = k > 0.02;
  W.crest.visible = k > 0.06;
  if (W.mound.visible) {
    const h = 1.7 + MOUND_H * k;
    W.mound.scale.set(MOUND_R, h, 1);
    W.crest.position.y = SEA_Y + h - 0.22;
  }

  // --- 警告の時に床を右へ流れる 3 本の矢印 (1 秒に 2 回) ---
  const arrVis = w != null && w.phase === 'warn';
  W.arrows.visible = arrVis;
  if (arrVis) {
    const ax = 14 + ((now * 2) % 1) * 6;
    for (let i = 0; i < 3; i++) {
      _p.set(ax, 0.06, ARROW_Z[i]);
      _s.set(1, 1, 1);
      _m.compose(_p, _qi, _s);
      W.arrows.setMatrixAt(i, _m);
    }
    W.arrows.instanceMatrix.needsUpdate = true;
  }

  // --- 押された敵と主人公の足の下の飛沫 ---
  if (running) {
    let budget = 3;
    const es = sim.enemies;
    const n = es.length;
    if (n > 0) {
      W.ei = (W.ei + 1) % n;
      for (let i = 0; i < n && budget > 0; i++) {
        const e = es[(i + W.ei) % n];
        if (e.pushT > 0) { spawnDrop(W, e.x, 0.15, e.z, 3.2, 1.1, 0.32, 0.11); budget--; }
      }
    }
    if (w.push > 0) {
      spawnDrop(W, sim.player.x, 0.15, sim.player.z, 3.6, 1.3, 0.34, 0.13);
      if (budget > 0) spawnDrop(W, sim.player.x + 0.4, 0.15, sim.player.z - 0.3, 3.0, 1.0, 0.3, 0.1);
    }
  }

  // --- 落ちたロボ (新しい物を W.list へ。sim の FALL_T より長い間、絵が続く) ---
  const falls = sim.falls;
  if (falls != null) {
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i];
      if (W.seen.has(f)) continue;
      W.seen.add(f);
      let en = null;
      if (W.list.length < RING_MAX) {
        en = { kind: '', id: 0, x: 0, z: 0, r: 1, start: 0, imp: false };
        W.list.push(en);
      } else {
        let oi = 0;
        for (let j = 1; j < W.list.length; j++) if (W.list[j].start < W.list[oi].start) oi = j;
        en = W.list[oi];
        en.imp = false;
      }
      en.kind = f.kind; en.id = f.id; en.x = f.x; en.z = f.z; en.r = f.r;
      en.start = now;
    }
  }

  // --- 浮き輪で流れる体 (落下中は syncPortFalls が描く) ---
  //   051l: 笑う体の無い種類はコロの体で浮かべる。バクはピンクの浮き輪 (ringP)。
  for (let i = 0; i < HAPPY.length; i++) W.happy[HAPPY[i][1]].begin();
  W.ringB.begin();
  W.ringP.begin();
  const END = FALL_T + FLOAT_T;
  let wj = 0;
  for (let i = 0; i < W.list.length; i++) {
    const en = W.list[i];
    const T = now - en.start;
    if (T >= END) continue;
    W.list[wj++] = en;
    if (T < FALL_T) continue;
    if (!en.imp) {
      // 海へ落ちた所: 白い粒 8 個と、広がる輪。
      en.imp = true;
      const ix = en.x + FALL_DX;
      for (let j = 0; j < 8; j++) {
        spawnDrop(W, ix, SEA_Y + 0.1, en.z, 10.5 + (j % 3) * 1.3, 2.0, 0.75, 0.13 + 0.02 * (j % 2));
      }
      const r = W.rings[W.ringI];
      W.ringI = (W.ringI + 1) % RING_MAX;
      r.born = now; r.x = ix; r.z = en.z;
      W.impacts[W.impI] = now;
      W.impI = (W.impI + 1) % IMP_N;
    }
    const u = (T - FALL_T) / FLOAT_T;
    const x = en.x + FALL_DX + FLOAT_DX * u;
    const bob = Math.sin(now * 4 + en.id * 2.1) * 0.12;
    const roll = Math.sin(now * 3.1 + en.id) * 0.15;
    let sc = en.r;
    const rem = END - T;
    if (rem < FLOAT_SHRINK) sc *= rem / FLOAT_SHRINK;
    const b = W.happy[en.kind] != null ? W.happy[en.kind] : W.happy.koro;
    b.put(x, SEA_Y - 0.3 * en.r + bob, en.z, 0, 0, roll * 0.5, sc, sc, sc, 0, 1);
    // 浮き輪: 横に寝かせて、左右に 0.15 ラジアンほど揺らす。
    _qa.setFromAxisAngle(XAX, Math.PI / 2);
    _q.setFromAxisAngle(XAX, roll);
    _q.multiply(_qa);
    _qa.setFromAxisAngle(ZAX, roll * 0.6);
    _q.multiply(_qa);
    _p.set(x, SEA_Y + 0.02 + bob * 0.5, en.z);
    _s.set(sc, sc, sc);
    _m.compose(_p, _q, _s);
    const ring = en.kind === 'baku' ? W.ringP : W.ringB;
    ring.putM(_m, 0, 1);
  }
  W.list.length = wj;
  for (let i = 0; i < HAPPY.length; i++) W.happy[HAPPY[i][1]].end();
  W.ringB.end();
  W.ringP.end();

  // --- 飛沫の粒 ---
  let nd = 0;
  for (let i = 0; i < DROP_MAX; i++) {
    const d = W.drops[i];
    const T = now - d.born;
    if (T > d.life) continue;
    const y = d.y + d.vy * T - 0.5 * G_DROP * T * T;
    _p.set(d.x + d.vx * T, y, d.z + d.vz * T);
    const sc = d.sz * (1 - 0.5 * T / d.life);
    _s.set(sc, sc, sc);
    _m.compose(_p, _qi, _s);
    W.dropsIM.setMatrixAt(nd++, _m);
  }
  W.dropsIM.count = nd;
  W.dropsIM.instanceMatrix.needsUpdate = true;

  // --- 落ちた所の白い輪 ---
  let nr = 0;
  for (let i = 0; i < RING_MAX; i++) {
    const r = W.rings[i];
    const T = now - r.born;
    if (T > 0.6) continue;
    const u = T / 0.6;
    const s = 0.3 + 1.3 * u;
    _p.set(r.x, SEA_Y + 0.06, r.z);
    _s.set(s, 1, s);
    _m.compose(_p, _qi, _s);
    W.ringIM.setMatrixAt(nr, _m);
    _c.setRGB(1 - u, 1 - u, 1 - u);   // 加算なので、暗いほど消える
    W.ringIM.setColorAt(nr, _c);
    nr++;
  }
  W.ringIM.count = nr;
  W.ringIM.instanceMatrix.needsUpdate = true;
  if (W.ringIM.instanceColor != null) W.ringIM.instanceColor.needsUpdate = true;

  // --- 1 秒の間に 20 体より多く落ちた時: 桟橋の縁に高さ 4 の飛沫の壁 (0.7 秒) ---
  let nImp = 0;
  for (let i = 0; i < IMP_N; i++) if (W.impacts[i] > now - 1) nImp++;
  if (nImp > 20) W.wallUntil = now + 0.7;
  const remW = W.wallUntil - now;
  W.wall.visible = remW > 0;
  if (W.wall.visible) {
    const age = 0.7 - remW;
    const a = Math.min(1, age / 0.12) * Math.min(1, remW / 0.25);
    W.wallMat.opacity = 0.7 * a;
    const sy = 0.35 + 0.65 * Math.min(1, age / 0.18);
    W.wall.scale.y = sy;
    W.wall.position.y = 2 * sy;
  }
}