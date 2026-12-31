import * as THREE from 'three';
import { rnd, V3, paint, merge } from './trees.js';

const SUN = V3(0.45, 0.8, 0.35).normalize();

// ---- palm frond: arcing rib + dense thin leaflets ----
// rib sampled at RB points (>12) so it reads as a curve, not a polyline;
// leaflets are slender pointed planes (2 tris each), longest mid-frond,
// drooping tips; vertex shade has a floor so the underside stays dark green.
const RB = 14;
function frondGeo(L, lift, droop, M, cBase, cTip, stats) {
  const pos = [], col = [], idx = [];
  const pt = f => V3(f * L, (lift * f - droop * f * f) * L, 0);
  const tan = f => pt(Math.min(1, f + 0.02)).sub(pt(Math.max(0, f - 0.02))).normalize();
  // rib: narrow ribbon, tapering toward the tip
  for (let i = 0; i < RB; i++) {
    const f = i / (RB - 1);
    const p = pt(f), w = 0.02 * L * (1 - 0.8 * f) + 0.006;
    const c = cBase.clone().lerp(cTip, f).multiplyScalar(0.72);
    pos.push(p.x, p.y, -w, p.x, p.y, w);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (i) { const b = i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
  }
  // leaflets: one thin pointed plane per spot, both sides of the rib
  const n = new THREE.Vector3();
  for (const s of [-1, 1]) {
    for (let i = 0; i < M; i++) {
      const f = (i + 0.6) / (M + 0.2);
      const p = pt(f), t = tan(f);
      // length profile: longest in the middle, short at base and tip
      const wl = L * (0.10 + 0.46 * Math.pow(Math.sin(Math.PI * (0.06 + f * 0.9)), 0.9))
               * (0.9 + rnd() * 0.2);
      // direction: outward, angled toward the tip, drooping down
      const d = V3(0.22 + 0.1 * f, -0.42 - 0.3 * droop + (rnd() - 0.5) * 0.12, s).normalize();
      const bw = Math.max(0.008, wl * 0.07);
      const mid = p.clone().addScaledVector(d, wl * 0.45);
      const tip = p.clone().addScaledVector(d, wl);
      const b0 = p.clone().addScaledVector(t, -bw), b1 = p.clone().addScaledVector(t, bw);
      // shade: floor keeps even the darkest leaflets a readable dark green
      n.crossVectors(t, d);
      const lit = 0.6 + 0.4 * Math.min(1, 0.45 + 0.55 * Math.max(0, n.dot(SUN)));
      const c = cBase.clone().lerp(cTip, f).multiplyScalar(lit * (0.94 + rnd() * 0.12));
      const b = pos.length / 3;
      pos.push(b0.x, b0.y, b0.z, mid.x, mid.y, mid.z, tip.x, tip.y, tip.z,
               b1.x, b1.y, b1.z, tip.x, tip.y, tip.z, mid.x, mid.y, mid.z);
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
      idx.push(b, b + 1, b + 2, b + 3, b + 4, b + 5);
    }
  }
  stats.leafMin = Math.min(stats.leafMin, M);
  stats.leafMax = Math.max(stats.leafMax, M);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---- one palm: ringed flared trunk (kept), feathery crown, attached nuts ----
// crown geometry is centered on the trunk top (crown mesh sits at `top`),
// so fronds, knob and nuts all share the same anchor — nothing floats.
export function palmVariant() {
  const H = 3.4 + rnd() * 1.3;
  const lean = (rnd() - 0.5) * 0.9;
  const sink = 0.25;
  // trunk: continuous curve + ring ridges + flared base (unchanged look)
  const tg = new THREE.CylinderGeometry(0.085, 0.2, H, 10, 24);
  tg.translate(0, H / 2 - sink, 0);
  const tp = tg.attributes.position;
  const topX = lean * H * 0.35, topZ = Math.sin(2.2) * 0.10;
  for (let i = 0; i < tp.count; i++) {
    const f = Math.min(1, Math.max(0, (tp.getY(i) + sink) / H));
    const ring = 1 + 0.07 * Math.sin(f * H * 7);
    const flare = 1 + 0.55 * Math.exp(-Math.max(0, f * H) * 1.9);
    tp.setX(i, tp.getX(i) * ring * flare + lean * f * f * H * 0.35);
    tp.setZ(i, tp.getZ(i) * ring * flare + Math.sin(f * 2.2) * 0.10 * f);
  }
  tg.computeVertexNormals();
  const trunk = paint(tg, (col, _x, y) => {
    const ring = 0.5 + 0.5 * Math.sin(((y + sink) / H) * H * 7);
    col.setHex(0x9a7248).lerp(new THREE.Color(0x6e5233), ring * 0.45);
    if (y < 0.3) col.multiplyScalar(0.8 + y);
  });
  // crown at the origin: knob + 11..14 fronds + a nut cluster below the bases
  const crown = [paint(new THREE.SphereGeometry(0.17, 8, 6), c => c.setHex(0x6b4e2e))];
  const nL = 11 + Math.floor(rnd() * 4);           // 11..14 fronds
  const nOld = 1 + Math.floor(rnd() * 2);          // 1..2 old yellow fronds
  const stats = { fronds: nL, ribPts: RB, leafMin: 99, leafMax: 0 };
  const young = new THREE.Color(0x74d054), tipY = new THREE.Color(0x9adf62);
  const midG = new THREE.Color(0x2f8a38), tipG = new THREE.Color(0x55b04a);
  const oldB = new THREE.Color(0x9a8f30), oldT = new THREE.Color(0xd8c455);
  for (let i = 0; i < nL; i++) {
    const old = i < nOld;
    const yr = !old && (i - nOld) % 2 === 0;      // alternate young / mid
    const f = frondGeo(
      1.35 + rnd() * 0.4,
      old ? rnd() * 0.08 : yr ? 0.5 + rnd() * 0.2 : 0.24 + rnd() * 0.14,
      old ? 1.1 + rnd() * 0.2 : yr ? 0.28 + rnd() * 0.14 : 0.75 + rnd() * 0.2,
      28 + Math.floor(rnd() * 13),                // 28..40 leaflets per side
      old ? oldB : yr ? young : midG,
      old ? oldT : yr ? tipY : tipG,
      stats);
    f.rotateY((i / nL) * Math.PI * 2 + (rnd() - 0.5) * 0.5);
    crown.push(f);
  }
  // nuts: 3..5 clustered right under the frond bases (crown origin)
  const nuts = [];
  const nF = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < nF; i++) {
    const a = rnd() * Math.PI * 2, rr = 0.06 + rnd() * 0.12;
    const r = 0.085 + rnd() * 0.025;
    const c = V3(Math.cos(a) * rr, -0.13 - rnd() * 0.12, Math.sin(a) * rr);
    const nut = new THREE.SphereGeometry(r, 7, 5);
    nut.translate(c.x, c.y, c.z);
    paint(nut, cc => cc.setHex(0x6e4526).offsetHSL(0, 0, (rnd() - 0.5) * 0.06));
    crown.push(nut);
    nuts.push({ c, r });
  }
  return {
    trunk: merge([trunk]), crown: merge(crown),
    top: V3(topX, H - sink + 0.04, topZ), nuts, stats,
  };
}