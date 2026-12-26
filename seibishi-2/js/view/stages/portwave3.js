// 大波の水壁の形と材質 (034b): portwave.js から分けた (400 行の決まり)。
//   034b: 後ろの端 (進む向きと反対側) をなめらかに消す。
//   ・波の天辺 (x 0.25) から後ろへ 4 メートル (x -3.75) までは今の濃さ。
//     そこから 5 メートル (x -8.75) かけて、濃さ (頂点色の 4 つ目の値) を 0 へ。
//   ・後ろの端の線はまっすぐではなく、0.6 メートルぐらい出たり入ったり (シェーダー)。
//   ・その端に、白いあわの細い線を 2 本 (はば 0.15・濃さ 60%)。
//   waveGeo() と waveWallMat() は build のとき 1 回だけ動く (毎コマではない)。
import * as THREE from 'three';

export const FADE_X0 = -8.75;   // 後ろの端: 濃さ 0 (天辺から 4 メートル + 5 メートル)
export const FADE_X1 = -3.75;   // ここより前は今の濃さ
export const EDGE_AMP = 0.6;    // 後ろの端の線は 0.6 メートルぐらい出たり入る

// 034a: 大波の横の形 (x = 進む向き・y = 高さ)。なめらかな線でつなぎ、
//   前の上がくるんと前へ巻く形。底 (y 0.02) で閉じる。
//   034b: 後ろを -9.8 まで延ばした (形の端より先に濃さが 0 になる所へ)。
const WAVE_PTS = [
  [-9.8, 0.02], [-7.0, 0.02], [-4.5, 0.35], [-2.2, 1.00], [-0.6, 1.90], [0.25, 2.25],
  [0.85, 2.05], [1.05, 1.60], [0.70, 1.35], [0.35, 0.80], [0.45, 0.02],
];
const C_BOT = new THREE.Color(0x1f86d6);   // 下
const C_MID = new THREE.Color(0x3fb2f0);   // 中
const C_TOP = new THREE.Color(0x8fe0fa);   // 上
const C_TIP = new THREE.Color(0xffffff);   // tip (巻いた先)
const _c = new THREE.Color();

// 水壁 1 枚の geometry (z に 64/slabN だけ押し出す。頂点色は高さで、
// 4 つ目の値が濃さ: FADE_X1 より前は 1、FADE_X0 で 0 へ)。
export function waveGeo(slabN) {
  const shape = new THREE.Shape();
  shape.moveTo(WAVE_PTS[0][0], WAVE_PTS[0][1]);
  const v2 = [];
  for (let i = 1; i < WAVE_PTS.length; i++) {
    v2.push(new THREE.Vector2(WAVE_PTS[i][0], WAVE_PTS[i][1]));
  }
  shape.splineThru(v2);
  shape.lineTo(WAVE_PTS[0][0], WAVE_PTS[0][1]);   // 底を引いて閉じる
  const depth = 64 / slabN + 0.04;               // 継ぎ目の隙間を 0.04 重なる
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 48 });
  geo.translate(0, 0, -depth / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    let t = (y - 0.02) / 2.23;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    if (t < 0.42) _c.copy(C_BOT).lerp(C_MID, t / 0.42);
    else if (t < 0.82) _c.copy(C_MID).lerp(C_TOP, (t - 0.42) / 0.40);
    else _c.copy(C_TOP).lerp(C_TIP, (t - 0.82) / 0.18);
    // 巻いた先 (x 0.45 より前へ・y 1.1 より上) は白へ溶かす。
    let tf = (x - 0.45) / 0.6;
    if (tf < 0) tf = 0; else if (tf > 1) tf = 1;
    let tg = (y - 1.1) / 0.9;
    if (tg < 0) tg = 0; else if (tg > 1) tg = 1;
    _c.lerp(C_TIP, tf * tg * 0.9);
    // 034b: 濃さ (4 つ目の値)。FADE_X1 から後ろへ FADE_X1-FADE_X0 メートルで 0 へ。
    let a = (x - FADE_X0) / (FADE_X1 - FADE_X0);
    if (a < 0) a = 0; else if (a > 1) a = 1;
    a = a * a * (3 - 2 * a);
    col[i * 4] = _c.r; col[i * 4 + 1] = _c.g; col[i * 4 + 2] = _c.b;
    col[i * 4 + 3] = a;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return geo;
}

// 水壁の材質 (034b)。頂点色 (rgb = 高さ・a = 濃さ) にシェーダーを足す。
//   ・後ろの端の線を ±EDGE_AMP ぐらい出たり入るわせる (vWz と uWave でうねる)。
//   ・端に白いあわの細い線 2 本 (はば 0.15・濃さ 60%)。材質の opacity 0.85 が
//     掛かるので、線は 0.6/0.85 ≒ 0.706 まで上げる。
//   three r187 では color 属性が 4 つの時に vColor は vec4 (rgb は vColor.rgb)。
export function waveWallMat(uWave) {
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true, toneMapped: false, transparent: true, opacity: 0.85,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWave = uWave;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>',
        '#include <common>\nvarying float vLx;\nvarying float vWz;')
      .replace('#include <project_vertex>',
        '#include <project_vertex>\n' +
        'vLx = position.x;\n' +
        '#ifdef USE_INSTANCING\n' +
        'vWz = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).z;\n' +
        '#else\n' +
        'vWz = (modelMatrix * vec4(transformed, 1.0)).z;\n' +
        '#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>',
        '#include <common>\nvarying float vLx;\nvarying float vWz;\nuniform float uWave;')
      // 034b 直し: vColor は fragment では読み取り専用 (代入できない)。
      //   #include <color_fragment> をCustom に置き換え、濃さとあわは
      //   diffuseColor に直接掛ける (rgb は vColor.rgb、a は max(fm, あわ))。
      .replace('#include <color_fragment>',
        '#if defined( USE_COLOR_ALPHA )\n' +
        'diffuseColor.rgb *= vColor.rgb;\n' +
        'float wob = 0.45 * sin(vWz * 0.5 + uWave * 2.0) + 0.15 * sin(vWz * 1.13 - uWave * 3.1);\n' +
        'float fm = smoothstep(' + FADE_X0 + ' + wob, ' + FADE_X1 + ' + wob, vLx);\n' +
        'float d1 = abs(vLx - (' + (FADE_X0 + 0.35) + ' + wob));\n' +
        'float d2 = abs(vLx - (' + (FADE_X0 + 1.15) + ' + wob));\n' +
        'float foam = max(1.0 - smoothstep(0.045, 0.075, d1), 1.0 - smoothstep(0.045, 0.075, d2));\n' +
        'diffuseColor.a *= max(fm, foam * 0.706);\n' +
        'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam);\n' +
        '#elif defined( USE_COLOR )\n' +
        'diffuseColor.rgb *= vColor;\n' +
        '#endif');
  };
  return mat;
}