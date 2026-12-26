// 地ならし機の動き (086): 機械の 1 コマごとの絵 (js/view/events/roller.js が呼ぶ)。
//   前のローラーと後ろのローラーは進むと回る (速さ 7.5 ÷ 半径)。車体は細かくゆれる。
//   えんとつから白い丸い煙がぽっぽっ (12 個まで)。前の土けむり (16 個まで)。
//   通った後の床に暖白の帯 (ふつうの重ね方・濃さ 0.28。3 秒で消える。16 個まで)。
//   走っている間、画面が 0.04 だけゆれる (kick は 0.2 秒ごと)。
// 毎コマ新しい物を作らない (粒は build の時に取り分配的に用意する)。
import * as THREE from 'three';
import { LAYERS, useLayer } from '../layers.js';

const SMOKE_N = 12;     // 煙の粒
const DUST_N = 16;      // 土けむりの粒
const TRAIL_N = 16;     // 床の帯
const SMOKE_T = 0.16;   // 煙を出す間隔 (秒)
const DUST_T = 0.09;    // 土けむりの間隔 (秒)
const TRAIL_T = 0.3;    // 床の帯を押す間隔 (秒)
const TRAIL_LIFE = 3;   // 床の帯が消えるまで (秒)
const TRAIL_A = 0.28;   // 床の帯の濃さ (086b: ふつうの重ね方。3 秒で 0 へ)
const KICK_T = 0.2;     // 画面のゆれの間隔 (秒)
const KICK_F = 0.04;    // 画面のゆれの力
const CHIM = [0.9, 3.85, 1.3];   // えんとつの口 (機械の local)

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

function mkSlots(n) {
  const a = [];
  for (let i = 0; i < n; i++) a.push({ on: false, t0: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0 });
  return a;
}
function takeSlot(list) {
  for (let i = 0; i < list.length; i++) if (!list[i].on) return list[i];
  return null;
}

export function buildRollerFx(scene) {
  // 煙: 白い丸いふくらみ。
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false,
  });
  const smoke = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), smokeMat, SMOKE_N);
  smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  smoke.count = 0;
  smoke.frustumCulled = false;
  smoke.visible = false;
  scene.add(smoke);
  // 土けむり: 前の足もとに舞う茶色い粉。
  const dustMat = new THREE.MeshBasicMaterial({
    color: 0xd8c49a, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const dust = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), dustMat, DUST_N);
  dust.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dust.count = 0;
  dust.frustumCulled = false;
  dust.visible = false;
  scene.add(dust);
  // 床の帯: 通った所に暖白 #fff0c8 の四角 (086b: ふつうの重ね方・濃さ 0.28 → 3 秒で 0)。
  //   1 枚ごとの薄れは aFade 属性で (instanceColor に alpha は無い為)。
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c8, transparent: true, opacity: TRAIL_A, depthWrite: false,
  });
  trailMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;');
  };
  const trailGeo = new THREE.PlaneGeometry(5.6, 4.4).rotateX(-Math.PI / 2);
  trailGeo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(TRAIL_N), 1));
  const trail = new THREE.InstancedMesh(trailGeo, trailMat, TRAIL_N);
  trail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trail.count = 0;
  trail.frustumCulled = false;
  trail.visible = false;
  useLayer(trail, 'stain');
  trail.position.y = LAYERS.stain.y + 0.002;
  scene.add(trail);
  return {
    smoke, dust, trail,
    puffs: mkSlots(SMOKE_N), motes: mkSlots(DUST_N), stamps: mkSlots(TRAIL_N),
    lastNow: 0, smokeT: 0, dustT: 0, trailT: 0, kickT: 0,
  };
}

// local (x, y, z) を、yaw を回した機械のworld 座標へ。
function toWorld(out, ro, yaw, x, y, z) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  out[0] = ro.x + x * c + z * s;
  out[1] = y;
  out[2] = ro.z - x * s + z * c;
}

const _w = [0, 0, 0];

export function syncRollerFx(R, sim, now, kick) {
  const fx = R.fx;
  const dt = Math.min(0.1, Math.max(0, now - fx.lastNow));
  fx.lastNow = now;
  const ro = sim.roller;

  if (ro != null) {
    const yaw = Math.atan2(ro.dx, ro.dz);
    const sp = Math.hypot(ro.dx, ro.dz);
    // 回る: 進むとローラーは転がる (ω = 速さ ÷ 半径)。
    R.drumGrp.rotation.x += (sp / 1.35) * dt;
    R.rearGrp.rotation.x += (sp / 0.55) * dt;
    // 車体が細かくゆれる。
    R.bodyGrp.position.y = 0.03 * Math.sin(now * 31) + 0.018 * Math.sin(now * 47.3);
    R.bodyGrp.rotation.z = 0.012 * Math.sin(now * 27.7);
    R.bodyGrp.rotation.x = 0.009 * Math.sin(now * 39.1 + 1.7);
    // 煙: えんとつの口からぽっぽっ。
    fx.smokeT -= dt;
    if (fx.smokeT <= 0) {
      fx.smokeT += SMOKE_T;
      const p = takeSlot(fx.puffs);
      if (p != null) {
        toWorld(_w, ro, yaw, CHIM[0], CHIM[1], CHIM[2]);
        p.on = true; p.t0 = now; p.life = 1.0;
        p.x = _w[0]; p.y = _w[1]; p.z = _w[2];
        p.vx = -ro.dx / sp * 0.6; p.vy = 1.5; p.vz = -ro.dz / sp * 0.6;
        p.s0 = 0.16; p.s1 = 0.5;
      }
    }
    // 土けむり: 前の両側の足もとから。
    fx.dustT -= dt;
    if (fx.dustT <= 0) {
      fx.dustT += DUST_T;
      for (let side = -1; side <= 1; side += 2) {
        const p = takeSlot(fx.motes);
        if (p == null) break;
        toWorld(_w, ro, yaw, side * 1.5, 0.15, 2.6);
        p.on = true; p.t0 = now; p.life = 0.7;
        p.x = _w[0]; p.y = _w[1]; p.z = _w[2];
        p.vx = -ro.dx / sp * 1.2 + side * 0.9; p.vy = 0.8; p.vz = -ro.dz / sp * 1.2;
        p.s0 = 0.2; p.s1 = 0.55;
      }
    }
    // 床の帯: 機械の所を押す (3 秒で消える)。
    fx.trailT -= dt;
    if (fx.trailT <= 0) {
      fx.trailT += TRAIL_T;
      const st = takeSlot(fx.stamps);
      if (st != null) {
        st.on = true; st.t0 = now; st.life = TRAIL_LIFE;
        st.x = ro.x; st.y = 0; st.z = ro.z;
        st.vx = yaw;   // vx に向きを預ける (帯は進む向きに置く)
      }
    }
    // 画面が 0.04 だけゆれる (0.2 秒ごと)。
    fx.kickT -= dt;
    if (fx.kickT <= 0) {
      fx.kickT += KICK_T;
      if (kick != null) kick(KICK_F);
    }
  }

  // 粒の動き (機械が無くても、出た物は life まで続く)。
  let n = 0;
  for (let i = 0; i < fx.puffs.length; i++) {
    const p = fx.puffs[i];
    if (!p.on) continue;
    const age = now - p.t0;
    if (age >= p.life) { p.on = false; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const k = age / p.life;
    const s = p.s0 + (p.s1 - p.s0) * k;
    _p.set(p.x + Math.sin(i * 2.4 + age * 3) * 0.08, p.y, p.z);
    _q.identity(); _s.set(s, s, s);
    _m.compose(_p, _q, _s);
    fx.smoke.setMatrixAt(n, _m);
    n++;
  }
  fx.smoke.count = n;
  fx.smoke.instanceMatrix.needsUpdate = true;
  fx.smoke.visible = n > 0;

  n = 0;
  for (let i = 0; i < fx.motes.length; i++) {
    const p = fx.motes[i];
    if (!p.on) continue;
    const age = now - p.t0;
    if (age >= p.life) { p.on = false; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 1.2 * dt;
    const k = age / p.life;
    const s = p.s0 + (p.s1 - p.s0) * k;
    _p.set(p.x, Math.max(0.05, p.y), p.z);
    _q.identity(); _s.set(s, s * 0.7, s);
    _m.compose(_p, _q, _s);
    fx.dust.setMatrixAt(n, _m);
    n++;
  }
  fx.dust.count = n;
  fx.dust.instanceMatrix.needsUpdate = true;
  fx.dust.visible = n > 0;

  n = 0;
  for (let i = 0; i < fx.stamps.length; i++) {
    const st = fx.stamps[i];
    if (!st.on) continue;
    const age = now - st.t0;
    if (age >= st.life) { st.on = false; continue; }
    const k = 1 - age / st.life;   // 1 → 0 (3 秒で消える)
    _p.set(st.x, 0, st.z);
    _q.setFromAxisAngle(_upAxis, st.vx);
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    fx.trail.setMatrixAt(n, _m);
    fx.trail.geometry.attributes.aFade.array[n] = k;   // 086b: 濃さは 1 → 0 (3 秒)
    n++;
  }
  fx.trail.count = n;
  fx.trail.instanceMatrix.needsUpdate = true;
  fx.trail.geometry.attributes.aFade.needsUpdate = true;
  fx.trail.visible = n > 0;
}
