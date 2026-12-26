// レベルが上がると足もとから光の輪が 5 まで広がる (RULES 10「足もとから光の輪が 5 まで広がる」)。
// 029c: 濃い茶のふちはやめた。ふちは 白 → うすい黄 #ffe98a → 透明 の細い輪
//   (太さは今の 0.45 倍)。
// レベルが上がると 3 択で時間が止まるので、輪は view 側の刻み (now) で進める。
// 毎コマ新しい物を作らない (2 枚の RingGeometry を使い回す)。
import * as THREE from 'three';

// 使い回しの一時変数 (A08 6 周目: 粒の行列用。毎コマ新品を作らない)。
const m4 = new THREE.Matrix4();
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const q0 = new THREE.Quaternion();

const DUR = 0.7;        // 輪が広がる秒数
const R_MAX = 5;        // RULES 10 の「5 まで広がる」
const C_PALE = new THREE.Color(0xffe98a);   // 029c: うすい黄 (ふちの 白 → うすい黄 → 透明)

function makeRing(scene, color, y, inner = 0.9) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, 1, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

export function buildLevelFx(scene) {
  // A08 2 周目: 足もとの flash と おくれの echo 輪を足した (派手さ 1 段上)。
  const flash = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  flash.rotation.x = -Math.PI / 2;
  flash.position.y = 0.055;
  flash.visible = false;
  scene.add(flash);
  // A08 6 周目: 輪のふちにのっかる金色のひとりはな 8 粒 (輪とともに広がり、
  // 升って消える)。「輪が広がる」が静止物ではない。金色の芯に 細い白い
  // BackSide のふち (029c: 太さ 0.45 倍)。InstancedMesh 2 個 (輪が出ている間だけ)。
  const sparkCore = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.09),
    new THREE.MeshBasicMaterial({ color: 0xffc21a }), 8);
  const sparkRim = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.117),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }), 8);
  for (const im of [sparkCore, sparkRim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 8;
    im.visible = false;
    im.frustumCulled = false;
    scene.add(im);
  }
  return {
    rim: makeRing(scene, 0xffffff, 0.035, 0.955),   // 029c: 細い 白 → うすい黄 のふち (外側に出る)
    gold: makeRing(scene, 0xffc21a, 0.045),   // 金色の芯
    echo: makeRing(scene, 0xffc21a, 0.04),    // おくれの echo 輪 (A08 2 周目)
    flash, sparkCore, sparkRim,
    start: -99,
    lastSim: null,
    lastLevel: 0,
  };
}

export function syncLevelFx(fx, sim, now) {
  // 新しい sim (もう一度) では目印をリセットする。
  if (fx.lastSim !== sim) { fx.lastSim = sim; fx.lastLevel = sim.level; fx.start = -99; }
  if (sim.level > fx.lastLevel) { fx.start = now; fx.lastLevel = sim.level; }
  const t = now - fx.start;
  if (t < 0 || t > DUR) {
    fx.gold.visible = fx.rim.visible = fx.echo.visible = fx.flash.visible = false;
    fx.sparkCore.visible = fx.sparkRim.visible = false;
    return;
  }
  const u = t / DUR;
  // 0.4 から 5 まで、速く広がってしだいに減速。うすく消える。
  const r = 0.4 + (R_MAX - 0.4) * (1 - (1 - u) * (1 - u));
  const fade = 1 - u;
  fx.gold.visible = fx.rim.visible = true;
  fx.gold.position.set(sim.player.x, 0.045, sim.player.z);
  fx.rim.position.set(sim.player.x, 0.035, sim.player.z);
  fx.gold.scale.set(r, r, 1);
  fx.rim.scale.set(r * 1.1, r * 1.1, 1);
  fx.gold.material.opacity = 0.95 * fade;
  fx.rim.material.color.setHex(0xffffff).lerp(C_PALE, Math.min(1, u * 1.8));
  fx.rim.material.opacity = 0.8 * fade;
  // おくれの echo 輪 (0.16 秒おくれて同じように広がる。うすく)。
  const t2 = t - 0.16;
  if (t2 >= 0) {
    const u2 = Math.min(1, t2 / DUR);
    const r2 = 0.4 + (R_MAX - 0.4) * (1 - (1 - u2) * (1 - u2));
    fx.echo.visible = true;
    fx.echo.position.set(sim.player.x, 0.04, sim.player.z);
    fx.echo.scale.set(r2, r2, 1);
    fx.echo.material.opacity = 0.45 * (1 - u2);
  } else {
    fx.echo.visible = false;
  }
  // 輪のふちにはな 8 粒 (A08 6 周目)。輪の半径にのっかって、升ってしぼむ。
  // 角は now から決める (sim の刻みではない。3 択で時間が止まっても進む)。
  fx.sparkCore.visible = fx.sparkRim.visible = true;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t * 0.9;
    p3.set(sim.player.x + Math.cos(a) * r, 0.1 + u * 0.55, sim.player.z + Math.sin(a) * r);
    const ss = 0.35 + 0.65 * (1 - u);
    s3.set(ss, ss, ss);
    m4.compose(p3, q0, s3);
    fx.sparkCore.setMatrixAt(i, m4);
    fx.sparkRim.setMatrixAt(i, m4);
  }
  fx.sparkCore.instanceMatrix.needsUpdate = true;
  fx.sparkRim.instanceMatrix.needsUpdate = true;
  // 足もとの flash (最初の 0.18 秒だけ。0.3 から 1.1 まで広がって消える)。
  if (t < 0.18) {
    const v = t / 0.18;
    const rf = 0.3 + v * 0.8;
    fx.flash.visible = true;
    fx.flash.position.set(sim.player.x, 0.055, sim.player.z);
    fx.flash.scale.set(rf, rf, 1);
    fx.flash.material.opacity = 0.8 * (1 - v);
  } else {
    fx.flash.visible = false;
  }
}