// 大物 2 種の絵 (ART): つかみクレーン(太い柱の体と大きなつめの腕 2 本・背は主人公の 2.5 倍)と
// 大かまど(丸い炉の体・腹の口の中に橙の火・煙突 2 本・背は主人公の 4 倍)。
// 大きさと重さ: 歩く間に体が沈んで左右に揺れ、大かまどは煙突から煙を出す。
// 倒れた時 (A11 4 周目): 体が崩れて沈む。sim は敵をすぐ消す為、描画側だけで見せる。
// 回転灯・tell の赤い線・土けむりは js/view/bossfx.js。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { puffAt } from './bossfx.js';

export function buildBosses(scene) {
  const rusty = new THREE.MeshLambertMaterial({ color: 0x8a3f2a });
  const steel = new THREE.MeshLambertMaterial({ color: 0x3b434e });
  // 大かまどは別の物 (当たった時の白光りがつかみクレーンに波及しないように)。
  const rusty2 = rusty.clone();
  const steel2 = steel.clone();
  const redEye = new THREE.MeshBasicMaterial({ color: 0xff2a1a });

  // --- つかみクレーン: 太い柱の体、大きなつめの腕 2 本(ゆっくり開いたり閉じたり)、赤い目。 ---
  // tilt は「歩きの揺れと沈み」を掛ける内側の group (rotation.y の向きと混ざらないように)。
  const mid = new THREE.Group();
  const tiltM = new THREE.Group();
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 3.2, 12), rusty);
  pillar.position.y = 1.6; pillar.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.2), steel);
  head.position.y = 3.5; head.castShadow = true;
  // 目は頭の子ども (A11 4 周目: 頭が歩みでゆれると目も一緒にゆれる)。
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), redEye);
  eye.position.set(0, 0, 0.66);
  head.add(eye);
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.7, 0.34), steel);
    upper.position.y = -0.85; upper.castShadow = true;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 8), rusty);
    claw.position.y = -2.1; claw.rotation.x = Math.PI; claw.castShadow = true;
    arm.add(upper, claw);
    arm.position.set(side * 1.15, 3.2, 0);
    tiltM.add(arm);
    arms.push(arm);
  }
  tiltM.add(pillar, head);
  mid.add(tiltM);
  mid.visible = false;
  scene.add(mid);

  // --- 大かまど: 丸い炉の体、腹の口の中に橙の火、煙突 2 本、赤い目。 ---
  const last = new THREE.Group();
  const tiltL = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 12), rusty2);
  body.position.y = 2.5; body.scale.y = 1.15; body.castShadow = true;
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, 0.5), steel2);   // 暗い腹の口
  mouth.position.set(0, 2.0, 1.95);
  const fire = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xff8c1a }));
  fire.position.set(0, 2.0, 2.15);
  const chimneys = [];
  for (const side of [-1, 1]) {
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1.7, 8), steel2);
    ch.position.set(side * 0.95, 5.35, -0.3); ch.castShadow = true;
    tiltL.add(ch);
    chimneys.push(ch);
  }
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), redEye);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.7, 4.0, 1.7); eyeR.position.set(0.7, 4.0, 1.7);
  tiltL.add(body, mouth, fire, eyeL, eyeR);
  last.add(tiltL);
  last.visible = false;
  scene.add(last);

  // 煙突の煙 (大物が出ている間だけ)。4 個のかたまりを回して升らせる。
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x8d949c, transparent: true, opacity: 0.4 });
  const smokes = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), smokeMat.clone());
    s.visible = false;
    scene.add(s);
    smokes.push(s);
  }

  return {
    mid, tiltM, arms, head, last, tiltL, fire, smokes,
    midMats: [rusty, steel], lastMats: [rusty2, steel2],
    eyes: [eyeL, eyeR],
    midPh: 0, lastPh: 0, lastNow: -1,
    midLean: 0, midStep: -1, dashT: 0, dashN: 0,
    lastStep: -1, lastSt: 'walk',
    // A11 4 周目: 倒れた時の崩れ (sim は敵をすぐ消す。最後の位置から描画側で崩して沈める)。
    // A14 5 周目: midLast/lastLast は使い回し (前は生きている間、毎コマ新品の {x,z})。
    // midHasLast/lastHasLast が「出た事がある」の目印 (前は midLast の有無その物だった)。
    midDead: null, lastDead: null,
    midLast: { x: 0, z: 0 }, lastLast: { x: 0, z: 0 },
    midHasLast: false, lastHasLast: false, simRef: null,
  };
}

// 崩れの anim (共通): u は 1 → 0。体は縮んで床へ沈み、横に倒れる。
function collapse(g, tilt, d, u, sink, tiltZ) {
  g.visible = true;
  g.position.set(d.x, -(1 - u) * sink, d.z);
  g.rotation.y = d.ry;
  g.scale.set(u, u * u, u);
  tilt.rotation.z = (1 - u) * tiltZ;
}

export function syncBosses(b, sim, now, fx) {
  // 歩きの位相は「動いている間だけ」進める (止まるとその場で止まる)。
  const dt = b.lastNow < 0 ? 0 : Math.min(0.1, Math.max(0, now - b.lastNow));
  b.lastNow = now;
  // 新しい sim (もう一度) は崩れの目印を捨てる (前の sim の位置から崩れないように)。
  if (b.simRef !== sim) {
    b.simRef = sim;
    b.midDead = b.lastDead = null;
    b.midHasLast = b.lastHasLast = false;
  }

  let mid = null, last = null;
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.kind === 'mid' && !mid) mid = e;
    if (e.kind === 'last' && !last) last = e;
  }

  // --- つかみクレーン(腕をゆっくり開いたり閉じたり。歩く間に沈んで揺れる) ---
  if (mid) {
    b.midDead = null;
    b.midHasLast = true;
    b.midLast.x = mid.x; b.midLast.z = mid.z;
    b.mid.visible = true;
    b.mid.position.set(mid.x, 0, mid.z);
    b.mid.rotation.y = Math.atan2(sim.player.x - mid.x, sim.player.z - mid.z);
    const walking = mid.st === 'walk';
    if (walking) b.midPh += dt * 2.4;
    const ph = b.midPh;
    // 重い歩み: 1 歩ごとに体が沈み、左右にゆっくり揺れる。腕は歩みと逆向きに振れる。
    b.tiltM.position.y = walking ? -Math.abs(Math.sin(ph)) * 0.16 : 0;
    b.tiltM.rotation.z = walking ? Math.sin(ph) * 0.055 : 0;
    // 進む方向へ体がかがむ (重さ)。足が着くたびに土けむりが足もとの左右に立つ。
    b.midLean += ((walking ? 0.07 : 0) - b.midLean) * Math.min(1, dt * 6);
    b.tiltM.rotation.x = b.midLean;
    // A11 4 周目: 頭は歩みより少し遅れてゆれる (二次動作。重さの伝わる手続)。
    b.head.position.y = 3.5 + (walking ? Math.sin(ph - 0.9) * 0.06 : 0);
    // 着地の潰れ (深いほど重さが一眼で読める)。
    const sq = walking ? Math.abs(Math.sin(ph)) : 0;
    b.mid.scale.set(1 + sq * 0.03, 1 - sq * 0.05, 1 + sq * 0.03);
    const stepIdx = Math.floor(ph / Math.PI);
    if (walking && stepIdx !== b.midStep) {
      b.midStep = stepIdx;
      const side = stepIdx % 2 ? 0.9 : -0.9;
      const th = b.mid.rotation.y;
      puffAt(fx, stepIdx % 2,
        mid.x + side * Math.cos(th), mid.z - side * Math.sin(th));
    }
    // 腕: ゆっくり開いたり閉じたり + A11 4 周目: 約 2.2 秒に 1 度、つめを素早く
    // かちゅっと閉じて開く (生きている。開きは従来どおりのゆらぎ)。
    const snapPh = (now * 0.45) % 1;
    const snap = snapPh < 0.14 ? Math.sin((snapPh / 0.14) * Math.PI) : 0;
    const open = (0.3 + Math.sin(now * 1.6) * 0.22) * (1 - snap * 0.8);
    // 腕は体より少し遅れて振れる (重さの伝わる二次動作)。
    const swing = walking ? Math.sin(ph - 0.7) * 0.2 : 0;
    b.arms[0].rotation.z = -open;
    b.arms[1].rotation.z = open;
    b.arms[0].rotation.x = swing;
    b.arms[1].rotation.x = -swing;
    // 当たった時 0.08 秒白っぽく光る (RULES 10)。
    const fl = mid.hitT > 0 ? 0.9 : 0;
    // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < b.midMats.length; i++) b.midMats[i].emissive.setScalar(fl);
  } else if (b.midHasLast || b.midDead) {
    // A11 4 周目: 倒れた時。体が崩れて床へ沈む (0.55 秒。土けむりが足もとに立つ)。
    if (!b.midDead) {
      b.midDead = { t: 0.55, x: b.midLast.x, z: b.midLast.z, ry: b.mid.rotation.y };
      puffAt(fx, 0, b.midLast.x - 1.1, b.midLast.z);
      puffAt(fx, 1, b.midLast.x + 1.1, b.midLast.z);
      b.midHasLast = false;
    }
    b.midDead.t -= dt;
    if (b.midDead.t <= 0) { b.midDead = null; b.mid.visible = false; }
    else collapse(b.mid, b.tiltM, b.midDead, b.midDead.t / 0.55, 1.6, 0.5);
  } else {
    b.mid.visible = false;
  }

  // --- 大かまど(ふくらんだり縮む。重い歩み。tell/dash の前は火が明るくなる) ---
  if (last) {
    b.lastDead = null;
    b.lastHasLast = true;
    b.lastLast.x = last.x; b.lastLast.z = last.z;
    b.last.visible = true;
    b.last.position.set(last.x, 0, last.z);
    b.last.rotation.y = Math.atan2(sim.player.x - last.x, sim.player.z - last.z);
    const walking = last.st === 'walk';
    if (walking) b.lastPh += dt * 2.0;
    const ph = b.lastPh;
    // 重い歩み: 1 歩ごとにずっしり沈む。
    const sink = walking ? -Math.abs(Math.sin(ph)) * 0.2 : 0;
    b.last.position.y = sink;
    // A11 4 周目: tell かがみは残りの秒に合わせて深くなる (突っこむ直前が一眼で読める)。
    const tu = last.st === 'tell' ? Math.min(1, Math.max(0, 1 - (last.stT || 0))) : 0;
    b.tiltL.rotation.x = last.st === 'tell' ? 0.05 + 0.1 * tu
      : last.st === 'dash' ? 0.2 : Math.sin(ph) * 0.03;
    // 歩くと左右に揺れ、dash の間は足もとから土けむりが立つ (重さ)。
    b.tiltL.rotation.z = walking ? Math.sin(ph) * 0.035 : 0;
    // 歩くと 1 歩ごとに足もとから土けむりが立つ (歩みの重さ)。
    const stepIdx = Math.floor(ph / Math.PI);
    if (walking && stepIdx !== b.lastStep) {
      b.lastStep = stepIdx;
      const side = stepIdx % 2 ? 0.95 : -0.95;
      const th = b.last.rotation.y;
      puffAt(fx, 2 + (stepIdx % 2),
        last.x + side * Math.cos(th), last.z - side * Math.sin(th));
    }
    // tell で止まる瞬間に地面を踏み、土けむりが立つ (一眼で読める)。
    if (last.st !== b.lastSt) {
      if (last.st === 'tell') {
        puffAt(fx, 2, last.x - 0.9, last.z);
        puffAt(fx, 3, last.x + 0.9, last.z);
      }
      b.lastSt = last.st;
    }
    if (last.st === 'dash') {
      b.dashT -= dt;
      if (b.dashT <= 0) {
        b.dashT = 0.09;
        b.dashN = 1 - b.dashN;
        puffAt(fx, 2 + b.dashN, last.x, last.z);
      }
    } else {
      b.dashT = 0;
    }
    const puff = 1 + Math.sin(now * 2.2) * 0.045;
    const squash = 1 - (walking ? Math.abs(Math.sin(ph)) * 0.04 : 0);
    b.last.scale.set(puff, puff * squash, puff);
    const angry = last.st === 'tell' || last.st === 'dash';
    // 歩いている間も火がわずかに呼吸する (生きている)。怒っている時はもっと明るい。
    const f = angry ? 1.5 + Math.sin(now * 12) * 0.25 : 1 + Math.sin(now * 3.1) * 0.07;
    b.fire.scale.set(f, f, f);
    // tell の間は赤い目が残り秒に合わせて大きくなる (一眼で読める)。
    const es = last.st === 'tell' ? 1 + 0.5 * tu : 1;
    // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < b.eyes.length; i++) b.eyes[i].scale.setScalar(es);
    // 当たった時 0.08 秒白っぽく光る (RULES 10)。
    const fl = last.hitT > 0 ? 0.9 : 0;
    // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < b.lastMats.length; i++) b.lastMats[i].emissive.setScalar(fl);
    // 煙突から煙 (2 本ずつ升って広がる。大かまどが出ている間だけ)。
    // A11 4 周目: 怒っている (tell/dash) 時は煙が暗く濃くなる (火の調子が一眼で読める)。
    for (let i = 0; i < b.smokes.length; i++) {
      const s = b.smokes[i];
      const side = i % 2 ? 0.95 : -0.95;
      const t = (now * 0.4 + i * 0.25) % 1;          // 0 → 1 に升って最初から
      s.visible = true;
      // 煙突の口 (local ±0.95, -0.3) を向きの rotation.y で回した所から升る。
      const cs = Math.cos(b.last.rotation.y), sn = Math.sin(b.last.rotation.y);
      s.position.set(
        last.x + side * cs - 0.3 * sn,
        6.25 + t * 2.2,
        last.z - side * sn - 0.3 * cs
      );
      const sc = 0.5 + t * 1.3;
      s.scale.set(sc, sc, sc);
      s.material.color.setHex(angry ? 0x5f5148 : 0x8d949c);
      s.material.opacity = (angry ? 0.52 : 0.42) * (1 - t);
    }
  } else if (b.lastHasLast || b.lastDead) {
    // A11 4 周目: 倒れた時。炉が崩れて床へ沈む (0.6 秒。勝ちのはじけと同時に読める)。
    if (!b.lastDead) {
      b.lastDead = { t: 0.6, x: b.lastLast.x, z: b.lastLast.z, ry: b.last.rotation.y };
      puffAt(fx, 2, b.lastLast.x - 1.3, b.lastLast.z);
      puffAt(fx, 3, b.lastLast.x + 1.3, b.lastLast.z);
      b.lastHasLast = false;
      for (let i = 0; i < b.smokes.length; i++) b.smokes[i].visible = false;
    }
    b.lastDead.t -= dt;
    if (b.lastDead.t <= 0) { b.lastDead = null; b.last.visible = false; }
    else collapse(b.last, b.tiltL, b.lastDead, b.lastDead.t / 0.6, 2.0, 0.4);
  } else {
    b.last.visible = false;
    for (let i = 0; i < b.smokes.length; i++) b.smokes[i].visible = false;
  }
}
