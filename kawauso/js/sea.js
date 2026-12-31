import * as THREE from 'three';
import { seaRockData } from './rocks.js';
import { GROUND_BOUNDS } from './ground.js';
import { FORD_A, FORD_B, FORD_R, FORD_FADE } from './ford.js'; // round 43: ford water

// Four overlapping wave trains (different size, direction, speed), shared by
// the vertex shader (height) and the fragment shader (surface normal).
// Directions are unit-length and deliberately non-orthogonal, with incommensurate
// wavelengths, so no grid or evenly spaced rows can appear.
const WAVES = `
  float wave(vec2 p, vec2 dir, float len, float amp, float spd, inout vec2 grad) {
    float k = 6.2831853 / len;
    float ph = dot(dir, p) * k + uT * spd;
    grad += dir * (amp * k * cos(ph));
    return amp * sin(ph);
  }
  float waveSum(vec2 p, inout vec2 grad) {
    return wave(p, vec2(0.944, 0.330), 15.0, 0.052, 0.80, grad)
         + wave(p, vec2(-0.514, 0.858), 8.2, 0.030, 1.15, grad)
         + wave(p, vec2(0.870, -0.492), 4.1, 0.015, 1.60, grad)
         + wave(p, vec2(-0.316, -0.949), 2.3, 0.007, 2.20, grad);
  }`;

// Smooth 2D value noise (bilinear + smoothstep): used for the slow shimmer so
// neither its spots nor its timing can fall into rows or columns.
const NOISE = `
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
  }`;

// Sea, sky, clouds and lights. Foam uses the island height texture.
export function createSkyAndSea(scene, heightTex) {
  scene.fog = new THREE.Fog(0xe2f2f8, 95, 340);

  // ---- sky dome: blue above, warm light below ----
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x59a9e6) },  // light clear-morning blue
        mid: { value: new THREE.Color(0xc6e6f4) },
        bot: { value: new THREE.Color(0xedf8fb) },  // whitish aqua below
      },
      vertexShader: `
        varying vec3 vP;
        void main() {
          vP = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
        varying vec3 vP;
        void main() {
          float y = vP.y;
          vec3 c = y > 0.0 ? mix(mid, top, pow(y, 0.55))
                           : mix(mid, bot, pow(min(-y * 3.0, 1.0), 0.7));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
  sky.frustumCulled = false;
  scene.add(sky);

  // ---- sea: one big ROUND surface (no corners at the horizon), bright blue
  // offshore, hazy into the low-sky color, ripples + sun sparkle, moving foam ----
  const seaGeo = new THREE.RingGeometry(0.5, 410, 128, 60);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.ShaderMaterial({
    fog: false,
    transparent: true, // round 43: only the ford opens up; everywhere else alpha stays 1
    uniforms: {
      uT: { value: 0 },
      uH: { value: heightTex },
      uHRect: { value: new THREE.Vector4(GROUND_BOUNDS.minX, GROUND_BOUNDS.minZ,
                                         GROUND_BOUNDS.sizeX, GROUND_BOUNDS.sizeZ) },
      shallow: { value: new THREE.Color(0x93e6da) }, // bright aqua at the shore
      midC: { value: new THREE.Color(0x57c8c2) },   // blue-green on the way out
      deep: { value: new THREE.Color(0x6fb8e8) },   // light blue offshore
      hazeC: { value: new THREE.Color(0xd8eef8) }, // low-sky color for the haze
      foamC: { value: new THREE.Color(0xffffff) },
      // round 43: the ford — brighter aqua,半透明 enough to see the pale bed
      uFordA: { value: new THREE.Vector2(FORD_A.x, FORD_A.z) },
      uFordB: { value: new THREE.Vector2(FORD_B.x, FORD_B.z) },
      uFordR: { value: FORD_R },
      uFordFade: { value: FORD_FADE },
      fordC: { value: new THREE.Color(0xbdf3e4) },
      uSunDir: { value: new THREE.Vector3(38, 55, 24).normalize() },
      // sea rocks (x, z, waterline radius, phase), filled from rocks.js
      uRocks: { value: [new THREE.Vector4(), new THREE.Vector4(),
                        new THREE.Vector4(), new THREE.Vector4()] },
    },
    vertexShader: `
      uniform float uT;
      ${WAVES}
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 g;
        wp.y += waveSum(wp.xz, g);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uT; uniform sampler2D uH; uniform vec4 uHRect;
      ${WAVES}
      uniform vec3 shallow; uniform vec3 midC; uniform vec3 deep;
      uniform vec3 hazeC; uniform vec3 foamC; uniform vec3 uSunDir;
      uniform vec4 uRocks[4];
      uniform vec2 uFordA; uniform vec2 uFordB;
      uniform float uFordR; uniform float uFordFade; uniform vec3 fordC;
      varying vec3 vW;
      ${NOISE}
      void main() {
        vec2 uv = (vW.xz - uHRect.xy) / uHRect.zw;
        float h = texture2D(uH, uv).r * (255.0 / 21.0) - (85.0 / 21.0);
        float depth = -h;
        // bright aqua shore -> blue-green -> light blue offshore, smooth joins
        vec3 col = mix(shallow, midC, smoothstep(0.02, 1.15, depth));
        col = mix(col, deep, smoothstep(0.9, 3.4, depth));
        // round 43: the ford - distance to the ford line gives a smooth weight
        // (1 inside, 0 past FORD_FADE): brighter aqua, calm water, soft edges
        vec2 fp = vW.xz - uFordA;
        vec2 fdir = uFordB - uFordA;
        float ft = clamp(dot(fp, fdir) / dot(fdir, fdir), 0.0, 1.0);
        float fk = 1.0 - smoothstep(uFordR, uFordFade, length(fp - fdir * ft));
        col = mix(col, fordC, fk * 0.85);
        // surface normal: fine waves up close; far away the x axis is
        // stretched so the waves turn into long horizontal bands
        float dist = length(vW.xz - cameraPosition.xz);
        float nearW = 1.0 - smoothstep(25.0, 140.0, dist);
        float farW = smoothstep(40.0, 170.0, dist);
        vec2 g;
        waveSum(vW.xz, g);
        vec2 g2;
        waveSum(vec2(vW.x / 8.0, vW.z), g2);
        vec3 n = normalize(vec3(-(g.x * nearW + g2.x * farW * 0.55),
                                1.0,
                                -(g.y * nearW + g2.y * farW * 0.55)));
        // light/dark face difference tripled (0.09 -> 0.27)
        col *= 0.95 + 0.27 * max(dot(n, uSunDir), 0.0);
        float far = 1.0 - smoothstep(35.0, 230.0, dist);
        // sun glint: thin streaks on wave faces tilted toward the sun, weighted
        // to the sun side; a slow envelope makes them appear and fade away.
        vec3 V = normalize(cameraPosition - vW);
        vec3 Hv = normalize(V + uSunDir);
        float ndh = max(dot(n, Hv), 0.0);
        float sunward = smoothstep(-0.25, 0.55, dot(-V, uSunDir));
        float env = 0.55 + 0.45 * sin(dot(vW.xz, vec2(0.21, -0.13)) * 1.7 - uT * 0.25);
        float glint = (pow(ndh, 160.0) * 1.5 + pow(ndh, 14.0) * 0.20)
                    * (0.35 + 0.65 * sunward) * env * far;
        col += vec3(1.0, 0.97, 0.88) * glint;
        // foam band that follows the shoreline, washing in and out
        float edge = 0.17 + 0.09 * sin(uT * 0.85 + (vW.x + vW.z * 0.7) * 0.33);
        float band = 1.0 - smoothstep(edge * 0.3, edge, abs(depth));
        band *= 0.7 + 0.3 * sin(vW.x * 2.3 + vW.z * 1.9 - uT * 2.4);
        // thin foam hugging each sea rock, washing in and out like the shore
        float rockFoam = 0.0;
        for (int i = 0; i < 4; i++) {
          vec4 R = uRocks[i];
          if (R.z > 0.0) {
            vec2 rd = vW.xz - R.xy;
            float rr0 = length(rd);
            float ang = atan(rd.y, rd.x);
            float rr = R.z * (1.0 + 0.10 * sin(ang * 3.0 + R.w * 9.0)
                                    + 0.06 * sin(ang * 5.0 - uT * 0.4));
            float rb = 1.0 - smoothstep(0.10, 0.42, abs(rr0 - rr));
            float wash = 0.5 + 0.5 * sin(uT * 0.7 + R.w * 6.0
                                         + 1.5 * sin(ang * 2.0 + uT * 0.3));
            rockFoam = max(rockFoam, rb * wash);
          }
        }
        float f = max(clamp(band * 1.6, 0.0, 1.0), rockFoam);
        f *= 1.0 - fk * 0.8; // round 43: the ford stays calm, no foam wall
        col = mix(col, foamC, f * 0.92);
        // slow shimmer: smooth value noise stretched sideways into thin
        // horizontal glints; spots and timing both drift, ~4% of the surface
        vec2 sp = vW.xz * vec2(0.33, 1.35);
        float sa = vnoise(sp + vec2(uT * 0.055, uT * 0.012));
        float sb = vnoise(sp * 0.62 + vec2(-uT * 0.021, uT * 0.047) + 7.31);
        float streak = smoothstep(0.58, 0.76, sa * sb);
        col += vec3(1.0, 0.99, 0.94) * streak * 0.8 * (1.0 - f)
             * (1.0 - smoothstep(90.0, 230.0, dist));
        // far away the sea melts into the low-sky color: one clean horizon
        float haze = smoothstep(60.0, 320.0, dist);
        col = mix(col, hazeC, haze * 0.9);
        // round 43: in the ford the water turns see-through so the pale bed
        // shows; alpha is 1 everywhere else, so the open sea is untouched
        gl_FragColor = vec4(col, 1.0 - 0.45 * fk);
      }`,
  });
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = 0;
  // round 43: the sea only turns transparent for the ford, but that would put
  // it in the transparent pass and let it paint over dust/ghosts/etc. drawn
  // before it — renderOrder -1 keeps it first among transparents, i.e. exactly
  // the old "after all opaque, before everything translucent" slot
  sea.renderOrder = -1;
  scene.add(sea);

  // ---- warm morning sun + sky/ground fill ----
  // Sun kept moderate so lit sides don't blow out; the hemi light lifts the
  // shadow side (blue from the sky, green bounce from the ground) without
  // washing out shadow shapes.
  const sun = new THREE.DirectionalLight(0xfff0da, 2.3);
  sun.position.set(38, 55, 24);
  sun.castShadow = true;
  // round-17: range was ±48 — with the light's tilt the map only covered ~37
  // world units around the otter, so shadows cut off in mid-air. ±64 keeps ≥45
  // covered in every direction; the 4096 map keeps the texel finer than before
  // (0.031 vs 0.047), so shadows stay sharp.
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  sc.left = -64; sc.right = 64; sc.top = 64; sc.bottom = -64;
  sc.near = 10; sc.far = 160;
  sc.updateProjectionMatrix();
  // round 25: the otter now receives shadows, so its own shadow could print
  // acne (stripes/dots) on the fur. normalBias 0.02 < the 0.031 texel size;
  // 0.05 (~1.6 texels) clears the acne on the round body parts while the
  // contact shadow stays glued to the feet (the blob shadow marks contact).
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);
  scene.add(sun.target);

  // round-17: the shadow map used to end in a hard vertical cut where the
  // frustum border crossed the terrain. Fade the shadow out over the outer
  // ~5% of the map so the border dissolves instead. Patched at runtime —
  // the vendored three.module.js stays untouched.
  {
    const key = 'return mix( 1.0, shadow, shadowIntensity );';
    const fade = 'shadow = mix( shadow, 1.0, smoothstep( 0.05, 0.0, min( min( shadowCoord.x, 1.0 - shadowCoord.x ), min( shadowCoord.y, 1.0 - shadowCoord.y ) ) ) );\n\t\t\t' + key;
    const parts = THREE.ShaderChunk.shadowmap_pars_fragment.split(key);
    if (parts.length > 1) THREE.ShaderChunk.shadowmap_pars_fragment = parts.join(fade);
    else console.warn('shadow edge-fade: anchor not found in shadowmap_pars_fragment');
  }

  // ---- shadow camera follows the otter ----
  // The light keeps its direction and distance; only the light+target pair
  // slides, snapped to whole shadow-map texels in the camera's own axes so
  // the shadow never shimmers between pixels. Until followShadow() is first
  // called the centre stays at the origin — the title screen looks exactly
  // like before.
  const SH_OFF = new THREE.Vector3(38, 55, 24); // light position relative to target
  const TEXEL = (sc.right - sc.left) / sun.shadow.mapSize.x; // 128 / 4096
  const fDir = SH_OFF.clone().negate().normalize();
  const rAx = new THREE.Vector3().crossVectors(fDir, new THREE.Vector3(0, 1, 0)).normalize();
  const uAx = new THREE.Vector3().crossVectors(rAx, fDir).normalize();
  const shCenter = new THREE.Vector3(0, 0, 0);
  function followShadow(x, z) {
    const dx = x - shCenter.x, dz = z - shCenter.z;
    // move only in whole texel steps along the shadow camera's plane axes
    const qa = Math.round((dx * rAx.x + dz * rAx.z) / TEXEL) * TEXEL;
    const qb = Math.round((dx * uAx.x + dz * uAx.z) / TEXEL) * TEXEL;
    if (qa === 0 && qb === 0) return;
    shCenter.x += rAx.x * qa + uAx.x * qb;
    shCenter.z += rAx.z * qa + uAx.z * qb;
    sun.target.position.copy(shCenter);
    sun.position.copy(shCenter).add(SH_OFF);
  }
  const hemi = new THREE.HemisphereLight(0xbdd9ff, 0x8fb478, 1.0);
  scene.add(hemi);

  // ---- round puffy clouds, drifting slowly ----
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1,
    emissive: 0xc9dcec, emissiveIntensity: 0.4, // pale blue-white, not gray
  });
  const puff = new THREE.SphereGeometry(1, 14, 10);
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const k = 6 + Math.floor(rnd() * 4); // more round puffs per cloud
    for (let j = 0; j < k; j++) {
      const m = new THREE.Mesh(puff, cloudMat);
      const r = 2.2 + rnd() * 2.8;
      m.scale.set(r, r * 0.68, r * 0.9); // rounder, softer blobs
      m.position.set((j - k / 2) * (2.2 + rnd() * 1.3), rnd() * 1.4, rnd() * 2.8);
      g.add(m);
    }
    const a = rnd() * Math.PI * 2;
    const rad = 80 + rnd() * 110;
    g.position.set(Math.cos(a) * rad, 40 + rnd() * 28, Math.sin(a) * rad);
    scene.add(g);
    clouds.push({ g, speed: 0.6 + rnd() * 0.9 });
  }

  return {
    followShadow,
    update(t, dt) {
      seaMat.uniforms.uT.value = t;
      for (let i = 0; i < 4; i++) {
        const rk = seaRockData[i];
        const u = seaMat.uniforms.uRocks.value[i];
        if (rk) u.set(rk.x, rk.z, rk.r, rk.ph); else u.set(0, 0, 0, 0);
      }
      for (const c of clouds) {
        c.g.position.x += c.speed * dt;
        if (c.g.position.x > 230) c.g.position.x = -230;
      }
    },
  };
}