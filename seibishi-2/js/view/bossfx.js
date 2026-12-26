// 大物のまわりの絵 (A11 4 周目で bosses.js から分割。025 で Tell の赤い線をやめた):
// 出る時の赤い回転灯 (光 2 本) と床の赤い輪・足もとの土けむり。
// 突っこむ前の床の帯は js/view/marks.js の band (大かまどの Tell) が描く。
// 毎コマ新しい物を作らない。土けむりは かたまり 4 つを回して広げて消すだけ。
// 029b: 床の赤い輪を layers.js の red 段 (床 0.04。従来と同じ高さ) にそろえた。
//   足もとの土けむりは立ちのぼる玉 (床の物ではない) の為、表は使わない。
// 043c: 回転灯と床の輪は、名前の帯 (sim.bossBanner.kind) と同じ kind の敵を探して
//   その頭の上に出す (つかみクレーン・大かまど・大いかり・これから増える大物)。
//   高さは途中の大物 4.3・最後の大物 6.4 (js/sim/kinds/roles.js の isLast)。
import * as THREE from 'three';
import { LAYERS, useLayer } from './layers.js';
import { isLast } from '../sim/kinds/roles.js';

export function buildBossFx(scene) {
  // 出る時の赤い回転灯 (RULES 10「赤い回転灯が 2 秒」)。頭の上に 1 個作り置いて動かす。
  // 電球 + 回る光のコーン 2 本。点滅は 1 秒に 2.5 回 (1 秒に 3 回まで)。
  const beacon = new THREE.Group();
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), bulbMat);
  const beamPivot = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xff3020, transparent: true, opacity: 0.3,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.0, 3.4, 12, 1, true), beamMat);
  beam.rotation.z = -Math.PI / 2;      // とがを +x へ
  beam.position.x = 1.7;              // とがを回転灯の中心に
  const beam2 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 3.4, 12, 1, true), beamMat);
  beam2.rotation.z = Math.PI / 2;
  beam2.position.x = -1.7;
  beamPivot.add(beam, beam2);
  beacon.add(bulb, beamPivot);
  beacon.visible = false;
  scene.add(beacon);

  // A11 4 周目: 名前の間 (2 秒) 床に広がる赤い輪 (出た所が一眼で読める)。
  const ringGeo = new THREE.RingGeometry(0.8, 1, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const bannerRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
    color: 0xff3020, transparent: true, opacity: 0,
    side: THREE.DoubleSide, depthWrite: false,
  }));
  bannerRing.position.y = LAYERS.red.y;   // 029b: red 段
  useLayer(bannerRing, 'red');
  bannerRing.visible = false;
  scene.add(bannerRing);

  // 足もとの土けむり: つかみクレーンは 1 歩ごと (0・1)、
  // 大かまどの dash は後ろに (2・3)。
  const dustMat = new THREE.MeshBasicMaterial({ color: 0x8d949c, transparent: true, opacity: 0.45 });
  const dustMeshes = [];
  const dusts = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), dustMat.clone());
    m.visible = false;
    scene.add(m);
    dustMeshes.push(m);
    dusts.push({ t: 0, t0: 0.45, x: 0, z: 0 });
  }

  return {
    beacon, bulbMat, beamMat, beamPivot, bannerRing,
    dustMeshes, dusts, lastNow: -1,
  };
}

// 土けむりを 1 個置く (i 番目のかたまりを最初から)。位置は呼び出し側が渡す。
export function puffAt(bx, i, x, z) {
  const d = bx.dusts[i];
  d.t = d.t0; d.x = x; d.z = z;
}

export function syncBossFx(bx, sim, now) {
  const dt = bx.lastNow < 0 ? 0 : Math.min(0.1, Math.max(0, now - bx.lastNow));
  bx.lastNow = now;

  // 043c: 名前の帯 (sim.bossBanner) と同じ kind の敵を探す (毎コマ新品のイテレータを作らない)。
  const bn = sim.bossBanner;
  let beaconBoss = null;
  if (bn && bn.t > 0) {
    const es = sim.enemies;
    for (let i = 0; i < es.length; i++) {
      if (es[i].kind === bn.kind) { beaconBoss = es[i]; break; }
    }
  }

  // --- 出る時の赤い回転灯と床の輪 (RULES 10): 名前と同じ 2 秒間。 ---
  if (beaconBoss) {
    // 043c: 高さは途中の大物 4.3・最後の大物 6.4 (roles.js の isLast。港の大いかりは 6.4)。
    const h = isLast(sim.stage, bn.kind) ? 6.4 : 4.3;
    bx.beacon.visible = true;
    bx.beacon.position.set(beaconBoss.x, h, beaconBoss.z);
    bx.beacon.rotation.y = now * 4;                    // 光が回る (回転灯)
    const blink = Math.sin(now * Math.PI * 2 * 2.5) > 0 ? 1 : 0.25;   // 1 秒に 2.5 回
    bx.bulbMat.opacity = blink;
    bx.beamMat.opacity = 0.3 * blink;
    // A11 4 周目: 床の輪は 2 秒かけて広がりながら消える (脈打ちは 1 秒に 1.3 回まで)。
    const u = Math.min(1, Math.max(0, 1 - bn.t / 2));
    const rr = 1.5 + u * 5.5;
    bx.bannerRing.visible = true;
    bx.bannerRing.position.set(beaconBoss.x, 0.04, beaconBoss.z);
    bx.bannerRing.scale.set(rr, 1, rr);
    bx.bannerRing.material.opacity =
      0.5 * (1 - u) * (0.75 + 0.25 * Math.sin(now * Math.PI * 2 * 1.3));
  } else {
    bx.beacon.visible = false;
    bx.bannerRing.visible = false;
  }

  // --- 足もとの土けむり (広げて消える)。 ---
  for (let i = 0; i < bx.dusts.length; i++) {
    const d = bx.dusts[i];
    const m = bx.dustMeshes[i];
    if (d.t > 0) {
      d.t -= dt;
      const u = 1 - Math.max(0, d.t) / d.t0;   // 0 → 1
      m.visible = true;
      m.position.set(d.x, 0.25 + u * 0.5, d.z);
      const sc = 0.5 + u * 1.2;
      m.scale.set(sc, sc, sc);
      m.material.opacity = 0.45 * (1 - u);
    } else {
      m.visible = false;
    }
  }
}
