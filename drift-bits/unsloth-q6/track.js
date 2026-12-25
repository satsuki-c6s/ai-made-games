// track.js — 世界 (空・地面・川・木・風車・山・雲) とコース (courses.js の 3 本)
// buildWorld(scene, courseIdx) がコースごとに世界を作る。全部 world.group に入る
// ので、タイトルでのコース選びでは group を外して作り直せる (回 17)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURSES } from './courses.js';

export const COLORS = {
  yamabuki: 0xE9A63B, // 山吹
  kokemidori: 0x6B8F4E, // 苔緑
  kawao: 0x4E8FA6, // 川青
  akadouchi: 0xB0603F, // 赤土
  sumi: 0x3A3F44, // 墨
};

function canvasTexture(size, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function speckle(ctx, s, base, n, colors, rMin, rMax) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    const r = rMin + Math.random() * (rMax - rMin);
    ctx.beginPath();
    ctx.arc(Math.random() * s, Math.random() * s, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// geometry に 1色 の頂点色を付けてから merge 用にする (index を外して揃える)
function colored(geo, color) {
  const g = geo.toNonIndexed();
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export const HALF_WIDTH = 4.5;
const SAMPLES = 720;

export function buildWorld(scene, courseIdx = 0) {
  const course = COURSES[courseIdx] || COURSES[0];
  const scenery = course.scenery;
  const world = { windmills: [], clouds: [], group: new THREE.Group(), courseIdx: COURSES.indexOf(course) };
  scene.add(world.group);

  // --- 空 (グラデーションの球・地平の帯は霧の色とそろえる) ---
  const FOG_COLOR = 0xbcd6d4; // 地平の霞 (霧と同じ色)
  const skyTex = canvasTexture(512, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0.0, '#3B6E80'); // 天頂 (川青の暗い変調)
    g.addColorStop(0.35, '#5c9cb0');
    g.addColorStop(0.5, '#bcd6d4'); // 地平 = 霧の色
    g.addColorStop(0.72, '#d9dfc9');
    g.addColorStop(1.0, '#ece5cd'); // 地の向こうの霞
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  world.group.add(sky);
  scene.fog = new THREE.Fog(FOG_COLOR, 160, 820);

  // --- 太陽の方向 (平行光と光の玉で共用) ---
  const sunDir = new THREE.Vector3(45, 70, 30).normalize();
  world.sunDir = sunDir;
  world.sunOffset = sunDir.clone().multiplyScalar(85); // 太陽の平行光のオフセット

  // --- 光の玉 (地平に近い大きなやわらかな輝き・加算合成) ---
  {
    const glowTex = canvasTexture(128, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0.0, 'rgba(255,246,220,0.9)');
      g.addColorStop(0.22, 'rgba(255,238,196,0.5)');
      g.addColorStop(0.55, 'rgba(255,236,190,0.14)');
      g.addColorStop(1.0, 'rgba(255,236,190,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    });
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, fog: false, depthWrite: false, transparent: true,
      blending: THREE.AdditiveBlending,
    }));
    sunSprite.scale.set(230, 230, 1);
    sunSprite.position.copy(sunDir).multiplyScalar(700); // 空の球 (900) より手前に置く
    world.group.add(sunSprite);
    world.sunSprite = sunSprite;
  }

  // --- 明かり (昼) ---
  const hemi = new THREE.HemisphereLight(0x9fc8dd, 0x6B8F4E, 0.9);
  world.group.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03; // 曲面の影のすじ (acne) を防ぐ
  world.group.add(sun);
  world.group.add(sun.target);
  world.sun = sun;

  // --- コースの曲線と標本 ---
  const curve = new THREE.CatmullRomCurve3(
    course.control.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    true, 'centripetal', 0.5
  );
  const pts = curve.getSpacedPoints(SAMPLES); // SAMPLES+1 個 (最後 = 最初)
  const samples = pts.slice(0, SAMPLES);
  const tangents = [];
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[(i - 1 + SAMPLES) % SAMPLES];
    const b = samples[(i + 1) % SAMPLES];
    tangents.push(new THREE.Vector3().subVectors(b, a).setY(0).normalize());
  }
  world.curve = curve;
  world.samples = samples;
  world.tangents = tangents;
  world.N = SAMPLES;

  // --- 地面の高さ (コース沿いは盛土になるように形を作る) ---
  // 地面の頂点と、その上に置く物 (柵・草・印) で同じ式を使う。
  const coarseIdx = [];
  for (let i = 0; i < SAMPLES; i += 8) coarseIdx.push(i);
  function groundYAt(x, z) {
    let best = Infinity, bi = 0;
    for (const i of coarseIdx) {
      const p = samples[i];
      const dx = p.x - x, dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    // 近い標本の周辺を詳しく調べる
    for (let k = -10; k <= 10; k++) {
      const i = (bi + k + SAMPLES * 2) % SAMPLES;
      const p = samples[i];
      const dx = p.x - x, dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    const d = Math.sqrt(best);
    const p = samples[bi];
    let y = 0;
    if (d < 30) {
      const w = 1 - d / 30; // 0..1
      const blend = w * w * (3 - 2 * w);
      y = p.y * blend;
      if (d < 7) y = p.y - 0.3; // 道の下の盛土
    }
    return y;
  }
  world.groundYAt = groundYAt;
  const groundGeo = new THREE.PlaneGeometry(1400, 1400, 96, 96);
  groundGeo.rotateX(-Math.PI / 2);
  {
    const pos = groundGeo.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      pos.setY(v, groundYAt(pos.getX(v), pos.getZ(v)));
    }
    groundGeo.computeVertexNormals();
  }
  const grassTex = canvasTexture(256, (ctx, s) => {
    speckle(ctx, s, '#6B8F4E', 1600, ['#5d7f43', '#79a05a', '#67904b', '#83a862'], 0.6, 2.0);
    // 刈り跡の帯 (ごく淡い明暗)
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = '#dfe8c8';
    for (let y = 0; y < s; y += 64) ctx.fillRect(0, y, s, 32);
    ctx.globalAlpha = 1;
    // 小さな花 (白と山吹の点)
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 3 ? '#f2efdc' : '#E9A63B';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 150, 150);
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, metalness: 0 })
  );
  ground.receiveShadow = true;
  world.group.add(ground);

  // --- 川 (東側の谷) と砂州 (コースごとに位置が違う・ないコースもある) ---
  if (scenery.riverX != null) {
    const bank = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 760),
      new THREE.MeshStandardMaterial({ color: 0xd8b878, roughness: 1 })
    );
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(scenery.riverX, 0.02, 0);
    bank.receiveShadow = true;
    world.group.add(bank);
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 760),
      new THREE.MeshStandardMaterial({ color: COLORS.kawao, roughness: 0.15, metalness: 0.1 })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(scenery.riverX + 3, 0.09, 0);
    world.group.add(river);
  }

  // --- 道 (リボン) ---
  function ribbon(halfA, halfB, yOff, vScale) {
    const positions = [], normals = [], uvs = [], indices = [];
    let dist = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const p = samples[i % SAMPLES];
      const t = tangents[i % SAMPLES];
      const side = new THREE.Vector3(-t.z, 0, t.x);
      if (i > 0) dist += p.distanceTo(samples[(i - 1) % SAMPLES]);
      const v = dist / vScale;
      positions.push(
        p.x + side.x * halfA, p.y + yOff, p.z + side.z * halfA,
        p.x + side.x * halfB, p.y + yOff, p.z + side.z * halfB
      );
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, v, 1, v);
      if (i < SAMPLES) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    return g;
  }

  const roadTex = canvasTexture(256, (ctx, s) => {
    speckle(ctx, s, '#3A3F44', 1400, ['#33373c', '#42474d', '#2f3338', '#4a4f55'], 0.6, 2.2);
    // 車線の轍 (淡い暗い帯)
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#22262a';
    ctx.fillRect(s * 0.22, 0, s * 0.14, s);
    ctx.fillRect(s * 0.64, 0, s * 0.14, s);
    ctx.globalAlpha = 1;
    // 白い縁線
    ctx.fillStyle = '#e8e4cf';
    ctx.fillRect(6, 0, 7, s);
    ctx.fillRect(s - 13, 0, 7, s);
    // 中央の破線
    for (let y = 0; y < s; y += 64) ctx.fillRect(s / 2 - 3, y, 6, 34);
  });
  const road = new THREE.Mesh(
    ribbon(HALF_WIDTH, -HALF_WIDTH, 0.02, 10),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.95, metalness: 0 })
  );
  road.receiveShadow = true;
  world.group.add(road);

  // --- 縁石 (赤土と白の交互) ---
  const curbTex = canvasTexture(64, (ctx, s) => {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#e8e4cf' : '#B0603F';
      ctx.fillRect(0, (i * s) / 4, s, s / 4);
    }
  });
  curbTex.repeat.set(1, 1);
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.9 });
  // 左右の縁石を 1 メッシュに (draw call を 1 つ減らす)
  const curb = new THREE.Mesh(
    mergeGeometries([
      ribbon(HALF_WIDTH + 0.9, HALF_WIDTH, 0.09, 4),
      ribbon(-HALF_WIDTH - 0.9, -HALF_WIDTH, 0.09, 4),
    ].map((g) => g.toNonIndexed())),
    curbMat
  );
  curb.receiveShadow = true;
  world.group.add(curb);

  // --- スタートとゴールの門 ---
  {
    const p0 = samples[0], t0 = tangents[0];
    const side = new THREE.Vector3(-t0.z, 0, t0.x);
    const gate = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: COLORS.akadouchi, roughness: 0.7 });
    // 柱 2 本を 1 メッシュに (draw call を 1 つ減らす)
    const posts = new THREE.Mesh(mergeGeometries([1, -1].map((s) =>
      new THREE.CylinderGeometry(0.35, 0.45, 7, 10)
        .translate(side.x * s * (HALF_WIDTH + 1.4), 3.5, side.z * s * (HALF_WIDTH + 1.4))
        .toNonIndexed())), postMat);
    posts.castShadow = true;
    gate.add(posts);
    const bannerTex = canvasTexture(256, (ctx, s) => {
      ctx.fillStyle = '#E9A63B';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#B0603F';
      for (let i = 0; i < 8; i++) ctx.fillRect((i * s) / 8, 0, s / 16, s);
      // 風車のマーク
      ctx.fillStyle = '#e8e4cf';
      ctx.beginPath(); ctx.arc(s / 2, s / 2, 40, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3A3F44';
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.translate(s / 2, s / 2);
        ctx.rotate((k * Math.PI) / 2 + 0.4);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(10, -34); ctx.lineTo(-10, -34);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    });
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry((HALF_WIDTH + 1.4) * 2, 1.6, 0.2),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.8 })
    );
    banner.position.y = 6.2;
    banner.castShadow = true;
    gate.add(banner);
    gate.position.copy(p0);
    world.group.add(gate);
    // ゴールライン
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_WIDTH * 2, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xe8e4cf, roughness: 0.9 })
    );
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = -Math.atan2(t0.x, t0.z);
    line.position.set(p0.x, p0.y + 0.04, p0.z);
    world.group.add(line);
  }

  // --- 区切りの印 (控えめな柱・8 等分・InstancedMesh で 1 draw call) ---
  {
    const markMat = new THREE.MeshStandardMaterial({ color: COLORS.yamabuki, roughness: 0.8 });
    const markGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.1, 6);
    const marks = new THREE.InstancedMesh(markGeo, markMat, 14);
    const m = new THREE.Matrix4();
    let n = 0;
    for (let k = 1; k < 8; k++) {
      const i = Math.round((k * SAMPLES) / 8) % SAMPLES;
      const p = samples[i], t = tangents[i];
      const side = new THREE.Vector3(-t.z, 0, t.x);
      for (const s of [1, -1]) {
        const mx = p.x + side.x * s * (HALF_WIDTH + 1.6);
        const mz = p.z + side.z * s * (HALF_WIDTH + 1.6);
        m.makeTranslation(mx, groundYAt(mx, mz) + 0.55, mz);
        marks.setMatrixAt(n++, m);
      }
    }
    marks.count = n;
    world.group.add(marks);
  }

  // --- 柵 (外側の区間。柱 InstancedMesh + 桟は 1 メッシュに → draw call 2) ---
  if (scenery.fenceRuns.length > 0) {
    const runs = scenery.fenceRuns; // コースごとに外の区間を選ぶ
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x75543a, roughness: 1 });
    const postGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16).translate(0, 0.575, 0);
    const postSpots = [];
    const railGeos = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const ONE = new THREE.Vector3(1, 1, 1);
    const Y = new THREE.Vector3(0, 1, 0);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3();
    for (const [i0, i1] of runs) {
      let prev = null;
      for (let i = i0; i <= i1; i += 5) {
        const idx = i % SAMPLES;
        const p = samples[idx], t = tangents[idx];
        const side = new THREE.Vector3(-t.z, 0, t.x);
        const out = side.x * p.x + side.z * p.z >= 0 ? 1 : -1; // 輪の外側
        const px = p.x + side.x * out * (HALF_WIDTH + 2.6);
        const pz = p.z + side.z * out * (HALF_WIDTH + 2.6);
        postSpots.push([px, groundYAt(px, pz), pz]);
        if (prev) {
          a.set(prev[0], prev[1], prev[2]);
          b.set(px, p.y, pz);
          mid.addVectors(a, b).multiplyScalar(0.5);
          const dx = b.x - a.x, dz = b.z - a.z;
          const len = Math.hypot(dx, dz);
          q.setFromAxisAngle(Y, Math.atan2(dx, dz));
          for (const h of [0.5, 0.88]) {
            const g = new THREE.BoxGeometry(0.1, 0.13, len);
            g.applyMatrix4(m.compose(new THREE.Vector3(mid.x, mid.y + h, mid.z), q, ONE));
            railGeos.push(g.toNonIndexed());
          }
        }
        prev = [px, p.y, pz];
      }
    }
    const posts = new THREE.InstancedMesh(postGeo, woodMat, postSpots.length);
    postSpots.forEach(([x, y, z], n) => posts.setMatrixAt(n, m.makeTranslation(x, y - 0.12, z)));
    posts.castShadow = true;
    const rails = new THREE.Mesh(mergeGeometries(railGeos), woodMat);
    rails.castShadow = true;
    world.group.add(posts, rails);
  }

  // --- 草の房 (道の縁。InstancedMesh 1 draw call) ---
  {
    const geos = [];
    for (let k = 0; k < 3; k++) {
      const g = new THREE.ConeGeometry(0.07, 0.6, 4, 1, true);
      g.translate(0, 0.3, 0);
      g.rotateZ((k - 1) * 0.28);
      g.rotateY(k * 2.1);
      g.translate((k - 1) * 0.09, 0, k % 2 ? 0.07 : -0.07);
      geos.push(g.toNonIndexed());
    }
    const tuftGeo = mergeGeometries(geos);
    const tuftMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const n = 360;
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const posV = new THREE.Vector3(), sclV = new THREE.Vector3();
    const colA = new THREE.Color(0x5d7f43), colB = new THREE.Color(0x8fb369), tmpC = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const i = (Math.random() * SAMPLES) | 0;
      const p = samples[i], t = tangents[i];
      const side = new THREE.Vector3(-t.z, 0, t.x);
      const s = Math.random() < 0.5 ? 1 : -1;
      const off = HALF_WIDTH + 1.3 + Math.random() * 3.2;
      q.setFromAxisAngle(Y, Math.random() * Math.PI * 2);
      const sc = 0.8 + Math.random() * 0.7;
      const tx = p.x + side.x * s * off;
      const tz = p.z + side.z * s * off;
      m.compose(
        posV.set(tx, groundYAt(tx, tz) - 0.06, tz),
        q, sclV.set(sc, sc, sc)
      );
      tufts.setMatrixAt(k, m);
      tufts.setColorAt(k, tmpC.lerpColors(colA, colB, Math.random()));
    }
    world.group.add(tufts);
  }

  // --- 果樹 (果樹園の並び + 散りの木。幹・葉・実の InstancedMesh = draw call 3) ---
  {
    const orch = scenery.orchard;
    const spots = []; // [x, z, s]
    const nearTrack = (x, z, r) => {
      for (let i = 0; i < SAMPLES; i += 6) {
        const dx = samples[i].x - x, dz = samples[i].z - z;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    };
    // 果樹園の並び (コースの内側。間隔を揃えて、少しだけ揺らす。コースによってはなし)
    if (orch) {
      for (let rz = orch.rowsZ[0]; rz <= orch.rowsZ[1]; rz += orch.rowsZ[2]) {
        for (let rx = orch.rowsX[0]; rx <= orch.rowsX[1]; rx += orch.rowsX[2]) {
          const x = rx + (Math.random() - 0.5) * 3;
          const z = rz + (Math.random() - 0.5) * 3;
          if ((x / orch.rx) ** 2 + (z / orch.rz) ** 2 >= 1) continue; // 内側の楕円の外は置かない
          if (nearTrack(x, z, 15)) continue;
          spots.push([x, z, 0.9 + Math.random() * 0.35]);
        }
      }
    }
    // 散りの木 (外側・少しだけ。川と砂州と果樹園の中は避ける)
    const riverAvoid = scenery.riverX != null ? scenery.riverX - 55 : Infinity;
    let guard = 0, scattered = 0;
    while (scattered < scenery.scatter && guard++ < 3000) {
      const x = (Math.random() - 0.5) * 560;
      const z = (Math.random() - 0.5) * 560;
      if (x > riverAvoid) continue; // 川と砂州を避ける
      if (orch && (x / orch.exclX) ** 2 + (z / orch.exclZ) ** 2 < 1) continue; // 果樹園の中は置かない
      if (nearTrack(x, z, 18)) continue;
      spots.push([x, z, 0.8 + Math.random() * 0.7]);
      scattered++;
    }
    const count = spots.length;
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 2.4, 7);
    const crownGeo = new THREE.IcosahedronGeometry(1.9, 1);
    const fruitGeo = new THREE.IcosahedronGeometry(0.26, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e5138, roughness: 1 });
    const crownMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const fruitMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, count);
    const fruits = new THREE.InstancedMesh(fruitGeo, fruitMat, count * 3);
    trunks.castShadow = crowns.castShadow = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const posV = new THREE.Vector3(), sclV = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const colA = new THREE.Color(0x5d8a45), colB = new THREE.Color(0x86a85e), tmpC = new THREE.Color();
    const fruitA = new THREE.Color(0xc96f4a), fruitB = new THREE.Color(0xe08a54);
    spots.forEach(([x, z, s], n) => {
      q.setFromAxisAngle(up, Math.random() * Math.PI * 2);
      m.compose(posV.set(x, 1.2 * s, z), q, sclV.set(s, s, s));
      trunks.setMatrixAt(n, m);
      m.compose(posV.set(x, (2.4 + 1.2) * s, z), q, sclV.set(s, s * 0.9, s));
      crowns.setMatrixAt(n, m);
      crowns.setColorAt(n, tmpC.lerpColors(colA, colB, Math.random()));
      // 実に 3 つ (葉の表面に浮かぶ。赤土の明るい変調)
      for (let f = 0; f < 3; f++) {
        const a = Math.random() * Math.PI * 2;
        const r = (1.2 + Math.random() * 0.7) * s;
        m.compose(
          posV.set(x + Math.cos(a) * r, (3.1 + Math.random() * 1.3) * s, z + Math.sin(a) * r),
          q, sclV.set(1, 1, 1)
        );
        fruits.setMatrixAt(n * 3 + f, m);
        fruits.setColorAt(n * 3 + f, tmpC.lerpColors(fruitA, fruitB, Math.random()));
      }
    });
    world.group.add(trunks, crowns, fruits);
  }

  // --- 風車 (コースごとに並ぶ。羽根が回る。柱+冠を頂点色で 1 メッシュ、羽根 1 メッシュ → 各 2 draw call) ---
  {
    const spots = scenery.windmills;
    const bodyGeo = mergeGeometries([
      colored(new THREE.CylinderGeometry(1.6, 3.2, 18, 10).translate(0, 9, 0), 0xe8e4cf),
      colored(new THREE.SphereGeometry(2.1, 10, 8).translate(0, 18.4, 0), COLORS.sumi),
      colored(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 8).rotateX(Math.PI / 2).translate(0, 18.4, 2.0), COLORS.sumi),
    ]);
    const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const bladeGeos = [];
    for (let k = 0; k < 4; k++) {
      const b = new THREE.BoxGeometry(1.1, 8.5, 0.12);
      b.translate(0, 4.6, 0);
      b.rotateZ((k * Math.PI) / 2);
      bladeGeos.push(b.toNonIndexed());
    }
    const bladeGeo = mergeGeometries(bladeGeos);
    const bladeMat = new THREE.MeshStandardMaterial({ color: COLORS.akadouchi, roughness: 0.8, side: THREE.DoubleSide });
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.castShadow = true;
      g.add(body);
      const blades = new THREE.Mesh(bladeGeo, bladeMat);
      blades.position.set(0, 18.4, 2.3);
      blades.rotation.z = Math.random() * Math.PI;
      g.add(blades);
      g.scale.setScalar(0.9 + Math.random() * 0.25);
      g.position.set(x, 0, z);
      g.rotation.y = Math.random() * Math.PI * 2;
      world.group.add(g);
      world.windmills.push(blades);
    }
  }

  // --- 遠くの山 (11 コ。InstancedMesh 1 draw call・苔緑の明度変調) ---
  {
    const hillMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const hillGeo = new THREE.SphereGeometry(1, 12, 8);
    const hills = new THREE.InstancedMesh(hillGeo, hillMat, 11);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3(), scl = new THREE.Vector3();
    const base = new THREE.Color(0x4f7040), tmp = new THREE.Color();
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + 0.4;
      const r = 560 + (k % 3) * 70 + Math.random() * 60;
      const h = 60 + Math.random() * 70 + (k % 2 ? 0 : 30);
      const R = r * 0.35;
      pos.set(Math.cos(a) * r, -5, Math.sin(a) * r);
      scl.set(R, h, R); // 元の球 (半径 R) を y だけ h/R に伸ばしたのと同じ形
      m.compose(pos, q, scl);
      hills.setMatrixAt(k, m);
      hills.setColorAt(k, tmp.copy(base).multiplyScalar(0.8 + Math.random() * 0.4));
    }
    world.group.add(hills);
  }

  // --- 雲 (InstancedMesh 1 draw call。ゆっくり流れる) ---
  {
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfdfdf6, fog: false });
    const clouds = [];
    const puffs = [];
    for (let k = 0; k < 6; k++) {
      clouds.push({
        x: (Math.random() - 0.5) * 900,
        y: 95 + Math.random() * 50,
        z: (Math.random() - 0.5) * 900,
      });
      const n = 3 + ((Math.random() * 3) | 0);
      for (let j = 0; j < n; j++) {
        const s = 8 + Math.random() * 14;
        puffs.push({
          c: k,
          dx: j * s * 1.2 - n * s * 0.6,
          dy: Math.random() * 4,
          dz: Math.random() * 8,
          sx: s, sy: s * 0.55, sz: s,
        });
      }
    }
    const cloudMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), cloudMat, puffs.length);
    cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    cloudMesh.frustumCulled = false;
    world.group.add(cloudMesh);
    world.clouds = clouds;
    world.cloudPuffs = puffs;
    world.cloudMesh = cloudMesh;
  }

  // --- 毎フレームの動き ---
  let t = 0;
  const cm = new THREE.Matrix4();
  const cq = new THREE.Quaternion();
  const cpos = new THREE.Vector3(), cscl = new THREE.Vector3();
  world.update = function (dt) {
    t += dt;
    for (const b of world.windmills) b.rotation.z += dt * 0.9;
    for (const c of world.clouds) {
      c.x += dt * 1.5;
      if (c.x > 550) c.x = -550;
    }
    // 雲は InstancedMesh: 每フレーム行列を作り直す (26 個程度なので軽い)
    world.cloudPuffs.forEach((p, i) => {
      const c = world.clouds[p.c];
      cm.compose(
        cpos.set(c.x + p.dx, c.y + p.dy, c.z + p.dz),
        cq, cscl.set(p.sx, p.sy, p.sz)
      );
      world.cloudMesh.setMatrixAt(i, cm);
    });
    world.cloudMesh.instanceMatrix.needsUpdate = true;
  };

  return world;
}