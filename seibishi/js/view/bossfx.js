// 大物のまわりの絵 (A11 4 周目で bosses.js から分割):
// 出る時の赤い回転灯 (光 2 本) と床の赤い輪・突っこむ前の赤い線 (tell)・足もとの土けむり。
// 毎コマ新しい物を作らない。土けむりは かたまり 4 つを回して広げて消すだけ。
import * as THREE from 'three';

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
  bannerRing.position.y = 0.04;
  bannerRing.visible = false;
  scene.add(bannerRing);

  // 突っこむ前の赤い線 (tell)。床に伏せた濃い赤の半透明の帯と、中の明るい芯の線。
  const lineGeo = new THREE.PlaneGeometry(1, 1);
  lineGeo.rotateX(-Math.PI / 2);   // 床に伏せる (+x が線の向き)
  const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({
    color: 0xc02020, transparent: true, opacity: 0.5,
  }));
  line.position.y = 0.05;
  line.visible = false;
  line.frustumCulled = false;
  scene.add(line);
  const lineCore = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({
    color: 0xff5030, transparent: true, opacity: 0.5,
  }));
  lineCore.position.y = 0.06;
  lineCore.visible = false;
  lineCore.frustumCulled = false;
  scene.add(lineCore);

  // 足もとの土けむり: つかみクレーンは 1 歩ごと (0・1)、
  // 大かまどの歩みと dash は足もとから (2・3)。倒れた時の崩れでも使う。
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
    beacon, bulbMat, beamMat, beamPivot, bannerRing, line, lineCore,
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

  let mid = null, last = null;
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.kind === 'mid' && !mid) mid = e;
    if (e.kind === 'last' && !last) last = e;
  }

  // --- 出る時の赤い回転灯と床の輪 (RULES 10): 名前と同じ 2 秒間。 ---
  const bn = sim.bossBanner;
  const beaconBoss = bn && bn.t > 0 ? (bn.kind === 'mid' ? mid : last) : null;
  if (beaconBoss) {
    bx.beacon.visible = true;
    bx.beacon.position.set(beaconBoss.x, bn.kind === 'mid' ? 4.3 : 6.4, beaconBoss.z);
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

  // --- 突っこむ前の赤い線 (突っ込み距離 11 × 0.8 = 8.8 まで)。 ---
  // 合図が近づく (tell の残り秒が減る) ほど帯が濃く太くなり、中の芯も濃くなる。
  // 脈打ちは 1 秒に 1.6 回まで。突っこむ直前の 0.25 秒は芯が白熱する (なめらかな段差)。
  if (last && last.st === 'tell') {
    const len = 8.8;
    const u = Math.min(1, Math.max(0, 1 - (last.stT || 0)));
    const pulse = 0.5 + 0.5 * Math.sin(now * Math.PI * 2 * 1.6);
    bx.line.visible = true;
    bx.line.position.set(last.x + last.vx * len * 0.5, 0.05, last.z + last.vz * len * 0.5);
    bx.line.rotation.y = Math.atan2(-last.vz, last.vx);
    bx.line.scale.set(len, 1, 2.2 + 0.5 * u);
    bx.line.material.opacity = 0.3 + 0.3 * u + 0.12 * pulse * u;
    bx.lineCore.visible = true;
    bx.lineCore.position.copy(bx.line.position);
    bx.lineCore.rotation.y = bx.line.rotation.y;
    bx.lineCore.scale.set(len, 1, 0.5 + 0.3 * u);
    bx.lineCore.material.opacity = Math.min(1, 0.35 + 0.45 * u + Math.max(0, u - 0.75) * 1.2);
  } else {
    bx.line.visible = false;
    bx.lineCore.visible = false;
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
