// お菓子の形と色 (ART: 5 種類・形も色も全部違う・こげ茶のふち)。main.js から分けた物。
// 回 23 (A01): 丸みのある立体。回 34 (2 周目): 焼き菓子らしい立体に作り直した。
// 回 45 (3 周目): 焼き色ぶち・砂糖の粒・焼けた側面を足した。
// 回 56 (4 周目): **ふちと飾りを「測って」一段良くした** — 前回のふち (本体を少し
//   大きくして後ろに置く) は 0.5〜2 px しか出ず、写真では「かすかな線」だった。
//   - ふちを 2〜3 px 揃えた: 本体の boundingBox から軸ごとの拡大比を計算する
//     (pad 2.5 px)。三角・四角・エクレアは 1 px 台から 2.5 px へ。
//   - ドーナツのふちを「うすい輪の面」にした ( torus を後ろに置くと前面が隆起して
//     生地を隠す為): 外 23・内 19 の輪の面 → 生地 20.5 の外に 2.5 px のこげ茶。
//     穴 (内 6.5) は地が見えるまま (前の版は輪の torus が穴の中に写っていた)。
//   - ドーナツの生地基の輪を見せる: アイシングを 5.6 → 5.2 にして生地 1.8 px を出す。
//   - 星の白い砂糖のふちを見せる: 本体 17・砂糖 19.5・こげ茶 23 (角 5 つ)。
//     前の版は 1.5 px の白が地 (クリーム) に埋れて見えていなかった。
//     こげ茶のふちの内の半径 12 で、角の間 (へこみ) もこげ茶が写る。
//   - 立体を丸く: 三角・四角のべベル 2.5 → 3 (形は 1 マスの 80〜92% のまま)。
//   飾りは ART の表の物 (粒 5・帯・格子・砂糖のふち・ななめ 3 本) のまま。
//   となりとのすき間を空ける (全部 46 px 以下 = すき間 4 px 以上)。顔は付けない。
// 回 67 (5 周目): **飾りを「印刷された棒」から「絞った線」にした** — 前の版の帯・
//   格子・ななめ線は平たい box で、表面に「刷られた」絵だった (写真で確認)。
//   3 種類とも CapsuleGeometry (丸い断面・丸い端) に取り替えた: クリームの帯 1 本・
//   格子の線 4 本・ななめの線 3 本が、絞り袋から絞った線として光を受ける。
//   幅と長さは前の版と同じ (帯 22×5・格子 28・ななめ 16×3) の為、大きさの
//   決まり (40〜46 px) とすき間は其のまま。粒 (球) と砂糖の粒 (球) は其のまま —
//   「絞った線と粒」の絵の言葉が揃う。ART の表の飾りの数 (1・4・3) は変えない。
// 回 78 (6 周目): **前面に「焼けたふち」を付けた** — 前の版の本体は前面が 1 色の
//   平たい紙だった (写真で確認)。焼き菓子はふちが焼けて暗い — 本体より很小的な
//   焼き色の輪 (rimMesh・はみ出し 1.2 px) を本体とこげ茶のふちの間に置いた。
//   - 三角・四角・エクレア: 本体 geometry を軸ごとに 1.2 px 拡大した焼き色の輪。
//   - 星とドーナツには付けない: 星は白い砂糖のふちがふち (3.4 px の間に
//     焼けた輪を挟むと両方が 1 px 台で読めない — 検査で捕まった)、
//     ドーナツは生地基の輪が元からの焼けたふち。
//   - ドーナツは其のまま (生地基の輪が元からの焼けたふち)。
//   こげ茶のふちの pad を 2.5 → 2.9〜3.3 へ (輪 1.2 の外に 1.7〜2.1 px の
//   こげ茶を残す為)。全体は 46 px の決まりの内 (四角・エクレア 45.8)。
//   エクレアのべベル 2.5 → 2 (幅 40 に収めて pad の予算を作る)。 ART の表の
//   飾りの数・色・形は変えない。顔は付けない。
// 回 89 (7 周目): **前面に「窓の光」を足した** — 前の版の前面 cap は 1 色の
//   平たい紙だった (焼けたふち rim は 1.2 px の輪で、cap の平らさは其のまま)。
//   頂点色で很小的な上光照き梯度を足した: 上 (+9%)・下 (-9%)・真ん中 1.0。
//   窓 (店の光) を上から受ける立体の絵 — 5 種類全部の前面 (ドーナツは
//   アイシングの torus) に同じ 1 本。平均は 1.0 の為、ART の明るさの検査も
//   其のまま。表の飾り・色・形・ふちの pad は変えない。顔は付けない。
// 回 100 (8 周目): **光の向きを「窓」と同じ話にした** — 前の版の光は 3 つの
//   話をしていた: 店の窓 (日の出所) は左上 (shop.js・光の筋は右下へ斜める) が、
//   three.js の日の光は右上 (300, -400, 700)、前面の頂点色梯度は縦だけで
//   しかも符号が逆 (画面の下が明るく) だった — 一个のお菓子のベベルが右上から
//   照らされ、前面が下から光る絵。直しは向きを揃えるだけ (物を足さない):
//   - topLight を窓の方向 (左上) の很小的な斜め梯度にした: 左上 (+9%)・右下
//     (-9%)・真ん中 1.0。縦 0.62・横 0.38 の重み (縦为主 — 窓は上にある)。
//     平均は 1.0 のまま (ART の明るさの検査其のまま)・範疇は [0.91, 1.09]。
//   - main.js の日の光を (-300, -400, 700) へ (窓の側)。ベベルと絞り袋の線が
//     左上から照らされ、前面の梯度と同じ話になる。照明の強さは其のまま。
//   表の飾り・色・形・ふちの pad・厚みは変えない。顔は付けない。
// 回 122 (10 周目): **飾りを「物差し置き」から「手置きの拍」にした** — 前の版の飾りは
//   全部 定位置だった: ドーナツの粒 5 と星の砂糖 5 は i/5 × 2π の完全な等角の
//   五角形・焼き色ぶち (2・3・5) は 左右・上下の鏡対称・エクレアのななめ 3 本は
//   [-10.5, 0, 10.5] の完全等間隔 — 「物差しで置いた」絵だった (回 106/114/116/
//   117 が 店・題・箱づめ で直したのと同じ敵で、お菓子だけ辿らなかった)。
//   黄金比の列 gr(i) (決定的・周期なし・隣り不同) で很小的なずれを足す:
//   粒の角度 ±0.25 rad と半径 ±0.8 (アイシングの上・穴の中ではない)・砂糖の
//   角度 ±0.18 rad と半径 19.3〜21.3 (白い砂糖のふちの上)・ぶち ±1.2 (三角形と
//   格子の内)・ななめの間隔 ±1.4 と傾き ±0.06 rad (本体の内)。ART の表の
//   飾りの数 (粒 5・帯 1・格子 4・砂糖のふち・ななめ 3)・色・形・ふちの pad・
//   光の向きは変えない。格子 4 本は其のまま — 「格子」は 等間隔が 形そのもの。
//   帯 1 本は 1 つの物 (並べ替えられない) の為 其のまま。顔は付けない。
// 回 111 (9 周目): **盤のお菓子にも「のっている影」を付けた** — 題のお菓子
//   (screens.js) は 3 周目から右下への很小的な影 (dx 7・dy 9・「のっている」絵)
//   が在ったが、盤のお菓子は其のままだった — 同じ話が 2 か所で違う話をしていた
//   (題は「のっけてある」・盤は「浮いて貼った」)。直しは同じ影の話を盤にも
//   足すだけ: かたちその物 (輪郭の silhouette) を右下 (窓の光の影の側) へ
//   很小的なずれで置く — こげ茶のふち (-3) の後ろ (-3.6)・平ら (z 0.02)・
//   うすい (透明度 0.13・題の影と同じ色 0x4a2c1a)。ずれは題 (7・9) より很小:
//   盤は題の山より詰んでいる為、大きいと影がとなりのマスへはみ出す (となりとの
//   すき間の決まり)。表の飾り・色・形・光の向きは変えない。顔は付けない。
import * as THREE from 'three';

export const OUTLINE = 0x3b2314;     // こげ茶のふち
export const DOUGH = 0xc98d4e;       // 焼き色の生地 (ドーナツのふち・ほかの焼き色)
export const KIND_COLOR = { 1: 0xf0789a, 2: 0xf6cc3c, 3: 0x6b3f2a, 4: 0x4f7fd9, 5: 0x63ae4b };

// 手置きの拍 (回 122): 黄金比の列 — 決定的・周期なし・隣り不同 (shop.js・
// screens.js・boxfx.js の gr と同じ型)。飾りを「物差し置き」でなくする為。
const GR = 0.6180339887498949;
const gr = i => ((i + 1) * GR) % 1;
const jit = (i, amp) => (gr(i) - 0.5) * 2 * amp; // ±amp の很小的な手ずれ

export function roundRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function starShape(outer, innerR, points) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : innerR;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}
function mat(color, rough) { return new THREE.MeshStandardMaterial({ color, roughness: rough ?? 0.55 }); }
// 焼けたふち (回 78): 本体 geometry を bbox の真ん中を中心に軸ごとに pad だけ
// 拡大した焼き色の輪。本体とこげ茶のふちの間に置かれ、「ふちが焼けている」絵。
function rimMesh(geo, pad, color) {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const sx = 1 + 2 * pad / (b.max.x - b.min.x);
  const sy = 1 + 2 * pad / (b.max.y - b.min.y);
  const m = new THREE.Mesh(geo, mat(bake(color, 0.62), 0.75));
  m.scale.set(sx, sy, 1);
  const cx = (b.max.x + b.min.x) / 2, cy = (b.max.y + b.min.y) / 2;
  m.position.set(cx * (1 - sx), cy * (1 - sy), -1.6);
  m.name = 'rim';
  return m;
}
// 絞り袋の線 (回 67): 丸い断面の capsule。total = 線の全長 (端の半球含む)。
// 軸は Y のまま — 横向き・ななめは呼び出し側が rotation.z で回す (A10 の使い回し)。
function pipe(total, r) { return new THREE.CapsuleGeometry(r, total - 2 * r, 4, 10); }
// 焼き色ぶち: 本体より暗い小さいつぶ。焼けた所の絵。形は 1 つ使い回す (A10)。
const SPECK_G = new THREE.SphereGeometry(1.3, 8, 6);
function speckMat(color) { return mat(bake(color, 0.5), 0.8); }
function speck(x, y, z, m) {
  const s = new THREE.Mesh(SPECK_G, m);
  s.position.set(x, y, z);
  s.scale.set(1, 1, 0.45); // つぶれた粒 (平面の箱ではない)
  s.name = 'speck';
  return s;
}
// 焼き色: 本体の色を linear 空間で暗くする (側面・焼けたふち用)。
function bake(color, f) { return new THREE.Color(color).multiplyScalar(f ?? 0.62); }
function extrude(shape, depth, bevel) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 24,
  });
}
// こげ茶のふち: 本体を少し大きくして後ろに置く (MeshBasicMaterial で照明に流されず、
// ART の「空のマスより 60 以上暗い画素が 8% 以上」を守る)。厚みは 2〜3 px。
// pad 付き = boundingBox から軸ごとの拡大比 (はみ出し 2〜3 px)。三角は斜めの辺が
// 軸ごとの拡大では薄くなる為、x と y のパッドを別々に測って与える (回 56)。
// pad なし = 形の別の物 (ドーナツの輪の面・星の大きい星) をそのまま置く。
function outlineOf(geo, padX, padY) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: OUTLINE }));
  if (padX) {
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    m.scale.set(1 + 2 * padX / (b.max.x - b.min.x), 1 + 2 * (padY ?? padX) / (b.max.y - b.min.y), 1);
  }
  m.position.z = -3;
  return m;
}
// 窓の光 (回 89・回 100 で向きを窓に揃えた): 前面 cap を 1 色の紙でなく
// 「光を受ける立体」にする。頂点色で很小的な斜め梯度 — 窓は店の左上
// (shop.js) なので、画面上・左が 1+amt・下・右が 1-amt・真ん中 1.0。
// (y 下向きカメラの為、geometry の y 小 = 画面上・x 小 = 画面左。前の版は
// 縦だけで符号が逆で、画面の下が明るかった — 回 100 の直し。)
// 縦 0.62・横 0.38 (窓は上にある為、縦为主)。平均 1.0 の為、盤の地の
// 明るさは動かず、側面の焼き色 (頂点色なし) も其のまま。
function topLight(geo, amt) {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const sx = Math.max(b.max.x - b.min.x, 1e-6);
  const sy = Math.max(b.max.y - b.min.y, 1e-6);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - b.min.y) / sy; // 0 = 画面上・1 = 画面下
    const u = (pos.getX(i) - b.min.x) / sx; // 0 = 画面左・1 = 画面右
    const f = 1 + amt * (0.62 * (1 - 2 * t) + 0.38 * (1 - 2 * u));
    col[i * 3] = f; col[i * 3 + 1] = f; col[i * 3 + 2] = f;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
// 影 (回 111): 題のお菓子 (screens.js の楕円の影) と同じ話 — 右下 (窓の光の
// 影の側) への很小的な影で「のっている」絵。色も題の影と同じ 0x4a2c1a。
// 材質は 5 種類で見本 1 個ずつ (clone は材質を共有する為、池でも 1 つ使い回し)。
const SHADOW_MAT = new THREE.MeshBasicMaterial({ color: 0x4a2c1a, transparent: true, opacity: 0.13, depthWrite: false });
function shadowMesh(geo) {
  const m = new THREE.Mesh(geo, SHADOW_MAT);
  m.scale.set(1.05, 1.05, 0.02); // 立体の輪郭を很小的な厚みの影に潰す
  m.position.set(2.6, 3.2, -3.6); // 右下 (y 下向きカメラの為 +y = 画面下)・こげ茶のふち (-3) の後ろ
  m.name = 'shadow';
  return m;
}
// 本体: 前面 (cap) は本体色 × 窓の光・側面 (side) は焼き色。ExtrudeGeometry の group 0/1。
function bodyMesh(geo, kind) {
  const cap = mat(KIND_COLOR[kind], 0.5);
  cap.vertexColors = true; // 窓の光の頂点色 (回 89)
  return new THREE.Mesh(geo, [cap, mat(bake(KIND_COLOR[kind]), 0.75)]);
}

// A10 3 周目 (軽さ): 子 (飾り・焼き色ぶち・砂糖の粒) の行列を凍結する。
// 子は動かない (動くのは group その物 — main.js お菓子 1 個ずつが動かす)。
// clone(true) は凍結を継承する為、盤が満杯の時の每フレームの行列合成
// (子 ~700 個分) が止まる。絵は其のまま — 每コマの work だけが減る。
export function buildSweet(kind) {
  const g = buildSweetBody(kind);
  g.traverse(o => { if (o !== g) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  return g;
}

function buildSweetBody(kind) {
  const g = new THREE.Group();
  let bodyGeo; let outlineGeo = null; let rim = null; const outlinePad = [2.5, 2.5]; const deco = [];
  if (kind === 1) { // いちごのドーナツ (輪・真ん中に地が見える穴)
    // 穴のある形で bevel を使うと、この版の three は穴を埋めて描く (点検で確認)。
    // 因此 torus (本当に輪の立体) で出す。外 41 px = 1 マスの 82%。
    // 生地 (焼き色) の輪 + 手前のピンクのアイシング (ART の主色)。ふちの生地为「小さく薄く使う焼き色」。
    // ふちは torus でなく輪の面 (内 19・外 23): torus を後ろに置くと前面が隆起して
    // 生地より手前になり、生地基の輪が隠れる為 (回 56 の点検)。
    bodyGeo = new THREE.TorusGeometry(13.5, 7, 20, 40);
    const ring = new THREE.Shape();
    ring.absarc(0, 0, 23, 0, Math.PI * 2);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 19, 0, Math.PI * 2, true);
    ring.holes.push(hole);
    outlineGeo = extrude(ring, 2, 0);
    const icing = new THREE.Mesh(topLight(new THREE.TorusGeometry(13.5, 5.2, 16, 40), 0.09),
      Object.assign(mat(KIND_COLOR[1], 0.45), { vertexColors: true })); // 窓の光 (回 89)
    icing.position.z = 2.4; // 手前。生地のふち (18.7〜20.5) が外周に見えて焼き菓子らしい。
    deco.push(icing);
    // 生地基の輪 (アイシングのかからない所) に焼き色ぶち 3 つ。
    const dm = speckMat(DOUGH);
    for (const a of [1.0, 3.5, 5.9]) {
      deco.push(speck(Math.cos(a) * 19.8, Math.sin(a) * 19.8, 3.2, dm));
    }
    // 白い粒 5 つは同じ形・同じ材質を 1 つ使い回す。つぶれた粒 (平面の箱ではない)。
    const sg = new THREE.SphereGeometry(2.1, 10, 8), sm = mat(0xffffff, 0.4);
    for (let i = 0; i < 5; i++) { // 白い粒 5 つ (手置きの拍・回 122)
      const a = (i / 5) * Math.PI * 2 + 0.4 + jit(i + 11, 0.25);
      const r = 13.5 + jit(i + 17, 0.8); // アイシングの上 (穴でも外でもない)
      const d = new THREE.Mesh(sg, sm);
      d.position.set(Math.cos(a) * r, Math.sin(a) * r, 7.6);
      d.scale.set(1, 1, 0.55);
      d.rotation.z = a;
      deco.push(d);
    }
    g.add(outlineOf(outlineGeo, null));
    g.add(new THREE.Mesh(bodyGeo, mat(DOUGH, 0.7))); // 生地
    for (const d of deco) g.add(d);
    g.add(shadowMesh(bodyGeo)); // 影 (回 111): ドーナツは生地 torus の輪郭 (穴も輪郭)
    return g;
  }
  if (kind === 2) { // レモンのケーキ (三角・角が上)
    // カメラは y 下向きなので、角を画面上に出すには形の角を -y に置く。
    const s = new THREE.Shape();
    s.moveTo(0, -16.5); s.lineTo(-16, 12.5); s.lineTo(16, 12.5); s.closePath();
    bodyGeo = extrude(s, 8, 3); // べベル 3: 角が丸く、側面が見える (回 56)
    const band = new THREE.Mesh(pipe(22, 2.5), mat(0xfff8e8, 0.4));
    band.rotation.z = Math.PI / 2; // 白いクリームの帯 1 本 (絞り袋の線・回 67)
    band.position.set(0, 4, 11);
    deco.push(band);
    // 帯の外 (上の角と下の両はし) に焼き色ぶち 4 つ。
    const sm2 = speckMat(KIND_COLOR[2]); // 焼き色ぶち 4 つ (手置きの拍・回 122)
    const lAnch = [[0, 8.5], [-7.5, 11], [7.5, 11], [0, -7.5]];
    for (let i = 0; i < 4; i++) {
      const [x, y] = lAnch[i];
      deco.push(speck(x + jit(i + 21, 1.2), y + jit(i + 29, 1.2), 11, sm2));
    }
    rim = rimMesh(bodyGeo, 1.2, KIND_COLOR[2]); // 焼けたふち (回 78)
    outlinePad[0] = 3.3; // 斜めの辺为 x のパッドを大きく (斜め 2 px・底辺 2 px に測った)
    outlinePad[1] = 3.0; // 焼けたふち 1.2 の外に 1.8 px のこげ茶を残す (回 78)
  } else if (kind === 3) { // チョコのケーキ (四角)
    bodyGeo = extrude(roundRectShape(34, 34, 7), 8, 3); // べベル 3 (回 56)
    rim = rimMesh(bodyGeo, 1.2, KIND_COLOR[3]); // 焼けたふち (回 78)
    outlinePad[0] = 2.9; outlinePad[1] = 2.9; // 焼けたふち 1.2 の外に 1.7 px のこげ茶 (回 78)
    const lm = mat(0xa0714f, 0.6); // 明るい格子の線
    const hg = pipe(28, 1.5); // 使い回す (A10)。絞り袋の線 (回 67)
    for (const off of [-8, 8]) {
      const h = new THREE.Mesh(hg, lm); h.rotation.z = Math.PI / 2; h.position.set(0, off, 11); deco.push(h);
      const v = new THREE.Mesh(hg, lm); v.position.set(off, 0, 11); deco.push(v);
    }
    // 格子の 4 つのまの内に焼き色ぶち 4 つ (格子の線と重ならない所)。
    const sm3 = speckMat(KIND_COLOR[3]); // 焼き色ぶち 4 つ (手置きの拍・回 122)
    const cAnch = [[12.5, 12.5], [-12.5, 12.5], [12.5, -12.5], [-12.5, -12.5]];
    for (let i = 0; i < 4; i++) {
      const [x, y] = cAnch[i];
      deco.push(speck(x + jit(i + 33, 1.2), y + jit(i + 41, 1.2), 11, sm3));
    }
  } else if (kind === 4) { // ブルーベリーの星のクッキー (星・角 5 つ)
    // 本体 17・砂糖のふち 19.5・こげ茶のふち 24: 白のふちが 1.5〜2 px で地から浮く
    // (前の版は 1.5 px の白がクリームの地に埋れて見えていなかった。べベルで
    //  白のふちも外に expand する為、半径は測って収めた — 回 56)。
    bodyGeo = extrude(starShape(17, 8, 5), 8, 2);
    // 白い砂糖のふちと、その外側のこげ茶のふちを分ける (重ねるとふちが見えなくなる)。
    // こげ茶の内の半径 13: 角の間 (へこみ) でもこげ茶が写る為 (回 56)。
    const white = new THREE.Mesh(extrude(starShape(19.5, 9.5, 5), 4, 1.5), mat(0xffffff, 0.5));
    white.position.z = -1.5;
    g.add(white);
    // 砂糖のふち (白い星のふち) に白い砂糖の粒 5 つ — 角の上に 1 つずつ。
    const gm = mat(0xffffff, 0.35);
    for (let i = 0; i < 5; i++) { // 砂糖の粒 (手置きの拍・回 122)
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + jit(i + 47, 0.18);
      const r = 19.3 + 2.0 * gr(i + 53); // 白い砂糖のふちの上 (19.3〜21.3)
      const s = new THREE.Mesh(SPECK_G, gm);
      s.position.set(Math.cos(a) * r, Math.sin(a) * r, 4.2);
      s.scale.set(1, 1, 0.5);
      s.name = 'sugar';
      deco.push(s);
    }
    outlineGeo = extrude(starShape(24, 13, 5), 4, 0); // 外側 45.6 px
    // 星には焼けたふちを付けない (回 78 で試し、検査で外した): こげ茶のふち (24)
    // と白い砂糖のふち (20.6) の間には 3.4 px しかなく、焼けた輪を挟むと
    // 両方のふちが 1 px 台になって読めなくなる。星の「ふち」は ART の表の
    // 通り白い砂糖のふちそのもの — 焼き色は表の飾りの外には使わない。
  } else { // 抹茶のエクレア (横に長い丸 1.8:1)
    bodyGeo = extrude(roundRectShape(36, 20, 9.5), 8, 2); // べベル 2 (回 78: 幅 40 に収める)
    rim = rimMesh(bodyGeo, 1.2, KIND_COLOR[5]); // 焼けたふち (回 78)
    outlinePad[0] = 2.9; outlinePad[1] = 2.9; // 40 + 5.8 = 45.8 (46 の決まりの内・回 78)
    const lm = mat(0xffffff, 0.4); // 白いななめの線 3 本 (形も 1 つ使い回す・A10)
    const lg = pipe(16, 1.5); // 絞り袋の線 (回 67)
    const eOff = [-10.5, 0, 10.5];
    for (let i = 0; i < 3; i++) { // ななめの線 3 本 (手置きの拍・回 122)
      const l = new THREE.Mesh(lg, lm);
      l.position.set(eOff[i] + jit(i + 59, 1.4), 0, 10.5);
      l.rotation.z = Math.PI / 2 + 0.5 + jit(i + 61, 0.06);
      deco.push(l);
    }
    // ななめの線の間 (線の真ん中より奥) に焼き色ぶち 4 つ。
    const sm5 = speckMat(KIND_COLOR[5]); // 焼き色ぶち 4 つ (手置きの拍・回 122)
    const eAnch = [[5.5, 0], [-5.5, 0], [0, 7], [0, -7]];
    for (let i = 0; i < 4; i++) {
      const [x, y] = eAnch[i];
      deco.push(speck(x + jit(i + 67, 0.9), y + jit(i + 71, 0.9), 10.5, sm5));
    }
  }
  g.add(outlineOf(outlineGeo || bodyGeo, outlineGeo ? null : outlinePad[0], outlineGeo ? null : outlinePad[1]));
  if (rim) g.add(rim);
  topLight(bodyGeo, 0.09); // 窓の光 (回 89) — rim / ふちは頂点色なしで其のまま
  g.add(bodyMesh(bodyGeo, kind));
  for (const d of deco) g.add(d);
  g.add(shadowMesh(kind === 4 ? outlineGeo : bodyGeo)); // 影 (回 111): 輪郭はお菓子その物 (星は大きい星)
  return g;
}