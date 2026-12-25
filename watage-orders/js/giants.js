// 巨人 — 途中に現れる大きないが。いが団の 8〜10 倍の大きさ。
// とげは黒く尖り、目だけが光る (ART)。重く歩き、触れると味方をまとめて減らす。
// 体力の帯を頭の上に出す。倒れるとゆっくり崩れて粒が散る (粒は main が fx へ繋ぐ)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colorize, jitter, GOLDEN_ANGLE } from './geom.js';
import { giantHp } from './stages.js';

const C = {
  // 巨人の体: いが紫 (palette の敵の色と同族)。回 77: 濃い紫 0x7a2f4e は
  // play.png で黒とげと区別つかず「黒い塊」に見えたので、 palette の
  // いが紫 #8e3b5e に上げた (黒とげ + 光る目 + 大きさで巨人は巨人のまま)。
  deep: 0x8e3b5e,
  brown: 0x6b4a2f,    // だくだく茶 (足)
  black: 0x241019,    // 黒とげ
  glow: 0xffe97a,     // 光る目
  barBg: 0x12233c,    // 体力の帯のふち
  barFill: 0xffd257,  // 体力の帯
};

// 巨人の体: 黒い尖りとげ 14 本 (足は別の mesh に分けて交互に振る・回 44)
function giantGeometry() {
  const parts = [];
  let body = new THREE.IcosahedronGeometry(2.0, 1);
  jitter(body, 0.45);
  body.translate(0, 2.3, 0);
  colorize(body, C.deep);
  parts.push(body);

  // とげ: 体の表面から外へ放射する黒い尖り (上から下へ金の角で散らす)
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 14; i++) {
    const y = 1 - (i / 13) * 1.5;             // 1 → -0.5 へ下る
    const a = i * GOLDEN_ANGLE;
    const rr = Math.sqrt(Math.max(0.05, 1 - y * y));
    const dir = new THREE.Vector3(rr * Math.cos(a), y, rr * Math.sin(a)).normalize();
    const spike = new THREE.ConeGeometry(0.28, 1.3, 5, 1, false).toNonIndexed();
    spike.translate(0, 2.3, 0);               // 根元を体の表面に埋める
    spike.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    colorize(spike, C.black);
    parts.push(spike);
  }

  return mergeGeometries(parts);
}

// 足 1 本: 原点を腰のくびれ (上端) に置いてあり、hip を軸に rotation.x で振る。
// 左右で逆位相に回して「交互に動く足」にする (回 11 からの待ち項目・回 44)。
function legGeometry() {
  const leg = new THREE.ConeGeometry(0.5, 1.1, 6).toNonIndexed();
  leg.rotateX(Math.PI);          // 先が下
  leg.translate(0, -0.55, 0);    // 上端 (腰) を原点に
  colorize(leg, C.brown);
  return leg;
}

// 腕 1 本: 原点を肩 (上端) に置いてあり、hip と同じく rotation.x で振る。
// 足と逆位相 (右腕は左足と同じ位相) に振って「重い歩み」にする (4 周目・回 110)。
// 前は足だけの玉で、後ろから見た影が「足のない玉」に見えがちだったため。
function armGeometry() {
  const arm = new THREE.ConeGeometry(0.34, 2.1, 5).toNonIndexed();
  arm.rotateX(Math.PI);          // 先が下
  arm.translate(0, -1.05, 0);    // 上端 (肩) を原点に
  colorize(arm, C.brown);
  return arm;
}

// 光る目: 目だけが光る (ART「目だけが光る」)。MeshBasicMaterial で常に明るい。
function eyeGeometry() {
  const l = new THREE.SphereGeometry(0.3, 6, 5).toNonIndexed();
  l.translate(-0.62, 2.75, 1.75);
  const r = new THREE.SphereGeometry(0.3, 6, 5).toNonIndexed();
  r.translate(0.62, 2.75, 1.75);
  return mergeGeometries([l, r]);
}

const SPEED = 2.0;        // ゆっくり迫る (群れよりずっと遅い)
const DRAIN_FRAC = 0.12;  // 触れた時にまとめて減らす割合
const DRAIN_MIN = 6;
const COOL = 1.5;         // 接触の再減Cooldown (秒)
const DIE_DUR = 1.1;      // ゆっくり崩れる時間
const PASS_Z = 12;        // 群れを通り過ぎたら消える

export function createGiants(scene, opts = {}) {
  const bodyGeo = giantGeometry();
  const eyeGeo = eyeGeometry();

  // 体力の帯の plane (濃いふちと中身)。回 44 で一段大きく・ふちを濃くした
  const bgGeo = new THREE.PlaneGeometry(5.0, 0.9);
  const fillGeo = new THREE.PlaneGeometry(4.5, 0.5);
  const legGeo = legGeometry();
  const armGeo = armGeometry();

  const pool = [];   // mesh は使い回す (巨人は同時に数体だけ)
  const list = [];
  // 弾が当たる的の再利用配列 (毎コマの新しい物の確保を無くす・I15)
  const _targets = [];

  function makeSlot() {
    // 体・足 2 本・目は 1 つの group (動きをまとめて与える)。足だけ個別に振る
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const body = new THREE.Mesh(bodyGeo, mat);
    body.castShadow = true;
    const legMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const legL = new THREE.Mesh(legGeo, legMat);
    const legR = new THREE.Mesh(legGeo, legMat);
    legL.castShadow = true; legR.castShadow = true;
    legL.position.set(-0.95, 1.15, 0);
    legR.position.set(0.95, 1.15, 0);
    // 腕: 肩から垂れて地面に近いまで (足より長い)。足と逆位相に振る
    const armL = new THREE.Mesh(armGeo, legMat);
    const armR = new THREE.Mesh(armGeo, legMat);
    armL.castShadow = true; armR.castShadow = true;
    armL.position.set(-1.7, 2.75, 0);
    armR.position.set(1.7, 2.75, 0);
    const eyes = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: C.glow }));
    const root = new THREE.Group();
    root.add(body, legL, legR, armL, armR, eyes);
    root.visible = false;
    scene.add(root);
    const bar = new THREE.Group();
    // ふちと中身は **どちらも透明パス** にする (回 66): 中身が不透明だと
    // 不透明パスが先に描かれ、透明パスのふち (opacity 1) が上を覆って
    // 「黄の中身が見えない濃い板」になる (play.png で確認した事故)。
    // 同じパスなら renderOrder 9 → 10 の順で ふち → 中身 の描画になる。
    const bg = new THREE.Mesh(bgGeo, new THREE.MeshBasicMaterial({ color: C.barBg, transparent: true, opacity: 1, depthWrite: false }));
    const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: C.barFill, transparent: true, opacity: 1, depthWrite: false }));
    fill.position.z = 0.01;
    bg.renderOrder = 9; fill.renderOrder = 10;
    bar.add(bg, fill);
    bar.visible = false;
    scene.add(bar);
    return { root, mat, legL, legR, armL, armR, eyes, bar, fill };
  }

  function takeSlot() {
    for (const s of pool) if (!s.giant) return s;
    if (pool.length >= 6) return null;
    const s = makeSlot();
    pool.push(s);
    return s;
  }

  // soldiers: 今の人数 (体力の基準) / stage: 面の番号
  function spawn(x, z, soldiers, stage) {
    const slot = takeSlot();
    if (!slot) return null;
    slot.giant = {
      slot,
      x, z,
      soldiers,   // 弾のダメージの基準 (update で今の人数に更新する)
      // 体力の式は js/stages.js の表が唯一の源 (3 周目・回 80)。
      hpMax: giantHp(stage, soldiers),
      hp: 0,
      radius: 2.4,
      state: 'walk',   // walk | dying
      flash: 0,
      cool: 0,
      dyingT: 0,
      seed: Math.random(),
      lastStep: 0,   // 足の着地の位相 (onStep の検出用)
      still: 0,      // 踏みつけのあとその場で止まる秒 (回 44)
    };
    const g = slot.giant;
    g.hp = g.hpMax;
    // 弾が当たる的 (出現時に 1 度だけ作り、targets() で中身だけ更新して使い回す)。
    // ダメージは大ボスと同じ式 (1 + 人数/300 + 店の強さ): 回 77 まで 1 発 1
    // ダメージで、人数が多い群れは出現から接触までの ~8 秒で倒しきれず
    // 巨人が通り抜けて giantsKilled が永远に 0 だった (点検 getState で確認)。
    // bullets は 1+power を渡すので、ここで 人数/300 ぶんを足す。
    g.target = { x, z, r: g.radius, damage: (n) => damage(g, n + Math.floor(g.soldiers / 300)) };
    slot.root.visible = true;
    slot.eyes.visible = true;
    slot.bar.visible = true;
    slot.root.position.set(x, 0, z);
    slot.root.scale.setScalar(1);
    slot.root.rotation.set(0, 0, 0);
    slot.legL.rotation.x = 0;
    slot.legR.rotation.x = 0;
    slot.armL.rotation.x = 0;
    slot.armR.rotation.x = 0;
    slot.mat.emissive.setScalar(0);
    list.push(g);
    return g;
  }

  function damage(g, n) {
    if (!g || g.state !== 'walk') return false;
    g.hp = Math.max(0, g.hp - n);
    g.flash = 1;
    // 当たった光り (ART「巨人と大ボスは…当たると光り」)。倒し切りは崩れの粒が役目
    if (g.hp > 0 && opts.onHit) opts.onHit(g.x, 2.3, g.z);
    if (g.hp <= 0) {
      g.state = 'dying';
      g.dyingT = 0;
      g.slot.bar.visible = false;
      if (opts.onDeath) opts.onDeath(g.x, g.z);   // 崩れ始めに粒が散る
    }
    return true;
  }

  // ctx: { squadX, squadZ, soldiers, squadR, onDrain(n) }
  function update(dt, t, ctx) {
    for (let i = list.length - 1; i >= 0; i--) {
      const g = list[i];
      const s = g.slot;
      g.soldiers = ctx.soldiers;   // 弾のダメージの基準を今の人数に (大ボスと同じ式)

      if (g.state === 'dying') {
        // ゆっくり崩れてしずむ (ART「倒れる時はゆっくり崩れて粒が散る」)
        g.dyingT += dt;
        const k = Math.max(0, 1 - g.dyingT / DIE_DUR);
        s.root.scale.setScalar(Math.max(0.001, k));
        s.root.position.set(g.x, -(1 - k) * 1.2, g.z);
        s.root.rotation.y += dt * 1.5;
        s.eyes.visible = k > 0.4;
        if (g.dyingT >= DIE_DUR) {
          s.root.visible = false;
          s.eyes.visible = false;
          s.giant = null;
          // splice は配列を作るので swap でのどか (I15 2 周目)
          const last = list.pop();
          if (i < list.length) list[i] = last;
        }
        continue;
      }

      // ゆっくり迫る: 前へ + 群れの真ん中へゆっくり寄せる
      g.z += SPEED * dt;
      const wantX = ctx.squadX + Math.sin(t * 0.5 + g.seed * 6.28) * 1.2;
      g.x += Math.max(-0.7, Math.min(0.7, (wantX - g.x) * 0.6)) * dt;
      g.x = Math.max(-5, Math.min(5, g.x));

      // 群れを通り過ぎたら消す (倒れた数には入れない)
      if (g.z > ctx.squadZ + PASS_Z) {
        s.root.visible = false;
        s.eyes.visible = false;
        s.bar.visible = false;
        s.giant = null;
        const last = list.pop();   // splice の確保なし (I15 2 周目)
        if (i < list.length) list[i] = last;
        continue;
      }

      // 触れたら味方をまとめて減らす (まとめて 1 回・その後は少し離れてまた寄せる)
      g.cool = Math.max(0, g.cool - dt);
      const rr = g.radius + (ctx.squadR || 1) * 0.6;
      const dx = g.x - ctx.squadX, dz = g.z - ctx.squadZ;
      if (g.cool <= 0 && Math.abs(dx) < rr && Math.abs(dz) < rr) {
        const n = Math.max(DRAIN_MIN, Math.floor(ctx.soldiers * DRAIN_FRAC));
        ctx.onDrain(n);
        g.cool = COOL;
        g.flash = 1;
        g.z += 4;   // 踏みつけた後に少し離れる
        // 踏みつけの輪 (main が fx.ringBurst へ繋ぐ) + その場で身構える
        if (opts.onStomp) opts.onStomp(g.x, g.z);
        g.still = 0.9;
      }

      // 重く歩く: 足が交互に振れる + のろのろ弾む + 前後に揺れる + 前傾。被弾で光る
      g.flash = Math.max(0, g.flash - dt * 4);
      const step = t * 2.4 + g.seed * 6.28;
      let bob;
      if (g.still > 0) {
        // 踏みつけのあと 0.9 秒その場で身構える (次の迫りへのためらい)
        g.still -= dt;
        bob = 0;
        s.root.position.set(g.x, 0.04 + Math.sin(t * 11) * 0.03, g.z);
        s.root.rotation.set(0.2, Math.sin(step * 0.5) * 0.05, 0);
        s.legL.rotation.x = 0;
        s.legR.rotation.x = 0;
        // 身構え: 腕を前 (+z・群れのほう) へ挙げて踏みつけの構えにする
        s.armL.rotation.x = -0.75;
        s.armR.rotation.x = -0.75;
      } else {
        // 足の着地: 弾みの位相が π の倍数を越えた瞬間に main へ通知 (sound.js の足音)
        if (opts.onStep && Math.floor(step / Math.PI) !== Math.floor(g.lastStep / Math.PI)) {
          opts.onStep(g);
        }
        g.lastStep = step;
        bob = Math.abs(Math.sin(step)) * 0.22;
        s.root.position.set(g.x, bob, g.z);
        s.root.rotation.set(0.1, Math.sin(step * 0.5) * 0.15, Math.sin(step) * 0.06);
        // 足は hip を軸に左右逆位相 (交互に動く走り)。腕は足と逆位相
        // (右腕が左足と同じ位相) で重い歩み (4 周目・回 110)
        s.legL.rotation.x = Math.sin(step) * 0.55;
        s.legR.rotation.x = -Math.sin(step) * 0.55;
        s.armL.rotation.x = -Math.sin(step) * 0.5;
        s.armR.rotation.x = Math.sin(step) * 0.5;
      }
      s.mat.emissive.setScalar(g.flash * 0.5);

      // 体力の帯は頭の上 (群れ＝カメラのほうを向く plane)。濃いふち + 黄の中身
      const frac = g.hpMax > 0 ? g.hp / g.hpMax : 0;
      s.bar.position.set(g.x, 5.6 + bob, g.z);
      s.fill.scale.x = Math.max(0.001, frac);
      s.fill.position.x = -2.25 * (1 - frac);   // 左端を固定して減らす
    }
  }

  // 弾が当たる的 (生存中の巨人全部)。配列的も使い回す (毎コマの確保なし)
  function targets() {
    _targets.length = 0;
    for (const g of list) {
      if (g.state !== 'walk') continue;
      g.target.x = g.x;
      g.target.z = g.z;
      _targets.push(g.target);
    }
    return _targets;
  }

  // 群れより手前 (z が小さい) の巨人で一番近いもの (弾の狙い所)。確保なし
  function front(squadZ) {
    let best = null;
    for (const g of list) {
      if (g.state !== 'walk' || g.z >= squadZ) continue;
      if (!best || g.z > best.z) best = g;
    }
    return best;
  }

  function aliveCount() {
    let n = 0;
    for (const g of list) if (g.state === 'walk') n++;
    return n;
  }

  function clear() {
    for (const g of list) {
      g.slot.root.visible = false;
      g.slot.eyes.visible = false;
      g.slot.bar.visible = false;
      g.slot.giant = null;
    }
    list.length = 0;
  }

  return { spawn, damage, update, targets, front, aliveCount, clear };
}