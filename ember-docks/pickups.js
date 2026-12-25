// pickups.js — 体力の箱 (回 29 / I27)
// マップに 2 つ置く。拾うと体力が回復し、少し経つとまた出る。小さな地図にも出す。
//
// 設計の決まり (遊びを壊さないこと):
//   - collider にも rayTargets にも入れない: 弾と視線は素通りする
//     → colliders 69 / rayTargets 8 / minimapRects 42 は不変 (tools/pickups-check.mjs で検査)
//   - 箱は紺の金属 + 橙に光る十字。十字の emissive は world.js のネオン (matGlowOrange) と
//     同じ数値 (橙 × 3.6 = linear 輝度 ~1.66 > bloom 閾値 0.82) なので "光る物" の揃えのまま。
//   - 地面の輪は additiv だが閾値未満 (橙 0.462 × 1.2 × opacity 0.30 = ~0.17):
//     光らずに "ある場所" だけを示す (回 8 の "光る物だけが光る" を壊さない)。
//   - 体力が満タンの時は拾わない (無駄にしない)。倒れている時は拾えない。
//   - ラウンドごとに reset() で全部出る (flow.js の startRound から呼ばれる)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, tone, glowColor } from './textures.js';

export const HEAL_AMOUNT = 40;    // 1 回で回復する体力 (上限 100)
export const RESPAWN_TIME = 20;   // 秒: 拾ってから再び出るまでの待ち
const PICKUP_RADIUS = 1.4;        // m: 水平の拾得距離
const PICKUP_MAX_Y = 1.5;         // m: この高さより上 (2 階通路など) から拾えない
const BOX = 0.8;                  // 箱の一辺 (m)
const CROSS = 0.92;               // 十字の棒の長さ (箱より 0.12 出る)
const CROSS_T = 0.22;             // 十字の棒の太さ
const HOVER_Y = 0.62;             // 箱の中心の高さ (下端は地面から 0.22 m)
const SPIN = 0.6;                 // 回転 (rad/s): "置いたまま" ではなく "手に入る物" の読み
const BOB = 0.07;                 // 上下の揺れ (m)
const SPAWN_IN = 0.4;             // 秒: 再出現時のスケールイン

// 2 か所 (マップ北中央の広場 + 南東の通り)。
// どの collider にも入らないことを tools/pickups-check.mjs が node で検査する。
export const PICKUP_SPOTS = [
  { x: 0, z: -6 },
  { x: 18, z: 24 },
];

export function createPickups(scene, spots = PICKUP_SPOTS){
  // 材质 (色はすべて tone()/glowColor/PALETTE 由来 = 5 色パレットのまま)
  const matBox = new THREE.MeshStandardMaterial({
    color: tone('navy', 1.35, 0.9), roughness: 0.5, metalness: 0.7, envMapIntensity: 1.1 });
  const matCross = new THREE.MeshStandardMaterial({
    color: tone('orange', 0.16, 0.78), emissive: PALETTE.orange, emissiveIntensity: 3.6,
    roughness: 0.6, envMapIntensity: 0.2 });
  const matRing = new THREE.MeshBasicMaterial({
    color: glowColor('orange', 1.2), transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  //  geometry は 2 箱 + 輪で共有 (material が違うので mesh は分かれるが draw call は少ない)
  const boxGeo = new THREE.BoxGeometry(BOX, BOX, BOX);
  // 3D 十字: x/y/z 軸の 3 本の棒 (どの方向から見ても十字が読める)。1 mesh にマージ。
  const crossGeo = mergeGeometries([
    new THREE.BoxGeometry(CROSS, CROSS_T, CROSS_T),
    new THREE.BoxGeometry(CROSS_T, CROSS, CROSS_T),
    new THREE.BoxGeometry(CROSS_T, CROSS_T, CROSS),
  ]);
  const ringGeo = new THREE.RingGeometry(0.72, 0.92, 28);
  ringGeo.rotateX(-Math.PI / 2);

  const items = spots.map((s, i) => {
    const group = new THREE.Group();
    group.position.set(s.x, 0, s.z);
    // holder: 回転と上下の揺れは holder だけ (輪は地面に付けたまま)
    const holder = new THREE.Group();
    holder.position.y = HOVER_Y;
    const box = new THREE.Mesh(boxGeo, matBox);
    box.castShadow = true;
    const cross = new THREE.Mesh(crossGeo, matCross);
    holder.add(box, cross);
    const ring = new THREE.Mesh(ringGeo, matRing);
    ring.position.y = 0.05; // 道路 (y=0.02) より上: Z-fighting しない
    group.add(holder, ring);
    scene.add(group);
    return {
      x: s.x, z: s.z, group, holder, ring,
      available: true, respawnT: 0, spawnT: 0,
      phase: i * 2.1, // 揺れの位相を 2 つの箱でずらす (同期して機械的に見えないように)
    };
  });

  let time = 0;

  // 毎フレーム: アニメ + 再出現の待ち + 拾得判定。
  // player: { alive, hp, entity: { pos } } (Player クラスと互換。テストはスタブで可)。
  // onPickup(item): 拾えた時に 1 回呼ばれる (main.js が火花・音・HUD の表示をやる)。
  function update(dt, player, onPickup){
    time += dt;
    for (const it of items){
      if (!it.available){
        it.respawnT -= dt;
        if (it.respawnT <= 0){
          it.available = true;
          it.spawnT = SPAWN_IN;
          it.group.visible = true;
          it.group.scale.setScalar(0.01);
        }
        continue; // 再出現するまでは拾得判定もしない
      }

      // アニメ: ゆっくり回る + 上下に揺れる + 輪はわずかに脈動
      it.holder.rotation.y += dt * SPIN;
      it.holder.position.y = HOVER_Y + Math.sin(time * 2 + it.phase) * BOB;
      it.ring.scale.setScalar(1 + Math.sin(time * 2 + it.phase) * 0.05);
      if (it.spawnT > 0){
        it.spawnT -= dt;
        const k = Math.min(1, 1 - Math.max(0, it.spawnT) / SPAWN_IN);
        it.group.scale.setScalar(0.01 + 0.99 * (1 - Math.pow(1 - k, 3))); // ease-out
        if (it.spawnT <= 0) it.group.scale.setScalar(1);
      }

      // 拾得判定: 生存中 + 満タンでなく + 高さが十分低い + 水平が近い
      if (!player || !player.alive) continue;
      if (player.hp >= 100) continue; // 満タンでは無駄にしない
      const p = player.entity ? player.entity.pos : player.pos;
      if (!p || p.y > PICKUP_MAX_Y) continue;
      const dx = p.x - it.x, dz = p.z - it.z;
      if (dx * dx + dz * dz > PICKUP_RADIUS * PICKUP_RADIUS) continue;

      // 拾えた: 回復 → 箱を隠して待ち開始 → 演出の合図
      player.hp = Math.min(100, player.hp + HEAL_AMOUNT);
      it.available = false;
      it.respawnT = RESPAWN_TIME;
      it.group.visible = false;
      if (onPickup) onPickup(it);
    }
  }

  // ラウンドごとに全部再び出るところへ戻す (flow.js の startRound から呼ばれる)
  function reset(){
    for (const it of items){
      it.available = true;
      it.respawnT = 0;
      it.spawnT = 0;
      it.group.visible = true;
      it.group.scale.setScalar(1);
      it.holder.rotation.y = 0;
    }
  }

  return { items, update, reset };
}