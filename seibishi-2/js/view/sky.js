// 空の丸天井と雲 (030: js/view/scenery.js から分けた)。
// buildSky(scene) → { setLook(look), sync(sim, now) }:
//   setLook(look) … 天井の絵の色 (look.sky) を塗り直し、雲の付け外しをする。
//   sync(sim, now) … 4 分後の色の変わり方 (look.late) と background/fog の色。
// 毎コマ新しい物を作らない。
import * as THREE from 'three';
import { mergeGeoms } from './geom.js';

const CLOUD_BASE = new THREE.Color(0xf4f8fb);   // 雲の色 (A05 2 周目)
const DOME_WHITE = new THREE.Color(0xffffff);   // dome の map を掛ける色の素

// 空の dome: 天頂が濃い青 → 地平が霞んだ白 (A05 2 周目)。fog は掛けない。
// 絵の色は setLook が塗る (look.sky: [色, 場所] × 4)。
function makeDome(scene) {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(220, 24, 12),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
  scene.add(dome);
  return { dome, g, tex };
}

// 空の雲 (白いぶどうパン)。始めの画面のカメラに見える高さに下げ、
// 全部を 1 つの mesh に combine した (A05 2 周目: 24 mesh → 1)。
function makeClouds(scene) {
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf4f8fb, fog: false });
  const puffs = [];
  for (const [x, y, z, s] of [
    [-30, 20, -95, 6], [10, 24, -110, 8], [40, 18, -90, 5], [-8, 22, -100, 7],
    [35, 25, -120, 6], [-50, 19, -80, 7], [25, 27, -70, 5], [-25, 23, -130, 6],
    [60, 21, -105, 6], [-62, 24, -115, 7], [0, 19, -85, 4],
    [48, 26, -125, 5], [-45, 29, -120, 5],
  ]) {
    // 房を 4 つ (天辺の房でふくらみを作る。A05 5 周目)。
    for (const [dx, dy, ds] of [[0, 0, 1], [1.2, 0.2, 0.7], [-1.1, 0.1, 0.75], [0.3, 0.55, 0.6]]) {
      const g = new THREE.SphereGeometry(s * ds, 10, 8);
      g.scale(1, 0.5, 1);
      g.translate(x + dx * s, y + dy * s, z);
      puffs.push({ g });
    }
  }
  const mesh = new THREE.Mesh(mergeGeoms(puffs), cloudMat);
  scene.add(mesh);
  return { mesh, mat: cloudMat };
}

export function buildSky(scene) {
  const { dome, g, tex } = makeDome(scene);
  const { mesh: cloudMesh, mat: cloudMat } = makeClouds(scene);
  // 今の場所の表と、その時の素の色 (setLook の時だけ作る。sync では新品を作らない)。
  let look = null;
  let bgBase = null, warmSky = null, fogBase = null, warmFog = null, warmCloud = null;

  function setLook(l) {
    look = l;
    // 天井の絵の色を塗り直す (look.sky: [色, 場所] × 4)。
    const gr = g.createLinearGradient(0, 0, 0, 256);
    for (let i = 0; i < l.sky.length; i++) gr.addColorStop(l.sky[i][1], l.sky[i][0]);
    g.fillStyle = gr;
    g.fillRect(0, 0, 2, 256);
    tex.needsUpdate = true;
    dome.material.color.copy(DOME_WHITE);
    cloudMesh.visible = !!l.clouds;
    bgBase = new THREE.Color(l.background);
    warmSky = new THREE.Color(l.late.sky);
    fogBase = new THREE.Color(l.fog.color);
    warmFog = new THREE.Color(l.late.fog);
    warmCloud = new THREE.Color(l.late.cloud);
  }

  // 4 分 (240 秒) を過ぎたら空の色と霞が 15 秒がけて 少しずつ 変わる (A13)。
  // 量は look.late.amount にある (今の庭は bg 0.55・dome 0.72・fog 0.4・cloud 0.45)。
  function sync(sim, now) {
    if (!look) return;
    const p = Math.min(1, Math.max(0, (sim.time - 240) / 15));
    const A = look.late.amount;
    scene.background.copy(bgBase).lerp(warmSky, p * A.bg);
    // 空の dome も同じ暖色へ (A05 2 周目: background は dome が隠すので色を掛ける)。
    dome.material.color.copy(DOME_WHITE).lerp(warmSky, p * A.dome);
    scene.fog.color.copy(fogBase).lerp(warmFog, p * A.fog);
    cloudMat.color.copy(CLOUD_BASE).lerp(warmCloud, p * A.cloud);
  }

  return { setLook, sync };
}