// 夜の環礁: 空・月・水面・島のリング・灯台・霧の層
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS, sandTexture, sandBumpTexture, coralTexture, coralBumpTexture,
  woodTexture, weaveTexture, lighthouseTexture, fogTexture } from './palette.js';

export const LAGOON_R = 60;      // 島リングの中心半径
export const PLAY_R = 46;        // 舟が入れる範囲
export const SPAWN_R = 54;       // 敵が現れるfogの縁

// --- 回 25: 島の輪郭 ---
// JS (椰子・岩・小屋・桟橋の配置) と 水面シェーダー (岸の白い波) で同じ形を使う。
//   isleR: リングの中心半径 (葉と砂州のうねり)・tubeK: 砂州の太さ・heightK: 砂丘の高さ。
//   舟の clamp (PLAY_R 46) と敵の出現 (SPAWN_R 54) は円のままなので、島のうねりは
//   ±3 程度におさえて「岸が曲がっている」読ませ方に留める (遊びの計算は変えない)。
//   ※ 内岸の下限は舟の clamp (PLAY_R 46 + 船体) より内側に出さないように振幅をおさえた。
export function isleR(a)  { return 60.8 + 1.7 * Math.sin(3 * a + 0.7) + 0.9 * Math.sin(7 * a + 2.1); }
export function tubeK(a)  { return 1 + 0.12 * Math.sin(2 * a + 1.9) + 0.06 * Math.sin(5 * a + 0.4); }
export function heightK(a){ return 1 + 0.22 * Math.sin(4 * a + 2.6) + 0.10 * Math.sin(9 * a + 1.2); }
// 島の中心線からの半径オフセット dr (負 = 礁湖側) での砂の面の高さ。0.2 が水面の基準。
export function isleSurfaceY(a, dr) {
  const t = Math.max(0, 1 - (dr / (9 * tubeK(a))) ** 2);
  return 0.2 + 0.38 * heightK(a) * 9 * Math.sqrt(t);
}
// 決定的な乱数 (島の物ごとに形が変わらないように。makeRng と同じ考え方)
function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 島のリング: torus の頂点を (a) 中心半径のうねり (b) 砂州の太さ (c) 砂丘の高さ (d) 表面の
// うねりで変位させて、珊瑚の島の形にする。高さは geometry に焼き込む (mesh の scale は 1)。
function displacedIsleGeometry() {
  const g = new THREE.TorusGeometry(LAGOON_R, 9, 20, 160);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const d = Math.hypot(x, z);
    const dr = (d - LAGOON_R) * tubeK(a) + 0.35 * Math.sin(a * 11 + y * 0.6);
    const d2 = isleR(a) + dr;
    const y2 = 0.2 + y * 0.38 * heightK(a) + 0.18 * Math.sin(a * 7 + d * 0.5);
    pos.setXYZ(i, Math.cos(a) * d2, y2, Math.sin(a) * d2);
  }
  g.computeVertexNormals();
  return g;
}

export function buildWorld(scene) {
  scene.background = new THREE.Color(COLORS.yoiro);
  scene.fog = new THREE.FogExp2(0x1a2c52, 0.005);

  // --- 明かり ---
  // 夜の环礁でも水と舟と敵が見えるように多めの明かり (ART: 明るさの平均 45〜200)
  // 回 34: 半球光を「夜の空の入り光」に寄せる (空は深い藍・地側はもっと暗い・量は絞る)。
  // 量は減らしても影の側が暗くなるだけで、月光と灯りの光り方 (対比) が夜に見える。
  const hemi = new THREE.HemisphereLight(0x4a679a, 0x1e2c46, 0.75);
  scene.add(hemi);

  // 回 34: 月を一段強く・少し冷たく (主光)。影の側との比上げて「月の光」だと読ませる。
  const moon = new THREE.DirectionalLight(0xcadcf2, 3.5);
  moon.position.set(45, 70, -35);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -80;
  moon.shadow.camera.right = 80;
  moon.shadow.camera.top = 80;
  moon.shadow.camera.bottom = -80;
  moon.shadow.camera.near = 10;
  moon.shadow.camera.far = 220;
  // 回 34: 月を強くしたので影の噪声 (acne) が出やすい。normalBias で砂の上の影を clean に。
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.025;
  scene.add(moon);

  // 月の円盤 (空に浮かぶ)
  const moonDisc = new THREE.Mesh(
    new THREE.CircleGeometry(7, 32),
    new THREE.MeshBasicMaterial({ color: 0xd8e6fa, fog: false })
  );
  moonDisc.position.set(-140, 100, -180);
  moonDisc.lookAt(0, 0, 0);
  scene.add(moonDisc);

  // 星
  {
    const n = 350;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 0.9 + 0.08;
      const r = 380;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xcddcf5, size: 1.4, sizeAttenuation: false, fog: false,
      transparent: true, opacity: 0.8,
    }));
    scene.add(stars);
  }

  // --- 水面 (回 8: 浅い所は明るく・深い所は暗く・岸に白い波・月と灯りの映り込み) ---
  // MeshStandardMaterial のまま onBeforeCompile で色と反射を足すので、
  // 影の受け・フォグ・トーンマッピングは従来どおり効く。
  const waterGeo = new THREE.PlaneGeometry(520, 520, 110, 110);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBase = Float32Array.from(waterGeo.attributes.position.array);
  const waterUniforms = {
    uTime: { value: 0 },
    uLampPos: { value: new THREE.Vector3(0, 0, 8) },   // 舟の灯りの水上面的な座標
    uLampColor: { value: new THREE.Color(COLORS.hotarubi) },
    uLampI: { value: 1 },
    uMoonDir: { value: new THREE.Vector3(45, 70, -35).normalize() },
    uMoonColor: { value: new THREE.Color(0xbdd6f2) },
  };
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2e4d7e, roughness: 0.24, metalness: 0.12,
    emissive: 0x0c1a36, emissiveIntensity: 0.55,
  });
  waterMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waterUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        uniform float uTime;
        uniform vec3 uLampPos;
        uniform vec3 uLampColor;
        uniform float uLampI;
        uniform vec3 uMoonDir;
        uniform vec3 uMoonColor;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // 浅い所は明るく (岸に近い礁湖の砂の上)、沖は暗く
        float wr = length(vWPos.xz);
        float shoreGlow = smoothstep(18.0, 50.0, wr);
        vec3 shallowC = vec3(0.05, 0.27, 0.35);
        vec3 deepC = vec3(0.006, 0.017, 0.055);
        diffuseColor.rgb = mix(diffuseColor.rgb, shallowC, shoreGlow * 0.65);
        diffuseColor.rgb = mix(diffuseColor.rgb, deepC, smoothstep(64.0, 88.0, wr) * 0.6);
        // 島の岸に白い波 (回 25: 岸の半径 iR/oR が島の輪郭 along する・ゆらめいて引く)
        float ang = atan(vWPos.z, vWPos.x);
        float wob = sin(ang * 9.0 + uTime * 1.6) * 0.9 + sin(ang * 23.0 - uTime * 2.3) * 0.5;
        float iR = 60.8 + 1.7 * sin(3.0 * ang + 0.7) + 0.9 * sin(7.0 * ang + 2.1)
               - 9.0 * (1.0 + 0.12 * sin(2.0 * ang + 1.9) + 0.06 * sin(5.0 * ang + 0.4));
        float oR = 60.8 + 1.7 * sin(3.0 * ang + 0.7) + 0.9 * sin(7.0 * ang + 2.1)
               + 9.0 * (1.0 + 0.12 * sin(2.0 * ang + 1.9) + 0.06 * sin(5.0 * ang + 0.4));
        float e1 = (wr - (iR + 0.2 + wob)) / 1.6;
        float surf = exp(-e1 * e1);
        float e2 = (wr - (iR + 2.6 + wob * 1.4)) / 1.1;
        surf += 0.7 * exp(-e2 * e2) * (0.55 + 0.45 * sin(uTime * 2.2 + ang * 14.0));
        float e3 = (wr - (oR - 0.2 + wob)) / 1.7;
        surf += 0.8 * exp(-e3 * e3);
        surf = clamp(surf, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.83, 0.95), surf * 0.85);
        // 回 25: 礁盤の外側の沖の暗い海 (ART「沖の暗い海」)。外へ行くほど紺が黒ずむ
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.004, 0.010, 0.030),
          smoothstep(86.0, 150.0, wr) * 0.75);
        // 回 30: 大きな色のうねり — ゆっくり動く明暗の斑 (mottle)。平坦な傾き帯の
        //   中に「水の塊り」を出す。周期は数十メートルなので舟が動いても単調な帯のまま
        //   見えない。平均 0 に近いので明るさの平均にはほぼ中立。
        //   ※ 回 29 はこの変数名に patch (GLSL の予約語) を使ったら全体がコンパイル
        //   失敗した。mottle に変え、test-glsl.mjs の予約語スキャンで防いでいる。
        float mottle = sin(vWPos.x * 0.21 + uTime * 0.35) * sin(vWPos.z * 0.17 - uTime * 0.28)
                     + 0.5 * sin((vWPos.x + vWPos.z) * 0.11 + uTime * 0.19);
        diffuseColor.rgb *= 1.0 + mottle * 0.07;
        // 回 30: 彩度を少し上げる — 灰がかった青ではなく紺寄り («薄い青のシート» 感を消す)。
        //   負値は max ではさむ (shoreGlow の teal と沖の紺が締まる)。
        float lumW = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = max(mix(vec3(lumW), diffuseColor.rgb, 1.14), vec3(0.0));`)
      .replace('#include <tonemapping_fragment>', `
        // 回 30: 細かいささやきの法線 — 3 本の方向性サイン波の解析的な傾き。
        //   頂点の波は粗いので高周波の細部は法線だけで足す (geometry は増やさない)。
        //   傾きは world の xz 平面で作り viewMatrix で view 空間へ回す (normal は
        //   view 空間なのでそのまま足せる)。月の映り込み (moonSpec) がこの砕けた
        //   法線を通るので、月光が水面で「砕けて kirakira する」が実際に効く。
        vec2 rd1 = vec2(0.87, 0.49);
        vec2 rd2 = vec2(-0.42, 0.91);
        vec2 rd3 = vec2(0.99, -0.14);
        float ph1 = dot(vWPos.xz, rd1) * 2.9 + uTime * 2.4;
        float ph2 = dot(vWPos.xz, rd2) * 4.7 - uTime * 3.1;
        float ph3 = dot(vWPos.xz, rd3) * 7.3 + uTime * 4.2;
        vec2 ripG = vec2(0.0);
        ripG += rd1 * (cos(ph1) * 0.045);
        ripG += rd2 * (cos(ph2) * 0.055);
        ripG += rd3 * (cos(ph3) * 0.065);
        vec3 tiltV = (viewMatrix * vec4(-ripG.x, 0.0, -ripG.y, 0.0)).xyz;
        // 月の映り込み (視空間のハイライト・ささやきで砕けて kirakira する)
        vec3 wN = normalize(normal + tiltV * 1.6);
        vec3 wV = normalize(vViewPosition);
        vec3 wL = normalize((viewMatrix * vec4(uMoonDir, 0.0)).xyz);
        vec3 wH = normalize(wL + wV);
        float moonSpec = pow(max(dot(wN, wH), 0.0), 140.0);
        float glit = 0.6 + 0.4 * sin(vWPos.x * 2.1 + uTime * 3.0) * sin(vWPos.z * 1.7 - uTime * 2.2);
        gl_FragColor.rgb += uMoonColor * moonSpec * glit * 0.9;
        // 灯りの映り込み (舟の灯り: まわりの広がり + カメラ側へ伸びる筋)
        vec2 toL = vWPos.xz - uLampPos.xz;
        float lampGlow = exp(-dot(toL, toL) / 26.0);
        vec2 camDir = normalize(cameraPosition.xz - uLampPos.xz + vec2(0.001, 0.001));
        float along = dot(toL, camDir);
        float perp = abs(toL.x * camDir.y - toL.y * camDir.x);
        float streak = exp(-perp * perp / 2.2) * exp(-max(along, 0.0) / 16.0);
        // 回 30: 筋を砕く — 横断方向のサイン積 (brk・0.62〜1.0) と進む方向の速い
        //   揺れ (rip2・0.68〜1.0) を掛けて、なめらかなにじみを「光の筋が砕けた」絵に。
        //   lampGlow (まわりの広がり) は従来どおりなので「灯りが水に伸びる」絵は保つ。
        float brk = 0.81 + 0.19 * sin(perp * 4.6 + along * 1.3 - uTime * 4.0)
                                 * sin(along * 2.2 - uTime * 2.6);
        float rip2 = 0.84 + 0.16 * sin(along * 7.3 - uTime * 8.0);
        streak *= brk * rip2;
        float flick = 0.85 + 0.15 * sin(uTime * 9.0) * sin(uTime * 5.3 + 1.7);
        gl_FragColor.rgb += uLampColor * (lampGlow * 0.30 + streak * 0.45) * uLampI * flick;
        #include <tonemapping_fragment>`);
  };
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.receiveShadow = true;
  scene.add(water);

  // --- 島のリング (珊瑚の島) ---
  // 回 25: torus の頂点を変位させて珊瑚の島の形にする (葉と砂州・砂丘・表面のうねり)。
  //   輪郭 (isleR/tubeK/heightK) は水面シェーダーの岸の波と島の物の配置で共有する。
  // 回 19: 砂の質感。波紋の筋と貝殻のかけら + bump。砂は roughness 1 に近い・metalness 0
  const sandTex = sandTexture();
  const sandBump = sandBumpTexture();
  sandTex.repeat.set(10, 2);
  sandBump.repeat.set(10, 2);
  const island = new THREE.Mesh(
    displacedIsleGeometry(),
    new THREE.MeshStandardMaterial({
      map: sandTex, bumpMap: sandBump, bumpScale: 0.3,
      color: 0xd8c09a, roughness: 0.95, metalness: 0.0,
    })
  );
  island.receiveShadow = true;
  island.castShadow = true;
  scene.add(island);

  // 回 25: 島の上の物は全部「同じ形 → InstancedMesh」(岩・珊瑚・珊瑚枝・椰子の幹と葉・
  //   小屋・桟橋)。配置は島の輪郭 (isleR/isleSurfaceY) で決めるので全部が砂の上に乗る。
  //   決定的乱数 (mulberry32) なので島の形は生成のたびに変わらない。
  const rng = mulberry32(20261215);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
  const _p = new THREE.Vector3(), _s = new THREE.Vector3();
  // 1 個を (方角 a・半径オフセット dr) に置く。yaw は舟の向きと同じ決まり (local +x が内側)
  function putIM(im, i, a, dr, yOff, sx, sy, sz, yaw, tilt) {
    const R = isleR(a) + dr;
    _p.set(Math.cos(a) * R, isleSurfaceY(a, dr) + yOff, Math.sin(a) * R);
    _e.set(tilt * (rng() - 0.5) * 2, yaw, tilt * (rng() - 0.5) * 2);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    im.setMatrixAt(i, _m);
  }

  // 珊瑚の岩 (InstancedMesh・同じ十二面体を 34 個)
  const isleParts = {};
  const rocksIM = isleParts.rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x4a4f63, roughness: 0.92, metalness: 0.05 }),
    34);
  for (let i = 0; i < 34; i++) {
    const a = rng() * Math.PI * 2;
    const dr = -6 + rng() * 13;
    const s = 0.7 + rng() * 1.9;
    putIM(rocksIM, i, a, dr, -s * 0.35, s, s * (0.6 + rng() * 0.6), s, rng() * Math.PI, 0.9);
  }
  rocksIM.castShadow = true;
  rocksIM.receiveShadow = true;
  scene.add(rocksIM);

  // 珊瑚 (回 19 の多孔の模様 + bump) と珊瑚の枝 (錐 4 本を 1 形に合併してインスタンス)
  const coralTex = coralTexture();
  const coralBump = coralBumpTexture();
  coralTex.repeat.set(2, 2);
  coralBump.repeat.set(2, 2);
  const coralMat = new THREE.MeshStandardMaterial({
    map: coralTex, bumpMap: coralBump, bumpScale: 0.25,
    color: COLORS.sango, roughness: 0.85, metalness: 0.0,
    emissive: 0x341008, emissiveIntensity: 0.4,
  });
  const coralsIM = isleParts.corals = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0), coralMat, 18);
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const dr = -5 + rng() * 8;
    const s = 0.5 + rng() * 1.0;
    putIM(coralsIM, i, a, dr, -s * 0.3, s, s * (0.6 + rng() * 0.6), s, rng() * Math.PI, 0.7);
  }
  coralsIM.castShadow = true;
  scene.add(coralsIM);
  {
    const parts = [];
    const tilts = [[0.5, 0, 0], [-0.4, 0.3, 0], [0.1, 0, -0.5], [0.2, 0.2, 0.4]];
    for (const [tx, ty, tz] of tilts) {
      const c = new THREE.ConeGeometry(0.16, 1.1, 5);
      c.translate(0, 0.55, 0);
      c.rotateX(tx); c.rotateZ(tz); c.rotateY(ty);
      c.translate(tx * 0.3, 0, tz * 0.3);
      parts.push(c);
    }
    const branchesIM = isleParts.branches = new THREE.InstancedMesh(mergeGeometries(parts), coralMat, 16);
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const dr = -7 + rng() * 10;
      const s = 0.8 + rng() * 0.9;
      putIM(branchesIM, i, a, dr, -0.05, s, s, s, rng() * Math.PI, 0.15);
    }
    branchesIM.castShadow = true;
    scene.add(branchesIM);
  }

  // 椰子 (幹と葉冠がそれぞれ 1 つの InstancedMesh。葉冠 = 葉 6 枚を 1 形に合併)
  {
    const PALM_N = 18;
    const trunkGeo = new THREE.CylinderGeometry(0.13, 0.22, 1, 6);
    trunkGeo.translate(0, 0.5, 0);   // 根を原点に。scale.y = 高さ
    const leafParts = [];
    for (let k = 0; k < 6; k++) {
      const la = (k / 6) * Math.PI * 2;
      const leaf = new THREE.ConeGeometry(0.32, 2.3, 4);
      leaf.scale(1, 1, 0.3);
      leaf.rotateX(Math.PI / 2.4);   // 先を水平に倒す
      leaf.rotateY(la);
      leaf.rotateZ(0.35);
      leaf.translate(Math.cos(la) * 0.9, 0.15, Math.sin(la) * 0.9);
      leafParts.push(leaf);
    }
    const crownGeo = mergeGeometries(leafParts);
    const trunksIM = isleParts.palmTrunks = new THREE.InstancedMesh(trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }), PALM_N);
    const crownsIM = isleParts.palmCrowns = new THREE.InstancedMesh(crownGeo,
      new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.8 }), PALM_N);
    for (let i = 0; i < PALM_N; i++) {
      const a = (i / PALM_N) * Math.PI * 2 + rng() * 0.3;
      const dr = -4 + rng() * 9;
      const h = 2.6 + rng() * 1.6;
      const s = 0.8 + rng() * 0.5;
      const leanX = (rng() - 0.5) * 0.4, leanZ = (rng() - 0.5) * 0.4;
      const yaw = rng() * Math.PI;
      const R = isleR(a) + dr;
      const bx = Math.cos(a) * R, bz = Math.sin(a) * R;
      const by = isleSurfaceY(a, dr) - 0.35;   // 根を砂に少し埋める
      _p.set(bx, by, bz);
      _e.set(leanX, yaw, leanZ);
      _q.setFromEuler(_e);
      _s.set(s, h, s);
      _m.compose(_p, _q, _s);
      trunksIM.setMatrixAt(i, _m);
      // 葉冠は傾いた幹の先 (local +y をクォータションで回した先)
      _p.set(0, h, 0).applyQuaternion(_q);
      _p.x += bx; _p.y += by; _p.z += bz;
      _e.set(leanX * 0.6, yaw + rng() * 0.5, leanZ * 0.6);
      _q.setFromEuler(_e);
      const cs = s * (0.9 + rng() * 0.4);
      _s.set(cs, cs, cs);
      _m.compose(_p, _q, _s);
      crownsIM.setMatrixAt(i, _m);
    }
    trunksIM.castShadow = true;
    crownsIM.castShadow = true;
    scene.add(trunksIM, crownsIM);
  }

  // 高床小屋 (2 軒。木部 / 茅の屋根 / 灯みの玉がそれぞれ 1 形の InstancedMesh)
  {
    const woodParts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const st = new THREE.CylinderGeometry(0.09, 0.12, 1.8, 5);
      st.translate(sx * 0.8, 0.9, sz * 0.65);
      woodParts.push(st);
    }
    const floor = new THREE.BoxGeometry(2.3, 0.14, 1.9); floor.translate(0, 1.75, 0);
    woodParts.push(floor);
    const wall = new THREE.BoxGeometry(2.0, 1.15, 1.6); wall.translate(0, 2.4, 0);
    woodParts.push(wall);
    const post = new THREE.CylinderGeometry(0.05, 0.05, 0.7, 5); post.translate(1.05, 2.1, 0.85);
    woodParts.push(post);
    const roofGeo = new THREE.ConeGeometry(1.9, 1.3, 4);
    roofGeo.rotateY(Math.PI / 4);   // 四角すい (庇つき小屋の屋根)
    roofGeo.translate(0, 3.55, 0);
    const lanternGeo = new THREE.SphereGeometry(0.13, 8, 6);
    lanternGeo.translate(1.05, 2.5, 0.85);

    const hutWoodTex = woodTexture();
    const thatchTex = weaveTexture();
    thatchTex.repeat.set(2, 1);
    const woodMat = new THREE.MeshStandardMaterial({
      map: hutWoodTex, color: 0x7a5636, roughness: 0.85, metalness: 0.0,
    });
    const thatchMat = new THREE.MeshStandardMaterial({
      map: thatchTex, color: 0x9a7a42, roughness: 0.9, metalness: 0.0,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0x2a2418, emissive: COLORS.hotarubi, emissiveIntensity: 2.4,
    });
    const woodIM = isleParts.hutWood = new THREE.InstancedMesh(mergeGeometries(woodParts), woodMat, 2);
    const roofIM = isleParts.hutRoof = new THREE.InstancedMesh(roofGeo, thatchMat, 2);
    const lanternIM = isleParts.hutLantern = new THREE.InstancedMesh(lanternGeo, lanternMat, 2);
    const spots = [0.95, 3.95];
    for (let i = 0; i < 2; i++) {
      const a = spots[i];
      const dr = -4.5;
      const R = isleR(a) + dr;
      _p.set(Math.cos(a) * R, isleSurfaceY(a, dr) - 0.15, Math.sin(a) * R);
      _e.set(0, Math.PI - a + (rng() - 0.5) * 0.4, 0);   // 戸口を礁湖へ
      _q.setFromEuler(_e);
      _s.set(1, 1, 1);
      _m.compose(_p, _q, _s);
      woodIM.setMatrixAt(i, _m);
      roofIM.setMatrixAt(i, _m);
      lanternIM.setMatrixAt(i, _m);
    }
    woodIM.castShadow = true;
    roofIM.castShadow = true;
    scene.add(woodIM, roofIM, lanternIM);
  }

  // 桟橋 (2 本。板 + 杭 + 係船柱を 1 形に合併して InstancedMesh。local +x が礁湖へ向く)
  {
    const parts = [];
    for (let i = 0; i < 9; i++) {
      const p = new THREE.BoxGeometry(1.6, 0.09, 0.5);
      p.translate(0.4 + i * 0.62, 1.02, 0);
      parts.push(p);
    }
    for (const x of [0.6, 2.6, 4.6]) for (const z of [-0.6, 0.6]) {
      const c = new THREE.CylinderGeometry(0.09, 0.12, 2.4, 5);
      c.translate(x, 0, z);
      parts.push(c);
    }
    const end = new THREE.CylinderGeometry(0.09, 0.11, 1.0, 5);
    end.translate(5.9, 1.4, 0);
    parts.push(end);
    const pierTex = woodTexture();
    pierTex.repeat.set(3, 1);
    const pierMat = new THREE.MeshStandardMaterial({
      map: pierTex, color: 0x7a5636, roughness: 0.85, metalness: 0.0,
    });
    const pierIM = isleParts.piers = new THREE.InstancedMesh(mergeGeometries(parts), pierMat, 2);
    const spots = [2.35, 5.5];
    for (let i = 0; i < 2; i++) {
      const a = spots[i];
      const R = isleR(a) - 8.0;   // 砂州の内斜面から礁湖へ伸びる
      _p.set(Math.cos(a) * R, 0, Math.sin(a) * R);
      _e.set(0, Math.PI - a, 0);
      _q.setFromEuler(_e);
      _s.set(1, 1, 1);
      _m.compose(_p, _q, _s);
      pierIM.setMatrixAt(i, _m);
    }
    pierIM.castShadow = true;
    pierIM.receiveShadow = true;
    scene.add(pierIM);
  }

  // --- 沖の灯台 (まだ火は点いていない) ---
  // 回 16: クリアの場面で火がともる。灯りの玉の発光と点光源、回る光の筋 (2 枚の加算の板)、
  // 広がって消える光の玉。bloom レイヤーには載せない (ART: 弾・灯り・灯油の滴だけ)。
  const lh = new THREE.Group();
  let lhLit = false;      // 火がともり始めたか
  let litK = 0;           // 点灯の進行 0..1
  let fogK = 1;           // 霧が晴れる割合 1..0 (setFogClear)
  {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(5, 0),
      new THREE.MeshStandardMaterial({ color: 0x3a4152, roughness: 0.95 }));
    rock.scale.y = 0.45;
    rock.position.y = 0.4;
    lh.add(rock);
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.9, 11, 10),
      new THREE.MeshStandardMaterial({ map: lighthouseTexture(), roughness: 0.8, metalness: 0.05 }));
    tower.position.y = 6.4;
    tower.castShadow = true;
    lh.add(tower);
    // 回 25: 回廊 (手すり輪) と屋根。沖から読んでも「灯台」になるように
    const gallery = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.07, 6, 18),
      new THREE.MeshStandardMaterial({ color: 0x3a4152, roughness: 0.6, metalness: 0.5 }));
    gallery.rotation.x = Math.PI / 2;
    gallery.position.y = 11.95;
    lh.add(gallery);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(1.5, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x232c44, roughness: 0.8, metalness: 0.1 }));
    roof.position.y = 13.9;
    roof.castShadow = true;
    lh.add(roof);
  }
  const lhLampMat = new THREE.MeshStandardMaterial({
    color: 0x2a2418, emissive: COLORS.hotarubi, emissiveIntensity: 0.35,
  });
  const lhLamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), lhLampMat);
  lhLamp.position.y = 12.6;
  lh.add(lhLamp);
  // 灯りの玉 (加算の光)
  const lhGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffd9a0, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const lhGlow = new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 10), lhGlowMat);
  lhGlow.position.y = 12.6;
  lh.add(lhGlow);
  // 灯台の点光源 (まわりの岩と水面だけ照らす)
  const lhLight = new THREE.PointLight(COLORS.hotarubi, 0, 150, 1.8);
  lhLight.position.y = 12.6;
  lh.add(lhLight);
  // 回る光の筋: 水平な加算の板 2 枚 (逆向き)。灯台を中心にゆっくり回る
  const lhBeamPivot = new THREE.Group();
  lhBeamPivot.position.y = 12.6;
  const lhBeamGeo = new THREE.PlaneGeometry(95, 3.4);
  lhBeamGeo.translate(47.5, 0, 0);
  lhBeamGeo.rotateX(-Math.PI / 2);
  const lhBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffc878, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide, fog: false,
  });
  const lhBeamA = new THREE.Mesh(lhBeamGeo, lhBeamMat);
  const lhBeamB = new THREE.Mesh(lhBeamGeo, lhBeamMat);
  lhBeamB.rotation.y = Math.PI;
  lhBeamPivot.add(lhBeamA, lhBeamB);
  lh.add(lhBeamPivot);
  lh.position.set(0, 0, -105);
  scene.add(lh);

  // --- 霧の層 (回 21: 3 層の流れる板 + 波ごとの濃さ + 舟の灯りのまわりが晴れる) ---
  // ART: 「霧は層にして流す (薄い霧の板か粒)。霧が濃くても、舟の周りは灯りで見える」。
  //   層 1 (水面すれすれ・濃い・遅い) / 層 2 (中層・逆向きに流れる) / 層 3 (高い霞・速い)。
  //   層ごとに回る向きと速さが違うので、重なる所と空く所がゆっくり作り直される (流し)。
  //   灯りの晴らしはシェーダーでやる: 舟の灯りの座標からの距離で alpha を落とし、
  //   晴れ始めの縁だけ蛍火色に寄せる (灯りが霧に散る感じ)。draw call は板の枚数だけ。
  const fogUniforms = {
    uLampPos: { value: new THREE.Vector3(0, 0, 8) },   // 舟の灯り (setLamp で更新)
    uLampR: { value: 9.5 },                            // 晴れ始める半径
    uWarm: { value: new THREE.Color(COLORS.hotarubi) },
    uLampI: { value: 1 },                              // 灯りの強さ (撃つと上がる)
  };
  const fogTex = fogTexture();
  function makeFogMaterial(alpha) {
    const mat = new THREE.MeshBasicMaterial({
      map: fogTex, color: 0x8fa3cc, transparent: true,
      opacity: alpha, depthWrite: false, fog: false,
    });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, fogUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos;
          uniform vec3 uLampPos;
          uniform float uLampR;
          uniform vec3 uWarm;
          uniform float uLampI;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          // 舟の灯りのまわりを晴らす (回 21): 近いほど霧を thin に、縁は灯りで暖める
          float fld = distance(vWPos.xz, uLampPos.xz);
          float fclear = smoothstep(uLampR * 0.4, uLampR, fld);
          float fwarm = fclear * (1.0 - smoothstep(uLampR, uLampR * 2.1, fld));
          diffuseColor.a *= fclear;
          diffuseColor.rgb = mix(diffuseColor.rgb, uWarm,
            fwarm * 0.35 * clamp(uLampI, 0.0, 2.0));`);
    };
    return mat;
  }
  // 層ごとの決まり: 高さ・板の大きさ・回る速さ (rad/s・向きも速さも層ごとに違う)
  const FOG_LAYERS = [
    { n: 10, y: [0.5, 1.3], size: [42, 78], spin: 0.016, alpha: 0.115 },
    { n: 8, y: [1.7, 2.7], size: [56, 95], spin: -0.011, alpha: 0.08 },
    { n: 6, y: [3.1, 4.2], size: [72, 112], spin: 0.024, alpha: 0.05 },
  ];
  const fogPlates = [];
  const fogGroups = [];
  for (const L of FOG_LAYERS) {
    const group = new THREE.Group();
    group.userData.spin = L.spin;
    fogGroups.push(group);
    scene.add(group);
    for (let i = 0; i < L.n; i++) {
      const mat = makeFogMaterial(L.alpha * (0.85 + Math.random() * 0.3));
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      p.rotation.x = -Math.PI / 2;
      const size = L.size[0] + Math.random() * (L.size[1] - L.size[0]);
      p.scale.set(size, size, 1);
      const plate = {
        mesh: p,
        angle: Math.random() * Math.PI * 2,
        radius: 12 + Math.random() * 58,
        speed: (0.008 + Math.random() * 0.016) * (Math.random() < 0.5 ? -1 : 1),
        y: L.y[0] + Math.random() * (L.y[1] - L.y[0]),
        pulse: Math.random() * Math.PI * 2,
        baseAlpha: mat.opacity,
        layer: fogGroups.length - 1,
      };
      fogPlates.push(plate);
      group.add(p);
    }
  }
  // 霧の濃さ (回 21): 波が進むほど濃くする。main.js の startWave から呼ぶ。
  //   snap=true なら即座に (やり直し用)。update でなめらかに追う。
  let fogDensity = 1;
  let fogDensityTarget = 1;
  function setFogDensity(k, snap = false) {
    fogDensityTarget = THREE.MathUtils.clamp(k, 0.2, 2.2);
    if (snap) fogDensity = fogDensityTarget;
  }

  function update(t, dt) {
    waterUniforms.uTime.value = t;
    // 水面の波 (回 8: 細かいささやきを 1 本足して映り込みが砕けやすくした)
    const pos = waterGeo.attributes.position;
    const arr = pos.array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = waterBase[i], z = waterBase[i + 2];
      arr[i + 1] =
        0.14 * Math.sin(x * 0.24 + t * 1.1) +
        0.11 * Math.cos(z * 0.31 + t * 0.85) +
        0.06 * Math.sin((x + z) * 0.42 + t * 1.7) +
        0.045 * Math.sin(x * 0.85 - z * 0.6 + t * 2.6);
    }
    pos.needsUpdate = true;
    waterGeo.computeVertexNormals();

    // 霧の層 (回 21): 層ごとに流し・板ごとにゆらめき・全体は fogDensity (波) と fogK (晴らし)
    fogDensity += (fogDensityTarget - fogDensity) * (1 - Math.exp(-0.6 * dt));
    for (const g of fogGroups) g.rotation.y += g.userData.spin * dt;
    for (const f of fogPlates) {
      f.angle += f.speed * dt;
      const r = f.radius + Math.sin(t * 0.05 + f.pulse) * 2.5;   // 半径もゆっくり呼吸
      f.mesh.position.set(
        Math.cos(f.angle) * r,
        f.y + Math.sin(t * 0.35 + f.pulse) * 0.35,
        Math.sin(f.angle) * r);
      f.mesh.material.opacity =
        f.baseAlpha * (0.75 + 0.25 * Math.sin(t * 0.3 + f.pulse)) * fogDensity * fogK;
    }

    // 灯台の点灯 (回 16): 火がともると約 1.4 秒で明るさが上がる。光の筋は回り続ける
    if (lhLit) {
      litK = Math.min(1, litK + dt / 1.4);
      const e = litK * litK * (3 - 2 * litK);   // smoothstep
      lhLampMat.emissiveIntensity = 0.35 + e * 6.5;
      lhLight.intensity = e * 1800;
      lhGlowMat.opacity = e * 0.55;
      lhBeamMat.opacity = e * 0.30;
      lhBeamPivot.rotation.y += dt * 0.85;
      lhGlow.scale.setScalar(1 + 0.08 * Math.sin(t * 2.4));
    }
  }

  // 灯台の火をともす (クリアの場面・main.js の演出から呼ぶ)。何度呼んでも安全
  function igniteLighthouse() { lhLit = true; }

  // 灯台と霧を最初に戻す (やり直し用)
  function resetLighthouse() {
    lhLit = false; litK = 0; fogK = 1;
    lhLampMat.emissiveIntensity = 0.35;
    lhLight.intensity = 0;
    lhGlowMat.opacity = 0;
    lhGlow.scale.setScalar(1);
    lhBeamMat.opacity = 0;
  }

  // 霧を晴らす (0: 全部消える・1: 従来どおり)
  function setFogClear(k) { fogK = THREE.MathUtils.clamp(k, 0, 1); }

  // 舟の灯りの位置と強さ (水面の映り込み + 霧の晴らし用・main.js のループから呼ぶ)
  function setLamp(pos, intensity) {
    waterUniforms.uLampPos.value.set(pos.x, 0, pos.z);
    waterUniforms.uLampI.value = intensity;
    fogUniforms.uLampPos.value.set(pos.x, 0, pos.z);
    fogUniforms.uLampI.value = intensity;
  }

  return {
    update, moon, water, setLamp,
    igniteLighthouse, resetLighthouse, setFogClear, setFogDensity,
    lighthouse: lh, lampMat: lhLampMat, lampLight: lhLight,
    beamMat: lhBeamMat, glowMat: lhGlowMat, fogPlates, fogGroups, fogUniforms,
    island, isleParts,
  };
}