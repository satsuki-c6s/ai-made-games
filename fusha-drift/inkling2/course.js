import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 地面の起伏 (コースの高さもこの関数で決める)
// ゆるやかな丘と谷: 最大で約 8 m の高低差・勾配は約 15% 程度
export function heightAt(x, z) {
  return (
    4.5 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.009 + 0.4) +
    2.5 * Math.sin((x + z) * 0.017 + 2.1) +
    1.2 * Math.sin(x * 0.043 + z * 0.031)
  );
}

// コース 1 本: 閉じた輪 (果樹園の丘)
export function createCourse() {
  const ctrl = [
    [0, 160],
    [80, 145],
    [150, 90],
    [175, 0],
    [150, -80],
    [70, -140],
    [-10, -155],
    [-110, -120],
    [-160, -40],
    [-145, 60],
    [-70, 135],
  ];
  const curve = new THREE.CatmullRomCurve3(
    ctrl.map((p) => new THREE.Vector3(p[0], heightAt(p[0], p[1]), p[1])),
    true,
    'catmullrom',
    0.5
  );
  const N = 400;
  const samples = [];
  const tangents = [];
  for (let i = 0; i < N; i++) {
    const t = i / N;
    samples.push(curve.getPointAt(t));
    tangents.push(curve.getTangentAt(t).normalize());
  }
  const length = curve.getLength();
  let center = new THREE.Vector3();
  for (const p of samples) center.add(p);
  center.multiplyScalar(1 / N);
  return { curve, samples, tangents, length, segLen: length / N, N, center };
}

export function buildRibbon(course, width, yOffset, uvScale, lateralOffset = 0) {
  const { samples, tangents, N, segLen } = course;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= N; i++) {
    const idx = i % N;
    const p = samples[idx];
    const t = tangents[idx];
    const n = new THREE.Vector3(-t.z, 0, t.x).normalize();
    const cx = p.x + n.x * lateralOffset;
    const cz = p.z + n.z * lateralOffset;
    const lx = cx + n.x * (width / 2);
    const lz = cz + n.z * (width / 2);
    const rx = cx - n.x * (width / 2);
    const rz = cz - n.z * (width / 2);
    positions.push(
      lx, heightAt(lx, lz) + yOffset, lz,
      rx, heightAt(rx, rz) + yOffset, rz
    );
    const v = (i * segLen) / uvScale;
    uvs.push(0, v, 1, v);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = i * 2 + 2;
    const d = i * 2 + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// 決定的な疑似乱数 (テストでも同じ結果になる)
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// 果樹の並び: コースの両側に並べる (純粋関数・node でテストできる)
// 内側の並び (道の肩の外・横 18〜22 m) と、外側の並び (横 32〜46 m)
export function treeRows(course, opts = {}) {
  const { samples, tangents, N, length } = course;
  const step = opts.step ?? 26;
  const list = [];
  for (let d = 14; d < length - 12; d += step) {
    const idx = Math.round((d / length) * N) % N;
    const p = samples[idx];
    const t = tangents[idx];
    const n = new THREE.Vector3(-t.z, 0, t.x).normalize();
    for (const side of [-1, 1]) {
      const j = hash(d * 0.37 + side * 11.3);
      const lat = 18 + j * 4;
      const s = 0.8 + j * 0.5;
      list.push({ x: p.x + n.x * side * lat, z: p.z + n.z * side * lat, s, fs: s * (0.85 + hash(d * 7.7 + side) * 0.4) });
      if (j < 0.72) {
        const lat2 = 32 + j * 14;
        const s2 = 0.9 + j * 0.7;
        list.push({ x: p.x + n.x * side * lat2, z: p.z + n.z * side * lat2, s: s2, fs: s2 * (0.85 + hash(d * 7.7 + side * 3) * 0.4) });
      }
    }
  }
  return list;
}

// 遠くの散らばった果樹 (純粋関数)
export function farTrees(course, count = 24) {
  const { samples, N } = course;
  const list = [];
  let attempts = 0;
  while (list.length < count && attempts < 400) {
    attempts++;
    const a = hash(attempts * 3.7) * Math.PI * 2;
    const r = 60 + hash(attempts * 7.9) * 320;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    let ok = true;
    for (let i = 0; i < N; i += 4) {
      const dx = samples[i].x - x;
      const dz = samples[i].z - z;
      if (dx * dx + dz * dz < 18 * 18) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    const s = 0.7 + hash(attempts * 13.1) * 0.9;
    list.push({ x, z, s, fs: s * (0.85 + hash(attempts * 7.7) * 0.4) });
  }
  return list;
}

// 果実 (果樹の実) の位置 (純粋関数)
// 葉の塊の上半分に、果樹の実 (果実紅) を 3〜4 個ずつ置く
export function fruitSpots(trees) {
  const list = [];
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    const gy = heightAt(t.x, t.z) - 0.12;
    const cy = gy + 3.7 * t.s;
    const fs = t.fs ?? t.s;
    const n = 3 + Math.floor(hash(i * 5.13) * 2);
    for (let j = 0; j < n; j++) {
      const a = hash(i * 31.7 + j * 7.3) * Math.PI * 2;
      const el = 0.15 + hash(i * 13.9 + j * 11.1) * 0.9;
      const r = 2.3 * fs + 0.15 * t.s; // 葉の塊の表面に乗せる
      list.push({
        x: t.x + Math.cos(a) * Math.cos(el) * r,
        y: cy + Math.sin(el) * r,
        z: t.z + Math.sin(a) * Math.cos(el) * r,
        s: 0.75 + hash(i * 19.3 + j * 5.7) * 0.5,
      });
    }
  }
  return list;
}

// 柵の柱の位置 (純粋関数)
// 道の両側・肩の外 (横 8.4 m) に、6 m おきに並べる (スタート/ゴールの門の近くは除く)
export function fenceSpots(course, opts = {}) {
  const { samples, tangents, N, length } = course;
  const every = opts.every ?? 6;
  const offset = opts.offset ?? 8.4;
  const list = [];
  for (let d = 16; d < length - 16; d += every) {
    const idx = Math.round((d / length) * N) % N;
    const p = samples[idx];
    const t = tangents[idx];
    const n = new THREE.Vector3(-t.z, 0, t.x).normalize();
    const heading = Math.atan2(t.x, t.z);
    for (const side of [-1, 1]) {
      list.push({ x: p.x + n.x * side * offset, z: p.z + n.z * side * offset, heading });
    }
  }
  return list;
}

// 草のむらの位置 (純粋関数)
// 道の両側・柵のすぐ外と、もっと外側に散らばらせる
export function grassTufts(course, opts = {}) {
  const { samples, tangents, N, length } = course;
  const count = opts.count ?? 340;
  const list = [];
  for (let i = 0; i < count; i++) {
    const d = (i / count) * length + hash(i * 1.7) * 12;
    const idx = Math.round((d / length) * N) % N;
    const p = samples[idx];
    const t = tangents[idx];
    const n = new THREE.Vector3(-t.z, 0, t.x).normalize();
    const side = i % 2 === 0 ? 1 : -1;
    // 横の距離は 8.2 m 以上に固定 (道の外)
    const lat = i % 3 === 0 ? 8.2 + hash(i * 3.3) * 1.2 : 10 + hash(i * 3.3) * 36;
    // コースの方向に沿ってだけ少しずれる
    const along = (hash(i * 7.1) - 0.5) * 10;
    const x = p.x + n.x * side * lat + t.x * along;
    const z = p.z + n.z * side * lat + t.z * along;
    list.push({ x, z, s: 0.7 + hash(i * 13.9) * 0.9, rot: hash(i * 17.3) * Math.PI });
  }
  return list;
}

function makeSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#5f9fd0');
  grad.addColorStop(0.35, '#8fbcd8');
  grad.addColorStop(0.62, '#c3d6de');
  grad.addColorStop(0.8, '#e8d9b0');
  grad.addColorStop(0.92, '#f0e0bc');
  grad.addColorStop(1, '#f6e7c2');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#5b9a4e';
  g.fillRect(0, 0, 256, 256);
  // 大きな斑点 (草の色の違い)
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 18 + Math.random() * 42;
    const dark = Math.random() < 0.5;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, dark ? 'rgba(70,120,60,0.35)' : 'rgba(120,170,90,0.35)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  // 草の刃 (短い線)
  for (let i = 0; i < 320; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 3 + Math.random() * 5;
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.9;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(45,95,45,0.4)' : 'rgba(140,190,100,0.4)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  // 小さな花
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(245,240,224,0.8)' : 'rgba(224,178,62,0.8)';
    g.beginPath();
    g.arc(x, y, 1.6 + Math.random() * 1.2, 0, 7);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 60);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  // ベース (石灰色の道)
  g.fillStyle = '#cfc8b8';
  g.fillRect(0, 0, 256, 256);
  // 粒
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(120,115,100,0.18)' : 'rgba(255,255,255,0.14)';
    g.fillRect(x, y, 1.6, 1.6);
  }
  // タイヤ痕 (少し暗く)
  g.fillStyle = 'rgba(90,85,75,0.10)';
  g.fillRect(56, 0, 26, 256);
  g.fillRect(174, 0, 26, 256);
  // 縁石 (果実紅の石ブロック・両端)
  for (const x0 of [0, 230]) {
    g.fillStyle = '#c94f4f';
    g.fillRect(x0, 0, 26, 256);
    for (let y = 0; y < 256; y += 32) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
      g.fillRect(x0, y, 26, 32);
      g.fillStyle = 'rgba(90,30,30,0.55)';
      g.fillRect(x0, y, 26, 3);
    }
    g.fillStyle = 'rgba(90,30,30,0.7)';
    g.fillRect(x0, 0, 3, 256);
  }
  // 白線 (中央・破線)
  g.fillStyle = '#f5f0e0';
  g.fillRect(120, 20, 16, 120);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 草のむらの模様 (透明の背景に草の刃)
function makeGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  for (let i = 0; i < 12; i++) {
    const x = 8 + Math.random() * 48;
    const h = 22 + Math.random() * 34;
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.7;
    g.strokeStyle = Math.random() < 0.5 ? '#3f7a3a' : '#6fae4e';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x, 64);
    g.quadraticCurveTo(x + Math.cos(ang) * h * 0.4, 64 - h * 0.6, x + Math.cos(ang) * h, 64 - h);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 草のむらの形 (十字に交差した 2 枚の平面)
function makeTuftGeometry() {
  const p1 = new THREE.PlaneGeometry(0.85, 0.7);
  p1.translate(0, 0.35, 0);
  const p2 = new THREE.PlaneGeometry(0.85, 0.7);
  p2.rotateY(Math.PI / 2);
  p2.translate(0, 0.35, 0);
  return mergeGeometries([p1.toNonIndexed(), p2.toNonIndexed()]);
}

function makeCheckeredTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const g = c.getContext('2d');
  const sq = 16;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#c94f4f' : '#f5f0e0';
      g.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildEnvironment(scene, course) {
  const { samples, tangents } = course;

  // 空と霧
  scene.background = makeSkyTexture();
  scene.fog = new THREE.Fog(0xe8d9b0, 350, 1100);

  // 地面 (起伏に沿った高さフィールド)
  const groundGeo = new THREE.PlaneGeometry(2200, 2200, 110, 110);
  groundGeo.rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightAt(x, z) - 0.12);
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 1, metalness: 0 })
  );
  ground.receiveShadow = true;
  scene.add(ground);

  // 道の肩 (縁石の下)
  const shoulder = new THREE.Mesh(
    buildRibbon(course, 15, 0.02, 10),
    new THREE.MeshStandardMaterial({ color: 0xb0aa98, roughness: 0.9, side: THREE.DoubleSide })
  );
  shoulder.receiveShadow = true;
  scene.add(shoulder);

  // 道
  const road = new THREE.Mesh(
    buildRibbon(course, 12, 0.06, 10),
    new THREE.MeshStandardMaterial({
      map: makeRoadTexture(),
      roughness: 0.85,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  road.receiveShadow = true;
  scene.add(road);

  // スタート/ゴールの門
  const gp = samples[0];
  const gt = tangents[0];
  const gate = new THREE.Group();
  gate.position.set(gp.x, heightAt(gp.x, gp.z) - 0.12, gp.z);
  gate.rotation.y = Math.atan2(gt.x, gt.z);
  const pillarGeo = new THREE.BoxGeometry(1.5, 8, 1.5);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xc94f4f, roughness: 0.5 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(side * 7.5, 4, 0);
    pillar.castShadow = true;
    gate.add(pillar);
  }
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(16.5, 2.2, 0.5),
    new THREE.MeshStandardMaterial({ map: makeCheckeredTexture(), roughness: 0.6 })
  );
  banner.position.y = 7.2;
  banner.castShadow = true;
  gate.add(banner);
  scene.add(gate);

  // 風車 (4 台・羽根が回る)
  const blades = [];
  const windmillSpots = [
    { idx: 40, side: 1, dist: 26 },
    { idx: 140, side: -1, dist: 30 },
    { idx: 240, side: 1, dist: 28 },
    { idx: 340, side: -1, dist: 26 },
  ];
  for (const wp of windmillSpots) {
    const p = samples[wp.idx];
    const t = tangents[wp.idx];
    const n = new THREE.Vector3(-t.z, 0, t.x).normalize();
    const pos = p.clone().addScaledVector(n, wp.side * wp.dist);
    const group = new THREE.Group();
    group.position.set(pos.x, heightAt(pos.x, pos.z) - 0.12, pos.z);
    group.rotation.y = Math.atan2(n.x, n.z);
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 2.6, 15, 10),
      new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.8 })
    );
    tower.position.y = 7.5;
    tower.castShadow = true;
    group.add(tower);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 2.4, 10),
      new THREE.MeshStandardMaterial({ color: 0xc94f4f, roughness: 0.6 })
    );
    cap.position.y = 16.2;
    cap.castShadow = true;
    group.add(cap);
    const bladeGroup = new THREE.Group();
    bladeGroup.position.set(0, 15.2, 2.3);
    for (let i = 0; i < 4; i++) {
      const holder = new THREE.Group();
      holder.rotation.z = (i * Math.PI) / 2;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 8.5, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x3e7cb1, roughness: 0.5, metalness: 0.2 })
      );
      blade.position.y = 4.25;
      blade.castShadow = true;
      holder.add(blade);
      bladeGroup.add(holder);
    }
    group.add(bladeGroup);
    blades.push(bladeGroup);
    scene.add(group);
  }

  // 果樹の並び (InstancedMesh・幹と葉の塊・果実)
  const treeList = treeRows(course).concat(farTrees(course, 24));
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.5, 2.6, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6b3a, roughness: 0.9 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeList.length);
  const foliageGeo = new THREE.IcosahedronGeometry(2.3, 1);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x5b9a4e, roughness: 0.85, flatShading: true });
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, treeList.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeList.length; i++) {
    const t = treeList[i];
    const gy = heightAt(t.x, t.z) - 0.12;
    dummy.position.set(t.x, gy + 1.3 * t.s, t.z);
    dummy.scale.setScalar(t.s);
    dummy.rotation.set(0, hash(i * 3.1) * Math.PI, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, gy + 3.7 * t.s, t.z);
    dummy.scale.setScalar(t.fs ?? t.s);
    dummy.updateMatrix();
    foliage.setMatrixAt(i, dummy.matrix);
  }
  trunks.castShadow = true;
  foliage.castShadow = true;
  scene.add(trunks, foliage);

  // 果実 (果樹の実・果実紅・InstancedMesh)
  const fruitList = fruitSpots(treeList);
  const fruitGeo = new THREE.SphereGeometry(0.3, 6, 5);
  const fruitMat = new THREE.MeshStandardMaterial({ color: 0xc94f4f, roughness: 0.4, metalness: 0.1 });
  const fruits = new THREE.InstancedMesh(fruitGeo, fruitMat, fruitList.length);
  for (let i = 0; i < fruitList.length; i++) {
    const f = fruitList[i];
    dummy.position.set(f.x, f.y, f.z);
    dummy.scale.setScalar(f.s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    fruits.setMatrixAt(i, dummy.matrix);
  }
  scene.add(fruits);

  // 柵 (InstancedMesh・柱と横棒・道の両側)
  const fenceList = fenceSpots(course);
  const postGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x8a6b3a, roughness: 0.85 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, fenceList.length);
  const railGeo = new THREE.BoxGeometry(0.09, 0.1, 6.6);
  const rails = new THREE.InstancedMesh(railGeo, postMat, fenceList.length * 2);
  for (let i = 0; i < fenceList.length; i++) {
    const f = fenceList[i];
    const gy = heightAt(f.x, f.z);
    dummy.position.set(f.x, gy + 0.55, f.z);
    dummy.rotation.set(0, f.heading, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < 2; k++) {
      dummy.position.set(f.x, gy + 0.55 + k * 0.38, f.z);
      dummy.updateMatrix();
      rails.setMatrixAt(i * 2 + k, dummy.matrix);
    }
  }
  posts.castShadow = true;
  rails.castShadow = true;
  scene.add(posts, rails);

  // 草のむら (InstancedMesh・canvas の模様)
  const grassList = grassTufts(course);
  const tuftGeo = makeTuftGeometry();
  const tuftMat = new THREE.MeshStandardMaterial({
    map: makeGrassTexture(),
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 1,
    metalness: 0,
  });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, grassList.length);
  for (let i = 0; i < grassList.length; i++) {
    const g = grassList[i];
    dummy.position.set(g.x, heightAt(g.x, g.z) - 0.05, g.z);
    dummy.rotation.set(0, g.rot, 0);
    dummy.scale.setScalar(g.s);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  scene.add(tufts);

  // 遠くの山
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x7fa8c9, roughness: 1, flatShading: true });
  const mountainData = [
    [-500, -350, 260, 130],
    [450, -450, 300, 150],
    [-550, 250, 220, 110],
    [520, 350, 280, 140],
    [0, -600, 320, 160],
    [0, 600, 300, 150],
  ];
  for (const [x, z, r, h] of mountainData) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mountainMat);
    m.position.set(x, heightAt(x, z) + h / 2 - 2, z);
    scene.add(m);
  }

  // 雲
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  for (let i = 0; i < 8; i++) {
    const cl = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 3);
    for (let j = 0; j < n; j++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 7, 8, 6), cloudMat);
      s.position.set((j - n / 2) * 8 + Math.random() * 4, Math.random() * 3, Math.random() * 6);
      s.scale.y = 0.55;
      cl.add(s);
    }
    cl.position.set((Math.random() - 0.5) * 700, 70 + Math.random() * 40, (Math.random() - 0.5) * 700);
    clouds.push(cl);
    scene.add(cl);
  }

  return { blades, clouds };
}
