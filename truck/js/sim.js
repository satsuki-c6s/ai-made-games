/* 遊びの中身 (決まり §10)。
   globalThis.Matter を使い、画面 (document・canvas・音) には触らない。
   回 4 (F2): つり下げ (両はし交互・動かす・回す・落とす・8 秒自動・次 0.6 秒後)
   と物理 (落とす・止まる・落ちる・旗・点・出発)。 */

const STAGES = [
  { w: 600, line: 160, need: 2, feat: 'none',  kinds: 8 },
  { w: 560, line: 165, need: 3, feat: 'none',  kinds: 11 },
  { w: 540, line: 170, need: 3, feat: 'step',  kinds: 13 },
  { w: 520, line: 175, need: 3, feat: 'tilt',  kinds: 15 },
  { w: 500, line: 180, need: 3, feat: 'shake', kinds: 15 },
];

/* §3 家具の形。parts は真ん中からの相対 (画面座標・下へ +)。
   { x, y, w, h } 長方形・{ x, y, w, h, r } 角丸・{ x, y, r } 丸
   w・h = 形全体の大きさ・name = 名前・mass = 重さの数・fr = すべり・rs = はね */
export const KINDS = [
  { name: 'box-s', w: 60, h: 50, parts: [{ x: 0, y: 0, w: 60, h: 50 }], mass: 0.5, fr: 0.8, rs: 0.02 },
  { name: 'box-l', w: 90, h: 70, parts: [{ x: 0, y: 0, w: 90, h: 70 }], mass: 0.5, fr: 0.8, rs: 0.02 },
  { name: 'futon', w: 150, h: 26, parts: [{ x: 0, y: 0, w: 150, h: 26 }], mass: 0.4, fr: 0.95, rs: 0 },
  { name: 'chest', w: 110, h: 90, parts: [{ x: 0, y: 0, w: 110, h: 90 }], mass: 1.3, fr: 0.6, rs: 0.02 },
  { name: 'shelf', w: 70, h: 150, parts: [{ x: 0, y: 0, w: 70, h: 150 }], mass: 1.2, fr: 0.6, rs: 0.02 },
  { name: 'fridge', w: 72, h: 130, parts: [{ x: 0, y: 0, w: 72, h: 130 }], mass: 1.6, fr: 0.5, rs: 0.02 },
  { name: 'washer', w: 80, h: 80, parts: [{ x: 0, y: 0, w: 80, h: 80 }], mass: 1.5, fr: 0.5, rs: 0.02 },
  { name: 'tv', w: 100, h: 60, parts: [{ x: 0, y: 0, w: 100, h: 60 }], mass: 0.8, fr: 0.4, rs: 0.05 },
  { name: 'sofa', w: 160, h: 64, parts: [{ x: 0, y: 10, w: 160, h: 36 }, { x: -69, y: -22, w: 22, h: 28 }, { x: 69, y: -22, w: 22, h: 28 }], mass: 0.9, fr: 0.85, rs: 0 },
  { name: 'desk', w: 140, h: 70, parts: [{ x: 0, y: -27, w: 140, h: 16 }, { x: -63, y: 8, w: 14, h: 54 }, { x: 63, y: 8, w: 14, h: 54 }], mass: 0.9, fr: 0.6, rs: 0.02 },
  { name: 'chair', w: 52, h: 100, parts: [{ x: 0, y: 0, w: 52, h: 12 }, { x: -20, y: -32, w: 12, h: 52 }, { x: -21, y: 24, w: 10, h: 36 }, { x: 21, y: 24, w: 10, h: 36 }], mass: 0.8, fr: 0.6, rs: 0.02 },
  { name: 'plant', w: 48, h: 102, parts: [{ x: 0, y: 0, w: 46, h: 56 }, { x: 0, y: -50, r: 24 }], mass: 1.0, fr: 0.4, rs: 0.05 },
  { name: 'rug', w: 130, h: 40, parts: [{ x: 0, y: 0, w: 130, h: 40, r: 20 }], mass: 0.6, fr: 0.25, rs: 0.05 },
  { name: 'lamp', w: 50, h: 152, parts: [{ x: 0, y: 66, w: 50, h: 12 }, { x: 0, y: 0, w: 14, h: 120 }, { x: 0, y: -70, w: 44, h: 20 }], mass: 0.6, fr: 0.5, rs: 0.02 },
  { name: 'mirror', w: 20, h: 116, parts: [{ x: 0, y: 0, w: 20, h: 116 }], mass: 0.7, fr: 0.2, rs: 0.05 },
];
/* 当たりの大きさを、よく使う名前で読めるようにする (size / width / height) */
for (const K of KINDS) { K.size = [K.w, K.h]; K.width = K.w; K.height = K.h; }

const TAU = Math.PI * 2;
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSim({ seed = 1, start = {} } = {}) {
  const M = globalThis.Matter;
  const stage = Math.max(0, Math.min(4, start.stage ?? 0));
  let cfg = STAGES[stage];
  const rand = mulberry32(seed);

  const engine = M.Engine.create();
  engine.gravity.y = 1;               // §7: 重力は変えない
  const world = engine.world;

  const S = {
    phase: 'intro',
    time: 0,
    stage,
    retries: start.retries ?? 3,
    score: 0,
    hold: 0,
    hang: null,
    next: 0,
    pieces: [],
    flags: [false, false, false, false, false],
    count: { placed: 0, safe: 0, fall: 0, depart: 0, autoDrop: 0 },
    bed: { w: cfg.w, line: cfg.line, need: cfg.need, feat: cfg.feat },
  };

  /* 内部の記録 (S の形は §10 のまま) */
  const bodiesById = new Map();
  let nextId = 1;
  let bag = [], lastKind = -1, lastSame = 0;
  let hangN = 0, stagePlaced = 0;
  let nextTimer = 0, stageTime = 0, departT = 0, fallUntil = 0;
  let bedFloor = null, bedBodies = [];

  function buildBed() {
    const bw = cfg.w, cx = 640;
    const opt = { isStatic: true, friction: 0.9, restitution: 0 };
    const list = [];
    if (cfg.feat === 'tilt') {
      list.push(M.Bodies.rectangle(cx, 600, bw, 80, { ...opt, angle: 0.0349 })); // 後ろへ 2 度
    } else {
      list.push(M.Bodies.rectangle(cx, 600, bw, 80, opt));
    }
    bedFloor = list[0];
    /* ふち: かたむきの面では床に合わせて傾ける (床との間にすき間ができないように) */
    const tilt = cfg.feat === 'tilt' ? 0.0349 : 0;
    for (const side of [-1, 1]) {
      const dx = side * (bw / 2 - 7), dy = 553 - 600;
      const x = cx + dx * Math.cos(tilt) - dy * Math.sin(tilt);
      const y = 600 + dx * Math.sin(tilt) + dy * Math.cos(tilt);
      list.push(M.Bodies.rectangle(x, y, 14, 14, { ...opt, angle: tilt }));
    }
    if (cfg.feat === 'step') list.push(M.Bodies.rectangle(cx, 552, 80, 16, opt)); // 真ん中の段
    return list;
  }
  bedBodies = buildBed();
  for (const b of bedBodies) M.Composite.add(world, b);

  function makeBody(kind, x, y, angle) {
    const K = KINDS[kind];
    const parts = K.parts.map((p) => {
      if (p.r != null && p.w == null) return M.Bodies.circle(p.x, p.y, p.r, { density: K.mass / 1000 });
      const o = { density: K.mass / 1000 };
      if (p.r != null) o.chamfer = { radius: p.r };
      return M.Bodies.rectangle(p.x, p.y, p.w, p.h, o);
    });
    const body = M.Body.create({ parts, friction: K.fr, restitution: K.rs });
    M.Body.setAngle(body, angle);
    M.Body.setPosition(body, { x, y });
    return body;
  }

  function pushPiece(kind, body, x, y, a) {
    const K = KINDS[kind];
    S.pieces.push({
      id: nextId++, kind, w: K.w, h: K.h, x, y, a, stopped: false, scored: false, maxAv: 0,
      /* 当たりの大きさ (名前は sim.js の KINDS と同じ) */
      size: [K.w, K.h], width: K.w, height: K.h,
      bounds: { minX: body.bounds.minX, minY: body.bounds.minY, maxX: body.bounds.maxX, maxY: body.bounds.maxY },
      /* mass は物理本体の重さ (density × 面積)。重さの数 = density × 1000 = mass × 1000 / 面積 */
      mass: body.mass, friction: K.fr, restitution: K.rs,
    });
    bodiesById.set(S.pieces[S.pieces.length - 1].id, body);
    /* 落とした物を物理世界に入れる (§5: 落ちる・止まるをみる) */
    M.Composite.add(world, body);
  }

  /* §3 の出る順: 袋・面 1 の 2 個目は 15 姿見・同じ種類は続けて 2 回まで */
  function fillBag() {
    bag = [];
    for (let k = 0; k < cfg.kinds; k++) bag.push(k);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = (rand() * (i + 1)) | 0;
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  function peekKind() {
    if (seq.length && seqIdx < seq.length) return seq[seqIdx];
    if (!bag.length) fillBag();
    return bag[bag.length - 1];
  }
  function pickKind() {
    if (seq.length && seqIdx < seq.length) return seq[seqIdx++];
    if (stage === 0 && stagePlaced === 1) return 14;
    if (!bag.length) fillBag();
    let k = bag.pop();
    if (k === lastKind && lastSame >= 2) {
      const i = bag.findIndex((v) => v !== k);
      if (i >= 0) { const d = bag[i]; bag[i] = k; k = d; }
    }
    if (k === lastKind) lastSame++; else { lastKind = k; lastSame = 1; }
    return k;
  }

  function spawnHang() {
    const kind = pickKind();
    hangN++;
    /* §1: 左の端 x = 120 と右の端 x = 1160 を交互に (どちらも荷台の外) */
    S.hang = { kind, x: hangN % 2 === 1 ? 120 : 1160, rot: 0, t: 0 };
    S.next = peekKind();
  }

  function doDrop(auto) {
    const h = S.hang;
    const body = makeBody(h.kind, h.x, 80, h.rot * Math.PI / 2);
    pushPiece(h.kind, body, h.x, 80, h.rot * Math.PI / 2);
    S.count.placed++;
    stagePlaced++;
    S.hang = null;
    nextTimer = 0.6;                  // §2: 落としてから 0.6 秒後に次
    if (auto) S.count.autoDrop++;
  }

  function updateFlags() {
    const bx = 640 - S.bed.w / 2;
    for (let i = 0; i < 5; i++) {
      const fx = bx + S.bed.w * (i + 0.5) / 5;
      let top = Infinity;
      for (const p of S.pieces) {
        if (!p.stopped) continue;     // §5: つり下げ中と止まっていない物は数えない
        if (p.bounds.minX <= fx && fx <= p.bounds.maxX) top = Math.min(top, p.bounds.minY);
      }
      S.flags[i] = top <= 560 - S.bed.line;
    }
  }

  function depart() {
    S.score += 200 * (S.stage + 1) + S.retries * 100;
    S.retries = Math.min(3, S.retries + 1);
    S.count.depart++;
    S.hold = 0;
    S.phase = 'depart';
    departT = 0;
  }

  function advanceStage() {
    for (const p of S.pieces) M.Composite.remove(world, bodiesById.get(p.id));
    S.pieces.length = 0;
    bodiesById.clear();
    S.flags = [false, false, false, false, false];
    S.hang = null;
    S.hold = 0;
    if (S.stage >= 4) { S.score += 1000; S.phase = 'win'; return; }
    S.stage++;
    for (const b of bedBodies) M.Composite.remove(world, b);
    cfg = STAGES[S.stage];
    bedBodies = buildBed();
    for (const b of bedBodies) M.Composite.add(world, b);
    S.bed = { w: cfg.w, line: cfg.line, need: cfg.need, feat: cfg.feat };
    bag = []; lastKind = -1; lastSame = 0; stagePlaced = 0; hangN = 0;
    stageTime = 0;
    S.phase = 'intro';
  }

  /* start.put があれば、その物をそのまま荷台に置く (点検用)。
     置いた物はその場で止まったと見なし、旗をすぐ更新する。intro は飛ばす。 */
  if (Array.isArray(start.put)) {
    for (const p of start.put) {
      const body = makeBody(p.kind, p.x, p.y, p.a ?? 0);
      pushPiece(p.kind, body, p.x, p.y, p.a ?? 0);
      S.pieces[S.pieces.length - 1].stopped = true;
    }
    updateFlags();
    S.phase = 'play';
  }
  /* start.seq があれば、それを出る順に使う (点検用) */
  const seq = Array.isArray(start.seq) ? start.seq : [];
  let seqIdx = 0;
  if (seq.length) S.next = seq[0];

  S.step = function ({ move = 0, rot = false, drop = false } = {}) {
    const dt = 1 / 60;
    S.time += dt;
    stageTime += dt;
    if (S.phase === 'intro') {
      if (stageTime >= 2) { S.phase = 'play'; spawnHang(); }
      return;
    }
    if (S.phase === 'depart') {
      departT += dt;
      if (departT >= 2.5) advanceStage();
      return;
    }
    if (S.phase !== 'play') return;

    /* 面のくせ: ゆれ (§4 面 5) — 5 秒ごとに 0.6 秒、上下 2px を 3 回/秒 */
    if (cfg.feat === 'shake') {
      const st = S.time % 5;
      const off = st < 0.6 ? 2 * Math.sin(TAU * 3 * st) : 0;
      M.Body.setPosition(bedFloor, { x: 640, y: 600 + off });
    }
    /* つり下げ (§2) */
    if (S.hang) {
      const h = S.hang;
      h.t += dt;
      if (rot) h.rot = (h.rot + 1) % 4;
      h.x += move * 420 * dt;         // 秒速 420
      h.x = Math.max(80, Math.min(1200, h.x));
      if (drop || h.t >= 8) doDrop(h.t >= 8 && !drop);
    } else {
      nextTimer -= dt;
      if (nextTimer <= 0) spawnHang();
    }
    M.Engine.update(engine, 1000 / 60);
    /* 落とした物の同期・止まった判定・点 (§5・§6) */
    for (const p of S.pieces) {
      const b = bodiesById.get(p.id);
      p.x = b.position.x; p.y = b.position.y; p.a = b.angle;
      const av = Math.abs(b.angularVelocity);
      if (!p.stopped) p.maxAv = Math.max(p.maxAv, av);
      const was = p.stopped;
      p.stopped = Math.hypot(b.velocity.x, b.velocity.y) <= 0.15 && av <= 0.01;
      if (p.stopped && !was) {
        if (!p.scored) {               // §6: 点は 1 回ずつ (また止まっても足さない)
          p.scored = true;
          S.score += 10 * (S.stage + 1);
          if (p.maxAv > 0.04) { S.score += 20 * (S.stage + 1); S.count.safe++; }
        }
      }
      p.bounds = { minX: b.bounds.minX, minY: b.bounds.minY, maxX: b.bounds.maxX, maxY: b.bounds.maxY };
    }
    /* 落ちた (§5): 真ん中が荷台の面より 40 下、または画面の外。0.5 秒の窓で 1 回 */
    for (let i = S.pieces.length - 1; i >= 0; i--) {
      const p = S.pieces[i];
      if (p.y > 600 || p.x < 0 || p.x > 1280) {
        M.Composite.remove(world, bodiesById.get(p.id));
        bodiesById.delete(p.id);
        S.pieces.splice(i, 1);
        S.count.fall++;
        if (S.time >= fallUntil) { S.retries--; fallUntil = S.time + 0.5; }
        if (S.retries <= 0) { S.phase = 'lose'; return; }
      }
    }
    updateFlags();
    /* 出発の数え (§5): 旗が要る数以上で全部止まる間 3 秒。足りなくなると止めるだけ */
    const up = S.flags.filter(Boolean).length;
    if (up >= S.bed.need && S.pieces.every((p) => p.stopped)) {
      S.hold += dt;
      if (S.hold >= 3) depart();
    }
  };

  return S;
}