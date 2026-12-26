// 海 (032): ShaderMaterial 1 枚。x 22〜100・z -80〜80・面の高さ y = -1.7。
// 絵本のように、はっきりした 4 色 (深い・中・明るい・光) で波の絵を描く。
// buildSea(group) は build のとき 1 回だけ動く。syncSea(T, sim, now) だけが毎コマ
// (uniform の時刻と、面の上下する動き。毎コマ新しい物を作らない)。
import * as THREE from 'three';

const VERT = `
varying vec3 vW;
varying float vDist;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uBright;
uniform vec3 uSpark;
uniform vec3 uFog;
varying vec3 vW;
varying float vDist;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  float x = vW.x, z = vW.z, t = uTime;
  // 波の 2 本の sin の和 (032 の数)。
  float w = sin(x * 0.55 + t * 0.9 + sin(z * 0.35 + t * 0.5) * 1.4)
          + sin(z * 0.7 - t * 0.7 + sin(x * 0.4) * 1.2);
  // はっきりした 4 色 (境は 0.05 だけぼかす)。
  vec3 col = uDeep;
  col = mix(col, uMid, smoothstep(0.05, 0.15, w));
  col = mix(col, uBright, smoothstep(0.85, 0.95, w));

  // きらきら: 0.7 メートルのますごとに、乱数で 1 割のますだけ。
  // sin(t*3 + 乱数*6.28) > 0.75 の時に、小さなひし形の光。
  vec2 cell = floor(vec2(x, z) / 0.7);
  float r1 = hash(cell);
  float r2 = hash(cell + 31.7);
  if (r1 < 0.1) {
    float tw = sin(t * 3.0 + r2 * 6.28318);
    if (tw > 0.75) {
      vec2 cc = (cell + 0.5) * 0.7 - vec2(x, z);
      float s = 0.09 + 0.07 * (tw - 0.75) * 4.0;
      if (abs(cc.x) + abs(cc.y) < s) col = uSpark;
    }
  }

  // 岸の壁ぎわ (x 22〜23.4) の白い泡の線。太さは sin(z*1.3 + t*1.6) でゆれる。
  // その外に、うすい 2 本目。
  float fx = x - 22.0;
  float th = 0.8 + 0.45 * sin(z * 1.3 + t * 1.6);
  float f1 = (1.0 - smoothstep(th - 0.12, th + 0.06, fx)) * smoothstep(-0.02, 0.12, fx);
  float f2 = (1.0 - smoothstep(0.05, 0.16, abs(fx - th - 0.62))) * 0.55
           * smoothstep(th, th + 0.2, fx);
  col = mix(col, vec3(0.98, 0.99, 0.96), clamp(f1 + f2, 0.0, 1.0));

  // 遠くは、霧の色へなじませる。
  col = mix(col, uFog, smoothstep(45.0, 150.0, vDist));

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function buildSea(group) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x2a8fbf) },    // 深い色
      uMid: { value: new THREE.Color(0x3fb0cf) },     // 中の色
      uBright: { value: new THREE.Color(0x7fd9dd) }, // 明るい色
      uSpark: { value: new THREE.Color(0xfff3c4) },  // 光 (きらきら・泡の素地)
      uFog: { value: new THREE.Color(0xffe3bd) },    // 霧の色 (look.fog と同じ)
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(78, 160), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(61, -1.7, 0);   // x 22〜100・z -80〜80
  mesh.frustumCulled = false;
  group.add(mesh);
  return { mesh, mat };
}

// 面の上下する動き (0.12 メートル・5 秒) と、波の時刻。
export function syncSea(T, sim, now) {
  T.mat.uniforms.uTime.value = now;
  T.mesh.position.y = -1.7 + Math.sin(now * Math.PI * 2 / 5) * 0.06;
}