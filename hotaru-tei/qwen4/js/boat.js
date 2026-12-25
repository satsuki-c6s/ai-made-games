// 蛍火艇: 木造船 + 編みの屋根 + 船尾の灯芯玉 + 櫂 2 本 + 小旗 + 航跡の泡の元
import * as THREE from 'three';
import { COLORS, woodTexture, woodBumpTexture, weaveTexture } from './palette.js';

export function createBoat() {
  const group = new THREE.Group();   // 向きは +z が前方
  const inner = new THREE.Group();   // 揺れ・傾き・反動用
  group.add(inner);

  // 回 19: 木の質感。木目 + 板の継ぎ目の bump。材質ごとに roughness/metalness を変える
  const woodTex = woodTexture();
  const woodBump = woodBumpTexture();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex, bumpMap: woodBump, bumpScale: 0.2,
    color: 0xa06a3c, roughness: 0.72, metalness: 0.0,
    emissive: COLORS.sango, emissiveIntensity: 0,   // 被弾時に光らせる (回 6)
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex, bumpMap: woodBump, bumpScale: 0.2,
    color: 0x4a2f1a, roughness: 0.85, metalness: 0.0,
  });

  // 舟体 (縦に長い楕円・回 5 より一回り大きくして中を見せる)
  const hullGeo = new THREE.SphereGeometry(1, 28, 18);
  hullGeo.scale(0.95, 0.5, 1.95);
  const hull = new THREE.Mesh(hullGeo, woodMat);
  hull.position.y = 0.34;
  hull.castShadow = true;
  inner.add(hull);

  // 縁 (がわぬり)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 8, 36), darkWoodMat);
  rim.geometry.rotateX(Math.PI / 2);
  rim.scale.set(0.97, 1, 1.97);
  rim.position.y = 0.58;
  rim.castShadow = true;
  inner.add(rim);

  // 内底 (暗い色の低い楕円で舟の深さを見せる)
  const deckGeo = new THREE.SphereGeometry(1, 20, 12);
  deckGeo.scale(0.8, 0.34, 1.72);
  const deck = new THREE.Mesh(deckGeo, new THREE.MeshStandardMaterial({
    map: woodTex, bumpMap: woodBump, bumpScale: 0.15,
    color: 0x5d3b20, roughness: 0.9, metalness: 0.0,
  }));
  deck.position.y = 0.42;
  inner.add(deck);

  // 座る板 (舷床) 2 枚
  for (const z of [0.85, -0.85]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.09, 0.3), darkWoodMat);
    seat.position.set(0, 0.6, z);
    inner.add(seat);
  }

  // 編みの屋根 (半円筒) + 前の支柱 2 本
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.52, 1.05, 12, 1, true, 0, Math.PI),
    new THREE.MeshStandardMaterial({
      map: weaveTexture(), color: 0xcfa56a, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide,
    }));
  canopy.geometry.rotateZ(Math.PI / 2);   // 軸を z 方向に
  canopy.geometry.rotateY(Math.PI / 2);
  canopy.position.set(0, 0.66, -0.05);
  canopy.castShadow = true;
  inner.add(canopy);
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.3, 6), darkWoodMat);
    pole.position.set(0.42 * s, 0.52, 0.45);
    inner.add(pole);
  }

  // 船尾の柱と灯芯玉 + 小さな笠
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.08, 1.35, 6),
    darkWoodMat);
  mast.position.set(0, 1.05, -1.35);
  inner.add(mast);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 12),
    new THREE.MeshStandardMaterial({
      color: COLORS.hotarubi, emissive: COLORS.hotarubi, emissiveIntensity: 5,
      roughness: 0.35, metalness: 0.0,
    }));
  lantern.position.set(0, 1.8, -1.35);
  inner.add(lantern);

  // 回 34: 夜の暗さの中で「舟の灯り」の主役にするため基準を 110 → 135 (main.js の LAMP_BASE と同じ)
  const lanternLight = new THREE.PointLight(COLORS.hotarubi, 135, 80, 2);
  lanternLight.position.copy(lantern.position);
  inner.add(lanternLight);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 8), darkWoodMat);
  cap.position.set(0, 2.04, -1.35);
  inner.add(cap);

  //  mast の先小旗 (蛍火色・ひらひら)
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, 2.18, -1.35);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.24),
    new THREE.MeshStandardMaterial({
      color: COLORS.hotarubi, emissive: COLORS.hotarubi, emissiveIntensity: 0.7,
      roughness: 0.7, metalness: 0.0, side: THREE.DoubleSide,
    }));
  flag.position.x = 0.27;
  flagPivot.add(flag);
  inner.add(flagPivot);

  // 櫂 2 本 ( pivot が舷・漕ぐと前後に回る)
  function makeOar() {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.3, 6), darkWoodMat);
    shaft.geometry.rotateZ(Math.PI / 2);   // x 方向に
    shaft.position.x = 0.65;
    g.add(shaft);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.26), woodMat);
    blade.position.x = 1.35;
    g.add(blade);
    const lock = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), darkWoodMat);
    g.add(lock);
    return g;
  }
  const oarR = makeOar();
  oarR.position.set(0.88, 0.55, -0.15);
  const oarL = makeOar();
  oarL.position.set(-0.88, 0.55, -0.15);
  oarL.rotation.y = Math.PI;
  inner.add(oarR, oarL);

  // 船尾の小さなひれ 2 枚 (航跡が分かれる見せ方)
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 6), darkWoodMat);
    fin.geometry.rotateX(-Math.PI / 2);   // 後 (-z) 向き
    fin.position.set(0.5 * s, 0.32, -1.75);
    fin.rotation.y = -0.5 * s;
    inner.add(fin);
  }

  // 狙い目印 (前方に小さな錘)
  const aim = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.55, 8),
    new THREE.MeshStandardMaterial({
      color: COLORS.tsukige, emissive: COLORS.tsukige, emissiveIntensity: 1.6,
      transparent: true, opacity: 0.85,
    }));
  aim.geometry.rotateX(Math.PI / 2);
  aim.position.set(0, 0.55, 2.4);
  group.add(aim);

  // 撃つ時の口火の閃光 (舟首・加算ブレンダー)
  const muzzle = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  muzzle.position.set(0, 0.6, 2.05);
  muzzle.visible = false;
  group.add(muzzle);

  return { group, inner, lantern, lanternLight, aim, hullMat: woodMat, oarL, oarR, flagPivot, muzzle };
}

// 滑りの残像用: 舟のうす暗い影 (加算ブレンダー・フェードする)
export function createBoatGhost() {
  const g = new THREE.Group();
  const hullGeo = new THREE.SphereGeometry(1, 12, 8);
  hullGeo.scale(0.95, 0.5, 1.95);
  const hull = new THREE.Mesh(hullGeo, new THREE.MeshBasicMaterial({
    color: COLORS.hotarubi, transparent: true, opacity: 0.38,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  hull.position.y = 0.34;
  g.add(hull);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  glow.position.set(0, 1.8, -1.35);
  g.add(glow);
  return g;
}