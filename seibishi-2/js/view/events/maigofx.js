// 迷子のロボの粒と effect (088): wait の「?」と涙・広がる水色の輪、
//   follow の「♪」、home のハートと紙ふぶき。
// 物は build のときだけ作り (プールの物だけ)、毎コマ新しい物を作らない。
// ロボの root の子として置く (maigo.js が buildMaigoFx(robot.root) を呼ぶ)。
// canvas の模様は document が無い環境 (node の test) では作らない (sprite は隠す)。
import * as THREE from 'three';

const C_PULSE = 0x6fd0f0;   // 広がる水色の輪
const C_TEAR = 0x9fe4ff;    // 涙のしずく
const CONF_COLORS = [0xff8a1f, 0xffc21f, 0x7ec8ff, 0x9be56e, 0xff9db4, 0xfff3d0];
const CONF_N = 18;          // 紙ふぶきのかけら
const HEART_N = 3;          // 上がるハート

// canvas 1 枚のtexture (document が無ければ null)。
function makeTexture(draw) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  if (g == null) return null;
  draw(g);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}

function glyphTexture(ch, fill) {
  return makeTexture((g) => {
    g.font = '900 92px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 14;
    g.strokeStyle = '#ffffff';
    g.strokeText(ch, 64, 68);
    g.fillStyle = fill;
    g.fillText(ch, 64, 68);
  });
}

function heartTexture() {
  return makeTexture((g) => {
    g.fillStyle = '#ff6f91';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(64, 106);
    g.bezierCurveTo(10, 66, 22, 18, 64, 44);
    g.bezierCurveTo(106, 18, 118, 66, 64, 106);
    g.closePath();
    g.stroke();
    g.fill();
  });
}

function sprite(tex, scale) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  }));
  s.scale.set(scale, scale, 1);
  s.visible = false;
  return s;
}

export function buildMaigoFx(root) {
  const F = { root, homeT0: null };
  // 「?」と「♪」(頭の上)。
  F.q = sprite(glyphTexture('?', '#1d6f9f'), 0.34);
  F.q.position.set(0, 1.05, 0);
  F.note = sprite(glyphTexture('♪', '#1d6f9f'), 0.28);
  F.note.position.set(0.14, 1.0, 0);
  root.add(F.q); root.add(F.note);
  // 涙のしずく 2 つ (左右の目から、交互に落ちる)。
  F.tears = [];
  for (let i = 0; i < 2; i++) {
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshBasicMaterial({ color: C_TEAR }));
    t.visible = false;
    root.add(t);
    F.tears.push(t);
  }
  // 広がる水色の輪 (wait のまわり)。
  const pulse = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 32),
    new THREE.MeshBasicMaterial({
      color: C_PULSE, transparent: true, opacity: 0.7,
      depthWrite: false, side: THREE.DoubleSide,
    }));
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.y = 0.03;
  pulse.visible = false;
  root.add(pulse);
  F.pulse = pulse;
  // ハート (home の時に 3 つ、上がって消える)。
  const htex = heartTexture();
  F.hearts = [];
  for (let i = 0; i < HEART_N; i++) {
    const h = sprite(htex, 0.22);
    root.add(h);
    F.hearts.push(h);
  }
  // 紙ふぶき (home の時に 1 回、はねて散る)。
  F.conf = [];
  for (let i = 0; i < CONF_N; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.09),
      new THREE.MeshBasicMaterial({
        color: CONF_COLORS[i % CONF_COLORS.length],
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }));
    m.visible = false;
    root.add(m);
    F.conf.push(m);
  }
  return F;
}

function hideAll(F) {
  F.q.visible = F.note.visible = F.pulse.visible = false;
  for (const t of F.tears) t.visible = false;
  for (const h of F.hearts) h.visible = false;
  for (const c of F.conf) c.visible = false;
}

export function syncMaigoFx(F, m, ev, now) {
  if (m == null || ev == null || ev.id !== 'maigo') {
    F.homeT0 = null;
    hideAll(F);
    return;
  }
  const st = m.st;
  if (st === 'home' && F.homeT0 == null) F.homeT0 = now;
  if (st !== 'home') F.homeT0 = null;

  if (st === 'wait') {
    // 「?」: 頭の上でゆるんにょこにょ (かわいそうになりすぎない)。
    F.q.visible = true;
    F.q.position.y = 1.05 + Math.sin(now * 2.2) * 0.05;
    F.note.visible = false;
    // 涙: 0.9 秒ごとに左右交互に、目からぽとっと落ちる。
    const cyc = Math.floor(now / 0.9);
    const u = (now / 0.9) % 1;
    for (let i = 0; i < 2; i++) {
      const t = F.tears[i];
      const on = (cyc % 2) === i && u < 0.8;
      t.visible = on;
      if (on) {
        t.position.set(i === 0 ? -0.115 : 0.115, 0.40 - u * 0.36, 0.27);
        t.scale.setScalar(u > 0.6 ? Math.max(0.001, 1 - (u - 0.6) / 0.2) : 1);
      }
    }
    // 広がる水色の輪 (1.2 秒ごとに 0.6 → 2.0 倍)。
    const pu = (now % 1.2) / 1.2;
    F.pulse.visible = true;
    F.pulse.scale.setScalar(0.6 + pu * 1.4);
    F.pulse.material.opacity = 0.7 * (1 - pu);
  } else {
    F.q.visible = false;
    F.pulse.visible = false;
    for (const t of F.tears) t.visible = false;
  }

  if (st === 'follow') {
    // 「♪»: 走ると同時に、頭の上でぺこぺこ。
    F.note.visible = true;
    F.note.position.y = 1.0 + Math.abs(Math.sin(now * 8)) * 0.08;
  } else {
    F.note.visible = false;
  }

  if (st === 'home') {
    // ハート 3 つ: ずらしながら上がって消える (1 秒ごと)。
    for (let i = 0; i < HEART_N; i++) {
      const u = ((now + i * 0.33) % 1.0);
      const h = F.hearts[i];
      h.visible = true;
      h.position.set((i - 1) * 0.24, 0.95 + u * 0.7, 0.1);
      h.material.opacity = 1 - u;
    }
    // 紙ふぶき: home の始まりに 1 回だけ (2 秒間はねて散る)。
    const u = now - (F.homeT0 == null ? now : F.homeT0);
    const on = u < 2.0;
    for (let i = 0; i < CONF_N; i++) {
      const c = F.conf[i];
      c.visible = on;
      if (!on) continue;
      const a = i * 2.399963;   // きんもつ角 (乱数は使わない)
      const vx = Math.cos(a) * (0.5 + (i % 5) * 0.12);
      const vz = Math.sin(a) * (0.5 + (i % 4) * 0.15);
      const vy = 1.4 + (i % 6) * 0.15;
      c.position.set(vx * u, 1.0 + vy * u - 2.2 * u * u, vz * u);
      c.rotation.set(u * 6 + i, u * 5, i);
      c.material.opacity = u > 1.4 ? Math.max(0, 1 - (u - 1.4) / 0.6) : 1;
    }
  } else {
    for (const h of F.hearts) h.visible = false;
    for (const c of F.conf) c.visible = false;
  }
}
