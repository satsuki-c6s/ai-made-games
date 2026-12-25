// 動きの部屋 (MOTION.md 1・9)。草原・空・柵・草・小石・花・丘・雲と、動く物 1 つ。
// view: 'side' | 'front' は人、'sheep' | 'cow' は羊と牛 (MOTION 4〜7・9)。
import * as THREE from 'three';
import { createPerson } from './person.js';
import { createMotion } from './motion.js';
import { createSheep, createCow } from './animal.js';
import { createAnimalMotion } from './animalMotion.js';

function groundTexture() {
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
  // 1 ごとのうすい線 ( Tex は 4 m ぶん。64 px = 1 m)
  g.globalAlpha = 0.16;
  g.strokeStyle = '#5f9438';
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(75, 15); // 300 m x 60 m
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function scatter(mesh, count, place) {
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

export function createRoom(view) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.getElementById('stage').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd3f2);
  scene.fog = new THREE.Fog(0x9fd3f2, 45, 160);

  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);

  // 光
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6da33f, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -14; sc.right = 14; sc.top = 12; sc.bottom = -8; sc.near = 1; sc.far = 90;
  scene.add(sun, sun.target);

  // 地面 (x -40..260)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 60),
    new THREE.MeshLambertMaterial({ map: groundTexture() })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(110, 0, 0);
  ground.receiveShadow = true;
  scene.add(ground);

  // 草の束 (1 ごとの目印にもなる)
  const grass = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.06, 0.3, 5),
    new THREE.MeshLambertMaterial({ color: 0x7fb54a }),
    900
  );
  scatter(grass, 900, (i, pos, e, s) => {
    pos.set(-40 + Math.random() * 300, 0.13, -7 + Math.random() * 16);
    e.set(0, Math.random() * 3, (Math.random() - 0.5) * 0.3);
    const k = 0.7 + Math.random() * 0.8;
    s.set(k, k, k);
  });
  grass.castShadow = true;
  scene.add(grass);

  // 小石
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.055),
    new THREE.MeshLambertMaterial({ color: 0x7d8794 }),
    120
  );
  scatter(rocks, 120, (i, pos, e, s) => {
    pos.set(-40 + Math.random() * 300, 0.03, -6.5 + Math.random() * 15);
    e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const k = 0.6 + Math.random() * 0.9;
    s.set(k, k * 0.7, k);
  });
  rocks.castShadow = true;
  scene.add(rocks);

  // 野の花 (白・黄・桃色)
  const flowerColors = [0xffffff, 0xf2d13e, 0xe88fb4];
  const flowers = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.045, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    160
  );
  const col = new THREE.Color();
  scatter(flowers, 160, (i, pos, e, s) => {
    pos.set(-40 + Math.random() * 300, 0.07, -6 + Math.random() * 14);
    e.set(0, 0, 0); s.set(1, 1, 1);
    flowers.setColorAt(i, col.setHex(flowerColors[i % 3]));
  });
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  scene.add(flowers);

  // 木の柵 (うしろ側)
  const woodMat = new THREE.MeshLambertMaterial({ color: 0xa8683a });
  const postGeo = new THREE.BoxGeometry(0.09, 0.75, 0.09);
  const posts = new THREE.InstancedMesh(postGeo, woodMat, 151);
  scatter(posts, 151, (i, pos, e, s) => {
    pos.set(-40 + i * 2, 0.37, -5.5);
    e.set(0, 0, 0); s.set(1, 1, 1);
  });
  posts.castShadow = true;
  scene.add(posts);
  for (const y of [0.3, 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(300, 0.07, 0.05), woodMat);
    rail.position.set(110, y, -5.5);
    rail.castShadow = true;
    scene.add(rail);
  }

  // うしろの木と丘と雲
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8a5a34 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x5f9438 });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 7), trunkMat, 14);
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1.3, 10, 8), leafMat, 14);
  scatter(trunks, 14, (i, pos, e, s) => {
    pos.set(-30 + i * 21 + Math.random() * 8, 0.8, -12 - Math.random() * 6);
    e.set(0, 0, 0); s.set(1, 1, 1);
  });
  scatter(leaves, 14, (i, pos, e, s) => {
    pos.set(-30 + i * 21 + Math.random() * 8, 2.4, -12 - Math.random() * 6);
    e.set(0, 0, 0);
    const k = 0.8 + Math.random() * 0.6;
    s.set(k, k * 1.1, k);
  });
  leaves.castShadow = true;
  scene.add(trunks, leaves);
  const hillMat = new THREE.MeshLambertMaterial({ color: 0x79b04a });
  for (const [x, z, r] of [[-20, -70, 26], [60, -90, 34], [150, -75, 28], [240, -95, 30]]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), hillMat);
    hill.position.set(x, -r * 0.72, z);
    hill.scale.y = 0.55;
    scene.add(hill);
  }
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xf4f9ff });
  for (const [x, y, z, k] of [[-10, 13, -60, 3], [40, 16, -80, 4], [110, 12, -55, 2.6], [190, 15, -75, 3.4]]) {
    const cloud = new THREE.Group();
    for (const [dx, dy, dz, s] of [[0, 0, 0, 1], [1.4, 0.2, 0.3, 0.75], [-1.3, 0.1, -0.2, 0.7]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), cloudMat);
      puff.position.set(dx * k, dy * k, dz * k);
      puff.scale.y = 0.55;
      cloud.add(puff);
    }
    cloud.position.set(x, y, z);
    scene.add(cloud);
  }

  // 動く物 (MOTION 9): side/front は人、sheep/cow は動物 1 匹。
  // 服の色は引数。赤いスカーフは遊びの「自分」だけ (ART.md)。ここでは青。
  let root, motion, lookY;
  if (view === 'sheep') {
    const a = createSheep();
    scene.add(a.root);
    motion = createAnimalMotion(a, { speed: 0.7, reach: 0.16, swing: 0.06, drop: 0.05, bob: 0.012, baseY: 0.62 });
    root = a.root; lookY = 0.55;
  } else if (view === 'cow') {
    const a = createCow();
    scene.add(a.root);
    motion = createAnimalMotion(a, { speed: 0.8, reach: 0.26, swing: 0.08, drop: 0.06, bob: 0.015, baseY: 1.15 });
    root = a.root; lookY = 0.95;
  } else {
    const parts = createPerson({ shirt: 0x3a6ea5, pants: 0x5a4632, scarf: 0x4a90d9 });
    scene.add(parts.person);
    motion = createMotion(parts);
    root = parts.person; lookY = 0.8;
  }

  // 画面とカメラ (MOTION 9)
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    let cw = w, ch = w * 9 / 16;
    if (ch > h) { ch = h; cw = h * 16 / 9; }
    renderer.setSize(cw, ch);
    camera.aspect = 16 / 9;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let t = 0;
  let last = performance.now();
  let state = 'run';
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    t += dt;
    state = motion.update(t);
    const X = root.position.x;
    if (view === 'front') camera.position.set(X + 4.6, 1.7, 4.6);
    else if (view === 'sheep') camera.position.set(X + 2.4, 1.2, 4);
    else if (view === 'cow') camera.position.set(X + 4, 1.9, 6.5);
    else camera.position.set(X, 1.1, 6);
    camera.lookAt(X, lookY, 0);
    sun.position.set(X + 18, 26, 14);
    sun.target.position.set(X, 0, 0);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    renderer, scene, camera,
    getState: () => ({ view, t, state }),
  };
}