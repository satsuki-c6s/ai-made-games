// 大ボス — 面の最後に出るとても大きな敵。5 面それぞれ別のかたち。
// 体力の帯 (HUD) と人数を減らす技は main.js / ui.js が司る。ここは動きと技。
// 5 種のかたちは js/bossshapes.js (回 87 に切り出し・600 行の決まりの内側を残す)。
import * as THREE from 'three';
import { bossHp, bossDrainRate } from './stages.js';
import { BOSS_SHAPES } from './bossshapes.js';

// 出現のかたち: 地面から のろのろ 浮き上がって現れる (回 38・I04 2 周目)。
// 高さは一番大きい 5 め (まつぼっくり・冠ごと ~4.8) を隠せる量。
const RISE_T = 0.8;   // 秒。この間は動かない・技も出さない (弾は当たる)
const RISE_H = 5.4;

export const BOSS_DEFS = [
  { name: 'くりの大王', build: BOSS_SHAPES[0], radius: 2.1, drain: 0.12, stompEvery: 4.5, spore: false },
  { name: 'かぼちゃの大王', build: BOSS_SHAPES[1], radius: 2.3, drain: 0.12, stompEvery: 4.2, spore: false },
  { name: 'かさの大王', build: BOSS_SHAPES[2], radius: 2.3, drain: 0.13, stompEvery: 4.0, spore: false },
  { name: 'どうぐりの大王', build: BOSS_SHAPES[3], radius: 2.4, drain: 0.14, stompEvery: 3.8, spore: false },
  // 5 め: 一番大きい・技 3 つ (踏みつけ・胞子の雨・根っこの突進)・
  // 体力半分以下で激しくなる (enrage)・小さないがを呼ぶ (summon・前触れ付き)・
  // 倒すと大きな見せ場 (finale) のあと勝ち。
  { name: 'まつぼっくりの大王', build: BOSS_SHAPES[4], radius: 2.9, drain: 0.15, stompEvery: 3.4, spore: true,
    enrage: true, summonEvery: 7.5, summonCount: 46, finale: true, chargeEvery: 10 },
];

export function bossName(stage) {
  const def = BOSS_DEFS[Math.max(0, Math.min(BOSS_DEFS.length - 1, stage - 1))];
  return def.name;
}

export function createBoss(scene) {
  const meshes = new Map();   // 面ごとの形は使い回す
  // 踏みつけの波紋 (1 枚使い回し)
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.15, 40),
    new THREE.MeshBasicMaterial({ color: 0xf7f4ea, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  let ringT = -1;
  // 技の前触れ (地面に示す・1 枚使い回し):
  // 踏みつけ = 赤い輪 (危険のしきい) + 中に満たされる円 (溜まりの進み)。
  // 円が輪に達した瞬間に踏みつける — 「いつ踏むか」が読める (3 周目)。
  const warn = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.05, 36),
    new THREE.MeshBasicMaterial({ color: 0xd94f4f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  warn.rotation.x = -Math.PI / 2;
  warn.visible = false;
  scene.add(warn);
  const warnFill = new THREE.Mesh(
    new THREE.CircleGeometry(1, 28),
    new THREE.MeshBasicMaterial({ color: 0xd94f4f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  warnFill.rotation.x = -Math.PI / 2;
  warnFill.visible = false;
  scene.add(warnFill);
  // 胞子の雨 = 群れの上の光る円 (落ちる 1 秒前に現れて脈打つ)。
  // 中に満たされる円が 1 秒で輪に達して降る — 踏みつけと同じ読み方 (3 周目)。
  const sporeMark = new THREE.Mesh(
    new THREE.CircleGeometry(1, 28),
    new THREE.MeshBasicMaterial({ color: 0xffe97a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  sporeMark.rotation.x = -Math.PI / 2;
  sporeMark.visible = false;
  scene.add(sporeMark);
  const sporeFill = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  sporeFill.rotation.x = -Math.PI / 2;
  sporeFill.visible = false;
  scene.add(sporeFill);
  // 根っこの突進 (5 め) = 地面の赤い通路 (溜めの 0.8 秒、横にずらせば避けられる)
  const lane = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xd94f4f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  lane.rotation.x = -Math.PI / 2;
  lane.visible = false;
  scene.add(lane);
  // 呼ぶ前触れ (5 め) = ボスのうしろの若草色の光る円 (涌ぶ位置を示す)
  const summonMark = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0x86b95c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  summonMark.rotation.x = -Math.PI / 2;
  summonMark.visible = false;
  scene.add(summonMark);
  // 突進の通路の満たされる円 (回 87): 通路をうしからうしろへ 0.8 秒で満たす。
  // 踏みつけ・胞子の雨と同じ「満たされたら発動」の読み方 (3 周目)。
  const laneFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xff9a9a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  laneFill.rotation.x = -Math.PI / 2;
  laneFill.visible = false;
  scene.add(laneFill);
  // enrage のオーラ (回 87): 体力半分以下になると足の下の濃い赤の輪が脈打つ。
  // 「動きが変わった」が HUD の帯でなくボス自体で一目で分かる (非 additive・白飛びしない量)。
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.02, 36),
    new THREE.MeshBasicMaterial({ color: 0xd94f4f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  aura.rotation.x = -Math.PI / 2;
  aura.visible = false;
  scene.add(aura);

  let mesh = null;
  let shell = null;   // 濃いふち (本体の child・回 33 の敵 shell と同じ語彙)
  const b = {
    active: false, dying: false, hp: 0, hpMax: 1,
    x: 0, z: 0, stage: 1, radius: 2,
    flash: 0, telegraph: 0, stompTimer: 0, sporeTimer: 0, drainAcc: 0, dyingT: 0,
    enraged: false, summonTimer: 0, boomT: 0,
    rising: false, riseT: 0, dustT: 0,
    chargePhase: 'none', chargeT: 0, chargeTimer: 0, chargeHit: false,
  };

  function spawn(stage, sz, squadX, soldiers) {
    b.stage = stage;
    const def = BOSS_DEFS[stage - 1];
    if (!meshes.has(stage)) {
      const geo = def.build();
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
      );
      m.castShadow = true;
      m.visible = false;
      scene.add(m);
      // 濃いふち: 同じ形を slightly 大きくして BackSide で描く。本体の silhouette
      // の外側にだけ濃いリングが見え、空でも野でもボスが浮く (child なので
      // 本体の弾み・つぶれ・崩れの scale に自動で付く)。影は落とさない。
      const sh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0x241019, side: THREE.BackSide })
      );
      sh.scale.setScalar(1.06);
      m.add(sh);
      shell = sh;
      meshes.set(stage, m);
    }
    mesh = meshes.get(stage);
    shell = mesh.children[0];
    shell.material.color.setHex(0x241019);   // enrage の赤を面またぎにもたせない
    mesh.visible = true;
    mesh.scale.setScalar(1);
    b.radius = def.radius;
    // 体力は js/stages.js の表の bossHp (人数と面の表から計算・回 47)
    b.hpMax = bossHp(stage, soldiers);
    b.hp = b.hpMax;
    b.x = Math.max(-4, Math.min(4, squadX));
    // 回 136: 出現距離と寄りの速さは触らない。-26 や 3.0/4.4 を試したが
    // ボス戦が短くなり balance の「残り人数の割合は単調減」に外れた
    // (seed 4 面3 8.67 → 9.03・probe-bosstime / balance.test で確認)。
    // 「隠れて見える」の直しは数字の sprite と視線 (ui.js / main.js) で足りた。
    b.z = sz - 30;
    b.active = true; b.dying = false; b.dyingT = 0;
    b.downNotified = false;   // 崩れ始めの onDown は 1 回だけ (回 117)
    b.flash = 0; b.telegraph = 0; b.drainAcc = 0;
    b.stompTimer = 2.5; b.sporeTimer = 4.0;
    b.enraged = false; b.boomT = 0;
    b.summonTimer = def.summonEvery || 0;
    b.chargePhase = 'none'; b.chargeT = 0; b.chargeHit = false;
    b.chargeTimer = def.chargeEvery || 0;
    // 出現: 地面の下から浮き上がって现れる (土埃は update の ctx.onDust)
    b.rising = true; b.riseT = 0; b.dustT = 0;
    mesh.position.set(b.x, -RISE_H, b.z);
    ring.visible = false; ringT = -1;
    warn.visible = false; warnFill.visible = false;
    sporeMark.visible = false; sporeFill.visible = false;
    lane.visible = false; laneFill.visible = false; summonMark.visible = false;
    aura.visible = false;
  }

  function damage(n) {
    if (!b.active || b.dying) return false;
    b.hp = Math.max(0, b.hp - n);
    b.flash = 1;
    if (b.hp <= 0) {
      b.dying = true; b.dyingT = 0;
      b.rising = false;   // 上昇の途中でも崩れに切り替える
      warn.visible = false; warnFill.visible = false;   // 崩れる途中で前触れを残さない
      sporeMark.visible = false; sporeFill.visible = false;
      lane.visible = false; laneFill.visible = false; summonMark.visible = false;
      aura.visible = false;
    }
    return true;
  }

  function hitTest(x, z) {
    if (!b.active || b.dying) return false;
    const dx = x - b.x, dz = z - b.z;
    const r = b.radius + 0.5;
    return dx * dx + dz * dz < r * r;
  }

  // ctx: { squadX, squadZ, soldiers, onDrain(n), onDead(), onStomp(x,z), onDown(x,z) }
  function update(dt, t, ctx) {
    if (!b.active || !mesh) return;
    const def = BOSS_DEFS[b.stage - 1];

    if (b.dying) {
      // 崩れ始めに 1 回 (回 117): 低い rumble が崩れを支える (main.js が音に繋ぐ)
      if (!b.downNotified) {
        b.downNotified = true;
        if (ctx.onDown) ctx.onDown(b.x, b.z);
      }
      // ゆっくり崩れてしずんで小さくなる。5 めは「大きな見せ場」:
      // 3 秒かけて粒が次々散り (onBoom) + 光る輪が何度も広がる (finale)。
      const dieLen = def.finale ? 3.0 : 1.4;
      aura.visible = false;   // 見せ場は輪と粒が司る (オーラは混ざらない)
      b.dyingT += dt;
      const k = Math.max(0, 1 - b.dyingT / dieLen);
      mesh.scale.setScalar(Math.max(0.001, k));
      mesh.position.set(b.x, -(1 - k) * 1.5, b.z);
      mesh.rotation.y += dt * (def.finale ? 4 : 2);
      if (def.finale) {
        b.boomT -= dt;
        if (b.boomT <= 0 && ctx.onBoom) {
          b.boomT = 0.3;
          ctx.onBoom(b.x + (Math.random() * 2 - 1) * 2.6, b.z + (Math.random() * 2 - 1) * 2.0);
        }
        const rp = (b.dyingT % 0.75) / 0.75;
        ring.visible = true;
        ring.material.color.setHex(0xffe97a);
        ring.position.set(b.x, 0.15, b.z);
        ring.scale.setScalar(1 + rp * 18);
        ring.material.opacity = 0.7 * (1 - rp);
        // 崩れの最後にいちばん大きい光の輪 (見せ場の締め)
        if (b.dyingT > dieLen - 0.6) {
          const fp = (b.dyingT - (dieLen - 0.6)) / 0.6;
          ring.material.color.setHex(0xfff3b0);
          ring.scale.setScalar(6 + fp * 22);
          ring.material.opacity = 0.85 * (1 - fp * 0.35);
        }
      }
      if (b.dyingT >= dieLen) {
        b.active = false;
        mesh.visible = false;
        ring.visible = false; ringT = -1;
        ring.material.color.setHex(0xf7f4ea);   // 波紋の白い元に戻す
        ctx.onDead();
      }
      return;
    }

    b.flash = Math.max(0, b.flash - dt * 4);

    // 出現中: 地面から浮き上がる (smoothstep)。動かない・技も出さない・
    // 土埃が舞い (ctx.onDust)、上がったら重い着地音 (ctx.onRise)。
    if (b.rising) {
      b.riseT += dt;
      const p = Math.min(1, b.riseT / RISE_T);
      const k = p * p * (3 - 2 * p);
      mesh.position.set(b.x, -(1 - k) * RISE_H, b.z);
      mesh.material.emissive.setScalar(b.flash * 0.55);
      b.dustT -= dt;
      if (b.dustT <= 0) {
        b.dustT = 0.26;
        if (ctx.onDust) ctx.onDust(b.x + (Math.random() * 2 - 1) * 2.4, b.z + (Math.random() * 2 - 1) * 1.8);
      }
      if (p >= 1) {
        b.rising = false;
        if (ctx.onRise) ctx.onRise();
      }
      return;
    }

    // 5 め: 体力が半分を切ると動きが変わる (激しくなる) — 一度だけ、うなりで告げる
    if (def.enrage && !b.enraged && b.hp <= b.hpMax * 0.5) {
      b.enraged = true;
      b.flash = 1;
      if (shell) shell.material.color.setHex(0x571226);   // 濃いふちが濃い赤に (回 87)
      if (ctx.onRoar) ctx.onRoar();
      if (ctx.onEnrage) ctx.onEnrage();   // 衝撃の輪と粒 (main が fx に繋ぐ)
    }

    // 技 3 (5 めだけ): 根っこの突進 — 溜めてから群れへ突っ込み、もどる。
    // 溜めの 0.8 秒は地面に赤い通路 (横にずらせば避けられる)。激しくなると速い。
    if (def.chargeEvery) b.chargeTimer -= dt;
    if (def.chargeEvery && b.chargePhase === 'none' && b.chargeTimer <= 0) {
      b.chargePhase = 'wind'; b.chargeT = 0.8; b.chargeHit = false;
    }
    if (b.chargePhase === 'wind') {
      b.chargeT -= dt;
      const p = 1 - b.chargeT / 0.8;
      const len = Math.max(2, ctx.squadZ + 3 - b.z);
      lane.visible = true;
      lane.position.set(b.x, 0.09, (b.z + ctx.squadZ + 3) / 2);
      lane.scale.set(b.radius * 1.5, len, 1);
      lane.material.opacity = 0.22 + 0.3 * Math.abs(Math.sin(t * 18)) * (0.6 + p * 0.4);
      // 中の円がうしからうしろへ 0.8 秒で満たれる → 達した瞬間に突進 (回 87)
      laneFill.visible = true;
      laneFill.position.set(b.x, 0.1, b.z + (len * p) / 2);
      laneFill.scale.set(b.radius * 1.2, Math.max(0.01, len * p), 1);
      laneFill.material.opacity = 0.28 + 0.16 * p;
      if (b.chargeT <= 0) b.chargePhase = 'dash';
    } else if (b.chargePhase === 'dash') {
      laneFill.visible = false;
      b.z += (b.enraged ? 26 : 20) * dt;
      if (!b.chargeHit && b.z >= ctx.squadZ - b.radius * 0.5) {
        b.chargeHit = true;
        ctx.onDrain(Math.max(3, Math.floor(ctx.soldiers * (b.enraged ? 0.12 : 0.08))));
      }
      if (b.z >= ctx.squadZ + 3) b.chargePhase = 'back';
    } else if (b.chargePhase === 'back') {
      lane.visible = false;
      b.z -= 5 * dt;
      if (b.z <= ctx.squadZ - 9) {
        b.chargePhase = 'none';
        b.chargeTimer = b.enraged ? def.chargeEvery * 0.6 : def.chargeEvery;
      }
    }

    // 重い歩き: 群れのまえ 9 まで寄ってから、左右にゆっくり寄せる。
    // 激しくなると速く・激しく寄せる (技の間隔も短くなる)。
    // 突進の途中 (wind/dash/back) は通常の高動きを止める (通路から外れない)
    const targetZ = ctx.squadZ - 9;
    if (b.chargePhase === 'none') {
      if (b.z < targetZ) b.z = Math.min(targetZ, b.z + (b.enraged ? 3.2 : 2.0) * dt);
      const wantX = ctx.squadX + Math.sin(t * (b.enraged ? 1.1 : 0.6)) * (b.enraged ? 2.4 : 1.6);
      const chase = b.enraged ? 2.0 : 1.2;
      b.x += Math.max(-chase, Math.min(chase, (wantX - b.x) * 0.8)) * dt;
      b.x = Math.max(-5, Math.min(5, b.x));
    }

    // 技 1: 踏みつけ — ためてから床を打ち、波紋で味方を減らす。
    // ためている 0.9 秒は地面に赤い輪を出す (大きさと脈動で「すぐ踏む」を伝える)
    if (b.telegraph > 0) {
      b.telegraph -= dt;
      if (b.telegraph <= 0) {
        warn.visible = false; warnFill.visible = false;
        ringT = 0;
        ring.visible = true;
        ring.position.set(b.x, 0.15, b.z);
        ctx.onDrain(Math.max(2, Math.floor(ctx.soldiers * def.drain)));
        if (ctx.onStomp) ctx.onStomp(b.x, b.z);   // 重い着地の音 (回 117・main.js が繋ぐ)
        b.stompTimer = b.enraged ? def.stompEvery * 0.6 : def.stompEvery;
      } else {
        // 輪は危険のしきい (大きさは溜めの間変わらない)。
        // 中の円が 0.9 秒で輪まで満たれる → 達した瞬間に踏みつけ。
        const p = 1 - b.telegraph / 0.9;
        warn.visible = true;
        warn.position.set(b.x, 0.12, b.z);
        warn.scale.setScalar(b.radius * 2.4);
        warn.material.opacity = 0.35 + 0.3 * Math.abs(Math.sin(t * 16));
        warnFill.visible = true;
        warnFill.position.set(b.x, 0.11, b.z);
        warnFill.scale.setScalar(Math.max(0.01, b.radius * 2.4 * p));
        warnFill.material.opacity = 0.26 + 0.16 * p;
      }
    } else {
      b.stompTimer -= dt;
      // 突進の溜め・突進・もどりの間は踏みつけを溜めない (前触れが混ざらない)
      if (b.stompTimer <= 0 && b.chargePhase === 'none') b.telegraph = 0.9;
    }

    // 技 2 (5 面だけ): 胞子の雨 — 落ちる 1 秒前に群れの上が光って示す
    if (def.spore) {
      b.sporeTimer -= dt;
      if (b.sporeTimer <= 0) {
        b.sporeTimer = b.enraged ? 3.8 : 6.0;
        sporeMark.visible = false; sporeFill.visible = false;
        b.flash = 1;
        ctx.onDrain(Math.max(1, Math.floor(ctx.soldiers * 0.06)));
      } else if (b.sporeTimer <= 1.0) {
        // 中の円が 1 秒で輪まで満たれる → 達した瞬間に降る
        const p = 1 - b.sporeTimer;
        sporeMark.visible = true;
        sporeMark.position.set(ctx.squadX, 0.1, ctx.squadZ);
        sporeMark.scale.setScalar(3.2 + Math.sin(t * 14) * 0.5);
        sporeMark.material.opacity = 0.22 + 0.2 * Math.abs(Math.sin(t * 14));
        sporeFill.visible = true;
        sporeFill.position.set(ctx.squadX, 0.11, ctx.squadZ);
        sporeFill.scale.setScalar(Math.max(0.01, 3.2 * p));
        sporeFill.material.opacity = 0.24 + 0.2 * p;
      }
    }

    // 小さないがを呼ぶ (5 め): 0.8 秒前にうしろの位置が若草色に光って示す。
    // 涌ぶ位置 (x, z) はここで決めて渡す (前触れと同じ所から涌ぶ)
    if (def.summonEvery) {
      b.summonTimer -= dt;
      if (b.summonTimer > 0 && b.summonTimer <= 0.8) {
        summonMark.visible = true;
        summonMark.position.set(b.x, 0.08, b.z - 12);
        summonMark.scale.setScalar(3.4 + Math.sin(t * 12) * 0.4);
        summonMark.material.opacity = 0.2 + 0.18 * Math.abs(Math.sin(t * 12));
      }
      if (b.summonTimer <= 0) {
        b.summonTimer = b.enraged ? def.summonEvery * 0.55 : def.summonEvery;
        summonMark.visible = false;
        if (ctx.onSummon) ctx.onSummon(def.summonCount, b.x + Math.random() * 6 - 3, b.z - 8 - Math.random() * 8);
      }
    }

    // 触れたらじわじわ減る (速さは js/stages.js の表の bossDrainRate・4 周目・回 113)
    if (Math.abs(b.z - ctx.squadZ) < b.radius + 2.5 && Math.abs(b.x - ctx.squadX) < b.radius + 2) {
      b.drainAcc += bossDrainRate(b.stage) * dt;
      while (b.drainAcc >= 1) { b.drainAcc -= 1; ctx.onDrain(1); }
    }

    // enrage のオーラ: 足の下の濃い赤の輪が脈打つ (半分以下の間だけ見える)
    if (b.enraged) {
      aura.visible = true;
      aura.position.set(b.x, 0.07, b.z);
      aura.scale.setScalar(b.radius * (2.2 + 0.3 * Math.abs(Math.sin(t * 7))));
      aura.material.opacity = 0.3 + 0.16 * Math.abs(Math.sin(t * 7));
    } else aura.visible = false;

    // 重く上下に弾む。ためthen がつぶれて、被弾で光る。
    // 激しくなると弾みが速く、体から光が脈打つ (半分以下だと一目で分かる)
    const squash = b.chargePhase === 'wind' ? 0.72 : (b.telegraph > 0 ? 0.82 : 1);
    const bob = Math.abs(Math.sin(t * (b.enraged ? 3.0 : 2.1))) * (b.enraged ? 0.42 : 0.3);
    mesh.position.set(b.x, bob, b.z);
    mesh.scale.set(1 + (1 - squash) * 0.4, squash, 1 + (1 - squash) * 0.4);
    mesh.rotation.y = Math.sin(t * 0.8) * 0.25;
    mesh.material.emissive.setScalar(
      b.flash * 0.55 + (b.enraged ? 0.10 + 0.06 * Math.abs(Math.sin(t * 9)) : 0)
    );

    // 波紋が広がる
    if (ringT >= 0) {
      ringT += dt;
      const k = ringT / 0.7;
      if (k >= 1) { ring.visible = false; ringT = -1; }
      else {
        ring.scale.setScalar(1 + k * 16);
        ring.material.opacity = 0.8 * (1 - k);
      }
    }
  }

  function clear() {
    b.active = false; b.dying = false; b.rising = false;
    if (mesh) mesh.visible = false;
    ring.visible = false; ringT = -1;
    warn.visible = false; warnFill.visible = false;
    sporeMark.visible = false; sporeFill.visible = false;
    lane.visible = false; laneFill.visible = false; summonMark.visible = false;
    aura.visible = false;
    b.chargePhase = 'none';
  }

  return {
    spawn, damage, hitTest, update, clear,
    get hp() { return b.hp; },
    get hpMax() { return b.hpMax; },
    get active() { return b.active; },
    get dying() { return b.dying; },
    get x() { return b.x; },
    get z() { return b.z; },
    get radius() { return b.radius; },
    // 技の前触れ (テストと点検用): 踏みつけの溜め / 胞子の雨の表示
    get telegraph() { return b.telegraph; },
    get sporeWarn() { return sporeMark.visible; },
    get warnFillVisible() { return warnFill.visible; },
    get sporeFillVisible() { return sporeFill.visible; },
    get shell() { return shell; },
    get summonWarn() { return summonMark.visible; },
    get chargeWarn() { return lane.visible; },
    get laneFillVisible() { return laneFill.visible; },
    get auraVisible() { return aura.visible; },
    get chargePhase() { return b.chargePhase; },
    get dyingT() { return b.dyingT; },
    get enraged() { return b.enraged; },
    get rising() { return b.rising; },
  };
}