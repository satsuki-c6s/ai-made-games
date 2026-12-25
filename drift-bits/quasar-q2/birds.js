// birds.js - 鳥の群れ (I25): 空と遠景の動き
// 2 群の鳥が谷と北の空をゆっくり回る。1 つの InstancedMesh (draw call +1)。
// 羽ばたきは頂点シェーダー (uTime + 羽ごとの位相)・遠景は霧色に溶ける。
// DOM を触らない純粋モジュールなので node のテストからそのまま読める。
import * as THREE from 'three';

const BIRD_VERT = `
attribute float aPhase;
attribute float aWing;
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vCol;
void main() {
  vec3 p = position;
  float f = sin(uTime * 8.0 + aPhase);
  p.y += f * 0.42 * abs(aWing); // 翼先が上下に動く (羽ばたき)
  vec4 wp = instanceMatrix * vec4(p, 1.0);
  vec4 mv = modelViewMatrix * wp;
  float d = length(mv.xyz);
  float fog = smoothstep(uFogNear, uFogFar, d);
  vec3 base = uColor * (0.78 + 0.22 * (0.5 + 0.5 * f)); // 羽ばたきで明滅
  vCol = mix(base, uFogColor, fog);
  gl_Position = projectionMatrix * mv;
}
`;

const BIRD_FRAG = `
varying vec3 vCol;
void main() { gl_FragColor = vec4(vCol, 1.0); }
`;

// 鳥の 1 羽: 2 枚の三角 (V 字・前が +z)。aWing = x 座標 (翼の先ほど大きく動く)
function birdGeometry() {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([
    0, 0, 0.16, -1.0, 0, -0.06, 0, 0, -0.12, // 左翼
    0, 0, 0.16, 0, 0, -0.12, 1.0, 0, -0.06,  // 右翼
  ]);
  const wing = new Float32Array([0, -1, 0, 0, 0, 1]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.BufferAttribute(wing, 1));
  return g;
}

// 群れの定義: 谷の上を大きい群れ・北の空を小さい群れ (逆向き)
export const FLOCKS = [
  { count: 18, cx: 0, cz: 90, y: 82, radius: 230, speed: 0.045, spread: 26, ySpread: 9, bob: 1.6, bobAmp: 1.2 },
  { count: 10, cx: -40, cz: 160, y: 118, radius: 110, speed: -0.07, spread: 16, ySpread: 6, bob: 2.3, bobAmp: 0.9 },
];

export function createBirds(scene, opts = {}) {
  const fog = opts.fog || null;
  const flocks = FLOCKS.map((f) => ({ ...f }));
  const total = flocks.reduce((a, f) => a + f.count, 0);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x45413d) }, // 岩灰を暗くした色 (遠くで霧に溶ける)
      uFogColor: { value: new THREE.Color(fog ? fog.color.getHex() : 0xd8ecf6) },
      uFogNear: { value: fog ? fog.near : 260 },
      uFogFar: { value: fog ? fog.far : 1250 },
    },
    vertexShader: BIRD_VERT,
    fragmentShader: BIRD_FRAG,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(birdGeometry(), mat, total);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // 1 羽ごとのばらつき (円軌道の半径・高さ・位相・大きさ)
  const birds = [];
  const phases = new Float32Array(total);
  let i = 0;
  for (const f of flocks) {
    for (let b = 0; b < f.count; b++) {
      birds.push({
        flock: f,
        a0: (b / f.count) * Math.PI * 2 + Math.random() * 0.5,
        rJit: (Math.random() - 0.5) * 2 * f.spread,
        yJit: (Math.random() - 0.5) * 2 * f.ySpread,
        bobPhase: Math.random() * Math.PI * 2,
        scale: 1.3 + Math.random() * 0.6,
      });
      phases[i] = Math.random() * Math.PI * 2;
      i++;
    }
  }
  mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  scene.add(mesh);

  const m4 = new THREE.Matrix4();
  const sv = new THREE.Vector3();
  let time = 0;

  const update = (dt) => {
    time += dt;
    for (let bIdx = 0; bIdx < birds.length; bIdx++) {
      const bird = birds[bIdx];
      const f = bird.flock;
      const a = time * f.speed + bird.a0;
      const r = f.radius + bird.rJit;
      const x = f.cx + Math.cos(a) * r;
      const z = f.cz + Math.sin(a) * r;
      const y = f.y + bird.yJit + Math.sin(time * f.bob + bird.bobPhase) * f.bobAmp;
      // 進行方向 (円の接線) へ向ける
      const dir = Math.sign(f.speed) || 1;
      const hx = -Math.sin(a) * dir;
      const hz = Math.cos(a) * dir;
      m4.makeRotationY(Math.atan2(hx, hz));
      sv.setScalar(bird.scale);
      m4.scale(sv);
      m4.setPosition(x, y, z);
      mesh.setMatrixAt(bIdx, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mat.uniforms.uTime.value = time;
  };

  update(0); // 起動時の位置
  return { mesh, update, count: total, mat };
}