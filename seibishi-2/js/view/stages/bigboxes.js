// 壁の箱の絵 (066): S.bigBoxes (js/sim/kinds/taisho.js が落ちた所に作る) の絵だけ。
// 実寸 2.6 × 2.0 × 2.6 の、波の板のコンテナ (赤・紫・黄を順に)・ふちの線 0.09。
// 残り 2 秒でふるえる。t が 0 で消えたら「ぽんっ」と 0.2 秒で小さくなって消える。
// 主人公が後ろ (z が小さい・4 メートル以内) に来たら、濃さを 0.2 秒で 1 → 0.45 に
// (棚の racks.js と同じ)。計算は js/sim/stages/soko.js の bigBoxTick。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, lineMat, shell } from '../kit.js';

const MAX = 6;                       // sim の上限 (TAISHO.boxMax と同じ)
const COLORS = [0xff5a4a, 0x9a6cf0, 0xffd02e];   // 赤・紫・黄を順に
const H = 2.0;                      // 高さ (中心は y = 1.0)
const FADE = 0.55 / 0.2;            // 1 → 0.45 の 0.2 秒 (racks.js と同じ速さ)

// 波の板の模様 (canvas: 縦の線。白 → 灰色の帯)。crateMat で 1 枚使い回す。
let _crateTex = null;
function waveTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#cfcfcf';
  for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 3, 64);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

// 066a: 箱の材料 (壁の箱と コンテナ大将の箱で共用)。toon().clone() で
//   vertexColors = false にし、波の板の模様 (map) と color で色をつける。
//   (頂点色の無い geometry を toon() のまま使うと真っ黒になる為。)
export function crateMat(hex) {
  if (_crateTex == null) _crateTex = waveTexture();
  const mat = toon().clone();
  mat.vertexColors = false;
  mat.map = _crateTex;
  mat.color.setHex(hex);
  return mat;
}

export function buildBigBoxes(scene) {
  const geo = new RoundedBoxGeometry(2.6, H, 2.6, 2, 0.08);
  const lineGeo = shell(geo, 0.09);
  const items = [];
  for (let i = 0; i < MAX; i++) {
    const mat = crateMat(0xffffff);  // 色はslotごとに syncBigBoxes が setHex する
    mat.transparent = true;
    const m = new THREE.Mesh(geo, mat);
    m.name = 'bb' + i;
    m.castShadow = true;
    m.visible = false;
    const lm = lineMat().clone();    // 濃くする為だけ別物にする (kit.js の決まり)
    lm.transparent = true;
    m.add(new THREE.Mesh(lineGeo, lm));
    scene.add(m);
    items.push({ m, mat, lm });
  }
  return { items, mem: [], free: [0, 1, 2, 3, 4, 5], next: 0, lastNow: -1 };
}

export function syncBigBoxes(bb, sim, now) {
  const dt = bb.lastNow < 0 ? 0 : Math.min(0.1, Math.max(0, now - bb.lastNow));
  bb.lastNow = now;
  const list = sim.bigBoxes;
  const mem = bb.mem;
  const p = sim.player;

  // 照合: 箱は動かない為 x, z で見る。無くなった物は「ぽんっ」(pop) を始める。
  for (let i = mem.length - 1; i >= 0; i--) {
    const m = mem[i];
    if (m.pop < 0) {
      let alive = false;
      if (list) {
        for (let j = 0; j < list.length; j++) {
          if (Math.abs(list[j].x - m.x) < 0.01 && Math.abs(list[j].z - m.z) < 0.01) {
            alive = true; m.t = list[j].t; break;
          }
        }
      }
      if (!alive) m.pop = 0;
    }
    if (m.pop >= 0) {
      m.pop += dt;
      if (m.pop >= 0.2) {            // 小さくなり切り。slot を返して消す。
        bb.items[m.slot].m.visible = false;
        bb.free.push(m.slot);
        mem.splice(i, 1);
      }
    }
  }
  // 新しい箱 (色は 赤・紫・黄 を順に)。
  if (list) {
    for (let j = 0; j < list.length; j++) {
      const bx = list[j];
      let seen = false;
      for (let i = 0; i < mem.length; i++) {
        if (mem[i].pop < 0 && Math.abs(mem[i].x - bx.x) < 0.01 && Math.abs(mem[i].z - bx.z) < 0.01) {
          seen = true; break;
        }
      }
      if (!seen && bb.free.length > 0) {
        const slot = bb.free.pop();
        const it = bb.items[slot];
        it.mat.color.setHex(COLORS[bb.next % 3]);
        bb.next++;
        mem.push({ x: bx.x, z: bx.z, t: bx.t, slot, fade: 1, pop: -1 });
      }
    }
  }

  // 描く: ふるえ (残り 2 秒)・濃さ (主人公が後ろなら 0.45)・「ぽんっ」で小さくなる。
  for (let i = 0; i < mem.length; i++) {
    const m = mem[i];
    const it = bb.items[m.slot];
    it.m.visible = true;
    let jx = 0, jz = 0, k = 1;
    if (m.pop >= 0) {
      k = Math.max(0.01, 1 - m.pop / 0.2);          // 小さくなって消える
    } else {
      if (m.t < 2) {                                 // 残り 2 秒でふるえる
        const a = (2 - m.t) / 2 * 0.05;
        jx = Math.sin(now * 47 + m.slot * 2.1) * a;
        jz = Math.cos(now * 43 + m.slot) * a;
      }
      const behind = p.z < m.z && Math.hypot(p.x - m.x, p.z - m.z) < 4;
      const target = behind ? 0.45 : 1;
      const step = dt * FADE;
      m.fade += Math.max(-step, Math.min(step, target - m.fade));
    }
    it.m.position.set(m.x + jx, (H / 2) * k, m.z + jz);
    it.m.scale.setScalar(k);
    it.mat.opacity = m.fade;
    it.lm.opacity = m.fade;
  }
}