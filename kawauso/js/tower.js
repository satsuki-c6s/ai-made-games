import * as THREE from 'three';
import { height, TOWER_POS } from './ground.js';

// White round tower on the high back-right hill, with a blue roof and a red flag.
export function createTower(scene) {
  const g = new THREE.Group();
  const baseY = height(TOWER_POS.x, TOWER_POS.z) - 0.25;
  g.position.set(TOWER_POS.x, baseY, TOWER_POS.z);
  scene.add(g);

  const white = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.8 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x38689f, roughness: 0.7 });
  const SPH = new THREE.SphereGeometry(1, 18, 14);

  function add(geo, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.rotation.y = ry;
    o.castShadow = true;
    o.receiveShadow = true;
    g.add(o);
    return o;
  }

  // round body, a little wider at the bottom, smooth lathe profile
  const profile = [
    [0.02, 0], [1.35, 0.02], [1.72, 0.18], [1.62, 0.6], [1.45, 1.7],
    [1.32, 3.1], [1.26, 4.3], [1.32, 4.85], [1.30, 5.05],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const bodyMesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), white);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);
  add(SPH, white, 0, 0.12, 0, 1.85, 0.3, 1.85); // soft rounded base skirt

  // direction from the tower toward the otter's beach, so door/windows face it
  // (round 24: the old dark door disc and round windows are gone — the real
  // arched door lives in bell.js, the arched windows beside it)
  const faceA = Math.atan2(-8 - TOWER_POS.x, 14 - TOWER_POS.z);

  // blue cone roof + knob
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.66, 1.55, 28), blue);
  roof.position.y = 5.05 + 0.77;
  roof.castShadow = true;
  g.add(roof);
  add(SPH, blue, 0, 6.62, 0, 0.12, 0.12, 0.12);

  // flag pole + waving red flag
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), white);
  pole.position.y = 7.1;
  pole.castShadow = true;
  g.add(pole);

  const flagGeo = new THREE.PlaneGeometry(1.15, 0.62, 14, 6);
  flagGeo.translate(0.575, 0, 0); // left edge sits on the pole
  const flagBase = flagGeo.attributes.position.array.slice();
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({
    color: 0xd8382e, roughness: 0.8, side: THREE.DoubleSide,
  }));
  flag.position.y = 7.42;
  flag.rotation.y = faceA + Math.PI / 2 + 0.5;
  flag.castShadow = true;
  g.add(flag);

  function update(t) {
    const p = flagGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = flagBase[i * 3], y = flagBase[i * 3 + 1];
      const f = x / 1.15;
      p.setZ(i, Math.sin(x * 5.0 + t * 7.0 + y * 2.0) * 0.11 * f
              + Math.sin(t * 3.1) * 0.05 * f);
      p.setY(i, y + Math.sin(x * 3.0 + t * 5.0) * 0.03 * f);
    }
    p.needsUpdate = true;
    flagGeo.computeVertexNormals();
  }

  return { group: g, update };
}