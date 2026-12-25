// 敵 4 種: 霧くらげ / 錆びた浮標の砲台 / 影ウミツバメ / 渦殻
// 大きな敵: 大霧貝 (ボス・回 14)
// 回 22: 敵の弾の読みやすさ — 種ごとに弾の形と色をそろえ (fx.js の EnemyBullets)、
// くらげ・砲台・鳥・渦殻のすべてに撃つ前触れを付けた (大霧貝は teleA/teleB/teleC が既にある)。
// 回 32 (I30): 難しさの調整 — 初めての人が 2〜3 回で 4 波を越えられるように。
//   くらげ: 吐く間隔を少し空け (3.0〜4.4 → 3.6〜5.2 秒)、吐く距離 16 → 13、弾の速さ 6.5 → 6.0。
//   砲台: 体力 5 → 4、輪の弾 10 → 8 発、間隔 2.8 → 3.3 秒、弾の速さ 6.5 → 6.0。
//   鳥: 撃つ距離 11 → 9、羽鉄砲の速さ 13 → 10.5 (舟の最高速 9.5 より少し速いくらいに)。
//   渦殻: 体力 4 → 3、突進 17 → 14 (前触れ 0.7 秒と合わせて避けやすく)、扇の速さ 9 → 8。
//   大霧貝 (4 波目のボス・tier 1): 体力 46 → 30。千年貝 (tier 3) は 8 波目以降なので据え置き。
// 回 24: 敵 4 種の作り込み —
//   くらげ: 有機的な鐘 (頂点変位: 平顶・縁の広がり・ひだ縁・肋骨)・うねる触手 7 本 + 口腕 2 本・
//     発光点・噴射の動き (収縮→前進・弛緩→漂流)・死に時は縮んで崩れ core がはじけて消える。
//   砲台: 転台の首輪 (くぼみ付き・銃身とともに回る)・珊瑚色の浮標リング・なめらかな旋回・
//     撃つ反動・死に時は灯がまたたいて消え砲身が垂れて傾きながら沈む。
//   鳥: 先細りに後方へ掃けた翼・分かれた尾・非対称の羽ばたき (下ろしが速い)・拍ごとの傾き・
//     群れでは行ごとに位相をずらして波が走る (main.js の spawnFlock)・死に時は翼をたたんで
//     転がって落ち、水着水で飛沫が立つ。
//   渦殻: 平面の螺巻きの殻 (アルキメデスの螺旋 + 上の尖り)・渦の弧 3 本 (対の輪 + 斜めの弧)・
//     突進では向きへ傾き水飛沫を上げる・寄る時にゆるく曲がる・死に時は渦が飲み込まれ傾きながら沈む。
// update(dt, t, playerPos, ctx) の ctx = { eb: 敵弾プール, sfx: 音, particles: 粒, spawnSmallJelly(x,z) }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS, rustTexture, rustBumpTexture, shellTexture, shellBumpTexture, clamTexture, clamBumpTexture, coralTexture, coralBumpTexture } from './palette.js';

// --- 回 23: 同じ形の敵は geometry を共有する (GPU メモリ削減・見た目は変わらない) ---
// くらげ・砲台・鳥・渦殻は毎回 geometry を作っていたのを、モジュールで 1 度だけ作って共有する。
// 互いに動かない同じ材質のメッシュは 1 つに合併する (draw call と影を落とす物を減らす)。
const jellyGeos = (() => {
  // 鐘 (回 24): 頂点変位で有機的な鐘の形に — 平顶・縁が外へ広がる・ひだ縁 (8 ripple)・
  // ゆるい肋骨 (6 本)。大霧貝の殻 (回 15) とは違う式で「くらげ」の形にする。
  const dome = new THREE.SphereGeometry(1.05, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  {
    const pos = dome.attributes.position;
    const v = new THREE.Vector3();
    const thetaLen = Math.PI * 0.62;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const az = Math.atan2(v.x, v.z);
      const f = Math.acos(THREE.MathUtils.clamp(v.y / 1.05, -1, 1)) / thetaLen; // 0 頂 → 1 縁
      const flare = 1 + 0.20 * Math.pow(f, 3);                    // 縁が外へ広がる
      const frill = 1 + 0.07 * Math.cos(8 * az) * Math.pow(f, 4); // ひだ縁
      const rib = 1 + 0.03 * Math.cos(6 * az) * f * (1 - f);      // ゆるい肋骨
      const k = flare * frill * rib;
      pos.setXYZ(i, v.x * k, v.y * (1 - 0.14 * f * f), v.z * k);
    }
    dome.computeVertexNormals();
  }
  // 触手 (回 24): うねる細触手 7 本 + 中央の太い口腕 2 本 → 1 メッシュに合併。
  //   各触手は 6 節の円柱の連鎖 (節ごとに横のずれが深さとともに増える S 字)。
  const tentGeos = [];
  const tentacle = (ang, len, r0, r1, wave, seed) => {
    const segs = 6;
    const h = len / segs;
    for (let s = 0; s < segs; s++) {
      const f0 = s / segs, f1 = (s + 1) / segs;
      const g = new THREE.CylinderGeometry(r0 + (r1 - r0) * f0, r0 + (r1 - r0) * f1, h, 5);
      const xo = Math.sin(f0 * 3.6 + seed) * wave * f0;
      const zo = Math.cos(f0 * 2.8 + seed * 1.7) * wave * 0.6 * f0;
      g.translate(xo, -(s + 0.5) * h, zo);
      // 連鎖全体を根 (原点) のまわりに傾けて縁の位置へ (節の継ぎ目がずれない)
      g.rotateZ(Math.cos(ang) * 0.22);
      g.rotateX(-Math.sin(ang) * 0.22);
      g.translate(Math.cos(ang) * 0.58, 0.72, Math.sin(ang) * 0.58);
      tentGeos.push(g);
    }
  };
  for (let i = 0; i < 7; i++) {
    tentacle((i / 7) * Math.PI * 2, 1.55, 0.045, 0.012, 0.2, i * 1.3);
  }
  tentacle(0.6, 0.95, 0.09, 0.03, 0.12, 2.1);          // 口腕 2 本 (太く短く)
  tentacle(0.6 + Math.PI, 0.95, 0.09, 0.03, 0.12, 4.7);
  // 鐘の発光点 (回 24): 小さな球 8 個 → 1 メッシュ (加算・鐘の子なので鐘とともに脈う)
  const spotGeos = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const th = (0.35 + (i % 4) * 0.13) * Math.PI * 0.62;
    const R = 1.14;   // 鐘の変位済み面よりわずかに外 (浮いて見える)
    const g = new THREE.SphereGeometry(0.05 + (i % 3) * 0.012, 5, 4);
    g.translate(Math.sin(th) * Math.cos(a) * R, Math.cos(th) * R, Math.sin(th) * Math.sin(a) * R);
    spotGeos.push(g);
  }
  return {
    dome,
    core: new THREE.SphereGeometry(0.32, 12, 10),
    tentacles: mergeGeometries(tentGeos),
    spots: mergeGeometries(spotGeos),
  };
})();

const turretGeos = (() => {
  const band = (y) => {
    const g = new THREE.TorusGeometry(1.04, 0.07, 6, 16);
    g.rotateX(Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  // 転台の首輪 (回 24): 輪 + くぼみ 8 個 → 1 メッシュ。銃身とともに回って「回る砲台」の仕組みを見せる
  const collarParts = [];
  const collarRing = new THREE.TorusGeometry(0.82, 0.09, 6, 18);
  collarRing.rotateX(Math.PI / 2);
  collarParts.push(collarRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.14, 0.16, 0.2);
    g.translate(Math.cos(a) * 0.86, 0, Math.sin(a) * 0.86);
    collarParts.push(g);
  }
  return {
    barrel: new THREE.CylinderGeometry(0.95, 1.15, 1.5, 12),
    bands: mergeGeometries([band(0.45), band(1.1)]),   // 鉄の輪っか 2 本 → 1 メッシュ (回 23)
    collar: mergeGeometries(collarParts),
    buoyRing: (() => {                                  // 水線まわりの珊瑚色の浮標リング (回 24)
      const g = new THREE.TorusGeometry(1.32, 0.16, 8, 20);
      g.rotateX(Math.PI / 2);
      return g;
    })(),
    tube: new THREE.CylinderGeometry(0.16, 0.22, 1.1, 8),
    mouth: new THREE.TorusGeometry(0.2, 0.06, 6, 12),
    glow: new THREE.SphereGeometry(0.12, 8, 6),
  };
})();

const birdGeos = (() => {
  // 体 (回 24): 錐 + 分かれた尾 (細錐 2 本・後方 -z へ外側へ開く) → 1 メッシュ
  const bodyParts = [];
  const body = new THREE.ConeGeometry(0.22, 1.0, 6);
  body.rotateX(Math.PI / 2);   // 鼻先を +z (進む向き) へ (回は geometry へ焼き込む)
  bodyParts.push(body);
  for (const side of [-1, 1]) {
    const t = new THREE.ConeGeometry(0.07, 0.5, 4);
    t.rotateX(-Math.PI / 2);   // 後方 (-z) へ
    t.rotateY(side * 0.3);     // 外側へ開く (尾が二股になる)
    t.translate(0, 0.02, -0.62);
    bodyParts.push(t);
  }
  // 翼 (回 24): 先細り + 後方へ掃けた翼。付け根で幅広く-tip で細く、tip は後ろ (-z) へ
  // 掃けて上へカール (羽根の読み)。節を切って変位させるので PlaneGeometry の分割を上げる。
  const wing = new THREE.PlaneGeometry(1.1, 0.42, 6, 2);
  {
    const wp = wing.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < wp.count; i++) {
      v.fromBufferAttribute(wp, i);
      const u = (v.x + 0.55) / 1.1;          // 0 付け根 → 1 tip
      const chord = 1 - 0.55 * Math.pow(u, 1.3);   // 先細り
      wp.setXYZ(i,
        v.x,
        v.y * chord + 0.12 * u * u,          // tip が上へカール
        -0.30 * u * u);                      // 後方へ掃ける
    }
    wing.computeVertexNormals();
  }
  wing.translate(0.55, 0, 0);   // 付け根を原点に (左右は mesh の scale.x で)
  return { body: mergeGeometries(bodyParts), wing, eye: new THREE.SphereGeometry(0.07, 6, 5) };
})();

const shellGeos = (() => {
  // 巻いた貝殻 (回 24): アルキメデスの螺旋の上を去る球 8 個 (半径も去る) + 中央の上の尖り
  //   → 1 メッシュに合併 (回 23 のまま draw call と影の caster は 1)。上から見て「巻いた殻」が読める。
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const a = i * 0.92;
    const R = 0.60 * (1 - i * 0.085);
    const r = 0.30 * (1 - i * 0.088);
    const g = new THREE.SphereGeometry(r, 10, 8);
    g.translate(Math.cos(a) * R, 0.24 + i * 0.05, Math.sin(a) * R);
    parts.push(g);
  }
  const tip = new THREE.ConeGeometry(0.17, 0.95, 8);
  tip.translate(0.02, 1.08, 0.02);
  parts.push(tip);
  // 渦の輪 (回 24): 反対側の弧 2 本 (半径・高さを変えて) → 1 メッシュ。一緒に回るので
  //   前は別 mesh 2 本だったのを合併 (draw call は同じ) で、代わりに斜めの弧を 1 本足す。
  const arcA = new THREE.TorusGeometry(1.5, 0.09, 6, 20, Math.PI * 1.2);
  arcA.rotateX(Math.PI / 2);
  const arcB = new THREE.TorusGeometry(1.24, 0.07, 6, 18, Math.PI * 1.1);
  arcB.rotateX(Math.PI / 2);
  arcB.rotateY(Math.PI);
  arcB.translate(0, 0.18, 0);
  // 斜めの弧: 傾いた面の第三の渦弧 (歳差で回す)
  const tiltArc = new THREE.TorusGeometry(1.36, 0.06, 6, 20, Math.PI * 1.15);
  tiltArc.rotateX(Math.PI / 2 - 0.5);
  return { body: mergeGeometries(parts), ring: mergeGeometries([arcA, arcB]), tiltArc };
})();

const domeMatBase = {
  color: COLORS.kiri,
  emissive: 0x7a4fc0,
  emissiveIntensity: 0.9,
  transparent: true,
  opacity: 0.62,
  roughness: 0.35,
  side: THREE.DoubleSide,
  depthWrite: false,
};

// 押し返し (灯りの輪) の余韻を共有する動き
function applyKnock(e, p, dt) {
  if (e.knockX !== 0 || e.knockZ !== 0) {
    p.x += e.knockX * dt;
    p.z += e.knockZ * dt;
    const kd = Math.exp(-4.5 * dt);
    e.knockX *= kd;
    e.knockZ *= kd;
    if (Math.abs(e.knockX) + Math.abs(e.knockZ) < 0.05) {
      e.knockX = 0; e.knockZ = 0;
    }
  }
}

// --- 霧くらげ: ゆっくり漂い寄ってくる・近づくと霧の玉を吐く・倒すと小さく分かれる ---
export class Jelly {
  constructor(scene, x, z, speed, small = false) {
    this.scene = scene;
    this.kind = 'jelly';
    this.small = small;
    this.hp = small ? 1 : 2;
    this.score = small ? 50 : 100;
    this.state = 'alive';       // alive | dying
    this.dieT = 0;
    this.flash = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.speed = speed;
    this.radius = small ? 0.75 : 1.25;
    this.baseScale = small ? 0.55 : 1;
    this.fireT = 1.5 + Math.random() * 2;
    this.teleT = 0;    // 吐く前触れの残り時間 (回 22)
    this.knockX = 0;   // 灯りの輪で押し返される速度
    this.knockZ = 0;
    this.pulsePh = this.phase;   // 噴射の脈動の位相 (回 24: 動きと鐘の脈動を同期)

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);
    this.group.scale.setScalar(this.baseScale);

    // 鐘 (回 23: geometry は共有 jellyGeos。半透明で多いので影は落とさない —
    // 影を落とす物は舟・ボス・島・砲身・渦殻の殻しかに絞った)
    this.domeMat = new THREE.MeshStandardMaterial(domeMatBase);
    this.dome = new THREE.Mesh(jellyGeos.dome, this.domeMat);
    this.dome.position.y = 1.15;
    this.group.add(this.dome);

    // 核
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xd8b8ff, emissive: 0xc9a2ff, emissiveIntensity: 3.2, roughness: 0.3,
    });
    this.core = new THREE.Mesh(jellyGeos.core, this.coreMat);
    this.core.position.y = 0.95;
    this.group.add(this.core);

    // 触手 (7 本は jellyGeos.tentacles で 1 つにまとめてある。揺れは mesh ごと)
    this.tentMat = new THREE.MeshStandardMaterial({
      color: 0x9a76d8, emissive: 0x6a48b0, emissiveIntensity: 0.7,
      transparent: true, opacity: 0.75,
    });
    this.tentacles = new THREE.Mesh(jellyGeos.tentacles, this.tentMat);
    this.group.add(this.tentacles);

    // 鐘の発光点 (回 24): 鐘の子なので鐘とともに脈う (加算の点だけ・draw call +1)
    this.spotMat = new THREE.MeshBasicMaterial({
      color: 0xd8b8ff, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.spots = new THREE.Mesh(jellyGeos.spots, this.spotMat);
    this.dome.add(this.spots);

    scene.add(this.group);
  }

  hit() {
    this.hp--;
    this.flash = 0.18;
    return this.hp <= 0;
  }

  kill() {
    this.state = 'dying';
    this.dieT = 0;
  }

  // 灯りの輪: 外へ押し返される (減衰しながら流れる)
  push(dirX, dirZ, power) {
    this.knockX = dirX * power;
    this.knockZ = dirZ * power;
  }

  update(dt, t, playerPos, ctx) {
    const p = this.group.position;
    if (this.state === 'alive') {
      // ふわふわ (回 24): 噴射の動き — 鐘を収縮させて前进 (thrust)、弛緩して漂流する。
      // 脈動の位相を鐘の脈動と共有するので「収縮→前进」が読める。
      const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      this.pulsePh += dt * 2.6;
      const ps = Math.sin(this.pulsePh);
      const pulse = 1 + 0.11 * ps;
      const thrust = 0.55 + 0.95 * Math.pow(Math.max(0, ps), 1.6);
      const sway = Math.sin(t * 0.8 + this.phase) * 0.35;
      p.x += (dx / d * this.speed * thrust + (-dz / d) * sway) * dt;
      p.z += (dz / d * this.speed * thrust + (dx / d) * sway) * dt;
      // 脈動より少し遅れて上下に揺れる (触手との位相差)
      p.y = 0.1 + 0.24 * Math.sin(this.pulsePh - 0.9);

      applyKnock(this, p, dt);

      // 鐘の脈動と触手の揺れ (触手は鐘より少し遅れて揺れる・収縮すると伸びる)
      this.dome.scale.set(pulse, 1 / pulse, pulse);
      this.tentacles.rotation.y = Math.sin(this.pulsePh * 0.5 - 0.8 + this.phase) * 0.4;
      this.tentacles.rotation.x = Math.sin(this.pulsePh * 0.65 - 1.1 + this.phase) * 0.15;
      this.tentacles.scale.y = 1 + (pulse - 1) * 0.9;
      // ゆるい首の振れ (漂っている向きがゆっくり振れる)
      this.group.rotation.y = Math.sin(t * 0.6 + this.phase) * 0.25;

      // 近づいたら霧の玉を吐く (小さいものは吐かない)。回 22: 吐く 0.55 秒前に
      // 前触れ — 核が明るく脈ち、鐘が縮んで触手が収まる (撃つ前が見える)。
      if (!this.small && ctx && ctx.eb) {
        if (this.teleT > 0) {
          this.teleT -= dt;
          const k = Math.min(1, Math.max(0, 1 - this.teleT / 0.55));
          this.dome.scale.set(pulse * (1 - 0.14 * k), (1 / pulse) * (1 + 0.10 * k), pulse * (1 - 0.14 * k));
          this.tentacles.scale.setScalar(1 - 0.18 * k);
          if (this.teleT <= 0) {
            ctx.eb.fire(p.x, p.z, dx / d, dz / d, 6.0, 'kiri', 0.8);
            if (ctx.sfx) ctx.sfx.efire();
            this.dome.scale.set(pulse, 1 / pulse, pulse);
            this.tentacles.scale.setScalar(1);
          }
        } else {
          this.fireT -= dt;
          if (this.fireT <= 0) {
            this.fireT = 3.6 + Math.random() * 1.6;   // 回 32: 少し間を空ける
            if (d < 13) this.teleT = 0.55;            // 回 32: 吐く距離を少し近づける
          }
        }
      }

      if (this.flash > 0) {
        this.flash -= dt;
        this.domeMat.emissiveIntensity = 3.5;
        this.coreMat.emissiveIntensity = 7;
      } else {
        this.domeMat.emissiveIntensity = 0.9;
        let ce = 3.2;
        if (this.teleT > 0) {
          // 前触れ: 核が明るく脈って「吐きそう」が見える (回 22)
          const k = Math.min(1, Math.max(0, 1 - this.teleT / 0.55));
          ce += k * 4.5 + Math.sin(t * 26) * 1.6 * k;
        }
        this.coreMat.emissiveIntensity = ce;
      }
    } else {
      // 死に方 (回 24): 縮んで崩れる — 鐘は内側へ潰れて平たくなり、触手は垂れて伸び、
      // 核は brightly はじけてから消える。全体は慢慢と回って上へ升り、霧になってほどける。
      this.dieT += dt;
      const k = Math.min(this.dieT / 0.5, 1);
      const s = this.baseScale * (1 + k * 1.1);
      this.group.scale.setScalar(s);
      this.dome.scale.set(1 + 0.4 * k, Math.max(0.12, 1 - 0.9 * k * k), 1 + 0.4 * k);
      this.tentacles.scale.set(1 - 0.3 * k, 1 + 0.5 * k, 1 - 0.3 * k);
      this.coreMat.emissiveIntensity = 3.2 + 10 * Math.max(0, 1 - this.dieT / 0.22);
      this.domeMat.opacity = 0.62 * (1 - k);
      this.tentMat.opacity = 0.75 * (1 - k);
      this.coreMat.opacity = 1 - k;
      this.coreMat.transparent = true;
      this.spotMat.opacity = 0.85 * (1 - k);
      this.group.rotation.y += dt * 2.2;
      this.group.position.y += dt * 0.6;
      if (k >= 1) return false;   // 消す合図
    }
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.domeMat.dispose();
    this.coreMat.dispose();
    this.tentMat.dispose();
    this.spotMat.dispose();
  }
}

// --- 錆びた浮標の砲台: 動かず (所定の位置に漂着して) 輪の形に弾を撒く ---
export class Turret {
  constructor(scene, x, z) {
    this.scene = scene;
    this.kind = 'turret';
    this.hp = 4;   // 回 32: 5 → 4 (初めての人が 4 波まで越しやすく)
    this.score = 250;
    this.state = 'alive';
    this.dieT = 0;
    this.flash = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.radius = 1.5;
    this.knockX = 0;
    this.knockZ = 0;
    // 漂着する位置 (出現した方角の内側・礁湖の中)
    const a = Math.atan2(z, x) + (Math.random() - 0.5) * 0.8;
    const r = 20 + Math.random() * 18;
    this.ax = Math.cos(a) * r;
    this.az = Math.sin(a) * r;
    this.moving = true;
    this.fireT = 1.4;
    this.teleOn = false;   // 撃つ 0.7 秒前の前触れ (回 22)
    this.yawAngle = Math.atan2(-x, -z);   // 礁湖の中心へ向く (回 24)
    this.recoil = 0;       // 撃つ反動 (回 24)

    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);

    // 桶形の浮標 (錆鉄)
    // 回 19: 錆びた鉄の質感。さびの皮と食みの bump。錆は金属性が下がる (metalness 0.45)
    const rustTex = rustTexture();
    const rustBump = rustBumpTexture();
    this.barrelMat = new THREE.MeshStandardMaterial({
      map: rustTex, bumpMap: rustBump, bumpScale: 0.3,
      color: 0xb08058, roughness: 0.82, metalness: 0.45,
      emissive: 0xffffff, emissiveIntensity: 0,
      transparent: true, opacity: 1,
    });
    // 回 23: geometry は共有 (turretGeos)。影を落とすのは桶だけ (細い砲身は外した)。
    const barrel = new THREE.Mesh(turretGeos.barrel, this.barrelMat);
    barrel.position.y = 0.75;
    barrel.castShadow = true;
    this.group.add(barrel);

    // 鉄の輪っか 2 本 (回 23: 1 メッシュに合併)
    // 鉄の部品: さびせた鉄 (同じさび模様を青みのある地色に掛けて重ねばりを出る)
    this.ironMat = new THREE.MeshStandardMaterial({
      map: rustTex, bumpMap: rustBump, bumpScale: 0.15,
      color: 0x767c92, roughness: 0.5, metalness: 0.8,
      transparent: true, opacity: 1,
    });
    this.bands = new THREE.Mesh(turretGeos.bands, this.ironMat);
    this.group.add(this.bands);

    // 転台の首輪 (回 24): くぼみ付きの鉄の輪。銃身とともに回って「回る砲台」の仕組みを見せる
    this.collar = new THREE.Mesh(turretGeos.collar, this.ironMat);
    this.collar.position.y = 1.42;
    this.collar.rotation.y = this.yawAngle;
    this.group.add(this.collar);

    // 水線まわりの珊瑚色の浮標リング (回 24): 夜の海で「浮標」が読める色
    this.ringMat = new THREE.MeshStandardMaterial({
      color: COLORS.sango, roughness: 0.7, metalness:0.0,
      emissive: COLORS.sango, emissiveIntensity: 0.55,
      transparent: true, opacity: 1,
    });
    this.buoyRing = new THREE.Mesh(turretGeos.buoyRing, this.ringMat);
    this.buoyRing.position.y = 0.18;
    this.group.add(this.buoyRing);

    // 上向きの短い砲身 (プレイヤーへ向けて回る)
    this.yaw = new THREE.Group();
    this.yaw.position.y = 1.4;
    this.tilt = new THREE.Group();
    this.tilt.rotation.x = 0.45;   // 少し上向き
    const tube = new THREE.Mesh(turretGeos.tube, this.ironMat);
    tube.position.y = 0.5;
    this.tilt.add(tube);
    const mouth = new THREE.Mesh(turretGeos.mouth, this.ironMat);
    mouth.rotation.x = Math.PI / 2;
    mouth.position.y = 1.05;
    this.tilt.add(mouth);
    this.muzzleRef = mouth;   // 前触れの鉄粉の位置 (回 22)
    this.yaw.add(this.tilt);
    this.group.add(this.yaw);

    // 夜の海で読めるように珊瑚色の小さな灯
    this.glowMat = new THREE.MeshStandardMaterial({
      color: COLORS.sango, emissive: COLORS.sango, emissiveIntensity: 2.5,
      transparent: true, opacity: 1,
    });
    const glow = new THREE.Mesh(turretGeos.glow, this.glowMat);
    glow.position.set(0, 1.62, 0.35);
    this.group.add(glow);

    scene.add(this.group);
  }

  hit() {
    this.hp--;
    this.flash = 0.18;
    return this.hp <= 0;
  }

  kill() {
    this.state = 'dying';
    this.dieT = 0;
  }

  // 錨のある浮標: 押し返されても揺れるだけ
  push(dirX, dirZ, power) {
    this.knockX = dirX * power * 0.25;
    this.knockZ = dirZ * power * 0.25;
  }

  update(dt, t, playerPos, ctx) {
    const p = this.group.position;
    if (this.state === 'alive') {
      const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
      const d = Math.hypot(dx, dz) || 1;

      if (this.moving) {
        // 漂着するまでゆっくり流れる
        const adx = this.ax - p.x, adz = this.az - p.z;
        const ad = Math.hypot(adx, adz);
        if (ad < 0.5) this.moving = false;
        else { p.x += adx / ad * 4 * dt; p.z += adz / ad * 4 * dt; }
      } else {
        // 錨へ戻る (押し返しの余韻と合成)
        const k = 1 - Math.exp(-2 * dt);
        p.x += (this.ax - p.x) * k;
        p.z += (this.az - p.z) * k;
      }
      applyKnock(this, p, dt);

      // 波で揺れる (回 24: 縦摇りに横の摇りも重ねて浮標らしく)
      p.y = 0.1 * Math.sin(t * 1.4 + this.phase);
      this.group.rotation.z = 0.05 * Math.sin(t * 1.1 + this.phase)
        + 0.03 * Math.sin(t * 2.3 + this.phase * 1.7);

      // 砲身はプレイヤーへ (回 24: なめらかに回る — 回る砲台の読み。微かな走査も重ねる)
      const target = Math.atan2(dx, dz) + Math.sin(t * 0.7 + this.phase) * 0.12;
      let da = target - this.yawAngle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      this.yawAngle += da * (1 - Math.exp(-4 * dt));
      this.yaw.rotation.y = this.yawAngle;
      // 転台の首輪は銃身とともに回る (くぼみが回って仕組みが見える)
      this.collar.rotation.y = this.yawAngle;
      // 撃つ反動は指数減衰 (回 24)
      this.recoil *= Math.exp(-6 * dt);

      // 輪の形に弾を撒く (珊瑚色の破片)。回 22: 撃つ 0.7 秒前に前触れ —
      // 灯が明るく脈ち、砲身が沈み (溜め)、銃口から珊瑚色の鉄粉が立つ。
      if (!this.moving && ctx && ctx.eb) {
        this.fireT -= dt;
        if (this.fireT <= 0) {
          this.fireT = 3.3;   // 回 32: 2.8 → 3.3 (輪の弾も 10 → 8 発に)
          this.teleOn = false;
          const n = 8;
          const rot = Math.random() * Math.PI * 2;
          for (let i = 0; i < n; i++) {
            const a = rot + (i / n) * Math.PI * 2;
            ctx.eb.fire(p.x + Math.cos(a) * 1.2, p.z + Math.sin(a) * 1.2,
              Math.cos(a), Math.sin(a), 6.0, 'sango', 0.7);
          }
          if (ctx.sfx) ctx.sfx.efire();
          this.recoil = 1;   // 反動 (回 24): 砲身が沈み込んで戻る
        } else if (this.fireT < 0.7 && !this.teleOn) {
          this.teleOn = true;
          if (ctx.particles && this.muzzleRef) {
            // 銃口から珊瑚色の鉄粉が立つ (一回だけ)
            const v = new THREE.Vector3();
            this.muzzleRef.getWorldPosition(v);
            ctx.particles.burst(v, COLORS.sango, 5, 1.6, 0.35);
          }
        }
      }
      // 砲身は溜めの間少し沈める (前触れ) + 撃つと反動で沈み込む (回 24)
      const teleK = this.teleOn ? 1 - Math.max(0, this.fireT) / 0.7 : 0;
      this.tilt.rotation.x = 0.45 + 0.14 * teleK + 0.2 * this.recoil;

      if (this.flash > 0) {
        this.flash -= dt;
        this.barrelMat.emissiveIntensity = 1.5;
        this.glowMat.emissiveIntensity = 6;
      } else {
        this.barrelMat.emissiveIntensity = 0;
        let ge = 2.5;
        if (this.teleOn) {
          // 前触れ: 灯が速く脈って明るくなる (回 22)
          ge += teleK * 4.5 + Math.sin(t * 24) * 1.4 * teleK;
        }
        this.glowMat.emissiveIntensity = ge;
      }
    } else {
      // 死に方 (回 24): 灯がまたたいて消え、砲身が垂れ、傾きながら錆びて沈む
      this.dieT += dt;
      const k = Math.min(this.dieT / 0.6, 1);
      p.y -= dt * 1.6;
      const flick = (Math.sin(this.dieT * 42) > -0.2 ? 1 : 0.2) * (1 - k);
      this.glowMat.emissiveIntensity = 2.5 * flick;
      this.tilt.rotation.x = 0.45 + 0.6 * k;      // 砲身が垂れる
      this.group.rotation.z = k * 0.9;
      this.group.rotation.y += dt * 0.7;
      this.barrelMat.opacity = 1 - k;
      this.ironMat.opacity = 1 - k;
      this.glowMat.opacity = 1 - k;
      this.ringMat.opacity = 1 - k;
      if (k >= 1) return false;
    }
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.barrelMat.dispose();
    this.ironMat.dispose();
    this.glowMat.dispose();
    this.ringMat.dispose();
  }
}

// --- 影ウミツバメ: 低い空を V 列で横切る・近いと羽鉄砲を撃つ・倒れると落ちる ---
export class Bird {
  constructor(scene, o) {
    this.scene = scene;
    this.kind = 'bird';
    this.hp = 1;
    this.score = 150;
    this.state = 'alive';
    this.dieT = 0;
    this.flash = 0;
    this.radius = 0.8;
    this.sx = o.sx; this.sz = o.sz;
    this.dx = o.dx; this.dz = o.dz;
    this.speed = o.speed;
    this.total = o.total;
    this.traveled = 0;
    this.phase = o.phase || 0;
    this.fired = false;
    this.teleT = 0;    // 撃つ 0.3 秒前の前触れ (回 22)
    this.splashed = false;   // 水への着水 (回 24: 死に時の飛沫)

    this.group = new THREE.Group();
    this.group.position.set(o.sx, 2.3, o.sz);
    this.group.rotation.y = Math.atan2(this.dx, this.dz);

    // 暗い体の小さな錐 (進む向き +z は geometry へ焼き込み・回 23 で共有)
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x141a2c, roughness: 0.7, emissive: 0x2a2050, emissiveIntensity: 0.6,
      transparent: true, opacity: 1,
    });
    this.body = new THREE.Mesh(birdGeos.body, this.bodyMat);
    this.group.add(this.body);

    // 翼 (内側を軸に羽ばたく・geometry は共有)
    this.wingMat = new THREE.MeshStandardMaterial({
      color: 0x1a2238, roughness: 0.8, side: THREE.DoubleSide,
      emissive: 0x3a2a60, emissiveIntensity: 0.5,
      transparent: true, opacity: 1,
    });
    this.wingR = new THREE.Mesh(birdGeos.wing, this.wingMat);
    this.wingL = new THREE.Mesh(birdGeos.wing, this.wingMat);
    this.wingL.scale.x = -1;
    this.wingR.position.y = 0.05;
    this.wingL.position.y = 0.05;
    this.group.add(this.wingR, this.wingL);

    // 珊瑚色の眼 (暗い翼が読めるように)
    this.eyeMat = new THREE.MeshBasicMaterial({ color: COLORS.sango, transparent: true, opacity: 1 });
    const eye = new THREE.Mesh(birdGeos.eye, this.eyeMat);
    eye.position.set(0, 0.1, 0.45);
    this.group.add(eye);
    this.eye = eye;   // 前触れで白く光らせる (回 22)

    scene.add(this.group);
  }

  hit() {
    this.hp--;
    this.flash = 0.15;
    return this.hp <= 0;
  }

  kill() {
    this.state = 'dying';
    this.dieT = 0;
  }

  // 空を飛んでいるので灯りの輪では押し返されない
  push() {}

  update(dt, t, playerPos, ctx) {
    const p = this.group.position;
    if (this.state === 'alive') {
      this.traveled += this.speed * dt;
      p.x = this.sx + this.dx * this.traveled;
      p.z = this.sz + this.dz * this.traveled;
      p.y = 2.3 + Math.sin(t * 3 + this.phase) * 0.25;
      // 群れの羽ばたき (回 24): 非対称の羽ばたき (下ろしが速く・上げはゆるやか) +
      // 拍ごとに体傾。群れでは行ごとに位相をずらすので V 列を波が走る (main.js の spawnFlock)。
      const beat = t * 9 + this.phase;
      const bs = Math.sin(beat);
      const flap = (bs >= 0 ? 0.9 : 0.55) * bs * 0.8 + 0.08;
      this.wingR.rotation.z = flap;
      this.wingL.rotation.z = -flap;
      this.group.rotation.z = Math.cos(beat) * 0.1;
      this.group.rotation.x = bs * 0.05;

      // 舟の近くを通ると羽を撃つ (1 回だけ)。回 22: 撃つ 0.3 秒前に前触れ —
      // 眼が白く光って大きくなり、翼が引かれてから羽針 (月影色) を放つ。
      if (!this.fired && ctx && ctx.eb) {
        const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
        if (dx * dx + dz * dz < 9 * 9) {   // 回 32: 11 → 9 (もう少し近くを通らないと撃たない)
          this.fired = true;
          this.teleT = 0.3;
        }
      }
      if (this.teleT > 0 && this.state === 'alive') {
        this.teleT -= dt;
        const k = Math.min(1, Math.max(0, 1 - this.teleT / 0.3));
        this.eyeMat.color.setHex(0xfff0dd);
        this.eye.scale.setScalar(1 + 0.9 * k);
        this.wingR.rotation.z = flap * (1 - 0.6 * k);
        this.wingL.rotation.z = -flap * (1 - 0.6 * k);
        if (this.teleT <= 0) {
          this.eyeMat.color.setHex(COLORS.sango);
          this.eye.scale.setScalar(1);
          const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
          const d = Math.hypot(dx, dz) || 1;
          ctx.eb.fire(p.x, p.z, dx / d, dz / d, 10.5, 'hane', 0.7);   // 回 32: 13 → 10.5
          if (ctx.sfx) ctx.sfx.efire();
        }
      }

      if (this.flash > 0) {
        this.flash -= dt;
        this.wingMat.emissiveIntensity = 4;
      } else {
        this.wingMat.emissiveIntensity = 0.5;
      }

      // 向こう側へ抜けたら消える (倒した数には入らない)
      if (this.traveled > this.total) return false;
    } else {
      // 死に方 (回 24): 翼をたたんで転がり、だんだん速くなって水へ落ちる。
      // 水 surface (y 0.3) を通る時に飞沫が立って、そこから霧になって消える。
      this.dieT += dt;
      const k = Math.min(this.dieT / 0.5, 1);
      const fold = 1 - Math.exp(-10 * dt);
      this.wingR.rotation.z += (0.1 - this.wingR.rotation.z) * fold;   // 翼を体へたたむ
      this.wingL.rotation.z += (-0.1 - this.wingL.rotation.z) * fold;
      this.group.rotation.x += dt * 7;    // 転がる
      p.y -= dt * (3.2 + this.dieT * 9);  // だんだん速く落ちる
      if (!this.splashed && p.y < 0.3) {
        this.splashed = true;
        if (ctx && ctx.particles) {
          ctx.particles.burst({ x: p.x, y: 0.12, z: p.z }, 0xcfe0f5, 8, 2.6, 0.45);
        }
      }
      this.bodyMat.opacity = 1 - k;
      this.wingMat.opacity = 1 - k;
      this.eyeMat.opacity = 1 - k;
      if (k >= 1) return false;
    }
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.bodyMat.dispose();
    this.wingMat.dispose();
    this.eyeMat.dispose();
  }
}

// --- 渦殻: 水の渦をまとい、方向を決めて直線突進 → 水鉄砲の扇 → 繰り返し ---
export class Shell {
  constructor(scene, x, z) {
    this.scene = scene;
    this.kind = 'shell';
    this.hp = 3;   // 回 32: 4 → 3
    this.score = 300;
    this.state = 'alive';
    this.dieT = 0;
    this.flash = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.radius = 1.2;
    this.knockX = 0;
    this.knockZ = 0;
    // 動き: approach (寄る) → aim (渦を締める) → dash (突進) → rest (扇) → aim …
    this.mode = 'approach';
    this.modeT = 3;
    this.dirX = 0; this.dirZ = 1;
    this.spin = 0;
    this.fanT = 0;        // 突進のあと、扇を撃つまでの溜め (回 22)
    this.fanFired = false;
    this.sprayT = 0;      // 突進の飛沫の間隔 (回 24)
    this.tiltX = 0;       // 突進中に傾く角度 (回 24)

    this.group = new THREE.Group();
    this.group.position.set(x, 0.25, z);

    // 巻いた貝殻 (まっすぐ並べた球の渦 + 尖り)
    // 回 19: 貝殻の質感。巻きのすじ + 細かい放射のすじ (bump)
    this.shellMat = new THREE.MeshStandardMaterial({
      map: shellTexture(), bumpMap: shellBumpTexture(), bumpScale: 0.15,
      color: 0xe8dcc4, roughness: 0.45, metalness: 0.05,
      emissive: 0x6a48b0, emissiveIntensity: 0.25,
      transparent: true, opacity: 1,
    });
    // 巻いた貝殻 (回 23: 螺旋の球 6 + 尖った尾を shellGeos.body で 1 メッシュに合併)。
    //   同じ材質で互いに動かないので見た目は変わらず、影の caster が 7 → 1 になる。
    this.shellBody = new THREE.Mesh(shellGeos.body, this.shellMat);
    this.shellBody.castShadow = true;
    this.group.add(this.shellBody);

    // 水の渦 (回 24: 弧 3 本 — 対の輪 (1 メッシュ) と斜めの弧。geometry は共有)
    this.vortexMat = new THREE.MeshBasicMaterial({
      color: COLORS.tsukige, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.arc1 = new THREE.Mesh(shellGeos.ring, this.vortexMat);      // 対の弧 (一緒に回る)
    this.arc2 = new THREE.Mesh(shellGeos.tiltArc, this.vortexMat);   // 斜めの弧 (逆向きに歳差)
    this.arc1.position.y = 0.25;
    this.arc2.position.y = 0.45;
    this.group.add(this.arc1, this.arc2);

    scene.add(this.group);
  }

  hit() {
    this.hp--;
    this.flash = 0.18;
    return this.hp <= 0;
  }

  kill() {
    this.state = 'dying';
    this.dieT = 0;
  }

  // 灯りの輪: 押し返される (突進中でも流される)
  push(dirX, dirZ, power) {
    this.knockX = dirX * power;
    this.knockZ = dirZ * power;
    if (this.mode === 'dash') { this.mode = 'rest'; this.modeT = 0.8; }
  }

  update(dt, t, playerPos, ctx) {
    const p = this.group.position;
    if (this.state === 'alive') {
      const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      this.modeT -= dt;

      if (this.mode === 'approach') {
        // 回 24: 直線ではなく流水に乗って曲がって寄る (ゆるい軌道曲線)
        const ca = Math.cos(0.35), sa = Math.sin(0.35);
        const cx = dx / d, cz = dz / d;
        p.x += (cx * ca - cz * sa) * 4.5 * dt;
        p.z += (cz * ca + cx * sa) * 4.5 * dt;
        if (d < 24 || this.modeT <= 0) { this.mode = 'aim'; this.modeT = 0.7; }
      } else if (this.mode === 'aim') {
        // 渦を締めて方向を決める (舟は動けるので避ける間)
        if (this.modeT <= 0) {
          this.dirX = dx / d; this.dirZ = dz / d;
          this.mode = 'dash'; this.modeT = 0.85;
          if (ctx && ctx.sfx) ctx.sfx.efire();
        }
      } else if (this.mode === 'dash') {
        p.x += this.dirX * 14 * dt;   // 回 32: 17 → 14 (前触れ 0.7 秒で避けやすく)
        p.z += this.dirZ * 14 * dt;
        if (this.modeT <= 0) {
          this.mode = 'rest'; this.modeT = 1.0;
          // 回 22: 水鉄砲の扇は 0.35 秒の溜め (渦が締めて亮く) のあとに撃つ
          this.fanT = 0.35;
          this.fanFired = false;
        }
      } else {   // rest
        p.x += this.dirX * 2 * dt;
        p.z += this.dirZ * 2 * dt;
        // 溜めのあとに水鉄砲の扇 (5 発・月影色の水滴)
        if (!this.fanFired) {
          this.fanT -= dt;
          if (this.fanT <= 0) {
            this.fanFired = true;
            if (ctx && ctx.eb) {
              const base = Math.atan2(dz, dx);
              for (let i = -2; i <= 2; i++) {
                const a = base + i * 0.22;
                ctx.eb.fire(p.x, p.z, Math.cos(a), Math.sin(a), 8, 'tsuki', 0.6);   // 回 32: 9 → 8
              }
              if (ctx.sfx) ctx.sfx.splash();
            }
          }
        }
        if (this.modeT <= 0) { this.mode = 'aim'; this.modeT = 0.6; }
      }

      applyKnock(this, p, dt);

      // 礁湖から出ない
      const rr = Math.hypot(p.x, p.z);
      if (rr > 56) {
        p.x *= 56 / rr; p.z *= 56 / rr;
        if (this.mode === 'dash') { this.mode = 'aim'; this.modeT = 0.5; }
      }

      p.y = 0.25 + Math.sin(t * 2 + this.phase) * 0.12;

      // 突進中は向きへ傾いて潜る (回 24) + 尾に水飛沫が立つ (渦の読み)
      const tiltTarget = this.mode === 'dash' ? 0.2 : 0;
      this.tiltX += (tiltTarget - this.tiltX) * (1 - Math.exp(-6 * dt));
      this.group.rotation.x = this.tiltX;
      if (this.mode === 'dash' && ctx && ctx.particles) {
        this.sprayT -= dt;
        if (this.sprayT <= 0) {
          this.sprayT = 0.05;
          ctx.particles.spawn(
            p.x - this.dirX * 0.9, 0.35, p.z - this.dirZ * 0.9,
            (Math.random() - 0.5) * 1.6, 0.9 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6,
            COLORS.tsukige, 0.45, { size: 0.3, sizeEnd: 0.06, alpha: 0.65, drag: 0.9 });
        }
      }

      // 渦が回る (モードが速いほど速く)。回 22: 扇の溜め中は渦が締めて亮く (前触れ)。
      // 回 24: 斜めの弧は逆向きに歳差して、3 本が絡めて見える。
      const winding = this.mode === 'rest' && !this.fanFired;
      const spinSpeed = this.mode === 'dash' ? 14 : this.mode === 'aim' ? 9 : winding ? 11 : 4;
      this.spin += dt * spinSpeed;
      this.arc1.rotation.y = this.spin;
      this.arc2.rotation.y = -this.spin * 0.7;
      this.arc2.rotation.z = Math.sin(this.spin * 0.5) * 0.18;
      const tighten = this.mode === 'aim' ? 1.15 - 0.3 * (this.modeT / 0.7)
        : winding ? 0.82 : 1;
      this.arc1.scale.setScalar(tighten);
      this.arc2.scale.setScalar(tighten * 0.9);
      this.vortexMat.opacity = this.mode === 'dash' ? 0.8 : winding ? 0.9 : 0.55;

      if (this.flash > 0) {
        this.flash -= dt;
        this.shellMat.emissiveIntensity = 3;
      } else {
        this.shellMat.emissiveIntensity = 0.25;
      }
    } else {
      // 死に方 (回 24): 渦が飲み込まれて収まり、殻は回るのが遅くなって傾きながら沈む
      this.dieT += dt;
      const k = Math.min(this.dieT / 0.6, 1);
      p.y -= dt * 1.2;
      this.spin += dt * Math.max(0, 6 - this.dieT * 14);   // 回転が止まる
      this.arc1.rotation.y = this.spin;
      this.arc2.rotation.y = -this.spin * 0.7;
      const collapse = Math.max(0.05, 1 - k * 1.5);        // 渦が中心へ飲み込まれる
      this.arc1.scale.setScalar(collapse);
      this.arc2.scale.setScalar(collapse * 0.9);
      this.vortexMat.opacity = 0.55 * (1 - k);
      this.shellMat.opacity = 1 - k;
      this.group.rotation.y += dt * (2.5 - k * 2);
      this.group.rotation.z = k * 0.55;                    // 傾きながら沈む
      if (k >= 1) return false;
    }
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.shellMat.dispose();
    this.vortexMat.dispose();
  }
}

// --- 大霧貝 (ボス・回 14・見た目作り込み 回 15) ---
// 霧を吐く巨大な二枚貝。殻を開けた時だけ中の珠 (弱点) が当たる。3 段階の攻撃を巡る:
//   0: 霧の弾の輪 (殻を開いて珠を光らせてから輪を撒く)
//   1: 殻を閉じて突進 (閉じた殻は弾を弾く)
//   2: 小さな霧くらげを吐く
// 各段階の前に「前触れ」の動きと音がする (珠が脈動 / 殻が閉じて震える / 殻が大きく開く)。
// 体力が減るほど休みが短く弾とくらげが増える (band)。
// 回 15 の見た目: 扇形のしかばね殻 (頂点変位で放射の骨格)・殻の模様 (clamTexture)・
// 縁の苔と珊瑚 (低ポリを素材ごとに 1 メッシュへマージ)・開くと見える内側の肉と
// 珠を囲む光の mantle・開く前の持ち上がり・着地の潰れ・吐く時の霧。

// 大霧貝の殻: 球に扇の先細り + 放射の骨格 + 成長のうねりを頂点変位で入れる
// (追加の draw call はなし。taper は縁の装飾の配置にも同じ式で使う)
function clamValveTaper(localZ) {
  return 0.70 + 0.30 * ((localZ + 1) / 2);
}

function clamValveGeometry(ribs = 11, amp = 0.06) {
  const geo = new THREE.SphereGeometry(1, 40, 18);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const az = Math.atan2(v.x, v.z);
    const taper = clamValveTaper(v.z);
    // 放射の骨格 (頂や底のpoleでは弱める)
    const rib = 1 + amp * Math.cos(ribs * az) * (1 - Math.abs(v.y) * 0.4);
    // 成長のうねり (縁が微かに波打つ)
    const grow = 1 + 0.018 * Math.sin(v.y * 16);
    const k = rib * grow;
    pos.setXYZ(i,
      v.x * taper * k,
      v.y * (1 + 0.02 * Math.sin(az * ribs)),
      v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// 決定的な擬似乱数 (貝の装飾が生成のたびに変わってカクつかない用)
function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 縁の苔と珊瑚: 低ポリを素材ごとに 1 メッシュへマージする (draw call +2/殻)
// cx,cy,cz = 殻の中心 / sx,sz = 殻の半径 (x,z) / 前面 (+z 側) の弧 a に沿って置く
function buildRimDecor(cx, cy, cz, sx, sz, count, seed) {
  const rng = makeRng(seed);
  const corals = [];
  const mosses = [];
  for (let i = 0; i < count; i++) {
    const a = -1.05 + 2.1 * ((i + 0.5) / count) + (rng() - 0.5) * 0.16;
    const taper = clamValveTaper(Math.cos(a));
    const px = cx + sx * Math.sin(a) * taper * 0.96;
    const pz = cz + sz * Math.cos(a) * 0.96;
    const py = cy - 0.03;
    const outX = Math.sin(a), outZ = Math.cos(a);
    // 珊瑚: 上と外へ向く細錐 2〜3 本 (珊瑚色)
    const nC = 2 + (rng() < 0.5 ? 1 : 0);
    for (let c = 0; c < nC; c++) {
      const h = 0.34 + rng() * 0.3;
      const g = new THREE.ConeGeometry(0.055 + rng() * 0.03, h, 5);
      g.translate(0, h / 2, 0);
      // 外側 (outX,0,outZ) へ傾ける: 軸は up × outward
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(outZ, 0, -outX), 0.3 + rng() * 0.25);
      g.applyQuaternion(q);
      g.translate(px + (rng() - 0.5) * 0.16, py, pz + (rng() - 0.5) * 0.16);
      corals.push(g);
    }
    // 苔: 殻にへばりついた潰れた小球 1〜2 個 (霧蘇のdark版)
    const nM = 1 + (rng() < 0.6 ? 1 : 0);
    for (let m = 0; m < nM; m++) {
      const r = 0.11 + rng() * 0.09;
      const g = new THREE.IcosahedronGeometry(r, 0);
      g.scale(1, 0.45, 1);
      g.translate(px + (rng() - 0.5) * 0.3, py + 0.02, pz + (rng() - 0.5) * 0.3);
      mosses.push(g);
    }
  }
  return {
    coral: corals.length ? mergeGeometries(corals) : null,
    moss: mosses.length ? mergeGeometries(mosses) : null,
  };
}
export class Boss {
  constructor(scene, x, z, tier = 1) {
    this.scene = scene;
    this.kind = 'boss';
    this.tier = tier;
    // tier 3 = 千年大霧貝 (回 16・8 波目の最後の大きな敵): 大きく、体力が多く、
    // 攻撃が 4 段階 (螺旋を追加)。体力が半分を切ると殻が割れて第 2 形態へ変わる。
    // 回 32: 4 波目のボス (tier 1) の体力 46 → 30。tier 3 (千年貝・8 波目) は据え置き。
    this.maxHp = tier === 3 ? 110 : tier === 2 ? 72 : 30;
    this.hp = this.maxHp;
    this.score = tier === 3 ? 10000 : tier === 2 ? 6000 : 3000;
    this.radius = tier === 3 ? 3.7 : 3.1;
    this.baseScale = tier === 3 ? 1.2 : 1;
    this.stageCount = tier === 3 ? 4 : 3;
    this.phase2 = false;        // 第 2 形態 (殻が割れた状態・tier 3 だけ)
    this.spiralT = 0;           // 螺旋弾の間隔タイマ
    this.spiralRot = 0;
    this.state = 'alive';       // alive | dying
    this.dieT = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.knockX = 0;
    this.knockZ = 0;
    this.mode = 'emerge';       // emerge | rest | teleA | ring | teleB | charge | slam | teleC | spew
    this.modeT = 2.0;
    this.stage = -1;            // 攻撃の段階 (0 輪・1 突進・2 くらげ)。rest の終わりで進む
    this.open = 0;              // 殻の開き 0..1 (アニメーショ値)
    this.openTarget = 0;
    this.ringShots = 0;
    this.ringT = 0;
    this.ringRot = 0;
    this.spewN = 0;
    this.spewT = 0;
    this.dirX = 0; this.dirZ = 1;
    this.ambientT = 0.4;
    this.trailT = 0;
    this.clackT = 0;            // 弾を弾いた時の殻の闪光
    this.flash = 0;             // 被弾の珠の闪光
    this.lift = 0;              // 開く前の持ち上がり (回 15)
    this.squash = 0;            // 着地の潰れ (回 15)
    this.wispT = 0.5;           // 開いた殻からの弱い霧 (回 15)

    this.group = new THREE.Group();
    this.group.position.set(x, -2.8, z);   // 霧の中で沈んだ状態から上がる

    // 二枚貝の殻 (扇形のしかばね + clamTexture の放射模様)。千年貝はより濃い紫がかった殻
    this.shellMat = new THREE.MeshStandardMaterial({
      map: clamTexture(), bumpMap: clamBumpTexture(), bumpScale: 0.2,
      color: tier === 3 ? 0xc9b4e6 : 0xe4d6bc,
      roughness: 0.4, metalness: 0.05,
      emissive: tier === 3 ? 0x6a4ab0 : 0x5a3f96,
      emissiveIntensity: tier === 3 ? 0.32 : 0.22,
      transparent: true, opacity: 1,
    });
    const valveGeo = clamValveGeometry();
    this.lower = new THREE.Mesh(valveGeo, this.shellMat);
    this.lower.scale.set(3.0, 1.05, 2.2);
    this.lower.position.y = 0.35;
    this.lower.castShadow = true;
    this.group.add(this.lower);

    // 上の貝 (後ろの蝶番で開く)
    this.hinge = new THREE.Group();
    this.hinge.position.set(0, 1.0, -2.0);
    this.upper = new THREE.Mesh(valveGeo, this.shellMat);
    this.upper.scale.set(3.0, 0.95, 2.2);
    this.upper.position.set(0, 0.55, 2.0);
    this.upper.castShadow = true;
    this.hinge.add(this.upper);
    this.group.add(this.hinge);

    // 縁の苔と珊瑚 (回 15): 下貝は group に、上貝は hinge に付ける (一緒に開く)
    // 回 19: 縁の珊瑚も島の珊瑚と同じ多孔の模様 (bump)
    this.coralMat = new THREE.MeshStandardMaterial({
      map: coralTexture(), bumpMap: coralBumpTexture(), bumpScale: 0.2,
      color: COLORS.sango, roughness: 0.85, metalness: 0.0,
      emissive: 0x7a2e1e, emissiveIntensity: 0.35, transparent: true, opacity: 1,
    });
    this.mossMat = new THREE.MeshStandardMaterial({
      color: 0x8a6fc0, roughness: 1.0, metalness: 0.0,
      emissive: COLORS.kiri, emissiveIntensity: 0.28, transparent: true, opacity: 1,
    });
    const lowDecor = buildRimDecor(0, 0.35, 0, 3.0, 2.2, 5, 20261215);
    const upDecor = buildRimDecor(0, 0.55, 2.0, 3.0, 2.2, 5, 8151220);
    this.lowerCoral = new THREE.Mesh(lowDecor.coral, this.coralMat);
    this.lowerMoss = new THREE.Mesh(lowDecor.moss, this.mossMat);
    this.group.add(this.lowerCoral, this.lowerMoss);
    this.upperCoral = new THREE.Mesh(upDecor.coral, this.coralMat);
    this.upperMoss = new THREE.Mesh(upDecor.moss, this.mossMat);
    this.hinge.add(this.upperCoral, this.upperMoss);

    // 殻の中の肉 (回 15): 開くと見える中の地。珠を埋めた受けにもなる
    this.fleshMat = new THREE.MeshStandardMaterial({
      color: 0x513a78, roughness: 0.55, metalness: 0.0,   // 中の肉は少ししっとり (roughness 低め)
      emissive: COLORS.kiri, emissiveIntensity: 0.35, transparent: true, opacity: 1,
    });
    this.flesh = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), this.fleshMat);
    this.flesh.scale.set(2.35, 0.55, 1.75);
    this.flesh.position.set(0, 0.5, 0.15);
    this.group.add(this.flesh);

    // 珠 (弱点)。殻が開いた時だけ見える
    this.pearlMat = new THREE.MeshStandardMaterial({
      // 珠: まっつや (roughness 0.15・わずかな metalness で真珠のつや)
      color: 0xfff2dc, emissive: 0xffd9a0, emissiveIntensity: 2.4,
      roughness: 0.15, metalness: 0.1,
      transparent: true, opacity: 1,
    });
    this.pearlBase = tier === 3 ? 1.25 : 1;   // 千年貝の珠は大きい (弱点が読みやすい)
    this.pearl = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12), this.pearlMat);
    this.pearl.position.set(0, 1.05, 0.35);
    this.pearl.visible = false;
    this.group.add(this.pearl);

    // 珠を囲む光の mantle (回 15): 開いた時だけ現れる霧蘇の輪 + 发光点
    this.mantleMat = new THREE.MeshStandardMaterial({
      color: 0x6a4fa0, roughness: 0.5, metalness: 0.0,
      emissive: COLORS.kiri, emissiveIntensity: 0.8, transparent: true, opacity: 0,
    });
    this.mantle = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.16, 8, 26), this.mantleMat);
    this.mantle.rotation.x = Math.PI / 2;
    this.mantle.position.set(0, 0.92, 0.3);
    this.group.add(this.mantle);

    const spotGeos = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const g = new THREE.SphereGeometry(0.07, 6, 5);
      g.translate(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35);
      spotGeos.push(g);
    }
    this.spotMat = new THREE.MeshBasicMaterial({
      color: 0xd8c2ff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.spots = new THREE.Mesh(mergeGeometries(spotGeos), this.spotMat);
    this.spots.position.set(0, 1.0, 0.3);
    this.group.add(this.spots);

    // 殻の中の霧の光 (開いた殻が一目で読めるように)
    this.glowMat = new THREE.MeshBasicMaterial({
      color: COLORS.kiri, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 8), this.glowMat);
    this.glow.scale.set(1.5, 0.5, 1.1);
    this.glow.position.set(0, 0.9, 0.2);
    this.group.add(this.glow);

    this.group.scale.setScalar(this.baseScale);
    scene.add(this.group);
  }

  // 体力の帯 (0: 元気・1: やや減った・2: 最後)。攻撃の間隔と数に影響する
  hpBand() {
    const f = this.hp / this.maxHp;
    return f < 0.33 ? 2 : f < 0.66 ? 1 : 0;
  }

  // 殻が開いている時だけ珠 (弱点) が当たる
  vulnerable() {
    return this.state === 'alive' && this.open > 0.3;
  }

  hit() {
    if (!this.vulnerable()) return false;   // 閉じた殻は弾を弾く (ダメージなし)
    this.hp--;
    this.flash = 0.18;
    return this.hp <= 0;
  }

  kill() {
    this.state = 'dying';
    this.dieT = 0;
  }

  // 灯りの輪: 重い貝なので揺れるだけ。突進中なら突進を中断する
  push(dirX, dirZ, power) {
    this.knockX = dirX * power * 0.15;
    this.knockZ = dirZ * power * 0.15;
    if (this.mode === 'charge' || this.mode === 'slam') {
      this.mode = 'rest'; this.modeT = 0.8; this.openTarget = 0.55;
    }
  }

  update(dt, t, playerPos, ctx) {
    const p = this.group.position;
    if (this.state === 'alive') {
      const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const band = this.hpBand();
      const sp = (this.tier === 3 ? 1.3 : this.tier === 2 ? 1.22 : 1)
        * (band === 2 ? 1.25 : band === 1 ? 1.12 : 1)
        * (this.phase2 ? 1.15 : 1);
      this.modeT -= dt;
      this.clackT = Math.max(0, this.clackT - dt);

      // 第 2 形態 (回 16): 千年貝は体力が半分を切ると殻が割れる。速さが上がり、
      // 輪が「隙間のある霧の奔流」に、螺旋が三本に、くらげが増える。表示は main.js が出す。
      if (this.tier === 3 && !this.phase2 && this.hp <= this.maxHp * 0.5) {
        this.phase2 = true;
        this.shellMat.emissive.setHex(0x8a5fd0);
        if (ctx && ctx.sfx) ctx.sfx.boss();
        if (ctx && ctx.particles) {
          ctx.particles.mist(p, COLORS.kiri, 26, {
            speed: 3.2, size: 1.4, sizeEnd: 3.4, alpha: 0.4, life: 1.4,
          });
          ctx.particles.burst(p, COLORS.kiri, 20, 6, 0.8);
        }
      }

      if (this.mode === 'emerge') {
        // 霧の中で上から上がる (前触れ: 霧が沸く)
        const k = 1 - Math.max(0, this.modeT) / 2.0;
        p.y = -2.8 + k * 2.95;
        this.openTarget = 0;
        if (this.modeT <= 0) { this.mode = 'rest'; this.modeT = 1.6 / sp; }
      } else if (this.mode === 'rest') {
        // 殻を少し開けてゆっくり寄る (珠が見えて当たる間)
        this.openTarget = 0.55;
        p.x += dx / d * 1.1 * dt;
        p.z += dz / d * 1.1 * dt;
        if (this.modeT <= 0) {
          this.stage = (this.stage + 1) % this.stageCount;
          if (this.stage === 0) { this.mode = 'teleA'; this.modeT = 0.9 / sp; if (ctx && ctx.sfx) ctx.sfx.tele(); }
          else if (this.stage === 1) { this.mode = 'teleB'; this.modeT = 1.0 / sp; if (ctx && ctx.sfx) ctx.sfx.clack(); }
          // stage 2 = くらげ (teleC のあと spew)・stage 3 = 螺旋 (teleC のあと spiral・千年貝だけ)
          else { this.mode = 'teleC'; this.modeT = 0.8 / sp; if (ctx && ctx.sfx) ctx.sfx.tele(); }
        }
      } else if (this.mode === 'teleA') {
        // 前触れ: 殻が大きく開き、珠が脈動して光る
        this.openTarget = 1;
        if (this.modeT <= 0) {
          this.mode = 'ring';
          this.ringShots = this.tier >= 2 ? 4 : 3;
          this.ringT = 0;
        }
      } else if (this.mode === 'ring') {
        // 霧の弾の輪を撒く (輪ごとに角度をずらす)
        this.openTarget = 1;
        this.ringT -= dt;
        if (this.ringT <= 0 && this.ringShots > 0) {
          this.ringShots--;
          this.ringT = 0.42;
          this.ringRot += 0.35;
          // 第 2 形態の輪は「霧の奔流」: 20 発中 4 発が抜けた 2 つの隙間のある輪。
          // 隙間を通過するか灯りの輪で消す。1 形態目は従来どおりの満ちた輪。
          const n = this.phase2 ? 20 : 12 + band * 2;
          if (ctx && ctx.eb) {
            for (let i = 0; i < n; i++) {
              if (this.phase2 && (i % 10) < 2) continue;   // 2 つの隙間
              const a = this.ringRot + (i / n) * Math.PI * 2;
              ctx.eb.fire(p.x + Math.cos(a) * 2.2, p.z + Math.sin(a) * 2.2,
                Math.cos(a), Math.sin(a), this.phase2 ? 5.0 : 5.5, 'kiri', 0.9, 1.5);
            }
            if (ctx.sfx) ctx.sfx.efire();
            // 吐く霧 (回 15): 殻の口 (向きの前) から大きな霧がはく
            if (ctx.particles) {
              const ry = this.group.rotation.y;
              ctx.particles.mist(
                { x: p.x + Math.sin(ry) * 2.5, y: 1.0, z: p.z + Math.cos(ry) * 2.5 },
                COLORS.kiri, 3,
                { speed: 1.3, size: 1.2, sizeEnd: 3.0, alpha: 0.3, life: 1.0, rise: 0.9 });
            }
          }
        }
        if (this.ringShots <= 0 && this.ringT <= 0) { this.mode = 'rest'; this.modeT = 2.0 / sp; }
      } else if (this.mode === 'teleB') {
        // 前触れ: 殻を閉じて震える (閉じた殻は弾を弾く)
        this.openTarget = 0;
        if (this.modeT <= 0) {
          this.dirX = dx / d; this.dirZ = dz / d;
          this.mode = 'charge'; this.modeT = 0.85;
          if (ctx && ctx.sfx) ctx.sfx.splash();
        }
      } else if (this.mode === 'charge') {
        // 直線突進 (霧の尾を引く)
        p.x += this.dirX * 16 * sp * dt;
        p.z += this.dirZ * 16 * sp * dt;
        this.group.rotation.y = Math.atan2(this.dirX, this.dirZ);
        this.trailT -= dt;
        if (this.trailT <= 0 && ctx && ctx.particles) {
          this.trailT = 0.05;
          ctx.particles.mist(p, COLORS.kiri, 2, { speed: 0.8, size: 0.9, sizeEnd: 2.0, alpha: 0.3, life: 0.7 });
        }
        const rr = Math.hypot(p.x, p.z);
        if (rr > 48) { p.x *= 48 / rr; p.z *= 48 / rr; this.modeT = 0; }
        if (this.modeT <= 0) {
          this.mode = 'slam'; this.modeT = 0.9 / sp;
          this.squash = 1;   // 着地の潰れ (回 15)
          if (ctx && ctx.sfx) ctx.sfx.bump();
          if (ctx && ctx.shake) ctx.shake(0.5);   // 強い当たり: カメラが少し揺れる (回 20)
          if (ctx && ctx.particles) {
            ctx.particles.mist(p, COLORS.kiri, 10, { speed: 2.0, size: 1.1, sizeEnd: 2.4, alpha: 0.35, life: 0.9 });
          }
        }
      } else if (this.mode === 'slam') {
        // 突進のあと (殻は閉じたまま・短い休み)
        this.openTarget = 0;
        if (this.modeT <= 0) { this.mode = 'rest'; this.modeT = 1.8 / sp; }
      } else if (this.mode === 'teleC') {
        // 前触れ: 殻が大きく開き、珠が膨らんで光る
        this.openTarget = 1;
        if (this.modeT <= 0) {
          // teleC のあとは stage 2 なら spew、stage 3 (千年貝) なら spiral
          if (this.stage === 3) {
            this.mode = 'spiral'; this.modeT = 2.0;
            this.spiralT = 0; this.spiralRot = 0;
          } else {
            this.mode = 'spew'; this.modeT = 0.5;
            this.spewN = 2 + (this.tier >= 2 ? 1 : 0) + band + (this.phase2 ? 1 : 0);
            this.spewT = 0;
          }
        }
      } else if (this.mode === 'spew') {
        // 小さな霧くらげを吐く
        this.openTarget = 1;
        this.spewT -= dt;
        if (this.spewT <= 0 && this.spewN > 0) {
          this.spewN--;
          this.spewT = 0.25;
          if (ctx && ctx.spawnSmallJelly) {
            const a = Math.random() * Math.PI * 2;
            const sx = p.x + Math.cos(a) * 2.5, sz = p.z + Math.sin(a) * 2.5;
            ctx.spawnSmallJelly(sx, sz);
            if (ctx.sfx) ctx.sfx.efire();
            // 吐く霧 (回 15): くらげが出る所に霧が舞う
            if (ctx.particles) {
              ctx.particles.mist({ x: sx, y: 0.6, z: sz }, COLORS.kiri, 2,
                { speed: 1.0, size: 0.9, sizeEnd: 2.2, alpha: 0.3, life: 0.8 });
            }
          }
        }
        if (this.spewN <= 0 && this.spewT <= 0) { this.mode = 'rest'; this.modeT = 1.8 / sp; }
      } else if (this.mode === 'spiral') {
        // 螺旋 (回 16・千年貝): 殻を開いたまま、回る弾の鎖を撒く。第 2 形態は三本。
        // 避ける動き: 螺旋の腕と逆向きに回れば常に先を越せる (速さは舟より遅い)。
        this.openTarget = 1;
        this.spiralT -= dt;
        if (this.spiralT <= 0) {
          this.spiralT = 0.1;
          this.spiralRot += 0.46;
          const arms = this.phase2 ? 3 : 2;
          if (ctx && ctx.eb) {
            for (let k = 0; k < arms; k++) {
              const a = this.spiralRot + (k / arms) * Math.PI * 2;
              ctx.eb.fire(p.x + Math.cos(a) * 2.4, p.z + Math.sin(a) * 2.4,
                Math.cos(a), Math.sin(a), 6, 'kiri', 0.9, 1.5);
            }
            if (ctx.sfx) ctx.sfx.efire();
          }
        }
        if (this.modeT <= 0) { this.mode = 'rest'; this.modeT = 1.6 / sp; }
      }

      // 押し返しの余韻と、礁湖から出ない clamp
      applyKnock(this, p, dt);
      const rr = Math.hypot(p.x, p.z);
      if (rr > 50 && this.mode !== 'charge') { p.x *= 50 / rr; p.z *= 50 / rr; }

      // 向きの平滑 (突進中は突進方向のまま)
      if (this.mode !== 'charge') {
        const want = Math.atan2(dx, dz);
        let df = (want - this.group.rotation.y) % (Math.PI * 2);
        if (df > Math.PI) df -= Math.PI * 2;
        if (df < -Math.PI) df += Math.PI * 2;
        this.group.rotation.y += df * (1 - Math.exp(-3 * dt));
      }
      // 開く前の持ち上がり (吐く霧の予感・回 15) を揺れに足す
      p.y = (this.mode === 'emerge' ? p.y : 0.15 + Math.sin(t * 1.3 + this.phase) * 0.12 + this.lift);
      // teleB/charge の震え (前触れと突進のReading)
      this.group.rotation.z = (this.mode === 'teleB' || this.mode === 'charge')
        ? Math.sin(t * 42) * 0.03 : 0;

      // 殻の開き (閉じる方が速い = 閉じた瞬間が守り)
      const rate = this.openTarget < this.open ? 10 : 6;
      this.open += (this.openTarget - this.open) * (1 - Math.exp(-rate * dt));
      this.hinge.rotation.x = -this.open * 0.95;
      this.pearl.visible = this.open > 0.2;
      this.pearl.position.y = 1.05 + this.open * 0.25;

      // 体の動き (回 15): 開く前に少し浮き上がる・着地で潰れる・いつも呼吸する
      const liftTarget = (this.mode === 'teleA' || this.mode === 'ring' ||
        this.mode === 'teleC' || this.mode === 'spew') ? 0.22 : 0;
      this.lift += (liftTarget - this.lift) * (1 - Math.exp(-5 * dt));
      this.squash *= Math.exp(-5.5 * dt);
      const br = Math.sin(t * 2.1 + this.phase) * 0.012;
      const bs = this.baseScale;
      this.group.scale.set(
        bs * (1 + 0.09 * this.squash - br * 0.5),
        bs * (1 - 0.16 * this.squash + br),
        bs * (1 + 0.09 * this.squash - br * 0.5));

      // 珠の光: 前触れ (teleA/teleC) は脈して強く (段ごとに見て分かる前触れ)
      let pe = 2.2 + this.open * 1.2 + (this.phase2 ? 1.5 : 0);
      if (this.mode === 'teleA' || this.mode === 'teleC') pe += 2.5 + Math.sin(t * 18) * 1.5;
      if (this.mode === 'spew' || this.mode === 'spiral') pe += 1.5;
      if (this.flash > 0) { this.flash -= dt; pe += 4; }
      this.pearlMat.emissiveIntensity = pe;
      // 珠はゆっくり脈動する (弱点为生きた物に見せる・回 15)
      this.pearl.scale.setScalar(this.pearlBase
        * (1 + 0.05 * Math.sin(t * 3.1) + (this.flash > 0 ? 0.18 : 0)));
      this.glowMat.opacity = this.open * 0.28 + (this.phase2 ? 0.12 : 0)
        + ((this.mode === 'teleA' || this.mode === 'teleC') ? 0.15 : 0);
      // 中の肉と mantle は開いた時だけ現れる (回 15)
      this.mantleMat.opacity = this.open * 0.85;
      this.spotMat.opacity = Math.max(0, this.open) * (0.55 + 0.3 * Math.sin(t * 4.2 + this.phase));
      this.fleshMat.emissiveIntensity = 0.35 + this.open * 0.35
        + ((this.mode === 'teleA' || this.mode === 'teleC') ? 0.3 : 0);

      // 殻の闪光 (弾を弾いた時) と被弾。第 2 形態は殻が割れて常に強く光る (回 16)
      this.shellMat.emissiveIntensity = (this.phase2 ? 0.55 : this.tier === 3 ? 0.32 : 0.22)
        + this.clackT * 8 + (this.flash > 0 ? 1.2 : 0);

      // 大霧貝の霧 (ART): 体のまわりが常に霧で覆れる
      this.ambientT -= dt;
      if (this.ambientT <= 0 && ctx && ctx.particles) {
        this.ambientT = 0.6;
        ctx.particles.mist(p, COLORS.kiri, 2, {
          speed: 0.5, size: 1.2, sizeEnd: 2.6, alpha: 0.25, life: 1.4,
        });
      }
      // 開いた殻からの弱い霧 (回 15): 休んでいる間も「生き物」読ませる
      this.wispT -= dt;
      if (this.wispT <= 0) {
        this.wispT = 0.5;
        if (this.open > 0.5 && this.mode !== 'charge' && ctx && ctx.particles) {
          const ry = this.group.rotation.y;
          ctx.particles.mist(
            { x: p.x + Math.sin(ry) * 2.2, y: 0.9, z: p.z + Math.cos(ry) * 2.2 },
            COLORS.kiri, 1,
            { speed: 0.6, size: 0.8, sizeEnd: 2.0, alpha: 0.22, life: 1.1 });
        }
      }
    } else {
      // 霧になってほどけて沈む (殻は大きく開いてから)
      this.dieT += dt;
      const k = Math.min(this.dieT / 1.2, 1);
      this.open += (1 - this.open) * (1 - Math.exp(-4 * dt));
      this.hinge.rotation.x = -this.open * 0.9;
      p.y -= dt * 0.8;
      this.pearl.visible = true;
      this.pearlMat.emissiveIntensity = 1 + 6 * (1 - k);
      this.shellMat.opacity = 1 - k;
      this.pearlMat.opacity = 1 - k;
      this.glowMat.opacity = 0.3 * (1 - k);
      // 中の物と縁の苔・珊瑚も一緒にほどける (回 15)
      this.fleshMat.opacity = 1 - k;
      this.mantleMat.opacity = (1 - k) * 0.85 * this.open;
      this.spotMat.opacity = (1 - k) * 0.4;
      this.coralMat.opacity = 1 - k;
      this.mossMat.opacity = 1 - k;
      this.group.rotation.z = k * 0.25;
      if (k >= 1) return false;   // 消す合図
    }
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.shellMat.dispose();
    this.pearlMat.dispose();
    this.glowMat.dispose();
    this.fleshMat.dispose();
    this.mantleMat.dispose();
    this.spotMat.dispose();
    this.coralMat.dispose();
    this.mossMat.dispose();
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
}