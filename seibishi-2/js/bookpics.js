// 095a: ロボ帳の札の絵 (js/bookpics.js)。
//   遊びの中と同じ形 (js/view/kinds/ と js/view/bosses/ の体を作る関数) を、
//   小さな別の場面 (Scene) に 1 体だけ置いて、128 × 128 で 1 回だけ描き、
//   canvas.toDataURL() の絵にして覚えておく (js/bookui.js が札に出す)。
//   WebGLRenderer は今ある物を使う (js/view.js が setBookRenderer で渡す。
//   新しく作らない)。描いた後は、大きさ・ピクセル比・背景の色を必ず元に戻す。
//   1 回の呼びで 1 体だけ作る (一度に 19 体は作らない)。板を開いた時に始める。
//   カメラはななめ前 (正面から 25 度・上から 20 度)。体の高さは札の 85% に入れる。
//   金のゴツ (kin) はゴツの形で体の色 #ffc21f (js/view/events/kin.js の金の色)。
//   096d: 頭のねじの束も begin / end する (遊びと同じ。js/view/kinds/index.js)。
//     カメラの高さはねじの束の实例 (instance) も入れた Box3 で計算する。
//     足は両方とも床についている時刻 (足の束の y の和が最も小さい時刻) で描く。
//     描いた絵は 2D canvas に写して、背景色の点の alpha を 0 にする。
//     まだの物 (sil) は残った点を #8f7f58 の 1 色にする (filter は使わない)。
//   遊びの計算 (js/sim/) も、遊びの場面も変えない。
import * as THREE from 'three';
import { Batch } from './view/kit.js';
import { boltGeo } from './view/kinds/bolt.js';
import { KINDS } from './sim/kinds/index.js';
import koroMod from './view/kinds/koro.js';
import haneMod from './view/kinds/hane.js';
import gotsuMod from './view/kinds/gotsu.js';
import donMod from './view/kinds/don.js';
import bakuMod from './view/kinds/baku.js';
import baraMod from './view/kinds/bara.js';
import bisMod from './view/kinds/bis.js';
import moguMod from './view/kinds/mogu.js';
import tateMod from './view/kinds/tate.js';
import naoMod from './view/kinds/nao.js';
import midMod from './view/bosses/mid.js';
import lastMod from './view/bosses/last.js';
import ikariMod from './view/bosses/ikari.js';
import taishoMod from './view/bosses/taisho.js';
import taabinMod from './view/bosses/taabin.js';
import dekakoroMod from './view/bosses/dekakoro.js';
import dekatateMod from './view/bosses/dekatate.js';
import dekamoguMod from './view/bosses/dekamogu.js';

// 種ごとの体を作る関数 (js/view/kinds/ と js/view/bosses/)。
const KIND_MODS = {
  koro: koroMod, hane: haneMod, gotsu: gotsuMod, don: donMod, baku: bakuMod,
  bara: baraMod, bis: bisMod, mogu: moguMod, tate: tateMod, nao: naoMod,
};
const BOSS_MODS = {
  mid: midMod, last: lastMod, ikari: ikariMod, taisho: taishoMod,
  taabin: taabinMod, dekakoro: dekakoroMod, dekatate: dekatateMod, dekamogu: dekamoguMod,
};

// 096f: 大物 (BOSS_MODS) の絵は Box3 を使わない。くさりのいかり・足もとの輪・
//   予告の印などは体からはなれていて、Box3 が大きくなるため体 が小さく見える為。
//   カメラは KINDS[id].r の数で決める: まん中の高さ cy = r * 1.15・見える高さ
//   h = r * 3.0・cx = cz = 0・はば w = r * 3.0。
//   頭のねじか足が切れる・体が札の 7 割より小さい id だけの数を FRAME に書く。
//   097f: 絵のはしが切れる id を hMul / cyMul で直す (倍数だけ。計算は変えない)。
//     コンテナ大将: 背中の箱の上が切れる → h 1.3 倍・まん中 cy を少し上へ。
//     つかみクレーン: 左のうでの先が切れる → h 1.2 倍。
//     大かまど: 左右のこぶしが切れそう → h 1.12 倍。
//   点検は test/book-test.mjs の FRAME の数。
export const FRAME = {
  taisho: { hMul: 1.3, cyMul: 1.2 },
  mid: { hMul: 1.2 },
  last: { hMul: 1.12 },
};

// 札の絵 1 体分の、見せかけの敵 (e) と sim。前は +z を向く (主人公は +z の遠く)。
// 描きの関数が読む欄だけを、無害な値で埋める (遊びの sim は作らない)。
function mkFake(kind, r) {
  return {
    id: 991, kind, x: 0, z: 0, r,
    hp: 1, max: 1, st: 'walk', stT: 0,
    vx: 0, vz: 0, hitT: 0, jetT: 0, gold: false,
    face: 0, guardT: 0, link: null, march: null,
    ax: 0, az: 0, dir: 0, stuck: 0, ring: 0, sumT: 0,
    spin: 0, rollA: 0, shrinkT: 0, dx: 0, dz: 0,
  };
}
function mkSim(e) {
  return { player: { x: 0, z: 10 }, enemies: [e], event: null, freeze: 0 };
}

// 使い回しの一時変数 (足の時刻と Box3 の広げ用にだけ使う)。
const _fm = new THREE.Matrix4();
const _fb = new THREE.Box3();
const _pv = new THREE.Vector3();
const _pq = new THREE.Quaternion();
const _ps = new THREE.Vector3();

// 足の束の实例の y の和 (両足が床についている時が最も小さい)。
function footSum(feet) {
  let sum = 0;
  for (let i = 0; i < feet.body.count; i++) {
    feet.body.getMatrixAt(i, _fm);
    sum += _fm.elements[13];
  }
  return sum;
}

// 096d: 歩きは途中の形で片方の足が上がる為、両足とも床についている時刻を選ぶ。
//   足の束 (legs / feet) が無い・实例が 2 本未満の robot はそのままの時刻 (base)。
function footTime(mod, bundle, e, sim, base) {
  const feet = bundle.legs || bundle.feet;
  if (!feet || !feet.body) return base;
  bundle.bolt.begin();
  mod.begin(bundle);
  mod.draw(bundle, e, base, sim);
  mod.end(bundle);
  if (feet.body.count < 2) return base;
  let best = base;
  let bestSum = footSum(feet);
  for (let t = base - 1.5; t <= base + 1.5 + 1e-9; t += 0.01) {
    bundle.bolt.begin();
    mod.begin(bundle);
    mod.draw(bundle, e, t, sim);
    mod.end(bundle);
    const sum = footSum(feet);
    if (sum < bestSum - 1e-6) { bestSum = sum; best = t; }
  }
  return best;
}

// 敵の絵 (js/view/kinds/)。頭のねじ (bolt.js の束) も一緒に付ける。
function buildKindPic(mod, scene) {
  const kind = mod.id;
  const e = mkFake(kind, KINDS[kind].r);
  const sim = mkSim(e);
  const bundle = mod.build(scene);
  bundle.bolt = new Batch(scene, boltGeo(), { max: 4, line: 0.09, shadow: false });
  // 096d: 両足が床についている時刻で描く (足の無い robot は 0.4 のまま)。
  const t = footTime(mod, bundle, e, sim, 0.4);
  // 096d: ねじの束は遊びと同じ begin / end (js/view/kinds/index.js 104・143 行)。
  //   footTime は束を終えた所で残す為、最後の描きでは begin からやり直す。
  bundle.bolt.begin();
  mod.begin(bundle);
  mod.draw(bundle, e, t, sim);
  mod.end(bundle);
  bundle.bolt.end();
  // 096f: コロの足は前後に大きく開く為、後ろの足が体にかくれて 1 本に見える。
  //   コロだけ、mod.draw の後に足を左右に置き直す (数は js/view/kinds/koro.js と同じ)。
  if (kind === 'koro' && bundle.legs && bundle.legs.body.count >= 2) {
    const im = bundle.legs.body;
    im.getMatrixAt(0, _fm);
    _fm.decompose(_pv, _pq, _ps);
    const s = _ps.x;
    const tint = im.instanceColor ? im.instanceColor.getX(0) : 1;
    bundle.legs.begin();
    bundle.legs.put(-0.46 * s, 0.16 * s, 0, 0, 0, 0, s, s, s, 0, tint);
    bundle.legs.put(0.46 * s, 0.16 * s, 0, 0, 0, 0, s, s, s, 0, tint);
    bundle.legs.end();
  }
  return { e, bundle };
}

// 大物の絵 (js/view/bosses/)。
// 096f: 出てくる時 (上から落ちる・海からはい上がる) は絵の姿ではない。
//   1 回目で t0 を決めてから、t = 3.0 (歩き) の時刻でもう 1 回描く。
function buildBossPic(mod, scene) {
  const kind = mod.id;
  const e = mkFake(kind, KINDS[kind].r);
  const sim = mkSim(e);
  const bundle = mod.build(scene);
  mod.draw(bundle, e, 0.4, sim);
  mod.draw(bundle, e, 3.4, sim);
  return { e, bundle };
}

// --- 金のゴツ (kin): ゴツの形で、体を金にする ---
// ゴツの紫 → 金の色 (js/view/events/kin.js の色とほぼ同じ。体は #ffc21f)。
const GOLD_PAIRS = [
  [0x7b57d6, 0xffc21f],   // 胴 → 体 (たのまれた色)
  [0x4a3a66, 0xcf9200],   // 腰・足 → 濃い金
  [0x6844c6, 0xf0b400],   // 肩
  [0x9a7bea, 0xffd34d],   // 頭
  [0x5a3bb0, 0xe8ac00],   // こぶし
  [0x3d2690, 0xb57e00],   // まゆ
  [0xffd02e, 0xfff0a8],   // 胸の板 → 明るい金
].map(([from, to]) => [new THREE.Color(from), new THREE.Color(to)]);

function goldify(geo) {
  const col = geo.attributes.color;
  if (!col) return;
  for (let i = 0; i < col.count; i++) {
    const r = col.getX(i), g = col.getY(i), b = col.getZ(i);
    for (const [from, to] of GOLD_PAIRS) {
      if (Math.abs(from.r - r) < 1e-3 && Math.abs(from.g - g) < 1e-3 &&
          Math.abs(from.b - b) < 1e-3) {
        col.setXYZ(i, to.r, to.g, to.b);
        break;
      }
    }
  }
  col.needsUpdate = true;
}

function buildKinPic(scene) {
  const { e, bundle } = buildKindPic(gotsuMod, scene);
  goldify(bundle.body.body.geometry);
  goldify(bundle.fists.body.geometry);
  goldify(bundle.legs.body.geometry);
  return { e, bundle };
}

// id → 体を作る関数 (19 個ぜんぶある。test/book-test.mjs が点検する)。
export const BOOK_PIC_BUILDERS = {};
for (const id in KIND_MODS) {
  BOOK_PIC_BUILDERS[id] = (scene) => buildKindPic(KIND_MODS[id], scene);
}
for (const id in BOSS_MODS) {
  BOOK_PIC_BUILDERS[id] = (scene) => buildBossPic(BOSS_MODS[id], scene);
}
BOOK_PIC_BUILDERS.kin = (scene) => buildKinPic(scene);

// --- 描く所 (今ある renderer を借りる。1 回に 1 体) ---
let renderer = null;
export function setBookRenderer(r) { renderer = r || null; }

const cache = new Map();   // 'id|px|bg' → dataURL (null も覚えておいて、二度と描かない)

// 作った絵だけ返す (作らない。札の並べ替えや毎フレームの更新用)。
export function peekPic(id, px = 128, bg = 0xcdb67d, sil = false) {
  const u = cache.get(id + '|' + px + '|' + bg + '|' + (sil ? 1 : 0));
  return u == null ? null : u;
}

// 1 体の絵を作って返す (dataURL)。renderer が無い・作れない時は null。
//   sil = まだ会っていない物: 背景をすかして、残った点を #8f7f58 の 1 色にする。
export function bookPic(id, px = 128, bg = 0xcdb67d, sil = false) {
  if (!renderer) return null;
  const key = id + '|' + px + '|' + bg + '|' + (sil ? 1 : 0);
  if (cache.has(key)) return cache.get(key);
  let url = null;
  try { url = renderPic(id, px, bg, sil); } catch (err) { console.warn('bookpic', id, err); }
  cache.set(key, url);
  return url;
}

const _v2 = new THREE.Vector2();
const _cc = new THREE.Color();

function renderPic(id, px, bg, sil) {
  const build = BOOK_PIC_BUILDERS[id];
  if (!build) return null;
  const r = renderer;
  // 今の大きさと背景の色を覚えておく (描いた後に必ず戻す)。
  r.getSize(_v2);
  const w0 = _v2.x, h0 = _v2.y;
  const pr0 = r.getPixelRatio();
  r.getClearColor(_cc);
  const a0 = r.getClearAlpha();

  // 小さな別の場面。昼の光は js/view/lights.js と同じ色と強さ (影は付けない)。
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  scene.add(new THREE.HemisphereLight(0xeef6ff, 0xd9cdb8, 1.55));
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.9);
  sun.position.set(-3, 7, 4);
  scene.add(sun);
  const built = build(scene);

  // カメラ: ななめ前 (正面から 25 度・上から 20 度)。
  // 体の高さ (頭のねじを含む) が札の 85% になる距離から置く。
  // 096f: 大物は Box3 を使わず、FRAME と KINDS[id].r の数で決める。
  let cx, cy, cz, h, w;
  if (id in BOSS_MODS) {
    const r = KINDS[id].r;
    const f = FRAME[id] || {};
    cy = f.cy != null ? f.cy : r * 1.15 * (f.cyMul || 1);
    h = f.h != null ? f.h : r * 3.0 * (f.hMul || 1);
    cx = 0; cz = 0;
    w = r * 3.0;
  } else {
    // 096d: Box3 は实例の行列を見ない為、頭のねじの束の实例でも広げる。
    const box = new THREE.Box3().setFromObject(scene);
    if (built && built.bundle && built.bundle.bolt) {
      const im = built.bundle.bolt.body;
      const geo = im.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, _fm);
        _fb.copy(geo.boundingBox).applyMatrix4(_fm);
        box.union(_fb);
      }
    }
    h = Math.max(0.001, box.max.y - box.min.y);
    w = Math.max(0.001, Math.max(box.max.x - box.min.x, box.max.z - box.min.z));
    cx = (box.min.x + box.max.x) / 2;
    cy = (box.min.y + box.max.y) / 2;
    cz = (box.min.z + box.max.z) / 2;
  }
  const fov = 35 * Math.PI / 180;
  const t = Math.tan(fov / 2);
  const dist = Math.max((h / 2) / (t * 0.85), (w / 2) / (t * 0.92));
  const az = 25 * Math.PI / 180, el = 20 * Math.PI / 180;
  const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 300);
  cam.position.set(
    cx + Math.sin(az) * Math.cos(el) * dist,
    cy + Math.sin(el) * dist,
    cz + Math.cos(az) * Math.cos(el) * dist);
  cam.lookAt(cx, cy, cz);

  r.setPixelRatio(1);
  r.setSize(px, px, false);
  r.render(scene, cam);
  // 096d: 2D canvas に写して、背景色に近い点の alpha を 0 にする。
  //   まだの物は残った点を #8f7f58 の 1 色にする (形だけが見える)。
  const url = processCanvas(r.domElement, bg, sil);

  // 元に戻す: 大きさ・ピクセル比・背景の色。作った場面は捨てる。
  r.setPixelRatio(pr0);
  r.setSize(w0, h0);
  r.setClearColor(_cc, a0);
  disposeScene(scene);
  return url;
}

// 096d: 描いた canvas を 2D canvas に写して加工する。
//   背景色 (bg) と赤・緑・青の差がどれも 6 以内の点の alpha を 0 にする。
//   sil の時は残った点を全部 #8f7f58 の 1 色にする。
function processCanvas(canvas, bg, sil) {
  const w = canvas.width, h = canvas.height;
  const c2 = document.createElement('canvas');
  c2.width = w; c2.height = h;
  const g = c2.getContext('2d');
  g.drawImage(canvas, 0, 0);
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const br = (bg >> 16) & 255, bc = (bg >> 8) & 255, bb = bg & 255;
  for (let i = 0; i < d.length; i += 4) {
    if (Math.abs(d[i] - br) <= 6 && Math.abs(d[i + 1] - bc) <= 6 &&
        Math.abs(d[i + 2] - bb) <= 6) {
      d[i + 3] = 0;
    } else if (sil) {
      d[i] = 0x8f; d[i + 1] = 0x7f; d[i + 2] = 0x58;
    }
  }
  g.putImageData(img, 0, 0);
  return c2.toDataURL('image/png');
}

// 作った場面を片づける (共用の材料 toon()/lineMat() は触らない)。
function disposeScene(scene) {
  scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.isInstancedMesh && o.dispose) o.dispose();
    if (!o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) if (m && !m.userData.shared) m.dispose();
  });
}