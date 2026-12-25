// いが団 (敵): 体/輪郭/足の InstancedMesh + 升目 + プール。
// 回 109 で units.js から切り出した (units.js が 600 行の決まりを超えた)。
// 口 (spawnWave/kill/update/focusX/nearest/nearestIn/clear/list) は変えない。
// units.js が createEnemies を再 export するので import はそのまま動く。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colorize, GOLDEN_ANGLE } from './geom.js';

const MAX_ENEMY = 1200;
function enemyBodyGeometry() {
  let body = new THREE.IcosahedronGeometry(0.26, 1);   // Polyhedron は元々 non-index
  const pos = body.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const h = Math.sin(v.x * 91.7 + v.y * 47.3 + v.z * 13.1) * 43758.5453;
    v.multiplyScalar(1 + (h - Math.floor(h) - 0.5) * 0.5);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  body.scale(1, 0.92, 1);
  body.computeVertexNormals();
  colorize(body, 0x8e3b5e);
  return body;
}

// いが団の体 (足は別 mesh): いごまった体 + とげ + 目。220 三角形くらい。
function enemyGeometry() {
  const parts = [];
  parts.push(enemyBodyGeometry());

  // いがのとげ: 外へ放射する cone。金の角で球全体に散らし、
  // 目のある前 (+z) は避ける。3 本おきに茶 (がわの色) —
  // 「赤紫と茶」の 2 色を体の上でも見せる (2 周目: 10 → 16 本)。
  // 4 周目: とげを **長く・太く・増やした** (0.19×0.032 → 0.30×0.05・16 → 20 本)。
  // bench.png ではとげが体より短くて中〜遠い距離で「とげとげ」が読めず、
  // 黒いシミの集まりに見えた。先が体 0.26 の 1.7 倍まで出る silhouette にして
  // 栗のいがのとげが遠くからでも読めるようにした (三角形は +16 のみ)。
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  let placed = 0;
  for (let k = 0; placed < 20 && k < 48; k++) {
    const y = -0.35 + 1.35 * ((k + 0.5) / 48);
    const rr = Math.sqrt(Math.max(0, 1 - y * y));
    const a = k * GOLDEN_ANGLE;
    dir.set(rr * Math.cos(a), y, rr * Math.sin(a));
    if (dir.z > 0.5) continue;   // 顔 (目) の側にはとげを生やさない
    const spike = new THREE.ConeGeometry(0.05, 0.30, 4, 1, true).toNonIndexed();
    spike.translate(0, 0.30, 0);   // 根元を体の表面に埋める
    spike.applyQuaternion(quat.setFromUnitVectors(up, dir));
    colorize(spike, placed % 3 === 2 ? 0x6b4a2f : 0x71304c);
    parts.push(spike);
    placed++;
  }

  // 小さな目: 真ん前に茶の目 2 つだけ (顔はこれで終わり)。
  // 体より明るい茶にして遠くからでも「目」が読めるように (2 周目)。
  // 4 周目: もう少し大きくして (0.065 → 0.085)。中距離で「目」が
  // 1〜2 画素しかなく顔が見えなかった (gate30.png の茶い粒)。
  // I30 4 周目 (似せない見直し): 前に張り出す丸い目は広告のマスコット
  // の一番ありふれた顔 (googly eyes) に近かった。ART「顔は小さな目だけ」
  // は「張り出す目」までは許さないので、**いがの表面に押し込んだ種の目**
  // にした: z を 0.45 に潰して 0.28 → 0.235 へ沈める (体の表面 0.195〜0.325
  // の中に収まり、付いてではなく埋まった目になる)。大きさと色はそのまま
  // なので遠くの読了性は変らない (三角形も変らない)。
  const eyeL = new THREE.SphereGeometry(0.085, 5, 4).toNonIndexed();
  eyeL.scale(1, 1, 0.45);
  eyeL.translate(-0.10, 0.10, 0.235);
  colorize(eyeL, 0xa5764a);
  const eyeR = new THREE.SphereGeometry(0.085, 5, 4).toNonIndexed();
  eyeR.scale(1, 1, 0.45);
  eyeR.translate(0.10, 0.10, 0.235);
  colorize(eyeR, 0xa5764a);
  parts.push(eyeL, eyeR);

  return mergeGeometries(parts);
}

// 短い足: 股 (hip) を原点・先が下の茶の cone。左右別の InstancedMesh にして
// 走るときに交互に振る (2 周目: 足が動く)。1 本 10 三角形。
function enemyLegGeometry() {
  const leg = new THREE.ConeGeometry(0.05, 0.16, 5).toNonIndexed();
  leg.rotateX(Math.PI);
  leg.translate(0, -0.08, 0);   // 股を原点に
  return leg;
}

export function createEnemies(scene, onKill) {
  const mesh = new THREE.InstancedMesh(
    enemyGeometry(),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    MAX_ENEMY
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);

  // 濃いふち (輪郭): 体と同じ形を広げた BackSide の shell。道でも野でも
  // silhouette が定まる (I31 の一番弱い所)。三角形は玉 1 つぶん (80)。影は落とさない。
  // 4 周目: 1.18 → 1.12 に薄くした。dense な固まりでは体のすき間から shell の
  // 黒 (#241019) が多く見えて「黒いシミの集まり」になっていた (bench.png)。
  // とげは shell より外 (先 0.45) まで出るのと一起、輪郭は体の玉のままだと引く。
  // I31 4 周目 (回 131): シミの正体は輪郭の色だった。bench.png の画素を測ると
  // 固まりのすき間は明度 28 (ほぼ黒 #241019) で、道 136・野 100〜110 に対して
  // 「紫の壁」ではなく「黒いシミの集まり」と読めていた。shell をいがの濃い紫
  // (#4a1f33・明度 ~46) に変える: すき間は体とつながる紫の影になり、壁が
  // 紫の塊として読める。明るい道・野 against の silhouette は暗いまま (差 90 以上)。
  // 大きさ (1.12)・三角形・影・当たりは変えない (色 1 定数の直し)。
  const outlineGeo = enemyBodyGeometry();
  outlineGeo.scale(1.12, 1.12, 1.12);
  const outline = new THREE.InstancedMesh(
    outlineGeo,
    new THREE.MeshBasicMaterial({ color: 0x4a1f33, side: THREE.BackSide }),
    MAX_ENEMY
  );
  outline.frustumCulled = false;
  outline.count = 0;
  scene.add(outline);

  // 短い足: 左右 2 つの InstancedMesh。走るときに交互に振る (2 周目)。
  // 全敵まとめて draw call +2 だけ (1 体ごとではない)。影は落とさない。
  const legMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f, flatShading: true });
  const legL = new THREE.InstancedMesh(enemyLegGeometry(), legMat, MAX_ENEMY);
  const legR = new THREE.InstancedMesh(enemyLegGeometry(), legMat, MAX_ENEMY);
  for (const lm of [legL, legR]) {
    lm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lm.frustumCulled = false;
    lm.castShadow = false;
    lm.count = 0;
    scene.add(lm);
  }

  // 個別の色 (I03 3 周目): 体の頂点色 #8e3b5e に掛ける 8 種。群れを
  // 「一匹ずつの集まり」に。4 周目: 平均を **明るく** 上げた (0.84〜1.16 →
  // 1.0〜1.2)。暗い側の掛ける色が減って固まりが「黒いシミ」ではなく
  // 「赤紫の玉の壁」に見える (bench.png)。最大 1.2 × #8e3b5e = 170 で
  // 白飛び (235) には遠い。
  const TINTS = [[1, 1, 1], [1.2, 1.12, 1.06], [1.06, 0.99, 1.06], [1.16, 1.02, 0.86],
    [1.04, 0.96, 1.14], [1.12, 1.08, 1.05], [1.1, 1.04, 1.08], [1.18, 1.08, 0.94]]
    .map((c) => new THREE.Color(c[0], c[1], c[2]));

  const dummy = new THREE.Object3D();
  const legDummy = new THREE.Object3D();
  const blobs = [];   // 固まり (集団)。cz が進むと味方に寄り寄せる
  const list = [];    // 構成員の平らな一覧 (弾と触れ合いの判定用)
  let aliveCount = 0;

  // --- 升目 (spatial hash): 当たりは近くの升目だけ調べる (I15) ---
  // 升は 2.0。x は道の両わき ±22 (4 周目: 楕円が広がった固まりの転がり
  // はみ出しまで含む: clamp ±8 + 半径 5.4×hypot(1.7,1.45)≈2.23 → 20.1)。
  // z は群れの後ろ 100 〜 前 16 の窓。
  // head/next は型付き配列 2 枚 (毎コマの新しい物の確保なし)。update で作り直す。
  const CELL = 2;
  const GX0 = -22, GNX = 22;             // x: -22〜22 → 22 升
  const GZ_BACK = 100, GZ_FRONT = 16;   // z: squadZ-100〜squadZ+16 → 58 升
  const GNZ = (GZ_BACK + GZ_FRONT) / CELL;
  const gridHead = new Int32Array(GNX * GNZ);
  const gridNext = new Int32Array(MAX_ENEMY);
  let gridBase = -GZ_BACK;   // 升 0 行の z (squadZ - GZ_BACK)

  function rebuildGrid(squadZ) {
    gridHead.fill(-1);
    gridBase = squadZ - GZ_BACK;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.blob.dead) continue;
      const gx = Math.floor((e.x - GX0) / CELL);
      const gz = Math.floor((e.z - gridBase) / CELL);
      if (gx < 0 || gx >= GNX || gz < 0 || gz >= GNZ) continue;
      const c = gz * GNX + gx;
      gridNext[i] = gridHead[c];
      gridHead[c] = i;
    }
  }

  // (x, z) から rad の内側の一番近い生存中の敵。無ければ null (確保なし)。
  // 弾 1 発・群れとの触れ合いの両方から使う。
  function nearestIn(x, z, rad) {
    let best = null, bestD = rad * rad;
    const gx0 = Math.max(0, Math.floor((x - rad - GX0) / CELL));
    const gx1 = Math.min(GNX - 1, Math.floor((x + rad - GX0) / CELL));
    const gz0 = Math.max(0, Math.floor((z - rad - gridBase) / CELL));
    const gz1 = Math.min(GNZ - 1, Math.floor((z + rad - gridBase) / CELL));
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let i = gridHead[gz * GNX + gx]; i !== -1; i = gridNext[i]) {
          const e = list[i];
          if (!e.alive) continue;
          const dx = e.x - x, dz = e.z - z;
          const d = dx * dx + dz * dz;
          if (d < bestD) { bestD = d; best = e; }
        }
      }
    }
    return best;
  }

  // --- プール (I15 2 周目): 構成員と固まりの object は 1 度だけ作って使い回す ---
  // 涌ぶたびに {…} を作っていたのをやめ、GC の圧を無くす。
  // 構成員は compression (死んだ物・死んだ固まりの物) で、固まりは外し時に
  // 自由一覧へ返す。list にある物と自由一覧の物は必ずどちらか一方。
  const members = [];
  const memberFree = [];
  for (let i = 0; i < MAX_ENEMY; i++) {
    members.push({ ox: 0, oz: 0, x: 0, z: 0, seed: 0, blob: null, alive: false, idx: i });
    memberFree.push(i);
  }
  const MAX_BLOB = 192;   // 実運用では同時 ~100 以下 (涌ぶ間隔 × 通り抜ける時間)
  const blobPool = [];
  const blobFree = [];
  const makeBlob = (idx) => ({ cx: 0, cz: 0, speed: 0, seed: 0, spin: 0, ang: 0, cs: 1, sn: 0, alive: 0, dead: false, idx });
  for (let i = 0; i < MAX_BLOB; i++) { blobPool.push(makeBlob(i)); blobFree.push(i); }
  function takeBlob() {
    if (blobFree.length > 0) return blobPool[blobFree.pop()];
    const b = makeBlob(blobPool.length);   // ほぼ起きない (起きたら 1 個足す)
    blobPool.push(b);
    return b;
  }

  // 奥から 1〜10 個の固まりで出现させる。固まりは **広く深く** — 横 (x) に道の
  // 幅 (±6) を越えて広げ、前後 (z) に 4 段の厚みを持たせて「道いっぱいに押し寄せる」
  // 壁に見せる (I26・4 周目: 3 周目は 8 個まで / 散らし 5.2 / 3 段 ±4.4)。
  function spawnWave(cx, count, z) {
    const clusters = Math.max(1, Math.min(10, Math.ceil(count / 16)));
    const per0 = Math.ceil(count / clusters);
    let left = count;
    // 4 周目: 固まりの真ん中は **均等配置** (spread×index ではなく全幅へ均等)。
    // 3 周目は ±18.2 を clamp ±8 へ押し込んで外側の固まりが端に 2 山になり、
    // wall の真ん中が薄かった。均等なら固まりの数を増やしても端から端まで
    // 道のいっぱいに並ぶ。step は 5 個以上で ±8 まで開き、小さい波は
    // 道の内側 (±4.4) に収まる (enemies.test の「focusX は道の内側」)。
    const step = clusters > 1 ? Math.min(4.4, 16 / (clusters - 1)) : 0;
    for (let c = 0; c < clusters; c++) {
      const per = Math.min(left, per0);
      left -= per;
      if (per <= 0 || memberFree.length === 0) break;
      // 横は道の幅を越えて均等、縦は 4 段 (奥・中・中・手前) へずらして深さを作る
      const spread = (c - (clusters - 1) / 2) * step;
      const depth = clusters > 1 ? ((c % 4) - 1.5) * 4.6 : 0;
      const blob = takeBlob();
      blob.cx = Math.max(-8, Math.min(8, cx + spread + (Math.random() * 2 - 1) * 0.7));
      blob.cz = z + depth + (Math.random() * 2 - 1) * 3.0;
      blob.speed = 2.4 + Math.random() * 1.4;
      // 涌き (I03 2 周目): 速さが脉打つ (波のように送り出す)。平均は 1 のまま
      blob.seed = Math.random();
      // 転がり (I03 2 周目): 構成員が真ん中のまわりをのろのろ回る。
      // 固まりが「のっぺりした円板」ではなく「ころがるいごまの玉」に見える。
      blob.spin = (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.2);
      blob.ang = Math.random() * 6.2832;
      blob.cs = 1; blob.sn = 0;
      blob.alive = 0;
      blob.dead = false;
      blobs.push(blob);
      // 固まりの中は金の角でぎっしり。半径は人数で広げ、x へ 1.7 倍・z へ 1.45 倍
      // (3 周目は 1.6 / 1.35。さらに横へ広くして「壁」のかたちにした)
      const R = Math.min(5.4, 0.62 * Math.sqrt(per));
      for (let i = 0; i < per && memberFree.length > 0; i++) {
        blob.alive++;
        const a = i * GOLDEN_ANGLE;
        const r = R * Math.sqrt((i + 0.5) / per);
        const e = members[memberFree.pop()];
        e.ox = r * Math.cos(a) * 1.7;
        e.oz = r * Math.sin(a) * 1.45;
        e.x = blob.cx; e.z = blob.cz;
        e.seed = Math.random();
        e.blob = blob;
        e.alive = true;
        list.push(e);
        aliveCount++;
      }
    }
  }

  function kill(e) {
    if (!e.alive) return;
    e.alive = false;
    e.blob.alive--;
    aliveCount--;
    if (onKill) onKill(e.x, e.z);   // 実と葉が散る效果 (main.js が繋ぐ)
  }

  function update(dt, t, squadZ, squadX) {
    // 固まりは前へ。45 以内に入ると味方の真ん中へ少し寄り寄せる (迫る感じ)
    for (const b of blobs) {
      // 涌き: 速さが 0.55〜1.45 倍で脉打つ (平均は speed のまま)。波のように
      // 送り出される固まりで、「まっすぐ流れる円板」ではなく「迫る大群」にする。
      const surge = 1 + 0.45 * Math.sin(t * 1.7 + b.seed * 6.2832);
      b.cz += b.speed * surge * dt;
      // 転がり: 構成員の回り角を進める (cos/sin は構成員ループで使い回す)
      b.ang += b.spin * dt;
      b.cs = Math.cos(b.ang);
      b.sn = Math.sin(b.ang);
      if (squadX !== undefined && b.cz > squadZ - 45) {
        const d = squadX - b.cx;
        b.cx += Math.max(-0.55, Math.min(0.55, d * 0.5)) * dt;
      }
    }
    // 群れを通過した固まりは外す (倒れた数には入れない)。
    // splice は配列を作るので、swap でのどか + プールへ返す (I15 2 周目)
    for (let i = blobs.length - 1; i >= 0; i--) {
      const b = blobs[i];
      if (b.cz > squadZ + 14 || b.alive <= 0) {
        if (b.alive > 0) aliveCount -= b.alive;
        b.dead = true;
        const last = blobs.pop();
        if (i < blobs.length) blobs[i] = last;
        blobFree.push(b.idx);
      }
    }
    // 構成員の現在地と生死の更新 (死んだ物と死んだ固まりの物はプールへ返す)
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.blob.dead) { memberFree.push(e.idx); continue; }
      // 転がり: 構成員のオフセットを固まりの真ん中のまわりに回す (玉がころがる)
      e.x = e.blob.cx + e.ox * e.blob.cs - e.oz * e.blob.sn;
      e.z = e.blob.cz + e.ox * e.blob.sn + e.oz * e.blob.cs;
      list[w++] = e;
    }
    list.length = w;
    rebuildGrid(squadZ);   // 弾と触れ合いは升目から調べる (update の後に使う)

    const shown = Math.min(list.length, MAX_ENEMY);
    mesh.count = shown;
    for (let i = 0; i < shown; i++) {
      const e = list[i];
      // 走る動き: 速い弾み + 前 (+z へ進む) へ傾く + 横に少し揺れる。
      // 目は +z の前にあるので、群れ (カメラ) のほうを向いて走って見える。
      // 4 周目: 歩調を 1 体ごとにずらした (9.6〜13.4)。全部が同じ周波数で
      // 弾むと群れが「一斉にぴょん」して機械的だった。足を振る swing も
      // 同じ run を使うので体と足の位相はずれない。
      const run = t * (9.6 + ((e.seed * 7.31) % 1) * 3.8) + e.seed * 20;
      const bob = Math.abs(Math.sin(run));
      // 体の中心 0.3 → 0.4 (I31 3 周目): 体を 1.35 倍にすると足首が地面に
      // 0.1 埋まるので、着地で足先が地面につく高さに上げ直す。
      dummy.position.set(e.x + Math.sin(run * 0.5) * 0.02, 0.4 + bob * 0.09, e.z);
      dummy.rotation.set(0.2 + bob * 0.08, (e.seed - 0.5) * 0.7, Math.sin(run * 0.5) * 0.12);
      // 個別の差 (I03 3 周目): 色と体の大きさ。seed から決定的 → 1 体ずつ別々の個体。
      mesh.setColorAt(i, TINTS[(e.seed * 8) | 0]);
      // 大きさ (I31 3 周目): 体を 1.35 倍に。中〜遠い距離 (60〜120) では体
      // が 4〜6 画素しかなく、道の土の上でも点のまま背景から浮かなかった
      // (play.png の点検)。見た目を大きくするだけで、当たり (弾 0.55・
      // 触れ合いの升目) は真ん中のまわりの固定半径なので遊びの数値は
      // 変らない。足と輪郭の shell は同じ行列を premultiply / setMatrixAt
      // するので、体と一緒に比例して大きいまま付いてくる。
      dummy.scale.setScalar((0.86 + ((e.seed * 13.7) % 1) * 0.28) * 1.35);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      outline.setMatrixAt(i, dummy.matrix);
      // 足を交互に振る (2 周目): 股から本地で振って体の行列に合わせる。
      // swing = cos・bob = |sin| で「足を着地する瞬間に体が沈む」位相に。
      const swing = Math.cos(run) * 0.62;   // 4 周目: 足を少し大きく振る
      legDummy.position.set(-0.1, -0.14, 0);
      legDummy.rotation.set(swing, 0, 0);
      legDummy.updateMatrix();
      legDummy.matrix.premultiply(dummy.matrix);
      legL.setMatrixAt(i, legDummy.matrix);
      legDummy.position.set(0.1, -0.14, 0);
      legDummy.rotation.set(-swing, 0, 0);
      legDummy.updateMatrix();
      legDummy.matrix.premultiply(dummy.matrix);
      legR.setMatrixAt(i, legDummy.matrix);
    }
    outline.count = shown;
    legL.count = shown;
    legR.count = shown;
    legL.instanceMatrix.needsUpdate = true;
    legR.instanceMatrix.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    outline.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // 一番近い敵の固まりの真ん中の x (いなければ null)
  function focusX(squadZ) {
    let best = null, bestD = Infinity;
    for (const b of blobs) {
      if (b.alive <= 0) continue;
      const d = Math.abs(b.cz - squadZ);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best ? best.cx : null;
  }

  // 一番手前 (群れにいちばん近い) の敵。弾の狙い所
  function nearest(squadZ) {
    let best = null;
    for (const e of list) {
      if (!e.alive || e.z >= squadZ) continue;   // 前の敵だけ狙う
      if (!best || e.z > best.z) best = e;
    }
    return best;
  }

  function clear() {
    for (let i = 0; i < list.length; i++) memberFree.push(list[i].idx);
    list.length = 0;
    for (let i = 0; i < blobs.length; i++) blobFree.push(blobs[i].idx);
    blobs.length = 0;
    aliveCount = 0;
    mesh.count = 0;
    outline.count = 0;
    legL.count = 0;
    legR.count = 0;
  }

  return {
    list, spawnWave, kill, update, focusX, nearest, nearestIn, clear,
    aliveCount: () => aliveCount,
    // 5 周目 (回 135): drawn は **実際に描いている数** (mesh.count)。
    //前は min(list.length, 1200) だったが、弾と触れ合いは update の後に起き、
    //倒れた敵は次の update まで list に残る (alive=false になるだけ) ので、
    //list.length は「このコマに倒れた数」ぶん多く数えていた (最大 6+α 体)。
    //RULES「unitsOnScreen: 今描いている味方と敵の数の合計」どおり、描画数が
    //唯一の源。update の直後なら list.length と一致する (list は 1200 を
    //超えない: 構成員のプールが 1200)。最初の update 前は 0 (何も描かない)。
    drawn: () => mesh.count,
  };
}
