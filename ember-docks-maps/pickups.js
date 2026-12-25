// pickups.js — 体力の箱 (回 29 / I27 → 回 80 / M16 → 回 45 / I27 2 周目)
// マップに 2 つ置く。拾うと体力が回復し、少し経つとまた出る。小さな地図にも出す。
//
// 回 80 (M16): 出る所はマップデータが持つ (world.pickups)。
//   main.js は createPickups(scene, world.pickups, world.slopes) と渡すだけ。
//   ここに場所を hardcode しない = どのマップでも同じ遊び (2 つ・回復・再出現)。
//
// 回 90 (M16 2 周目): 箱は "地面の height" に置く。slopes (マップの坂のデータ)
//   から physics.js の slopeHeightAt で高さを計算するので、坂の上・高い所の
//   箱も 地面に 正しく 座り、拾得の高さ判定も その面の 高さから 測る。
//   今の 3 マップの 出す所は 全部 平地 (height 0) なので 写り・遊びは 1 mmも
//   変わらない (tools/pickups-check.mjs が 両方を 検査する)。4 つ目のマップ
//   (建築現場など) で 資材の 山や 段の 上に 箱を 置く日が 来たら、データを
//   足すだけで 同じ遊びが 動く。
//
// 回 45 (I27 2 周目): "一段良く" は 表示だけ (遊びの値は 1 mm も変えない):
//   - 拾った所と 再出現した所に "広げる光の輪" (バースト) を 1 回出す。
//     輪は additiv で 初めの opacity では bloom 閾値 (0.82) を超える → "光って" 消える。
//     池 (4 個) を 使い回すので mesh は 常に 4 個 (使っていない間は visible=false)。
//   - 小さな地図の "待ち" 表示 (再出現までの弧) は hud.js の drawMinimap が描く
//     (respawnT と RESPAWN_TIME だけを読む)。
//
// 設計の決まり (遊びを壊さないこと):
//   - collider にも rayTargets にも入れない: 弾と視線は素通りする
//     → colliders 69 / rayTargets 8 / minimapRects 42 は不変 (tools/pickups-check.mjs で検査)
//   - 箱は紺の金属 + 橙に光る十字。十字の emissive は maps/harbor.js のネオン (matGlowOrange) と
//     同じ数値 (橙 × 3.6 = linear 輝度 ~1.66 > bloom 閾値 0.82) なので "光る物" の揃えのまま。
//   - 地面の輪は additiv だが閾値未満 (橙 0.462 × 1.2 × opacity 0.30 = ~0.17):
//     光らずに "ある場所" だけを示す (回 8 の "光る物だけが光る" を壊さない)。
//   - 体力が満タンの時は拾わない (無駄にしない)。倒れている時は拾えない。
//   - ラウンドごとに reset() で全部出る (flow.js の startRound から呼ばれる)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, tone, glowColor } from './textures.js';
import { slopeHeightAt } from './physics.js';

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
// 回 45: 拾った/出た所の "光の輪"。dur は 0.55s — SPAWN_IN (0.4s) より少し長く、
// "箱が出てくる" と "輪が広がる" が 重なるが 別々の読みになる長さ。
const BURST_DUR = 0.55;           // 秒: 輪が広がって消える時間
const BURST_POOL = 4;             // 池の大きさ (2 か所 × 拾う/出る が 同時でも足りる)
const BURST_OP = 0.9;             // 初めの opacity (橙 ×2.6 = linear 輝度 ~1.2 × 0.9 > 0.82)
const BURST_S0 = 0.5;             // 初めのスケール (輪の半径 ~0.3 m)
const BURST_S1 = 3.0;             // 終わりのスケール (半径 ~1.9 m — 拾得半径 1.4 を slightly 超える)

// spots: マップデータ (world.pickups) の { x, z } の配列。必須。
// slopes: マップデータ (world.slopes) の坂の定義 (省略可 = 平地)。
//   箱の 地面の height と 拾得の高さ判定は これと physics.js の
//   slopeHeightAt から 計算する (別計算をしない = 回 2 の教訓)。
// 場所の妥当性 (内側・遮蔽物の外・spawn から離れている) は
// tools/maps-check.mjs と tools/pickups-check.mjs が検査する (ここでは作らない)。
export function createPickups(scene, spots, slopes = []){
  if (!Array.isArray(spots) || spots.length === 0 ||
      !spots.every(s => s && Number.isFinite(s.x) && Number.isFinite(s.z))){
    throw new Error('pickups.js: spots は { x, z } の配列でなければなりません (マップの world.pickups を渡してください)');
  }
  if (!Array.isArray(slopes)){
    throw new Error('pickups.js: slopes は配列でなければなりません (マップの world.slopes を渡してください)');
  }
  // 材質 (色はすべて tone()/glowColor/PALETTE 由来 = 5 色パレットのまま)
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

  // 回 45: バーストの池。輪 1 枚 (地面に横置き) を 4 枚 使い回す。
  // material は 1 枚ずつ (opacity が 個別に要る — 2 か所が同時に拾われても
  // 片方の フェードが もう片方を 壊さない)。色は glowColor 由来 = 5 色パレットのまま。
  const burstGeo = new THREE.RingGeometry(0.55, 0.7, 32);
  burstGeo.rotateX(-Math.PI / 2);
  const bursts = [];
  for (let i = 0; i < BURST_POOL; i++){
    const mat = new THREE.MeshBasicMaterial({
      color: glowColor('orange', 2.6), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(burstGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false; // スケールが動く物は boundingSphere に任せられない (回 7 の教訓)
    mesh.position.y = 0.07;     // 道路 (y=0.02) より上: Z-fighting しない
    scene.add(mesh);
    bursts.push({ mesh, mat, t: 0, active: false });
  }
  // 空いている輪を 1 枚 使う (全部使っていたら最も古い物を取り上げる)。
  // y は その箱の 地面の 高さ (坂の上の 箱の 輪も 地面に 沿う)。
  function burst(x, z, y){
    let b = bursts.find(v => !v.active);
    if (!b) b = bursts.reduce((a, c) => (c.t > a.t ? c : a));
    b.active = true;
    b.t = 0;
    b.mesh.position.set(x, (y || 0) + 0.07, z);
    b.mesh.scale.setScalar(BURST_S0);
    b.mat.opacity = BURST_OP;
    b.mesh.visible = true;
  }

  const items = spots.map((s, i) => {
    // 地面の 高さ (坂の 上でなければ 0)。箱・輪・拾得判定は これを 基準にする。
    const groundY = slopeHeightAt(slopes, s.x, s.z);
    const group = new THREE.Group();
    group.position.set(s.x, groundY, s.z);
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
      x: s.x, z: s.z, groundY, group, holder, ring,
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
    // 回 45: 輪の フェード。プレイヤーが居ない時 (ラウンド終了後) も 進むので
    // "拾った直後に ラウンドが 終わった" 時も 演出が 途中で 凍らない。
    for (const b of bursts){
      if (!b.active) continue;
      b.t += dt;
      const k = b.t / BURST_DUR;
      if (k >= 1){
        b.active = false;
        b.mesh.visible = false;
        b.mat.opacity = 0;
        continue;
      }
      b.mesh.scale.setScalar(BURST_S0 + (BURST_S1 - BURST_S0) * k);
      // opacity は 直線 (additiv の 輪は "広がって 薄くなる" が 読みやすい)
      b.mat.opacity = BURST_OP * (1 - k);
    }
    for (const it of items){
      if (!it.available){
        it.respawnT -= dt;
        if (it.respawnT <= 0){
          it.available = true;
          it.spawnT = SPAWN_IN;
          it.group.visible = true;
          it.group.scale.setScalar(0.01);
          burst(it.x, it.z, it.groundY); // 回 45: "出た所" を 輪で 示す (スケールインと重なるが 別々の読み)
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
      // 高さは 箱の 地面 (groundY) から 測る — 坂の 上の 箱も 同じ遊び。
      if (!player || !player.alive) continue;
      if (player.hp >= 100) continue; // 満タンでは無駄にしない
      const p = player.entity ? player.entity.pos : player.pos;
      if (!p || p.y > it.groundY + PICKUP_MAX_Y) continue;
      const dx = p.x - it.x, dz = p.z - it.z;
      if (dx * dx + dz * dz > PICKUP_RADIUS * PICKUP_RADIUS) continue;

      // 拾えた: 回復 → 箱を隠して待ち開始 → 演出の合図
      player.hp = Math.min(100, player.hp + HEAL_AMOUNT);
      it.available = false;
      it.respawnT = RESPAWN_TIME;
      it.group.visible = false;
      burst(it.x, it.z, it.groundY); // 回 45: "拾った所" を 輪で 示す (火花は main.js の onPickup が出す)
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
    // 回 45: 輪の 演出も ラウンドごとに 0 に戻す (前のラウンドの 残光がない)
    for (const b of bursts){
      b.active = false;
      b.t = 0;
      b.mesh.visible = false;
      b.mat.opacity = 0;
    }
  }

  // dispose (回 83 / I14): 箱を scene から外して geometry / material を dispose する。
  // 箱はラウンドごとに作り直さない (reset() で使い回す) ので遊びのあいだは
  // 呼ばれない — "scene を丸ごと壊す時" の出口。texture は持たない (地色のみ)。
  function dispose(){
    for (const it of items) scene.remove(it.group);
    for (const b of bursts) scene.remove(b.mesh);
    boxGeo.dispose();
    crossGeo.dispose();
    ringGeo.dispose();
    burstGeo.dispose();
    matBox.dispose();
    matCross.dispose();
    matRing.dispose();
    for (const b of bursts) b.mat.dispose();
  }

  return { items, bursts, update, reset, dispose };
}