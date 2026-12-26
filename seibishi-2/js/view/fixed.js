// 直ったロボの絵 (021a): ねじが外れて、にっこり笑って、きらっと帰る。
// 039: 種類ごとの表 (def・ねじの大きさと頭の高さ) は js/view/kinds/index.js の
//   FIXED から作る。表に 1 行足せば「直った絵」も出る。今の 4 種の見た目と数は変えない。
// 055: split: true の種 (bara) はにっこりの体を持たない。直ったら「ねじが飛び・
//   輪 2 つが横へ転がって (0.4 秒で消える)・レモン色の星 (0.15 秒)」を出し、
//   3 体のミニがはじけ出る (はじき出しは sim が行い、絵は js/view/kinds/mini.js)。
// S.pops (直った 1 体につき 1 つ) を見て、見た事のない物だけを自分の表 (最大 120・
// 足りない時は古い物から使い回す) に写す。見た事は WeakSet で覚える。S には何も書かない。
// 1 体の動き (T = 直ってからの秒。向きはいつもカメラの方 yaw = 0):
//   0〜0.12 のびる → 0.12〜0.47 ぴょんと上へ 0.9 × r はねながら 1 回転・しぼむ →
//   0.47〜0.65 「きらっ」の星 (白・その後ろに 1.35 倍の黄色)。60 体より多い時は星を出さない。
// 外れたねじ: T = 0 に頭の上から、上へ 7.5・下へ引く力 22・横へ 1.6 (番号から決まる角度)・
//   1 秒に 3 回転で飛び、床まで落ち、床で 0.12 秒で小さくなる (kinds/bolt.js の束に足す)。
// 大物 (mid・last) は入れない。syncFixed は syncKinds の後に呼ぶ (ねじの束をここで終える)。
import * as THREE from 'three';
import { Batch } from './kit.js';
import { putBolt } from './kinds/bolt.js';
import { mergeGeoms } from './geom.js';
import { FIXED } from './kinds/index.js';
import { rollRingGeo } from './kinds/bara.js';   // 055: 分かれた時に転がる輪
import { isBoss } from '../sim/kinds/roles.js';   // 043b: 大物の見分けは 1 か所から

const MAX = 120;            // 自分の表の上限 (S.pops と同じ)
const T_STRETCH = 0.12;     // のびる
const T_HOP = 0.35;         // はねる・回る・しぼむ
const STAR_AT = 0.47;       // 「きらっ」の始まり
const STAR_LEN = 0.18;      // 「きらっ」の長さ
const T_END = 0.65;         // 体と星が消える
const STAR_MAX = 60;        // これより多い時は星を出さない
const BOLT_UP = 7.5;        // ねじ: 上への初めの速さ
const BOLT_G = 22;          // ねじ: 下へ引く力
const BOLT_SIDE = 1.6;      // ねじ: 横への速さ
const BOLT_SPIN = Math.PI * 6;   // ねじ: 1 秒に 3 回転
const BOLT_SHRINK = 0.12;   // ねじ: 床でのびる時間
const GOLDEN = 2.399963;    // 金色の角 (ねじの横の向きは 1 体の番号から決める)

// ねじの大きさ (各種類の putBolt の大きさと同じ) × 0.85 と、頭の高さ (体の倍率)。
// 039: js/view/kinds/index.js の FIXED 表から作る (種類ごとの 1 行)。
const BOLT_SZ = {};
const BOLT_Y = {};
for (let i = 0; i < FIXED.length; i++) {
  BOLT_SZ[FIXED[i].mod.id] = FIXED[i].boltSz;
  BOLT_Y[FIXED[i].mod.id] = FIXED[i].boltY;
}

// 055: 分かれる種 (bara)。この種の直った絵はにっこりの体ではなく、
//   転がる輪 2 つとレモン色の星 (下の描く処)。
const SPLIT = {};
for (let i = 0; i < FIXED.length; i++) {
  if (FIXED[i].split) SPLIT[FIXED[i].mod.id] = true;
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qz = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ZAX = new THREE.Vector3(0, 0, 1);

export function buildFixed(scene) {
  const F = {
    seen: new WeakSet(),   // 見た事のある S.pops の物
    list: [],              // 自分の表 (古い順ではない。start で老若を比べる)
    n: 0,                  // 直した数の通し番号 (ねじの向き)
    cam: null,             // view.js が置く (星はカメラの方へ向ける)
    batches: [],           // にっこりした体 4 種 (1 種 1 束・最大 120)
    byKind: {},
    starW: null,           // 「きらっ」の星 (白)
    starY: null,           //            その後ろ (1.35 倍の黄色)
    starL: null,           // 055: レモン色の星 (bara が分かれる時)
    rings: null,           // 055: 分かれた時に横へ転がる輪 (bara)
    byFly: {},             // 076: 直った時に飛び去る盾 (タテ)。種ごとの束
  };
  const defs = [];
  for (let i = 0; i < FIXED.length; i++) {
    if (FIXED[i].split) continue;   // 055: 分かれる種はにっこりの体を持たない。
    defs.push([FIXED[i].mod.id, FIXED[i].mod.happyGeo(), FIXED[i].max]);
  }
  for (let i = 0; i < defs.length; i++) {
    const b = new Batch(scene, defs[i][1], { max: defs[i][2], line: 0.06 });
    F.byKind[defs[i][0]] = b;
    F.batches.push(b);
  }
  // 076: healGeo のある種 (タテ) — 直った時に盾がくるくる回って外へ飛び去る。
  for (let i = 0; i < FIXED.length; i++) {
    const m = FIXED[i].mod;
    if (typeof m.healGeo === 'function') {
      F.byFly[m.id] = new Batch(scene, m.healGeo(), { max: FIXED[i].max, line: 0.06 });
      F.batches.push(F.byFly[m.id]);
    }
  }
  // 055: 分かれた時に転がる輪 (bara 1 体につき 2 個)。
  let ringMax = 0;
  for (let i = 0; i < FIXED.length; i++) {
    if (FIXED[i].split) ringMax += FIXED[i].max * 2;
  }
  if (ringMax > 0) {
    F.rings = new Batch(scene, rollRingGeo(), { max: ringMax, line: 0.04 });
    F.batches.push(F.rings);
  }
  // 「きらっ」の星: 先が 4 つの星 (細い棒 2 本を十字に)。足し算の合成。
  // 029c: 大きさは 1.7 倍・線の太さは 2.2 倍。
  const starGeo = mergeGeoms([
    { g: new THREE.BoxGeometry(1.7, 0.264, 0.03) },
    { g: new THREE.BoxGeometry(1.7, 0.264, 0.03), m: new THREE.Matrix4().makeRotationZ(Math.PI / 2) },
  ]);
  const mkStar = (color) => {
    const im = new THREE.InstancedMesh(starGeo,
      new THREE.MeshBasicMaterial({
        color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }), MAX);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
    return im;
  };
  F.starY = mkStar(0xffe98a);   // 後ろ (先に描いてうしろに見える)
  F.starW = mkStar(0xffffff);
  F.starL = mkStar(0xd9f04a);   // 055: レモン色の星 (bara が分かれる時)
  return F;
}

export function syncFixed(F, sim, now, bolt) {
  // --- 1) 見た事のない物だけを自分の表に写す (S には書かない) ---
  const pops = sim.pops;
  if (pops != null) {
    for (let i = 0; i < pops.length; i++) {
      const q = pops[i];
      if (F.seen.has(q)) continue;
      F.seen.add(q);
      if (isBoss(q.kind)) continue;   // 大物は入れない
      // 場所を探す (満杯の時は古い物から使い回す)。
      let en = null;
      if (F.list.length < MAX) {
        en = { start: 0, kind: '', x: 0, z: 0, r: 0, a: 0, y0: 0, bsz: 0, tLand: 0, life: 0, split: false };
        F.list.push(en);
      } else {
        let oi = 0;
        for (let j = 1; j < F.list.length; j++) {
          if (F.list[j].start < F.list[oi].start) oi = j;
        }
        en = F.list[oi];
      }
      F.n++;
      en.start = now;
      en.kind = q.kind;
      en.x = q.x;
      en.z = q.z;
      en.r = q.r;
      en.a = F.n * GOLDEN;
      en.split = SPLIT[q.kind] === true;   // 055: 分かれる種か
      en.bsz = (BOLT_SZ[q.kind] != null ? BOLT_SZ[q.kind] : 0.9) * q.r * 0.85;
      en.y0 = (BOLT_Y[q.kind] != null ? BOLT_Y[q.kind] : 2.0) * q.r;
      // 床まで落ちる時刻 (y0 + 7.5t − 11t² = 0.30 × ねじの大きさ)。
      const yLand = 0.30 * en.bsz;
      en.tLand = (BOLT_UP + Math.sqrt(BOLT_UP * BOLT_UP + 2 * BOLT_G * (en.y0 - yLand))) / BOLT_G;
      en.life = Math.max(T_END, en.tLand + BOLT_SHRINK);
    }
  }

  // --- 2) 終えた物を捨てる (その場で前側を詰める) ---
  let w = 0;
  for (let i = 0; i < F.list.length; i++) {
    const en = F.list[i];
    if (now - en.start <= en.life) F.list[w++] = en;
  }
  F.list.length = w;

  // --- 3) 星を出してよいか (多い時は出さない) ---
  let nAct = 0;
  for (let i = 0; i < F.list.length; i++) {
    if (now - F.list[i].start < T_END) nAct++;
  }
  const wantStar = nAct <= STAR_MAX && F.cam != null;

  // --- 4) 描く ---
  for (let i = 0; i < F.batches.length; i++) F.batches[i].begin();
  let nStar = 0;
  let nStarL = 0;
  for (let i = 0; i < F.list.length; i++) {
    const en = F.list[i];
    const T = now - en.start;
    const r = en.r;
    // 外れたねじ (解析的に。床まで落ちて 0.12 秒でしぼむ)。
    if (T <= en.tLand) {
      const by = en.y0 + BOLT_UP * T - 0.5 * BOLT_G * T * T;
      putBolt(bolt, en.x + Math.cos(en.a) * BOLT_SIDE * T, by,
        en.z + Math.sin(en.a) * BOLT_SIDE * T, 0, 0, 0, en.bsz, T * BOLT_SPIN);
    } else if (T <= en.tLand + BOLT_SHRINK) {
      const k = 1 - (T - en.tLand) / BOLT_SHRINK;
      putBolt(bolt, en.x + Math.cos(en.a) * BOLT_SIDE * en.tLand, 0.30 * en.bsz,
        en.z + Math.sin(en.a) * BOLT_SIDE * en.tLand, 0, 0, 0, en.bsz * k, en.tLand * BOLT_SPIN);
    }
    // にっこりした体 (向きはいつもカメラの方 yaw = 0)。
    const b = F.byKind[en.kind];
    // 076: タテ — 盾がくるくる回って外へ飛び、最後の 30% でしぼむ (0.55 秒)。
    const fb = F.byFly[en.kind];
    if (fb != null && T <= 0.55) {
      const u = T / 0.55;
      const dist = 2.2 * r * u;
      const k = u > 0.7 ? (1 - u) * 3.3333 : 1;
      _m.makeTranslation(en.x + Math.cos(en.a) * dist,
        0.72 * r + 1.4 * r * u - 1.8 * r * u * u,
        en.z + Math.sin(en.a) * dist);
      _m2.makeRotationY(-en.a); _m.multiply(_m2);
      _m2.makeRotationX(u * Math.PI * 4); _m.multiply(_m2);
      _m2.makeScale(r * k, r * k, r * k); _m.multiply(_m2);
      fb.putM(_m, 0, 1);
    }
    if (en.split) {
      // 055: bara が分かれる絵 — 輪 2 つが横へ転がる (0.4 秒で消える) と
      // レモン色の星 (0.15 秒)。3 体のミニのはじけ出は sim が行い、
      // 絵は js/view/kinds/mini.js が描く。
      if (T <= 0.4 && F.rings != null) {
        const RU = T / 0.4;
        for (let j = 0; j < 2; j++) {
          const y0 = (j === 0 ? 1.52 : 2.46) * r;
          const a = en.a + j * Math.PI;
          const dist = 3 * r * T;
          // 最後の 25% でしぼんで消える。
          const k = RU > 0.75 ? (1 - RU) * 4 : 1;
          _m.makeTranslation(en.x + Math.cos(a) * dist,
            y0 + (0.5 * r - y0) * RU, en.z + Math.sin(a) * dist);
          _m2.makeRotationY(-a); _m.multiply(_m2);
          _m2.makeRotationX(RU * Math.PI * 3); _m.multiply(_m2);
          _m2.makeScale(r * k, r * k, r * k); _m.multiply(_m2);
          F.rings.putM(_m, 0, 1);
        }
      }
      if (T <= 0.15 && F.cam != null && nStarL < MAX) {
        _p.set(en.x, 1.5 * r, en.z);
        _m2.lookAt(F.cam.position, _p, UP);
        _q.setFromRotationMatrix(_m2);
        _s.set(r * 1.3, r * 1.3, 1);
        _m.compose(_p, _q, _s);
        F.starL.setMatrixAt(nStarL, _m);
        nStarL++;
      }
    } else if (T < T_STRETCH) {
      // その場で、のびる (高さ 1 + 0.28 × sin(πu)・はば 1 − 0.14 × sin(πu))。
      const u = T / T_STRETCH;
      const sn = Math.sin(Math.PI * u);
      if (b != null) {
        b.put(en.x, 0, en.z, 0, 0, 0,
          r * (1 - 0.14 * sn), r * (1 + 0.28 * sn), r * (1 - 0.14 * sn), 0, 1);
      }
    } else if (T < STAR_AT) {
      // ぴょんと上へ 0.9 × r まで上がながら 1 回転 (yaw 0 → 2π)・大きさは 1 → 0 (1 − u³)。
      const u = (T - T_STRETCH) / T_HOP;
      const h = 0.9 * r * u;
      const k = 1 - u * u * u;
      if (b != null) b.put(en.x, h, en.z, Math.PI * 2 * u, 0, 0, r * k, r * k, r * k, 0, 1);
    } else if (T < T_END && wantStar) {
      // 「きらっ」: 先が 4 つの細い星。大きさ 0.2 → 1.0 → 0 (r を掛ける)・45 度回る。
      const u = (T - STAR_AT) / STAR_LEN;
      const f = u < 0.5 ? 0.2 + 1.6 * u : 2.0 - 2.0 * u;
      const s = r * f;
      _p.set(en.x, 1.0 * r, en.z);
      _m2.lookAt(F.cam.position, _p, UP);
      _q.setFromRotationMatrix(_m2);
      _qz.setFromAxisAngle(ZAX, u * Math.PI / 4);
      _q.multiply(_qz);
      _s.set(s, s, 1);
      _m.compose(_p, _q, _s);
      F.starW.setMatrixAt(nStar, _m);
      _s.set(s * 1.35, s * 1.35, 1);
      _m.compose(_p, _q, _s);
      F.starY.setMatrixAt(nStar, _m);
      nStar++;
    }
  }
  for (let i = 0; i < F.batches.length; i++) F.batches[i].end();
  F.starW.count = nStar;
  F.starY.count = nStar;
  F.starW.instanceMatrix.needsUpdate = true;
  F.starY.instanceMatrix.needsUpdate = true;
  F.starL.count = nStarL;   // 055
  F.starL.instanceMatrix.needsUpdate = true;
  // ねじの束は syncKinds が一度終えている。飛ばしたねじを足して、ここで終め直す。
  bolt.end();
}