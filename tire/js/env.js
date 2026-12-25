// 遊びの景色 (RULES 1・ART): 草原の坂・柵・タイヤ・自分の足もとの輪・30 人。
// 坂の高さは絵だけに使う (RULES 1)。地面はどこまで走っても消えない (--120..2000 m の帯)。
import * as THREE from 'three';
import { createPerson } from './person.js';
import { createGameMotion } from './gamemotion.js';
import { createAnimalView } from './animalView.js';
import { createTireFx } from './tirefx.js';
import { createCrowdFx } from './crowdfx.js';
import { makeHeightTable, groundY, crossY, makeRateFn, RATE, D_MIN, D_MAX } from './ground.js';
import { createRing } from './ring.js';
import { createScenery, makeSlopeColorFn } from './scenery.js';
import { createVillage } from './village.js';
import { makeRoadTexture } from './roadtex.js';

const STEP = 1;

function grassTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8cc152';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = i % 2 ? '#a9d36e' : '#7fb54a';
    g.globalAlpha = 0.22;
    const x = Math.random() * 256, y = Math.random() * 256, r = 4 + Math.random() * 14;
    g.beginPath(); g.ellipse(x, y, r, r * 0.6, Math.random() * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 0.16;
  g.strokeStyle = '#5f9438';
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) { // 1 ごとのうすい線 (Tex は 4 m ぶん)
    g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// 坂に沿う帯の geometry。xs = 横の並ぶ場所、yOff = 地面からの高さ。
// colorFn(d, x) があれば頂点色を入れる (A07: 坂の急となだらかを色で見分ける)。
// cross = true の時、地面は谷の坂 (ground.js の crossY) に沿って上がる。
// rate がある時、谷の坂の上げ幅は坂の傾きにしたがう (A07 十三周目)
function ribbon(table, xs, yOff, colorFn, cross, rate) {
  const rows = Math.ceil((D_MAX - D_MIN) / STEP) + 1;
  const pos = new Float32Array(rows * xs.length * 3);
  const uv = new Float32Array(rows * xs.length * 2);
  const col = colorFn ? new Float32Array(rows * xs.length * 3) : null;
  let k = 0, m = 0;
  for (let r = 0; r < rows; r++) {
    const d = D_MIN + r * STEP;
    const y0 = groundY(table, d) + yOff;
    for (let c = 0; c < xs.length; c++) {
      const b = k;
      const y = cross ? y0 + crossY(xs[c], d, rate) : y0;
      const col2 = colorFn ? colorFn(d, xs[c]) : null;
      pos[k++] = xs[c]; pos[k++] = y; pos[k++] = -d;
      uv[m++] = (xs[c] + 48) / 96 * 16; uv[m++] = d / 4;
      if (col) { col[b] = col2.r; col[b + 1] = col2.g; col[b + 2] = col2.b; }
    }
  }
  const idx = [];
  const w = xs.length;
  // 上 (カメラ側) から見える巻き順: (a, b, cc) と (b, dd, cc)。逆だと地面が
  // 裏返して見えず、空が見えていた
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < w - 1; c++) {
      const a = r * w + c, b = a + 1, cc = a + w, dd = cc + 1;
      idx.push(a, b, cc, b, dd, cc);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function scatterStatic(mesh, count, place) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const s = new THREE.Vector3(), pos = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    place(i, pos, e, s);
    q.setFromEuler(e);
    m.compose(pos, q, s);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// 人ごとの色と形 (ART: 30 人は髪の形と色・服の色 (上と下)・帽子の有る無し・
// エプロンやつりズボンの組み合わせで見分ける。となりの人と同じ組み合わせに
// しない → 30 人の組み合わせ全部を一意にする。肌の色もいろいろ。髪の灰色は
// 年を取った人の目印)。スカーフは赤でない (赤は自分だけ)。
const SHIRTS = [0x3a6ea5, 0x5a8a3c, 0xb0713a, 0x7a5aa0, 0x3f8f8a, 0xa85632, 0x4a6a8a, 0x8a8a3a, 0x6a4a6a, 0x2e7d5a];
const PANTS = [0x5a4632, 0x3a3a44, 0x6a5a4a, 0x44506a, 0x554433];
const SKINS = [0xe8b48c, 0xd9a06c, 0xc98a5a, 0xf0c8a0];
const HAIRS = [0x4a3222, 0x2a2118, 0x7a5a3a, 0x9a8a7a, 0x5a4a44, 0xb8b0a4];
const BANDS = [0x2e7d32, 0x2a3a6a, 0x6a4a2a];
// 麦わらの色 (二周目 A03: 後ろから見た時の帽子の見分け。帯は ART の通り緑・紺・茶)
// 四周目: 写真では 4 色も似て見えたので、濃い茶と薄い生成りを足して 6 種に
const STRAWS = [0xd9b45c, 0xc79a45, 0xe3c37e, 0xa9803e, 0x8f6b38, 0xead9a8];
const SCARFS = [0x4a90d9, 0x5aa02e, 0xe0b02e, 0x9a5ab0, 0xe07a3a, 0x3ab0a0, 0x7a8ad0];
const HAIRSTYLES = ['short', 'long', 'ponytail', 'bun'];
// 帽子の形 (八周目 A03): 麦わら・布帽・ニット帽。後ろから見た時の輪郭で
// 見分ける (追っかけカメラの主役)。布地は STRAWS の色、帯と玉は BANDS の色
const HATSTYLES = ['straw', 'straw', 'cap', 'straw', 'beanie', 'cap', 'straw', 'beanie'];
const OUTFITS = ['plain', 'apron', 'overalls'];
const APRONS = [0xf0ead8, 0x7a9ab0, 0xc98a8a, 0x8aa86a];
const SHOES = [0x4a3628, 0x3a3a44, 0x6a4a32];

function combo(i) {
  const outfit = OUTFITS[(i * 2) % 3];
  let hairStyle = HAIRSTYLES[(i * 5 + 2) % 4];
  // Mesh の予算 (RULES 11: 34 個): overalls は +2 なので髪は増えない形に限る
  if (outfit === 'overalls' && (hairStyle === 'ponytail' || hairStyle === 'bun')) hairStyle = 'long';
  return {
    shirt: SHIRTS[i % SHIRTS.length],
    pants: PANTS[(i * 3 + 1) % PANTS.length],
    scarf: SCARFS[(i * 5 + 2) % SCARFS.length],
    skin: SKINS[(i * 7 + 3) % SKINS.length],
    hair: HAIRS[(i * 11 + 5) % HAIRS.length],
    hairStyle,
    hat: (i % 4) !== 3, // 4 人に 1 人は帽子なし (ART: 有る無し)
    hatStyle: HATSTYLES[(i * 5 + 3) % HATSTYLES.length],
    hatBand: BANDS[(i * 2) % BANDS.length],
    // .steps は 6 と互いに素でなくてはいけない (3 だと 2 色しか出ない — 四周目の直し)
    straw: STRAWS[(i * 5 + 1) % STRAWS.length],
    outfit,
    apron: APRONS[(i * 3 + 1) % APRONS.length],
    shoe: SHOES[(i * 5 + 2) % SHOES.length],
  };
}
function comboKey(c) {
  return [c.shirt, c.pants, c.scarf, c.skin, c.hair, c.hairStyle, c.hat, c.hatStyle, c.hatBand, c.straw, c.outfit, c.apron, c.shoe].join(',');
}
// 30 人の組み合わせを一度だけ作る (種つきではない。表示は毎回おなじ)。
// 衝突したら次の番号へずらす → 全部の組み合わせが一意 (となりの人も自動的に違う)。
const LOOKS = (() => {
  const used = new Set();
  const out = [];
  let cand = 0;
  for (let id = 1; id <= 29; id++) {
    while (used.has(comboKey(combo(cand)))) cand++;
    used.add(comboKey(combo(cand)));
    out.push(combo(cand));
    cand++;
  }
  return out;
})();

// 人ごとの走り方 (A03 四周目): 前傾・腕の振り・上下のゆれを人ごとに分ける。
// 位相 (env の黄金比) とは別の irrational を使うので、style の並びに規則が出ない。
// 足は触らない (腰からの IK なのですべらない性質はそのまま。gamemotion の gait)
const frac = (x) => x - Math.floor(x);
// 六周目 (A03): うねり (surge)。走りの勢いを人ごとにゆっくり脈打たせる
// (surgeA = 前傾の脈打つ幅・surgeT = 脈の長さ (m。進んだ距離で進むので
// 止まると止まる)・surgeP = 脈の位相)。群れが全員同じ勢いでなく「なだれが
// 脈打つ」絵になる。足は触らない (すべらない性質はそのまま)
const GAITS = [];
for (let id = 0; id < 30; id++) {
  const k1 = frac(id * 0.6180339887 + 0.13);
  const k2 = frac(id * 0.7548776662 + 0.37);
  const k3 = frac(id * 0.5698402910 + 0.61);
  const k4 = frac(id * 0.7192091489 + 0.21);
  const k5 = frac(id * 0.5412038719 + 0.47);
  const k6 = frac(id * 0.8320102917 + 0.79);
  const lean = 0.07 + 0.09 * k1;
  GAITS.push({
    lean, head: lean * 1.2, swing: 1.15 + 0.4 * k2, bob: 0.85 + 0.35 * k3,
    surgeA: 0.02 + 0.03 * k4, surgeT: 6 + 5 * k5, surgeP: k6,
  });
}
export function personGait(id) { return GAITS[id % 30]; }

export function personLook(id) {
  if (id === 0) return { // 自分: 赤いスカーフ (ART)・麦わら帽子の帯は緑
    // scarfTail: 背中に垂れる尾。追っかけカメラ (後ろ) からでも自分が見える
    shirt: 0x3a6ea5, pants: 0x5a4632, scarf: 0xd94f3d, hat: true, hatBand: 0x2e7d32,
    hairStyle: 'short', outfit: 'plain', scarfTail: true,
  };
  return LOOKS[id - 1];
}

export function createEnv(scene, slopeAt) {
  const table = makeHeightTable(slopeAt);
  const gy = (d) => groundY(table, d);
  // 十三周目 (A07): 谷の坂の上げ幅を坂の傾きにしたがわせる (ground.js の rateFn)。
  // 急 = 谷の壁が高く村が坂を登る絵・なだらか = 開けた草原
  const rate = makeRateFn(slopeAt);

  // 地面 (草の帯) と、真ん中の踏みならした土の道。
  // 地面は坂の傾きで色を変える (A07: なだらか = 明るい黄緑、急 = 乾いた暖色)。
  // 三周目: 帯は x ±48 まで広げ、柵の外 (|x| > 12) は谷の坂に上げる。
  // 遊びの帯の中は高さが変らないので、人・タイヤ・輪の置き場は変らない
  const GX = [-48, -42, -36, -31, -26, -22, -18, -15, -13, -12,
    -9, -6, -3, 0, 3, 6, 9, 12, 13, 15, 18, 22, 26, 31, 36, 42, 48];
  const ground = new THREE.Mesh(
    ribbon(table, GX, 0, makeSlopeColorFn(slopeAt), true, rate),
    new THREE.MeshLambertMaterial({ map: grassTexture(), vertexColors: true })
  );
  ground.receiveShadow = true;
  scene.add(ground);
  // 道の踏みならし (A07 三周目): 真ん中ほど濃い (30 人の足あと)。ふちは明るい。
  // 四周目: 坂の傾きで色を寄せる (急 = 乾いた明るい土、なだらか = しめった緑がかった土)
  const PC = new THREE.Color();
  const pathWear = (d, x) => {
    const w = 0.13 * clamp(1 - Math.abs(x) / 2.0, 0, 1);
    const t = clamp((RATE[slopeAt(d)] - 0.10) / 0.18, 0, 1);
    const r = (1 - w) * (0.97 + 0.19 * t);
    const g = (1 - w * 0.92) * (1.03 - 0.03 * t);
    const b = (1 - w * 0.85) * (0.95 - 0.13 * t);
    return PC.setRGB(r, g, b);
  };
  // 十一周目 (A07): 土の道に canvas の texture (轍と足あとと斑。js/roadtex.js)。
  // 色は white にして texture の地 (#cfae7a) をそのまま乗せる (vertexColors は
  // pathWear の +-10 以内のまま)。uv の切り出しは roadtex が repeat/offset で持つ
  const path = new THREE.Mesh(
    ribbon(table, [-3.2, -1.6, 0, 1.6, 3.2], 0.02, pathWear),
    new THREE.MeshLambertMaterial({ color: 0xffffff, map: makeRoadTexture(), vertexColors: true })
  );
  path.name = 'path';
  path.receiveShadow = true;
  scene.add(path);
  // 道のふちの踏みならした筋 (A07 二周目: 道の輪郭を出し、坂に沿って読ませる)
  const edgeMat = new THREE.MeshLambertMaterial({ color: 0xb8946a });
  for (const [a, b] of [[-3.5, -3.2], [3.2, 3.5]]) {
    const edge = new THREE.Mesh(ribbon(table, [a, b], 0.022), edgeMat);
    edge.receiveShadow = true;
    scene.add(edge);
  }

  // 木の柵 (左右。RULES 1: x = ±12)
  const woodMat = new THREE.MeshLambertMaterial({ color: 0xa8683a });
  const postCount = Math.floor((D_MAX - D_MIN) / 2) + 1;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.75, 0.09), woodMat, postCount * 2);
  let pi = 0;
  scatterStatic(posts, postCount * 2, (i, pos, e, s) => {
    const side = i < postCount ? -12 : 12;
    const d = D_MIN + (i % postCount) * 2;
    pos.set(side, gy(d) + 0.37, -d);
    e.set(0, 0, 0); s.set(1, 1, 1);
  });
  posts.castShadow = true;
  scene.add(posts);
  for (const side of [-12, 12]) {
    for (const [y, w] of [[0.30, 0.07], [0.55, 0.07]]) {
      const rail = new THREE.Mesh(
        ribbon(table, [side - w / 2, side + w / 2], y),
        woodMat
      );
      rail.castShadow = true;
      scene.add(rail);
    }
  }

  // 草の束と野の花は js/scenery.js (六周目 A07: 草の束を坂の傾きに連動させた)

  // 木 (ART: 遠くに丸い丘は js/scenery.js。柵の外と坂の下に置く)
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8a5a34 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x5f9438 });
  // 四周目: 22 → 30 本 (村の木並)
  const treeCount = 30;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 7), trunkMat, treeCount);
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1.3, 10, 8), leafMat, treeCount);
  scatterStatic(trunks, treeCount, (i, pos, e, s) => {
    const d = i * 45 + (i % 5) * 7;
    const x = (i % 2 ? -1 : 1) * (15 + (i % 5) * 4);
    pos.set(x, gy(d) + crossY(x, d, rate) + 0.8, -d);
    e.set(0, 0, 0); s.set(1, 1, 1);
  });
  scatterStatic(leaves, treeCount, (i, pos, e, s) => {
    const d = i * 45 + (i % 5) * 7;
    const x = (i % 2 ? -1 : 1) * (15 + (i % 5) * 4);
    pos.set(x, gy(d) + crossY(x, d, rate) + 2.4, -d);
    e.set(0, 0, 0);
    const k = 0.8 + (i % 6) * 0.12;
    s.set(k, k * 1.1, k);
  });
  leaves.castShadow = true;
  scene.add(trunks, leaves);

  // 坂の世界 (A07・ART): 丘・家と風車・雲・柵の旗と花輪・かかし・土と花。
  // 風車の羽は毎コマ回す (play の中だけ updateAnimals の time で回す)
  const scenery = createScenery(scene, slopeAt, gy);
  // 村の飾り (家と風車とかかしと旗と花輪)。js/village.js
  const village = createVillage(scene, gy, rate);

  // タイヤと その手ごたえ (ART タイヤ・RULES 4)。本体は js/tirefx.js
  const tireFx = createTireFx(scene, gy);

  // 自分の足もとの輪 (ART: 太い白い輪、外に濃い緑のふち。canReach でふちが黄色)
  const { ring, ringEdgeMat, ringPing } = createRing(scene);

  // 30 人 (MOTION 8: 動きの部屋と同じ体と動き)。足の運びの時を人ごとにずらす
  // (ART A03: 30 人が同期しない。黄金比で広げる)。土ぼこり・草の舞いのプールもここ。
  const crowdFx = createCrowdFx(scene);
  const crowd = [];
  for (let id = 0; id < 30; id++) {
    const parts = createPerson(personLook(id));
    parts.person.name = 'person';
    parts.person.userData.id = id;
    scene.add(parts.person);
    // 帽子の大きさと傾きも人ごとに (八周目 A03): 後ろから見た時の帽子の
    // 輪郭と傾きで見分ける。回転は gamemotion が x だけ書くので z/y は残る。
    // 大きさは 0.95..1.08 (転がりプロファイルは帽子を除くので影響無し)
    if (parts.hat.children.length) {
      const hk1 = frac(id * 0.6180339887 + 0.41);
      const hk2 = frac(id * 0.7548776662 + 0.67);
      parts.hat.scale.setScalar(0.95 + 0.13 * hk1);
      parts.hat.rotation.z = (hk2 - 0.5) * 0.12;
      parts.hat.rotation.y = (hk1 - 0.5) * 0.5; // 布帽のはねの向きもずれる
    }
    // うすく描く時のために、この人の全 Mesh を集めておく (RULES 1)
    const meshes = [];
    parts.person.traverse((o) => { if (o.isMesh) meshes.push(o); });
    crowd.push({
      parts, motion: createGameMotion(parts, { phase: (id * 0.6180339887498949) % 1, gait: GAITS[id] }),
      meshes, head: 0, ghost: false, dustT: 0, skidT: 0, prevSt: 'run', gait: GAITS[id],
    });
  }

  // 羊と牛 (RULES 6: 池。MOTION 8: 動きの部屋と同じ体と動き)
  const animalView = createAnimalView(scene);

  // 岩 (RULES 6・10: 全部を 1 つの InstancedMesh にして rocks と名付ける。
  // ART: 岩は青みの灰色 #7d8794 に濃いふち → 下のほうほど暗い頂点色でふちを作る)
  const ROCK_MAX = 800;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  {
    const pos = rockGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.5 + 0.5 * clamp((pos.getY(i) + 1) / 2, 0, 1);
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
    }
    rockGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const rocks = new THREE.InstancedMesh(rockGeo,
    new THREE.MeshLambertMaterial({ color: 0x7d8794, vertexColors: true, flatShading: true }),
    ROCK_MAX);
  rocks.name = 'rocks';
  rocks.castShadow = true;
  rocks.count = 0;
  // 岩は InstancedMesh で、行列は後から入る。three は boundingSphere を 1 回だけ
  // 計算してそれを使わないので、始めの画面 (岩 0 個) で空の球になり、遊んでいる
  // 間ずっと岩が画面から切り捨てられていた (点検: 3.03 秒の画面に岩 0 個)。
  // 切り捨てをやめて、常に表示させる (draw call は 1 個ぶんで余裕がある)。
  rocks.frustumCulled = false;
  scene.add(rocks);
  // 岩の行列 (岩は動かない。数が増えた時だけ作り直す。毎コマ新しい物を作らない)
  const rm = new THREE.Matrix4(), rq = new THREE.Quaternion(), re = new THREE.Euler();
  const rp = new THREE.Vector3(), rs = new THREE.Vector3();
  let rockCount = -1;
  function updateRocks(list) {
    const n = Math.min(list.length, ROCK_MAX);
    if (n === rockCount) return;
    rockCount = n;
    rocks.count = n;
    for (let i = 0; i < n; i++) {
      const rock = list[i];
      rp.set(rock.x, gy(rock.d) + rock.r * 0.45, -rock.d); // 地面に少し埋める
      re.set(rock.id * 0.9, rock.id * 1.7, rock.id * 0.5); // 形は id で決める (種つき)
      rq.setFromEuler(re);
      rs.set(rock.r, rock.r * 0.85, rock.r);
      rm.compose(rp, rq, rs);
      rocks.setMatrixAt(i, rm);
    }
    rocks.instanceMatrix.needsUpdate = true;
  }

  return {
    groundY: gy,
    // 坂の傾き (0.10..0.28・6 m かけてなめらか)。十四周目 (A03): 人が坂に
    // 沿って傾く所 (game.js / screens.js の pitch) から読む
    rate,
    tire: tireFx.tire, wheel: tireFx.wheel, streak: tireFx.streak, tireFx,
    ring, ringEdgeMat, ringPing, crowd, crowdFx, rocks, updateRocks,
    // gy (地面の高さ) を bind して渡す。渡さないと同じ「動物が出た刻み」に
    // "gy is not a function" で絵が止まった (点検: 羊が画面に来なかった)。
    // 風車の羽 (scenery) もここで time を渡して回す (game.js は 400 目なので)
    updateAnimals: (list, time) => {
      scenery.update(time);
      village.update(time);
      animalView.updateAnimals(list, time, gy, rate);
    },
    toWorld(x, d) { return { x, y: gy(d), z: -d }; },
  };
}