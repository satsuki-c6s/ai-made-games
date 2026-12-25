// 人の体。MOTION.md 2 の表どおり: 部品名・親・原点の場所。
// 前が +z・上が +y・人の左が +x。立った時、どの部品も回転 0。
// 服などの色は引数で変える (赤いスカーフは「自分」にだけ渡す)。
import * as THREE from 'three';

const geoCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const matCache = new Map();
function mat(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}
// うすく描く用の material (RULES 1: カメラから見て自分に重なる人は不透明度 0.3)。
// こちらも色ごとに共有。メッシュへの代入で切り替えるので、
// うすい人と同じ色の人でも影響を受けない。
const ghostCache = new Map();
function ghostMat(color) {
  if (!ghostCache.has(color)) {
    ghostCache.set(color, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.3 }));
  }
  return ghostCache.get(color);
}
// meshes: その人の全 Mesh (env が集めておく)。on でうすく / 元に戻す
export function setPersonGhost(meshes, on) {
  for (const m of meshes) {
    const c = m.material.color.getHex();
    m.material = on ? ghostMat(c) : mat(c);
  }
}
function part(name, x, y, z) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
}
function add(parent, g, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const BOX = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const CYL = (r1, r2, h, s = 10) => geo(`c${r1},${r2},${h},${s}`, () => new THREE.CylinderGeometry(r1, r2, h, s));
const SPH = (r, w = 12, h = 10) => geo(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const CAP = (r, len) => geo(`cap${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 10));

// opts: shirt pants scarf skin hair shoe hat hatBand straw (色は数値か CSS 文字列)。
// hairStyle: short|long|ponytail|bun (髪形。ART: 人ごとに髪形が違う)。
// outfit: plain|apron|overalls (エプロンやつりズボン。ART)。apron はエプロンの色。
// hatStyle: straw|cap|beanie (八周目 A03: 帽子の形も人ごとに。ART: 帽子の有る無し
// と組み合わせで見分ける)。布地は straw の色、帯と玉は hatBand の色。メッシュは
// どの形も 3 個 (つば/てっぺん/帯の予算のまま。draw call も変らない)。
// Mesh の予算 (RULES 11: 1 人 34 個まで): 基本 32 + 髪 (ponytail/bun で +1) + 服
// (apron +1・overalls +2)。overalls の人は髪は short/long に限る (env.js が守る)。
export function createPerson(opts = {}) {
  const o = Object.assign({
    shirt: 0x3a6ea5, pants: 0x5a4632, scarf: 0xd94f3d,
    skin: 0xe8b48c, hair: 0x4a3222, shoe: 0x4a3628,
    hat: true, hatBand: 0x2e7d32, straw: 0xd9b45c,
    eye: 0x2a2118, hairStyle: 'short', outfit: 'plain', apron: 0xf0ead8,
    hatStyle: 'straw',
  }, opts);

  const person = new THREE.Group();
  person.name = 'person';
  // 十四周目 (A03): 坂に沿った傾き (MOTION 8「体は坂の傾きに合わせる」)。
  // YXZ にして「向き (y) のあとに体の pitch (x)」の順にする。rotation.z は
  // 使わないので、x=0 の時は従来の向きとまったく同じ
  person.rotation.order = 'YXZ';

  // 骨盤 (ズボンの上の所)
  const hips = part('hips', 0, 0.68, 0);
  add(hips, BOX(0.26, 0.18, 0.19), o.pants, 0, -0.05, 0);
  person.add(hips);

  // 胴 (長さ 0.40) + 赤いスカーフ
  const chest = part('chest', 0, 0.10, 0);
  add(chest, BOX(0.30, 0.40, 0.20), o.shirt, 0, 0.20, 0);
  // 腰の玉 (原点の所)。回転しても動かず、骨盤の箱 (上の所まで 0.04) と
  // 常に重なる (中心まで 0.06 < 半径 0.09)。曲げても胴と骨盤のすき間ができない。
  add(chest, SPH(0.09, 10, 8), o.shirt, 0, 0, 0);
  const scarf = add(chest, geo('scarfRing', () => new THREE.TorusGeometry(0.105, 0.035, 8, 16)), o.scarf, 0, 0.40, 0);
  scarf.rotation.x = Math.PI / 2;
  // 背中に垂れるスカーフの尾 (scarfTail: true の人だけ)。追っかけカメラは
  // 後ろを見るので、首の輪だけでは「自分」が読めない (ART: 赤いスカーフは
  // 自分だけ → 尾も自分の色)。Mesh +1 (自分の形は plain+short で 33 ≤ 34)。
  if (o.scarfTail) {
    const tail = add(chest, BOX(0.09, 0.22, 0.03), o.scarf, 0, 0.25, -0.115);
    tail.name = 'scarfTail';
  }
  // エプロンやつりズボン (ART: 服の組み合わせで見分ける)
  if (o.outfit === 'apron') {
    const ap = add(chest, BOX(0.26, 0.40, 0.03), o.apron, 0, 0.12, 0.115);
    ap.name = 'apron'; // 胸から腰にかけての前の面
  } else if (o.outfit === 'overalls') {
    const bib = add(chest, BOX(0.22, 0.24, 0.03), o.pants, 0, 0.14, 0.115);
    bib.name = 'bib'; // ズボン色の胸当て
    const yoke = add(chest, BOX(0.30, 0.055, 0.215), o.pants, 0, 0.375, 0);
    yoke.name = 'yoke'; // 肩の上面的なひも
  }
  hips.add(chest);

  // 頭 (高さ 0.42、髪も入れて)。原点は首。
  const head = part('head', 0, 0.40, 0);
  const skull = add(head, SPH(0.155), o.skin, 0, 0.17, 0);
  skull.scale.set(1, 1.18, 0.98);
  const hairCap = add(head, geo('hairCap', () => new THREE.SphereGeometry(0.163, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), o.hair, 0, 0.185, -0.012);
  hairCap.scale.set(1.02, 1.22, 1.04);
  // 髪 (ART: 髪の形で人ごとに見分ける)。short/long は同じ個数、ponytail/bun は +1
  if (o.hairStyle === 'long') {
    const lh = add(head, BOX(0.24, 0.26, 0.06), o.hair, 0, 0.10, -0.125); // 長い後ろ髪 (首まで)
    lh.name = 'backHair'; // 走りのゆれ (gamemotion) が付ける名
  } else {
    const sh = add(head, BOX(0.24, 0.14, 0.06), o.hair, 0, 0.14, -0.125); // 後ろ髪
    sh.name = 'backHair';
  }
  if (o.hairStyle === 'ponytail') {
    const pt = add(head, CAP(0.045, 0.13), o.hair, 0, 0.14, -0.185);
    pt.rotation.x = 0.4; // 後ろへたれたおさげ
    pt.name = 'ponytail';
  } else if (o.hairStyle === 'bun') {
    const bun = add(head, SPH(0.062, 10, 8), o.hair, 0, 0.315, -0.03);
    bun.name = 'bun'; // 頭の上の玉 (帽子をかぶってもつばの内側に隠れる)
  }
  for (const s of [1, -1]) {
    add(head, SPH(0.021, 8, 6), o.eye, s * 0.055, 0.185, 0.132);          // 目
    add(head, BOX(0.048, 0.013, 0.012), o.hair, s * 0.055, 0.232, 0.135); // まゆ
  }
  add(head, BOX(0.03, 0.045, 0.035), o.skin, 0, 0.15, 0.15);              // 鼻
  add(head, BOX(0.055, 0.014, 0.012), 0xa5524a, 0, 0.095, 0.14);          // 口
  chest.add(head);

  // 帽子 (つばと帯。帯は緑・紺・茶のどれか)。hat: false で帽子なし (ART: 有る無し)。
  // 形は hatStyle で 3 種 (八周目 A03)。後ろから見た時の輪郭 (追っかけカメラの
  // 一番大きい見分け物) を人ごとに分ける: 麦わら = 広いつば・布帽 = 丸くて低い
  // つむじ + 前のみじかはね・ニット帽 = 高的な dome + 折り返し帯 + てっぺんの玉
  const hat = part('hat', 0, 0.34, 0);
  if (o.hat !== false) {
    if (o.hatStyle === 'cap') {
      const dome = add(hat, SPH(0.16, 12, 8), o.straw, 0, 0.06, 0);
      dome.scale.set(1.0, 0.81, 1.06);
      const peak = add(hat, CYL(0.115, 0.125, 0.016, 12), o.straw, 0, 0.02, 0.115);
      peak.scale.set(1.0, 1.0, 0.75);
      peak.rotation.x = -0.12; // つま先側へ少し下がるはね
      add(hat, CYL(0.155, 0.16, 0.045, 14), o.hatBand, 0, 0.032, 0);
    } else if (o.hatStyle === 'beanie') {
      const dome = add(hat, SPH(0.175, 12, 8), o.straw, 0, 0.06, 0);
      dome.scale.set(1.02, 1.0, 1.02);
      add(hat, CYL(0.172, 0.176, 0.055, 14), o.hatBand, 0, 0.028, 0); // 折り返し帯
      add(hat, SPH(0.05, 10, 8), o.hatBand, 0, 0.245, 0); // てっぺんの玉
    } else {
      add(hat, CYL(0.27, 0.29, 0.022, 16), o.straw, 0, 0.012, 0);
      add(hat, CYL(0.145, 0.16, 0.13, 14), o.straw, 0, 0.085, 0);
      add(hat, CYL(0.163, 0.163, 0.038, 14), o.hatBand, 0, 0.045, 0);
    }
  }
  head.add(hat);

  // 腕: 肩 → ひじ → 手首 → 手
  const arms = {};
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1; // 左が +x
    const upper = part('upperArm' + side, s * 0.19, 0.34, 0);
    add(upper, CYL(0.058, 0.052, 0.13), o.shirt, 0, -0.055, 0);  // 袖
    add(upper, CAP(0.043, 0.15), o.skin, 0, -0.145, 0);          // 上腕
    chest.add(upper);
    const fore = part('foreArm' + side, 0, -0.24, 0);
    add(fore, CAP(0.038, 0.14), o.skin, 0, -0.11, 0);            // 前腕
    upper.add(fore);
    const hand = part('hand' + side, 0, -0.22, 0);
    add(hand, BOX(0.055, 0.095, 0.05), o.skin, 0, -0.045, 0);    // 手のひら
    add(hand, BOX(0.022, 0.05, 0.024), o.skin, -s * 0.036, -0.035, 0.02); // 親指
    fore.add(hand);
    arms['upperArm' + side] = upper;
    arms['foreArm' + side] = fore;
    arms['hand' + side] = hand;
  }

  // 足: 足根本 → ひざ → 足首 → 靴
  const legs = {};
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1;
    const thigh = part('thigh' + side, s * 0.10, -0.03, 0);
    add(thigh, CAP(0.062, 0.17), o.pants, 0, -0.145, 0);
    hips.add(thigh);
    const shin = part('shin' + side, 0, -0.29, 0);
    add(shin, CAP(0.052, 0.17), o.pants, 0, -0.14, 0);
    thigh.add(shin);
    const shoe = part('shoe' + side, 0, -0.28, 0);
    add(shoe, BOX(0.095, 0.08, 0.26), o.shoe, 0, -0.04, 0.05);   // つま先が +z、底まで 0.08
    shin.add(shoe);
    legs['thigh' + side] = thigh;
    legs['shin' + side] = shin;
    legs['shoe' + side] = shoe;
  }

  const parts = {
    person, hips, chest, head, hat,
    ...arms, ...legs,
  };
  // 転がり中の地面プロファイルの鍵 (motion.js getProfile)。髪形と服で体の輪郭が
  // 変わるため、形ごとに別々の表を使う (1 形 1 回だけ計算して共有)
  person.userData.profileKey = (o.hairStyle || 'short') + '|' + (o.outfit || 'plain');
  return parts;
}