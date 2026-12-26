// 041: 大行進の床の印 (js/view/marchmark.js)。js/view/marks.js の赤い帯は
//   「当たると痛い予告」だけの色なので、行進の道は別の物でする。
// 予告の 2 秒と始めの 3 秒、通る道 (x = S.event.x・幅 S.event.w・場の上から下まで) に
//   うすい橙の帯 (濃さ 22%) と、進む向きの白い大きな矢印が流れる。
// 模様は canvas で 1 枚作り、texture の offset を now だけで動かす (毎コマ新品を作らない)。
import * as THREE from 'three';
import { LAYERS, useLayer } from './layers.js';

const WARN = 2;        // 予告の秒数 (EVENTS.march.warn と同じ)
const ON = 3;          // 始まりの後、何秒間見せるか
const LEN = 84;        // 場の上から下 (z = -42〜42)
const SPEED = 0.5;     // 矢印が流れる速さ (1 秒に 0.5 マス。1 マス 6 メートル)

// 帯の模様 (128×256): うすい橙 (濃さ 22%) + 上を向く白い大きな矢印 1 つ。
function markTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 138, 31, 0.22)';   // 橙 #ff8a1f・濃さ 22%
  g.fillRect(0, 0, 128, 256);
  // 白い大きな矢印 (上向き。canvas の上 = texture の v が大きい方)。
  g.fillStyle = 'rgba(255, 255, 255, 0.85)';
  g.beginPath();
  g.moveTo(64, 46);
  g.lineTo(106, 118);
  g.lineTo(82, 118);
  g.lineTo(82, 196);
  g.lineTo(46, 196);
  g.lineTo(46, 118);
  g.lineTo(22, 118);
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, LEN / 6);                   // 矢印は 6 メートルごと
  return t;
}

export function buildMarchMark(scene) {
  // 床に伏せた 1×1 の平面 (x が幅・z が長さ)。模様 1 枚の InstancedMesh は 1 個だけ。
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const tex = markTexture();
  const im = new THREE.InstancedMesh(geo,
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), 1);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.visible = false;
  useLayer(im, 'stain');                      // 床の汚れ段 (赤い予告段ではない)
  im.position.y = LAYERS.stain.y;
  scene.add(im);
  return { im, tex };
}

// 通る道を見せる時だけ出す。向き (ev.dir) に合わせて矢印を回し、流す。
export function syncMarchMark(M, sim, now) {
  const ev = sim.event;
  const show = ev != null && ev.id === 'march' &&
    (ev.phase === 'warn' || ev.t < WARN + ON);
  if (!show) {
    M.im.visible = false;
    return;
  }
  M.im.visible = true;
  // 回転なしでは texture の v が大きい方が world の -z (奥)。
  // dir = 1 (手前 +z へ進む) の時は平面を π 回して、矢印と流れを +z へ向ける。
  // どちらも「流れ」は texture の v が大きい方へ動かす = offset.y を減らす。
  M.im.rotation.y = ev.dir > 0 ? Math.PI : 0;
  M.im.position.x = ev.x;
  M.im.scale.set(ev.w, 1, LEN);
  M.tex.offset.y = -now * SPEED;
}