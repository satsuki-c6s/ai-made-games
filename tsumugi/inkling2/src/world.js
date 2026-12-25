// World building: sky, sun, mountains, clouds, platforms, decorations, lights
// Parallax layers: foreground (platforms/player) → midground (huts/thread wheel/lanterns) → background (mountains/ground/clouds/sun/sky)
// Deeper layers move slower. Same shapes are merged into InstancedMesh.
import * as THREE from 'three';
import {
  makeSkyTexture, makeWoodTexture, makeStoneTexture,
  makeMountainTexture, makeCloudTexture, makeGlowTexture, makeGroundTexture,
} from './textures.js';

// Stage 1 (村の坂道): 7 segments, 3 holes, 3 gaps.
// A: -6..12 (start village) / B1: 17..25, B2: 28..32 (hole 25..28) /
// C1: 36..47, C2: 50..58 (hole 47..50) / D1: 62..71, D2: 74..80 (hole 71..74)
export const PLATFORMS = [
  { x: -6, w: 18 },   // A: -6..12
  { x: 17, w: 8 },    // B1: 17..25
  { x: 28, w: 4 },    // B2: 28..32 (hole 25..28)
  { x: 36, w: 11 },   // C1: 36..47
  { x: 50, w: 8 },    // C2: 50..58 (hole 47..50)
  { x: 62, w: 9 },    // D1: 62..71
  { x: 74, w: 6 },    // D2: 74..80 (hole 71..74)
];

// Parallax factors: 0 = screen-fixed (sky), 1 = world-fixed (platforms)
const SKY_F = 0.0;
const SUN_F = 0.05;
const MOUNT_FAR_F = 0.12;
const MOUNT_MID_F = 0.18;
const MOUNT_NEAR_F = 0.28;
const GROUND_F = 0.30;
const CLOUD_F = 0.35;
const MID_F = 0.62;      // huts + thread wheel
const LANTERN_F = 0.80;  // lantern posts

export function buildWorld(scene) {
  const world = new THREE.Group();
  scene.add(world);

  const layers = [];
  function makeLayer(factor) {
    const g = new THREE.Group();
    world.add(g);
    layers.push({ group: g, factor });
    return g;
  }

  // --- sky (screen-fixed background) ---
  const skyLayer = makeLayer(SKY_F);
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 130),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(), fog: false })
  );
  sky.position.set(0, 28, -55);
  skyLayer.add(sky);

  // --- sun + glow (far layer, almost screen-fixed) ---
  const sunLayer = makeLayer(SUN_F);
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(8.5, 48),
    new THREE.MeshBasicMaterial({ color: 0xF7C26A, fog: false })
  );
  sun.position.set(17, 10, -50);
  sunLayer.add(sun);
  const sunGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38),
    new THREE.MeshBasicMaterial({
      map: makeGlowTexture(), color: 0xE8843C,
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  sunGlow.position.set(17, 10, -49.5);
  sunLayer.add(sunGlow);

  // --- mountains (3 far layers, each its own parallax factor) ---
  const mountainLayers = [
    { z: -45, color: '#6B5670', seed: 12345, y: 6, h: 26, w: 320, f: MOUNT_FAR_F },
    { z: -34, color: '#55425E', seed: 777, y: 4, h: 22, w: 320, f: MOUNT_MID_F },
    { z: -26, color: '#3A3050', seed: 42, y: 3, h: 18, w: 320, f: MOUNT_NEAR_F },
  ];
  for (const layer of mountainLayers) {
    const g = makeLayer(layer.f);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(layer.w, layer.h),
      new THREE.MeshBasicMaterial({ map: makeMountainTexture(layer.color, layer.seed), transparent: true })
    );
    m.position.set(0, layer.y, layer.z);
    g.add(m);
  }

  // --- distant ground silhouette (far layer) ---
  const groundLayer = makeLayer(GROUND_F);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 46),
    new THREE.MeshBasicMaterial({ map: makeGroundTexture(), fog: false })
  );
  ground.position.set(0, -20, -12);
  groundLayer.add(ground);

  // --- clouds (far layer, drifting, InstancedMesh) ---
  const cloudLayer = makeLayer(CLOUD_F);
  const cloudTex = makeCloudTexture();
  const cloudData = [
    { x: -20, y: 11, z: -22, s: 7, v: 0.35 },
    { x: -5, y: 13, z: -24, s: 9, v: 0.25 },
    { x: 8, y: 10, z: -21, s: 6, v: 0.40 },
    { x: 22, y: 12, z: -23, s: 8, v: 0.30 },
    { x: 38, y: 11, z: -22, s: 7, v: 0.32 },
  ];
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudData.length);
  clouds.frustumCulled = false;
  cloudLayer.add(clouds);
  const cloudState = cloudData.map(cd => ({ x: cd.x, y: cd.y, z: cd.z, s: cd.s, v: cd.v }));

  // --- platforms (foreground, world-fixed) ---
  const woodTex = makeWoodTexture();
  const stoneTex = makeStoneTexture();
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85, metalness: 0.05 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95, metalness: 0.02 });
  const platformMeshes = [];
  for (const p of PLATFORMS) {
    const group = new THREE.Group();
    // top wood slab
    const slab = new THREE.Mesh(new THREE.BoxGeometry(p.w, 1.1, 2.6), woodMat);
    slab.position.set(p.x + p.w / 2, -0.55, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);
    // stone base
    const base = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.4, 0.7, 2.9), stoneMat);
    base.position.set(p.x + p.w / 2, -1.45, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    // gold trim line on top edge (helps readability)
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(p.w, 0.12, 2.7),
      new THREE.MeshStandardMaterial({ color: 0xE8C25A, roughness: 0.4, metalness: 0.6, emissive: 0xE8C25A, emissiveIntensity: 0.25 })
    );
    trim.position.set(p.x + p.w / 2, -0.12, 0);
    group.add(trim);
    world.add(group);
    platformMeshes.push({ x: p.x, w: p.w, mesh: group });
  }

  // --- huts (midground, InstancedMesh) ---
  const midLayer = makeLayer(MID_F);
  const hutData = [
    { x: 2, z: -6 }, { x: 13, z: -7 }, { x: 44, z: -6 }, { x: 72, z: -7 },
  ];
  const glowTex = makeGlowTexture();
  const hutBodyGeo = new THREE.BoxGeometry(3.2, 2.2, 2.4);
  const hutBodyMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9, metalness: 0.02 });
  const hutBodies = new THREE.InstancedMesh(hutBodyGeo, hutBodyMat, hutData.length);
  hutBodies.castShadow = true;
  hutBodies.frustumCulled = false;
  const hutRoofGeo = new THREE.ConeGeometry(2.6, 1.6, 4);
  const hutRoofMat = new THREE.MeshStandardMaterial({ color: 0x3A3050, roughness: 0.9, metalness: 0.05 });
  const hutRoofs = new THREE.InstancedMesh(hutRoofGeo, hutRoofMat, hutData.length);
  hutRoofs.castShadow = true;
  hutRoofs.frustumCulled = false;
  const hutWinGeo = new THREE.PlaneGeometry(0.7, 0.7);
  const hutWinMat = new THREE.MeshBasicMaterial({ color: 0xF2B25A });
  const hutWins = new THREE.InstancedMesh(hutWinGeo, hutWinMat, hutData.length);
  hutWins.frustumCulled = false;
  const hutGlowGeo = new THREE.PlaneGeometry(1.8, 1.8);
  const hutGlowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xE8843C, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const hutGlows = new THREE.InstancedMesh(hutGlowGeo, hutGlowMat, hutData.length);
  hutGlows.frustumCulled = false;
  midLayer.add(hutBodies, hutRoofs, hutWins, hutGlows);

  const _m4 = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);
  const _q = new THREE.Quaternion();
  const _roofQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0));
  hutData.forEach((hp, i) => {
    _p.set(hp.x, 1.1, hp.z);
    _m4.compose(_p, _q, _s);
    hutBodies.setMatrixAt(i, _m4);
    _p.set(hp.x, 3.0, hp.z);
    _m4.compose(_p, _roofQ, _s);
    hutRoofs.setMatrixAt(i, _m4);
    _p.set(hp.x + 0.4, 1.1, hp.z + 1.21);
    _m4.compose(_p, _q, _s);
    hutWins.setMatrixAt(i, _m4);
    _p.set(hp.x + 0.4, 1.1, hp.z + 1.25);
    _m4.compose(_p, _q, _s);
    hutGlows.setMatrixAt(i, _m4);
  });
  hutBodies.instanceMatrix.needsUpdate = true;
  hutRoofs.instanceMatrix.needsUpdate = true;
  hutWins.instanceMatrix.needsUpdate = true;
  hutGlows.instanceMatrix.needsUpdate = true;

  // --- 糸車 (thread wheel, midground) ---
  const threadWheel = new THREE.Group();
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x6B4A2F, roughness: 0.8, metalness: 0.1 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xE8C25A, roughness: 0.35, metalness: 0.7, emissive: 0xE8C25A, emissiveIntensity: 0.35 });
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.35, 24), wheelMat);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, 1.6, 0);
  wheel.castShadow = true;
  threadWheel.add(wheel);
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.08), goldMat);
    spoke.position.set(0, 1.6, 0.2);
    spoke.rotation.z = (i / 6) * Math.PI;
    threadWheel.add(spoke);
  }
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.1, 16), goldMat);
  spool.position.set(0, 1.6, 0.45);
  spool.rotation.x = Math.PI / 2;
  spool.castShadow = true;
  threadWheel.add(spool);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.6, 0.25), wheelMat);
  stand.position.set(0, 0.8, 0);
  threadWheel.add(stand);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 0.9), wheelMat);
  base.position.set(0, 0.15, 0);
  threadWheel.add(base);
  threadWheel.position.set(26, 0, -4.5);
  midLayer.add(threadWheel);

  // --- lantern posts (midground-ish, InstancedMesh) ---
  const lanternLayer = makeLayer(LANTERN_F);
  const lanternPositions = [0, 20, 40, 62];
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.4, 8);
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0x2A2438, roughness: 0.7, metalness: 0.4 });
  const lanternPoles = new THREE.InstancedMesh(poleGeo, lanternMat, lanternPositions.length);
  lanternPoles.castShadow = true;
  lanternPoles.frustumCulled = false;
  const lampGeo = new THREE.SphereGeometry(0.22, 12, 12);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xF2B25A });
  const lanternLamps = new THREE.InstancedMesh(lampGeo, lampMat, lanternPositions.length);
  lanternLamps.frustumCulled = false;
  const lampGlowGeo = new THREE.PlaneGeometry(1.4, 1.4);
  const lampGlowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xE8C25A, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
  const lanternGlows = new THREE.InstancedMesh(lampGlowGeo, lampGlowMat, lanternPositions.length);
  lanternGlows.frustumCulled = false;
  lanternLayer.add(lanternPoles, lanternLamps, lanternGlows);
  lanternPositions.forEach((lx, i) => {
    _p.set(lx, 1.2, -1.2);
    _m4.compose(_p, _q, _s);
    lanternPoles.setMatrixAt(i, _m4);
    _p.set(lx, 2.5, -1.2);
    _m4.compose(_p, _q, _s);
    lanternLamps.setMatrixAt(i, _m4);
    _p.set(lx, 2.5, -1.2);
    _m4.compose(_p, _q, _s);
    lanternGlows.setMatrixAt(i, _m4);
  });
  lanternPoles.instanceMatrix.needsUpdate = true;
  lanternLamps.instanceMatrix.needsUpdate = true;
  lanternGlows.instanceMatrix.needsUpdate = true;

  // --- lights ---
  const hemi = new THREE.HemisphereLight(0xA88AA8, 0x6A4A38, 1.15);
  world.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xF2A35A, 2.7);
  sunLight.position.set(12, 16, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 60;
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 18;
  sunLight.shadow.camera.bottom = -18;
  sunLight.shadow.bias = -0.0005;
  world.add(sunLight);
  world.add(sunLight.target);

  // warm front fill (no shadow) so the player isn't a dark silhouette
  const fill = new THREE.DirectionalLight(0xF2C9A0, 0.45);
  fill.position.set(2, 7, 26);
  world.add(fill);

  // --- fog ---
  scene.fog = new THREE.Fog(0x8A5A6A, 30, 95);

  return {
    world, sky, sun, clouds, sunLight, fill,
    update(dt, cameraX) {
      // parallax: deeper layers move slower (group offset = (1 - factor) * cameraX)
      for (const l of layers) {
        l.group.position.x = (1 - l.factor) * cameraX;
      }
      // sun light follows camera (world-fixed target)
      sunLight.position.set(cameraX + 12, 16, 12);
      sunLight.target.position.set(cameraX, 0, 0);
      sunLight.target.updateMatrixWorld();
      fill.position.set(cameraX + 2, 7, 26);
      // drift clouds (local space, wrap around camera)
      const cloudGroupX = (1 - CLOUD_F) * cameraX;
      const camLocal = cameraX - cloudGroupX;
      for (let i = 0; i < cloudState.length; i++) {
        const cl = cloudState[i];
        cl.x += cl.v * dt;
        // clouds drift left relative to the camera (camera moves faster); wrap left edge -> right edge
        if (cl.x < camLocal - 90) cl.x = camLocal + 90;
        _p.set(cl.x, cl.y, cl.z);
        _s.set(cl.s * 2.2, cl.s, 1);
        _m4.compose(_p, _q, _s);
        clouds.setMatrixAt(i, _m4);
      }
      clouds.instanceMatrix.needsUpdate = true;
    },
  };
}
