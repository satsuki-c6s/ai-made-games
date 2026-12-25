import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  sandTexture, woodTexture, coralTexture, rockTexture,
  glowTexture, fogTexture
} from './textures.js';

export const COLORS = {
  sea: 0x0b2436,
  moon: 0xcfe0ff,
  amber: 0xffb84d,
  coral: 0xff7f6e,
  mist: 0x9fd4e8,
};

// 波の高さ関数 (GLSL)
const WAVE_GLSL = `
uniform float uTime;
float waveH(vec2 p, float t) {
  return sin(p.x * 0.30 + t * 1.15) * 0.34
       + sin(p.y * 0.42 - t * 0.85) * 0.26
       + sin((p.x + p.y) * 0.15 + t * 0.55) * 0.40;
}
`;

export function createWorld(scene) {
  // 空と霧
  scene.background = new THREE.Color(0x060d18);
  scene.fog = new THREE.Fog(0x0a1626, 60, 200);

  // 半球光
  const hemi = new THREE.HemisphereLight(0x33486a, 0x0a141c, 0.75);
  scene.add(hemi);

  // 月の平行光 (影つき)
  const moonLight = new THREE.DirectionalLight(COLORS.moon, 1.55);
  moonLight.position.set(-70, 95, -55);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.left = -75;
  moonLight.shadow.camera.right = 75;
  moonLight.shadow.camera.top = 75;
  moonLight.shadow.camera.bottom = -75;
  moonLight.shadow.camera.near = 10;
  moonLight.shadow.camera.far = 280;
  moonLight.shadow.bias = -0.0006;
  scene.add(moonLight);
  scene.add(moonLight.target);

  // 月 (球 + 光)
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(9, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xe8f1ff, fog: false })
  );
  moonMesh.position.set(-150, 115, -175);
  scene.add(moonMesh);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xcfe0ff, transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false
  }));
  moonGlow.scale.set(26, 26, 1);
  moonGlow.position.copy(moonMesh.position);
  scene.add(moonGlow);

  // 星
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.45;
    const r = 380;
    starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r * 0.85 + 30;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xcfe0ff, size: 1.5, sizeAttenuation: false, transparent: true,
    opacity: 0.85, fog: false, depthWrite: false
  }));
  scene.add(stars);

  // 水面 (波の動き・月と灯りの映り込み・浅い所は明るく深い所は暗く・島の岸に白い波)
  const waterUniforms = {
    uTime: { value: 0 },
    uShipPos: { value: new THREE.Vector2(0, 0) },
    uMoonDir: { value: new THREE.Vector3(-70, 95, -55).normalize() },
    uIslands: { value: [] },
  };
  const waterGeo = new THREE.PlaneGeometry(560, 560, 104, 104);
  const waterMat = new THREE.MeshStandardMaterial({
    color: COLORS.sea, roughness: 0.16, metalness: 0.5
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uShipPos = waterUniforms.uShipPos;
    shader.uniforms.uMoonDir = waterUniforms.uMoonDir;
    shader.uniforms.uIslands = waterUniforms.uIslands;
    shader.vertexShader = ('varying vec3 vWorldPos;\nvarying vec3 vNormalW;\n' + WAVE_GLSL + shader.vertexShader)
      .replace('#include <beginnormal_vertex>', `
        vec2 wpos = position.xy;
        float e = 0.7;
        float hL = waveH(wpos - vec2(e, 0.0), uTime);
        float hR = waveH(wpos + vec2(e, 0.0), uTime);
        float hD = waveH(wpos - vec2(0.0, e), uTime);
        float hU = waveH(wpos + vec2(0.0, e), uTime);
        vec3 objectNormal = normalize(vec3(hL - hR, hD - hU, 2.0 * e));
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed.z += waveH(position.xy, uTime);
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vNormalW = normalize(mat3(modelMatrix) * objectNormal);
      `);
    shader.fragmentShader = (
      'varying vec3 vWorldPos;\nvarying vec3 vNormalW;\n' +
      'uniform float uTime;\nuniform vec2 uShipPos;\nuniform vec3 uMoonDir;\nuniform vec3 uIslands[14];\n' +
      shader.fragmentShader
    )
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        // 浅い所は明るく深い所は暗く (島の近く・礁湖の中心は浅い)
        float shallow = 0.0;
        for (int i = 0; i < 14; i++) {
          float d = distance(vWorldPos.xz, uIslands[i].xy) - uIslands[i].z;
          shallow = max(shallow, 1.0 - smoothstep(0.0, 18.0, d));
        }
        float lagoon = 1.0 - smoothstep(28.0, 52.0, length(vWorldPos.xz));
        shallow = max(shallow, lagoon * 0.5);
        vec3 deepCol = vec3(0.043, 0.141, 0.212);
        vec3 shallowCol = vec3(0.10, 0.40, 0.44);
        diffuseColor.rgb = mix(deepCol, shallowCol, clamp(shallow, 0.0, 1.0) * 0.9);
        // 島の岸に白い波 (岸から少し離れた帯で波のようにゆらめく)
        float foam = 0.0;
        for (int i = 0; i < 14; i++) {
          float d = distance(vWorldPos.xz, uIslands[i].xy) - uIslands[i].z;
          float band = 1.0 - smoothstep(0.0, 4.6, d);
          float pulse = 0.5 + 0.5 * sin(uTime * 2.3 - d * 1.9 + uIslands[i].x * 0.35);
          foam = max(foam, band * (0.4 + 0.6 * pulse));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.94, 0.97), clamp(foam, 0.0, 1.0) * 0.8);
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        // 月の映り込み (きらめく光の筋)
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 n = normalize(vNormalW);
        vec3 r = reflect(-viewDir, n);
        float glint = pow(max(dot(r, uMoonDir), 0.0), 80.0);
        float shimmer = 0.55 + 0.45 * sin(vWorldPos.x * 2.4 + uTime * 2.1) * sin(vWorldPos.z * 2.9 - uTime * 1.5);
        totalEmissiveRadiance += vec3(0.80, 0.87, 1.0) * glint * 1.5 * shimmer;
        // 灯りの映り込み (船の周りの琥珀色のきらめき)
        float dShip = distance(vWorldPos.xz, uShipPos);
        float lantern = exp(-dShip * 0.30);
        float lanternShimmer = 0.6 + 0.4 * sin(uTime * 5.2 + vWorldPos.x * 3.1 + vWorldPos.z * 2.7);
        totalEmissiveRadiance += vec3(1.0, 0.70, 0.30) * lantern * lanternShimmer * 0.55;
        // 岸の泡の光
        totalEmissiveRadiance += vec3(0.55, 0.65, 0.72) * foam * 0.30;
      `);
  };
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = true;
  scene.add(water);

  // 材料
  const sandMat = new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 0.95, metalness: 0 });
  const coralMat = new THREE.MeshStandardMaterial({
    map: coralTexture(), roughness: 0.75, metalness: 0.05,
    emissive: 0x2a1008, emissiveIntensity: 0.5
  });
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTexture(), roughness: 0.9, metalness: 0.08 });
  const trunkMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9, metalness: 0 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e6b46, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const hutMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.85, metalness: 0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1d3a4a, roughness: 0.7, metalness: 0.1 });

  // 環礁の島 (リング)
  const islandGroup = new THREE.Group();
  const palms = [];
  const islands = [];
  const ringCount = 13;
  for (let i = 0; i < ringCount; i++) {
    const angle = (i / ringCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const radius = 57 + (Math.random() - 0.5) * 7;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const size = 4.2 + Math.random() * 3.4;
    const island = new THREE.Group();
    island.position.set(x, 0, z);

    const sand = new THREE.Mesh(new THREE.SphereGeometry(size, 20, 14), sandMat);
    sand.scale.set(1, 0.32 + Math.random() * 0.1, 0.82 + Math.random() * 0.3);
    sand.position.y = 0.1;
    sand.castShadow = true;
    sand.receiveShadow = true;
    island.add(sand);

    // 珊瑚
    if (Math.random() < 0.75) {
      const coral = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + Math.random() * 0.7, 0), coralMat);
      coral.scale.set(1, 0.55, 1);
      coral.position.set((Math.random() - 0.5) * size * 0.9, size * 0.22, (Math.random() - 0.5) * size * 0.7);
      coral.rotation.y = Math.random() * Math.PI * 2;
      coral.castShadow = true;
      island.add(coral);
    }

    // 岩
    if (Math.random() < 0.6) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + Math.random() * 0.7, 0), rockMat);
      rock.position.set((Math.random() - 0.5) * size * 0.8, size * 0.2, (Math.random() - 0.5) * size * 0.6);
      rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      rock.castShadow = true;
      island.add(rock);
    }

    // 椰子 (1〜2 本)
    const palmCount = 1 + Math.floor(Math.random() * 2);
    for (let p = 0; p < palmCount; p++) {
      const palm = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 3.4, 7), trunkMat);
      trunk.position.y = 1.7;
      trunk.rotation.z = (Math.random() - 0.5) * 0.35;
      trunk.castShadow = true;
      palm.add(trunk);
      const leafGroup = new THREE.Group();
      leafGroup.position.y = 3.35;
      for (let l = 0; l < 6; l++) {
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.72), leafMat);
        leaf.position.set(Math.cos(l * Math.PI / 3) * 1.0, 0, Math.sin(l * Math.PI / 3) * 1.0);
        leaf.rotation.y = -l * Math.PI / 3;
        leaf.rotation.z = 0.45 + Math.random() * 0.2;
        leaf.castShadow = true;
        leafGroup.add(leaf);
      }
      palm.add(leafGroup);
      palm.position.set((Math.random() - 0.5) * size * 0.6, size * 0.26, (Math.random() - 0.5) * size * 0.5);
      palm.rotation.y = Math.random() * Math.PI * 2;
      palms.push(leafGroup);
      island.add(palm);
    }

    // 小屋 (1 島だけ)
    if (i === 0) {
      const hut = new THREE.Group();
      const base = new THREE.Mesh(new RoundedBoxGeometry(2.6, 1.7, 2.1, 3, 0.12), hutMat);
      base.position.y = 0.85;
      base.castShadow = true;
      base.receiveShadow = true;
      hut.add(base);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.5, 4), roofMat);
      roof.position.y = 2.35;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      hut.add(roof);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 2.4 })
      );
      lamp.position.set(0, 1.1, 1.15);
      hut.add(lamp);
      hut.position.set(0, size * 0.32, 0);
      island.add(hut);
    }

    islands.push({ x, z, r: size * 0.9 });
    islandGroup.add(island);
  }
  scene.add(islandGroup);

  // 水面のシェーダ用に島の位置を渡す (浅い所・岸の泡) — 灯台の島も含める
  waterUniforms.uIslands.value = islands.map(i => new THREE.Vector3(i.x, i.z, i.r));
  waterUniforms.uIslands.value.push(new THREE.Vector3(-95, -105, 7));

  // 奥の灯台 (環礁の外・霧の中)
  const lighthouse = new THREE.Group();
  lighthouse.position.set(-95, 0, -105);
  const lhIsland = new THREE.Mesh(new THREE.SphereGeometry(7, 16, 12), sandMat);
  lhIsland.scale.set(1, 0.3, 1);
  lhIsland.position.y = 0.1;
  lhIsland.receiveShadow = true;
  lighthouse.add(lhIsland);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.6, metalness: 0.15 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.75, 7.5, 12), towerMat);
  tower.position.y = 4.4;
  tower.castShadow = true;
  lighthouse.add(tower);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(1.32, 1.45, 1.1, 12),
    new THREE.MeshStandardMaterial({ color: 0x8a2f2a, roughness: 0.6 })
  );
  band.position.y = 3.1;
  lighthouse.add(band);
  const lampRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 1.15, 10),
    new THREE.MeshStandardMaterial({ color: 0x2a3542, roughness: 0.5, metalness: 0.4 })
  );
  lampRoom.position.y = 8.55;
  lighthouse.add(lampRoom);
  const lhLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 3.2, fog: false })
  );
  lhLamp.position.y = 8.55;
  lighthouse.add(lhLamp);
  const lhRoof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.9, 10), roofMat);
  lhRoof.position.y = 9.5;
  lighthouse.add(lhRoof);
  const lhBeam = new THREE.Mesh(
    new THREE.ConeGeometry(2.4, 30, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    })
  );
  // ビームを水平に伸ばす (円錐の先端を灯台に向ける)
  lhBeam.geometry.translate(0, -15, 0);
  lhBeam.position.y = 8.55;
  lhBeam.rotation.z = Math.PI / 2;
  lighthouse.add(lhBeam);
  const lhGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffb84d, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false
  }));
  lhGlow.scale.set(7, 7, 1);
  lhGlow.position.y = 8.55;
  lighthouse.add(lhGlow);
  scene.add(lighthouse);

  // 霧の板 (層にして流す)
  const fogTex = fogTexture();
  const fogSheets = [];
  for (let i = 0; i < 7; i++) {
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(85, 85),
      new THREE.MeshBasicMaterial({
        map: fogTex, color: COLORS.mist, transparent: true,
        opacity: 0.06 + Math.random() * 0.05, depthWrite: false, fog: false
      })
    );
    sheet.rotation.x = -Math.PI / 2;
    const angle = Math.random() * Math.PI * 2;
    const radius = 20 + Math.random() * 45;
    sheet.position.set(Math.cos(angle) * radius, 1.6 + Math.random() * 2.4, Math.sin(angle) * radius);
    sheet.rotation.z = Math.random() * Math.PI * 2;
    scene.add(sheet);
    fogSheets.push({ mesh: sheet, speed: 0.25 + Math.random() * 0.4, phase: Math.random() * Math.PI * 2 });
  }

  return {
    water, waterUniforms, moonLight, hemi,
    palms, lighthouse, lhBeam, lhLamp, lhGlow,
    fogSheets, islandGroup, islands, stars, moonGlow,
    lhLit: 0, lhTarget: 0
  };
}

export function updateWorld(world, t, dt, shipPos) {
  world.waterUniforms.uTime.value = t;
  if (shipPos) world.waterUniforms.uShipPos.value.set(shipPos.x, shipPos.z);

  // 椰子の葉を揺らす
  for (let i = 0; i < world.palms.length; i++) {
    const leaf = world.palms[i];
    leaf.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.07;
    leaf.rotation.x = Math.cos(t * 0.7 + i * 2.3) * 0.05;
  }

  // 灯台の火: クリアでゆっくりともる (消えた灯台 → 灯台に火がともる)
  world.lhLit += (world.lhTarget - world.lhLit) * Math.min(1, dt * 1.4);
  const lit = world.lhLit;
  // 灯台のビームを回す
  world.lhBeam.rotation.y = t * 0.55;
  const flicker = 0.85 + Math.sin(t * 5.2) * 0.12 + Math.sin(t * 13.7) * 0.05;
  world.lhLamp.material.emissiveIntensity = (0.22 + 3.3 * lit) * flicker;
  world.lhGlow.material.opacity = (0.05 + 0.65 * lit) * flicker;
  world.lhBeam.material.opacity = 0.015 + 0.30 * lit;

  // 霧の板を流す
  for (let i = 0; i < world.fogSheets.length; i++) {
    const f = world.fogSheets[i];
    f.mesh.position.x += Math.cos(f.phase + t * 0.05) * f.speed * dt * 1.4;
    f.mesh.position.z += Math.sin(f.phase + t * 0.05) * f.speed * dt * 1.4;
    f.mesh.rotation.z += dt * 0.02;
    // 範囲を外れたら戻す
    const d = Math.hypot(f.mesh.position.x, f.mesh.position.z);
    if (d > 95) {
      f.mesh.position.x *= 0.5;
      f.mesh.position.z *= 0.5;
    }
  }
}
