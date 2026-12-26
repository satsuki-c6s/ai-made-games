// ねじの竜巻の絵 (090a): 合体工具「ねじの竜巻」(js/sim/fusions/tatsumaki.js) の絵。
//   高さ 5・下の半径 0.7・上 2.6 のうず。銀と金のねじ 60 本がらせんに回って上がる
//   (InstancedMesh)。白いすけた風の帯 4 本 (濃さ 35%)。足もとに土けむりとねじの影。
//   すすむ時、少し左右にゆれる。引きよせられる敵は少し浮いて回る (白い輪)。
// 動きは tatsumakiact.js、粒と影と輪は tatsumakifx.js。S.twisters だけを見て描く。
// 遊びの計算 (js/sim/) は変えない。絵だけ。
import * as THREE from 'three';
import { TW_H, TW_BOT, TW_TOP, SCREWS, updateTornado } from './tatsumakiact.js';
import { buildTornadoFx, updateTornadoFx } from './tatsumakifx.js';

const TAU = Math.PI * 2;
const LIFE = 3.5;      // 竜巻の命 (js/sim/fusions/tatsumaki.js の T.life と同じ)
const POP = 0.25;      // 出始めの広がり (秒)

export function buildTatsumaki(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  // うずの本体: 開いた円錐 (うすい銀灰色・半透明)。
  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(TW_TOP, TW_BOT, TW_H, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xe8edf2, transparent: true, opacity: 0.22,
      side: THREE.DoubleSide, depthWrite: false }));
  funnel.position.y = TW_H / 2;
  root.add(funnel);

  // 白いすけた風の帯 4 本 (濃さ 35%)。らせんの管。
  const bands = new THREE.Group();
  const bandMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
  for (let k = 0; k < 4; k++) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const r = (TW_BOT + (TW_TOP - TW_BOT) * u) * 1.04;
      const a = u * TAU * 1.5 + (k * TAU) / 4;
      pts.push(new THREE.Vector3(Math.cos(a) * r, u * TW_H, Math.sin(a) * r));
    }
    bands.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.055, 5), bandMat));
  }
  root.add(bands);

  // 銀と金のねじ 60 本 (交互)。InstancedMesh は 1 個。色は build で 1 回だけ。
  const screws = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.035, 0.34, 6),
    new THREE.MeshToonMaterial({ color: 0xffffff }), SCREWS);
  screws.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  screws.frustumCulled = false;
  const silver = new THREE.Color(0xc9ced6), gold = new THREE.Color(0xd9a53a);
  for (let i = 0; i < SCREWS; i++) screws.setColorAt(i, i % 2 === 0 ? silver : gold);
  root.add(screws);

  const V = { root, funnel, bands, screws };
  Object.assign(V, buildTornadoFx(root));   // 土けむり・影・輪 (tatsumakifx.js)
  return V;
}

// js/view/fusions/index.js の syncFusionViews が毎コマ呼ぶ。
export function syncTatsumaki(V, sim, now, kick) {
  const tws = sim.twisters;
  if (tws == null || tws.length === 0) {
    V.root.visible = false;
    return;
  }
  const tw = tws[tws.length - 1];   // 1 回に 1 本 (6 秒ごと・3.5 秒の命)
  // すすむ時、少し左右にゆれる (進む向きに垂直)。
  const sway = Math.sin(now * 5) * 0.18;
  V.root.visible = true;
  V.root.position.set(tw.x - tw.dz * sway, 0, tw.z + tw.dx * sway);
  V.root.rotation.z = Math.sin(now * 5) * 0.04;
  // 出始めは POP 秒で広がる。
  const k = Math.min(1, (LIFE - tw.t) / POP);
  V.root.scale.set(k, k, k);
  updateTornado(V, tw, now);
  updateTornadoFx(V, sim, tw, now);
}

export default { build: buildTatsumaki, sync: syncTatsumaki };