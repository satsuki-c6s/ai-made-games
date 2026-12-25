// boxfx.js — 箱づめの絵 (RULES 5・9)。絵だけ。遊びの logic は触らない。
// 消えたお菓子が盤から左の箱の仕切りへ 1 つずつ飛んで入り (消えた種類の形のまま)、
// 24 個でふたが閉まり、リボンがかかり、左へすべって出ていく (0.8 秒・遊びは止めない)。
// A04 6 周目: 完成演出は「箱が満ちる」まで待つ — ふたは消えた時でなく、この箱の
// 最後のお菓子が着いた時 (+ BEAT の小休止) に閉まる。「24 個で」が絵で読める。
// three を読まない為、node のテストでそのまま検査できる。
const STAG = 0.06;   // 1 つずつ: お菓子ごとの出発のずれ (秒)
const FLY = 0.34;    // 1 個が飛ぶ時間 (秒)
const LID = 0.25;    // 完成: ふたが閉まる
const RIB = 0.20;    // 完成: リボンがかかる
const SLIDE = 0.35;  // 完成: 左へすべって出る (合計 0.8 秒)
const SLIDE_PX = 470;
const INTRO = 0.2;   // 完成: すべり出たあと、新しい箱が小さいスケールで現れる
const DUST = 0.35;   // A04 4 周目: 箱が出ていった所の粉の舞い (秒)
// A04 6 周目: 箱が満ちてからふたが閉まるまでの小休止 (秒)。最後の お菓子の着いた
// 沈み (0.2 秒) と着いた粉 (0.25 秒) の間に「満ちた箱」を読ませる。
const BEAT = 0.15;
const SHADE_MAX = 0.45; // A04 4 周目: ふたの陰の濃さ (お菓子の上を暗く覆う)
// A04 5 周目: お菓子が仕切り着く所へ舞う很小的な粉 (出口の粉より很小・短い)。
const PUFF_LIFE = 0.25;
const PUFF_V = [[-11, -13], [1, -17], [10, -9]]; // 3 粒の舞う displacement (px)
// A04 5 周目: 箱が満ちるにつれ沈む量 (px)。お菓子 1 個ごとに一段ずつ沈む。
const SINK_PX = 3;
const SINK_MAX_K = 0.7; // ふたが着く時 (k が此処を越えてから箱が受け止める)
// A09 4 周目 (始めの 30 秒): 3 れんさ以上で箱へ飛ぶお菓子が空中に残す金のすじ。
// 0.055 秒おきに 1 粒・0.4 秒でしむ (飛んだ道が「光って飛んだ」と読める)。
const TRAIL_EVERY = 0.055;
const TRAIL_LIFE = 0.4;
// A04 4 周目: 箱が出ていった時に舞う粉の向き (左へ出た所から四方へ)。
const DUST_V = [[-46, -34], [-18, -52], [8, -40], [30, -22], [-30, 6], [16, 8]];

// --- A04 9 周目: 飛ぶ道の「手置き」の定数 (決定的 — 検査でも同じ値) ---
// 出発の間隔の比: 0.88〜1.12 × STAG (screens.js の handGap と同じ黄金比の列 —
// 回 106 が題の画面の出発の拍を直したのと同じ敵が、箱づめの飛みに残っていた:
// 全部が i × STAG の完全な格子 = メトロノーム)。足し算で累積する為、間隔は常に
// 正 → 出発の順番は構造で守られる (clamp に頼らない — 回 104/106 の型)。
export function flyGap(i, phase = 0.11) {
  return 1 - 0.12 + 0.24 * ((i * 0.6180339887 + phase) % 1);
}
// 弧の高さ: 30〜60 px の連続 (前は i % 3 の 3 種 30/45/60 — 3 お菓子ごとの
// 繰り返し脚本)。黄金比の列で 1 個ずつ違う・周期 3 の繰り返しがない
// (i と i+3 は必ず違う — 0.618 の性質)。
export function flyArc(i) {
  return 30 + 30 * ((i * 0.6180339887 + 0.41) % 1);
}

// --- A04 10 周目: 揺れと着いた粉の「手置き」の定数 (決定的 — 検査でも同じ値) ---
// 揺れの向き: 前は i % 2 ? -1 : 1 の 2 拍のメトロノーム (+−+−…) — 9 周目の出発の拍と
// 同じ敵 (i の完全な脚本)。今は黄金比の列が向きを決める: 続きは在るが周期がない
// (sign(i) と sign(i+2) が 同じ所が在る — 物差しでは引けない)。
export function flySpin(i, phase = 0.29) {
  return ((i * 0.6180339887 + phase) % 1) < 0.5 ? -1 : 1;
}
// 揺れの幅: 前は全部 8° の定数 — 今は 5.5〜10.5° の連続 (黄金比の列)。
// お菓子ごとに空中で違う揺れ方 (周期 3 の繰り返しがない — flyArc と同じ性質)。
export function flyTilt(i) {
  return 5.5 + 5 * ((i * 0.6180339887 + 0.13) % 1);
}
// 着いた粉の向き: 前は PUFF_V の 3 粒が全部の着きで同じ Stamp (回 117 の題の粉と
// 同じ敵)。今は着くたびに 3 粒を丸ごと黄金比の角で回し、広がりも 0.85〜1.15 倍
// (向きと広さが着きごとに違う — 舞う粒の数は其のまま 3 粒)。
export function puffVec(n, j) {
  const a = ((n * 0.6180339887 + 0.31) % 1) * Math.PI * 2;
  const s = 0.85 + 0.3 * ((n * 0.6180339887 + 0.53) % 1);
  const [vx, vy] = PUFF_V[j];
  const ca = Math.cos(a), sa = Math.sin(a);
  return [(vx * ca - vy * sa) * s, (vx * sa + vy * ca) * s];
}

export function createBoxFx({ stage, hud, wrap, lid, ribbon, cells, grid, cellCenter }) {
  let flights = [];  // { el, kind, slot, abs, x0, y0, departAt, done }
  let queue = [];    // 完成演出の間に届いたお菓子 (新しい箱への物) { kind, slot }
  let done = null;   // 完成演出 { t } (null は停止中)
  let pending = null; // A04 6 周目: 完成演出を待っている { t } (null は待っていない)
  let intro = null;  // 新しい箱の現れ { t } (A04 2 周目)
  let filled = 0;    // A04 5 周目: いまの箱に入っている数 (沈みの段)
  let limit = 0;     // 完成した箱のおわり (つめた数)。この未満の物は完成箱に入る。
  let clock = 0;     // 飛んでいる時間の時計 (出発は clock + ずれで決める)
  let marks = [];    // 仕切りのマーク { c, cls, t, dur } (金の光 0.45・着いた沈み 0.2)
  let shade = null;  // A04 4 周目: ふたの陰 (wrap の中に 1 枚。opacity を update が動かす)
  let dusts = [];    // A04 4 周目: 箱が出ていった所の粉 { el, ox, oy, vx, vy, t }
  let dustOrigin = null; // すべりの始まりの箱の真ん中 (粉の所)
  let trails = [];   // A09 4 周目: 飛んでいる間の金のすじ { el, ox, oy, t }
  let batch = 0;     // A04 9 周目: 飛びの批次 (phase を進める — 2 批目の拍が
                     // 1 批目の完全な再演にならない。回 95 の巡りの轴)
  let puffN = 0;     // A04 10 周目: 着いた粉の次数 (向きが着きごとに違う)

  // A04 4 周目: ふたの陰の 1 枚を箱に付ける (grid の上・ふたの下。z は css)。
  shade = document.createElement('div');
  shade.className = 'box-shade';
  wrap.appendChild(shade);

  // A04 8 周目: リボンは「かける」 acts — 帯が先に箱を巻き (横帯 → 縦帯)、輪っか
  // (結び目含む) がその上にはねてかかる。部品は ribbon の子 (index.html の 7 つの
  // <i>)。scale は transform と別の css プロパティで書く (輪っかの rotate を失わな
  // い為)。かからない間は css の scale 0 で隠れる (hideRibbon が戻す)。
  const ribParts = [];
  let ribH = null, ribV = null;
  for (const c of ribbon.children) {
    if (c.className.includes('rib-h')) ribH = c;
    else if (c.className.includes('rib-v')) ribV = c;
    else ribParts.push(c);
  }
  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const easeOut = k => k * (2 - k);
  function setScale(el, x, y) { if (el) el.style.scale = `${x.toFixed(3)} ${y.toFixed(3)}`; }
  function hideRibbon() {
    ribbon.style.opacity = '0';
    setScale(ribH, 0, 1); setScale(ribV, 1, 0);
    for (const b of ribParts) setScale(b, 0, 0);
  }

  // stage の縮み (RULES 7) をなくした、stage 内の座標 (1280×720 の絵の座標)。
  // A10 2 周目 (軽さ): stage の rect は 1 フレームに 1 回だけ読む
  // (完成演出の最中は箱がすべって動く為、update の始めに 1 回だけ測り直す)。
  let stageRect = null;
  function localCenter(elm) {
    const s = stageRect || (stageRect = stage.getBoundingClientRect());
    const r = elm.getBoundingClientRect();
    const k = s.width / 1280 || 1;
    return { x: (r.left + r.width / 2 - s.left) / k, y: (r.top + r.height / 2 - s.top) / k };
  }

  // A10 (軽さ): 仕切りの位置は stage の中で動かない為、一度測って使い回す
  // (毎フレーム rect を読むと layout が狂う為、飛んでいる間か重くなる)。
  // 完成演出で箱がすべっている間 (done) は毎フレーム測って箱を追う (前の版の動きのまま)。
  const cellPos = [];
  // A04 6 周目: 仕切りの位置は常に静止した場所 — 完成演出中 (箱がすべっている間)
  // に飛ぶ物 (新しい箱への物) はすべっていく箱を追わない (新しい箱の所へ向かう)。
  function slotCenter(slot) {
    return cellPos[slot] || (cellPos[slot] = localCenter(cells[slot]));
  }

  function makeShape(kind) {
    const sh = document.createElement('div');
    sh.className = `shape k${kind}`;
    return sh;
  }

  function fillCell(slot, kind) {
    const c = cells[slot];
    c.textContent = '';
    c.appendChild(makeShape(kind));
  }

  function clearCells() {
    for (const c of cells) { c.textContent = ''; c.className = 'box-cell'; }
  }

  // 仕切りにマークを付けて update が dur 秒で抜く (css の animation と同時に)。
  // 金の光 (cell-glow・3 れんさ以上・A09 2 周目) と着いた沈み (cell-land・
  // 全部のお菓子・A04 4 周目) の 2 種類。
  function markCell(slot, cls, dur) {
    const c = cells[slot];
    if (!c.className.includes(cls)) c.className = c.className + ' ' + cls;
    marks.push({ c, cls, t: 0, dur });
  }

  // A04 5 周目: お菓子が着いた所へ很小的な粉 3 粒が舞う (0.25 秒で消える)。
  // 所は測り済みの cellPos (毎フレーム rect を読まない — A10 の型)。
  function puffAt(slot) {
    const cp = cellPos[slot];
    if (!cp) return;
    const n = puffN++; // A04 10 周目: 粉の向きと広がり着きごとに違う
    for (let j = 0; j < PUFF_V.length; j++) {
      const [vx, vy] = puffVec(n, j);
      const el = document.createElement('div');
      el.className = 'box-dust puff';
      hud.appendChild(el);
      dusts.push({ el, ox: cp.x - 4 + vx * 0.08, oy: cp.y - 4, vx, vy, t: 0,
        life: PUFF_LIFE, sc: 0.5, op: 0.7 });
    }
  }

  function land(f) {
    f.done = true;
    f.el.remove();
    // A04 4 周目: お菓子が入った重さで仕切りが很小沈んで定まる (0.2 秒)。
    markCell(f.slot, 'cell-land', 0.2);
    if (f.glow) markCell(f.slot, 'cell-glow', 0.45);
    // A04 6 周目: いまの箱 (完成する箱) への物 (abs < limit) は 満ちる待ちの間に
    // 着く (箱は満ちて開いたまま — 沈みと粉はその場で起きる)。ふたが閉じたあと
    // に届いた物 (ないはず・ safety) は ふたの下で消える。
    if (f.abs < limit) {
      if (!done) { filled++; puffAt(f.slot); }
      fillCell(f.slot, f.kind);
      return;
    }
    // A04 5 周目: いまの箱への着き — 箱が一段沈み (filled)・很小的な粉が舞う。
    // A04 6 周目: 満ちる待ちの間 (pending) は 新しい箱への物 — 満ちた箱に上書き
    // しない為、完成演出と同じ列に並ぶ (箱が空いてから順に入る)。
    if (!done && !pending) { filled++; puffAt(f.slot); }
    // 新しい箱に入る物は、箱が空いてから順に入れる (遊びは止めない)。
    if (done || pending) queue.push({ kind: f.kind, slot: f.slot });
    else fillCell(f.slot, f.kind);
  }

  // 消えた瞬間に 1 回呼ぶ。items = 消えたマス { x, y, kind }、packedBefore = 飛ぶ前のつめた数。
  // chain >= 3 の時は飛んでいる間に金の光を付ける (A09: 箱へ飛ぶ動きを気持ちよく)。
  function startFly(items, packedBefore, chain) {
    // A04 5 周目: いまの箱の入りは packedBefore から数える段 (完成演出の間に
    // 飛んだ物はここを動かさない — ふたの下・新しい箱への物)。
    // A04 6 周目: 満ちる待ち (pending) の間も動かさない — いまの箱は満ちている。
    if (!done && !pending) filled = packedBefore % 24;
    // A04 9 周目: 出発は手置きのリズム — 1 番目は其のまますぐ出発 (端は不変)、
    // あとは STAG × flyGap の足し算 (間隔 0.0528〜0.0672 秒 — 完全な 0.06 の
    // 格子でない)。phase は批次ごとに 0.41 進む (別の拍)。
    const phase = 0.11 + batch * 0.41;
    const spinPhase = 0.29 + batch * 0.53; // A04 10 周目: 揺れの向きも批次ごとに不同的な拍
    let dep = clock;
    items.forEach((it, i) => {
      if (i > 0) dep += STAG * flyGap(i - 1, phase);
      const el = document.createElement('div');
      el.className = 'fly-sweet';
      if (chain >= 3) el.classList.add('glow3');
      el.appendChild(makeShape(it.kind));
      hud.appendChild(el);
      const p0 = cellCenter(it.x, it.y);
      el.style.transform = `translate(${(p0.x - 20).toFixed(1)}px, ${(p0.y - 20).toFixed(1)}px)`;
      const abs = packedBefore + i;
      // A04 3 周目: 飛ぶ道筋をお菓子ごとに違う絵にする — 弧の高さ (30/45/60 px)
      // と揺れの向き (右・左・右…)。表の数字 (ずれ 0.06・飛ぶ 0.34 秒) は其のまま。
      flights.push({ el, kind: it.kind, slot: abs % 24, abs, x0: p0.x, y0: p0.y, departAt: dep, done: false, glow: chain >= 3,
        arc: flyArc(i), spin: flySpin(i, spinPhase), tilt: flyTilt(i), big: chain >= 3, trailT: 0 });
    });
    batch++;
  }

  // 箱が完成した (24 個) 時に呼ぶ。limit = 完成した箱のかず × 24 (この未満の
  // お菓子は完成した箱に入り、以上の物は新しい箱へ並ぶ)。ふた → リボン → 左へすべり、の 0.8 秒。
  // A04 6 周目: 演出はここでは始まらない — update が「この箱のお菓子が全部着いて
  // から BEAT 秒」にふたを閉じ始める (消えた時でなく 24 個の時に閉まる)。
  function complete(newLimit) { limit = newLimit; pending = { t: 0 }; }

  function update(dt) {
    // 飛んでいるお菓子: 1 つずつ出発し、軽い弧を描いて仕切りへ入る。
    // 出発は時計 (clock) で決める為、同時に飛んでいてもずれが正確に並ぶ。
    stageRect = null; // A10 2 周目: stage の rect はこのコマで 1 回だけ測り直す
    clock += dt;
    for (const f of flights) {
      if (f.done) continue;
      const ft = clock - f.departAt;
      if (ft <= 0) continue;
      const k = Math.min(ft / FLY, 1);
      const e = k * k * (3 - 2 * k); // なめらかに (smoothstep)
      const tp = slotCenter(f.slot);
      const x = f.x0 + (tp.x - f.x0) * e;
      const y = f.y0 + (tp.y - f.y0) * e - Math.sin(Math.PI * k) * f.arc;
      // A04 2 周目: 空中で gently に揺らし、着くほど仕切りに収まる大きさへ縮める。
      // A04 3 周目: 揺れの向きをお菓子ごとに交互に (弧の高さも o菓子ごとに違う)。
      // A09 3 周目: 3 れんさ以上は空中で少し大きくなってから収まる —
      // 「手の中で光って飛ぶ」絵 (終わりの大きさは 1・2 れんさと同じ 0.86)。
      const rot = Math.sin(Math.PI * k) * f.tilt * f.spin;
      const sc = (f.big ? 1.14 : 1) - (f.big ? 0.28 : 0.14) * e;
      f.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
      // 金のすじ (A09 4 周目): 3 れんさ以上は飛んでいる間に道筋へ很小的な粒を
      // 残す (空中に — 「光って飛んだ」道が読める)。着いた所には残さない。
      if (f.glow) {
        f.trailT += dt;
        while (f.trailT >= TRAIL_EVERY && k < 1) {
          f.trailT -= TRAIL_EVERY;
          const el = document.createElement('div');
          el.className = 'fly-trail';
          hud.appendChild(el);
          trails.push({ el, ox: x - 5, oy: y - 5, t: 0 });
        }
      }
      if (k >= 1) land(f);
    }
    // A10 2 周目 (軽さ): 着いた物と光は其の場で詰める (毎コマ some + filter の
    // 新配列を作らない)。着いた時のしごと (land・金の光の抜き) は変わらない。
    let fw = 0;
    for (let i = 0; i < flights.length; i++) if (!flights[i].done) flights[fw++] = flights[i];
    flights.length = fw;
    // 仕切りのマーク: dur 秒でクラスを抜く (css のしごと終わりと同時に)。
    let mw = 0;
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      m.t += dt;
      if (m.t >= m.dur) m.c.className = m.c.className.replace(' ' + m.cls, '');
      else marks[mw++] = m;
    }
    marks.length = mw;
    // A04 4 周目: 箱が出ていった所の粉 — 舞って 0.35 秒で消える。
    let dw = 0;
    for (let i = 0; i < dusts.length; i++) {
      const d = dusts[i];
      d.t += dt;
      const k = Math.min(d.t / (d.life || DUST), 1);
      if (k >= 1) { d.el.remove(); continue; }
      d.el.style.transform = `translate(${(d.ox + d.vx * k).toFixed(1)}px, ${(d.oy + d.vy * k).toFixed(1)}px) scale(${((0.5 + 0.9 * k) * (d.sc || 1)).toFixed(2)})`;
      d.el.style.opacity = String(((1 - k) * (d.op || 0.85)).toFixed(3));
      dusts[dw++] = d;
    }
    dusts.length = dw;
    // 金のすじ (A09 4 周目): しんで消える (0.4 秒)。着いた後の残骸を残さない。
    let tw = 0;
    for (let i = 0; i < trails.length; i++) {
      const tr = trails[i];
      tr.t += dt;
      const k = tr.t / TRAIL_LIFE;
      if (k >= 1) { tr.el.remove(); continue; }
      tr.el.style.transform = `translate(${tr.ox.toFixed(1)}px, ${tr.oy.toFixed(1)}px) scale(${(1 - 0.7 * k).toFixed(2)})`;
      tr.el.style.opacity = String((0.75 * (1 - k)).toFixed(3));
      trails[tw++] = tr;
    }
    trails.length = tw;
    // A04 6 周目: 完成演出は箱が満ちるまで待つ。この箱の最後のお菓子 (abs < limit)
    // が着いてから BEAT 秒でふたを閉じ始める — ふたが空の仕切りに閉じない。
    // 待っている間、箱は満ちて沈んでいて (filled)、新しい箱への物は列に並ぶ。
    if (pending && !done) {
      pending.t += dt;
      let busy = false;
      for (const f of flights) if (!f.done && f.abs < limit) { busy = true; break; }
      if (!busy && pending.t >= BEAT) {
        done = { t: 0 };
        pending = null;
        // 仕切りの位置は箱がまだ静止している間に一度測って使う (すべり中に
        // 飛ぶ物が追わない為 — 毎フレームの rect 読みではない)。
        for (let i = 0; i < 24; i++) if (!cellPos[i]) cellPos[i] = localCenter(cells[i]);
      }
    }
    // A04 2 周目: 新しい箱の現れ (完成演出と別に進む)。
    if (intro) {
      intro.t += dt;
      const k = Math.min(intro.t / INTRO, 1);
      // A04 3 周目: 新しい箱はやわらかいバウンドで現れる (少しはねて 1 へ)。
      const eb = 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);
      grid.style.transform = k >= 1 ? '' : `scale(${(0.94 + 0.06 * eb).toFixed(3)})`;
      // A04 5 周目: 仕切りは行ごとに現れる (box-intro・css)。最後の行の現れ
      // (0.15 + 0.16 秒) が終わってからクラスを抜く (途中で切らない)。
      if (intro.t > 0.42) { grid.className = grid.className.replace(' box-intro', ''); intro = null; }
    }
    // A04 5 周目: 箱は満ちるにつれ很小沈む (0〜3 px) — 「満ちるほど重い」が
    // 姿勢で読める。お菓子 1 個ごとに一段ずつ (filled は land で上がる)。
    // 完成演出の沈み (ふたの受け止め・リボンの重み・すべり) もこの沈みを土台にする。
    const sink = filled / 24 * SINK_PX;
    if (!done) {
      wrap.style.transform = filled > 0 ? `translateY(${sink.toFixed(2)}px)` : '';
      return;
    }
    // 完成演出 (RULES 9: ふたが閉まり、リボンがかかり、左へすべって出ていく 0.8 秒)。
    done.t += dt;
    const t = done.t;
    if (t < LID) {
      const k = t / LID;
      // A04 2 周目: やわらかいバウンドで閉まる (easeOutBack・很小的な沈み込み)。
      const eb = 1 + 1.6 * Math.pow(k - 1, 3) + 0.6 * Math.pow(k - 1, 2);
      lid.style.opacity = String(Math.min(1, k * 1.6));
      lid.style.transform = `translateY(${(-112 * (1 - eb)).toFixed(1)}%)`;
      // A04 4 周目: ふたが下りるにつれ、お菓子の上の陰が深くなる。
      shade.style.opacity = String((SHADE_MAX * k).toFixed(3));
      // A04 5 周目: ふたが着く時 (k 0.7 以降)、箱が很小沈んで受け止める。
      const dip = k > SINK_MAX_K ? 2.2 * Math.sin(Math.PI * (k - SINK_MAX_K) / (1 - SINK_MAX_K)) : 0;
      wrap.style.transform = `translateY(${(sink + dip).toFixed(2)}px)`;
    } else {
      lid.style.opacity = '1'; lid.style.transform = 'translateY(0%)';
      shade.style.opacity = String(SHADE_MAX);
      if (t < LID + RIB) {
        const k = (t - LID) / RIB;
        // A04 8 周目: 帯が巻いてから輪っかがかかる — 横帯 0〜0.4・縦帯 0.25〜0.65・
        // 輪っか 0.5〜1 (はねて 1 に着く)。合計は其のまま (0.2 秒・0.8 秒の内に)。
        ribbon.style.opacity = '1';
        setScale(ribH, easeOut(clamp01(k / 0.4)), 1);
        setScale(ribV, 1, easeOut(clamp01((k - 0.25) / 0.4)));
        const kb = clamp01((k - 0.5) / 0.5);
        const s = Math.max(0, 1 + 2.70158 * Math.pow(kb - 1, 3) + 1.70158 * Math.pow(kb - 1, 2));
        for (const b of ribParts) setScale(b, s, s);
        // A04 3 周目: リボンの重み — かかる間、箱が少し沈み込む (真ん中で一番沈む)。
        // A04 5 周目: 満ちた沈みを土台に (重い箱は低いまま)。
        wrap.style.transform = `translateY(${sink.toFixed(2)}px) scale(1, ${(1 - 0.05 * Math.sin(Math.PI * k)).toFixed(3)})`;
      } else if (t < LID + RIB + SLIDE) {
        setScale(ribH, 1, 1); setScale(ribV, 1, 1);
        for (const b of ribParts) setScale(b, 1, 1);
        const k = (t - LID - RIB) / SLIDE;
        // A04 4 周目: すべりの始まりの所を 1 回だけ測る (粉の所)。
        if (!dustOrigin) dustOrigin = localCenter(wrap);
        // A04 2 周目: すべりながら少し傾け、したにやわらかい影を掛ける。
        // A04 3 周目: すべりながら少し持ち上がる (真ん中で一番上がる)。
        wrap.style.transform = `translateX(${(-SLIDE_PX * k * k).toFixed(1)}px) translateY(${(sink - 12 * Math.sin(Math.PI * k)).toFixed(1)}px) rotate(-2deg)`;
        wrap.style.opacity = String(Math.max(0, 1 - k * 1.1));
        wrap.style.filter = 'drop-shadow(0 8px 10px rgba(90, 60, 30, 0.35))';
      } else {
        // すべり終わり: 箱をリセットし、並んでいたお菓子を順に入れる。
        // A04 4 周目: 箱が出ていった所に粉が舞う (0.35 秒で消える)。
        if (dustOrigin) {
          for (const [vx, vy] of DUST_V) {
            const el = document.createElement('div');
            el.className = 'box-dust';
            hud.appendChild(el);
            dusts.push({ el, ox: dustOrigin.x - 6 + vx * 0.1, oy: dustOrigin.y - 6, vx, vy, t: 0 });
          }
        }
        dustOrigin = null;
        wrap.style.transform = ''; wrap.style.opacity = ''; wrap.style.filter = '';
        lid.style.opacity = '0'; lid.style.transform = 'translateY(-112%)';
        hideRibbon();
        shade.style.opacity = '0';
        clearCells();
        filled = queue.length; // A04 5 周目: 新しい箱の入り (沈みの段)
        for (const q of queue) fillCell(q.slot, q.kind);
        queue = [];
        done = null;
        intro = { t: 0 }; // A04 2 周目: 新しい箱が現れる (0.94 → 1)
        // A04 5 周目: 仕切りは行ごとに現れる (css の cell-in・box-intro)。
        grid.className = grid.className + ' box-intro';
      }
    }
  }

  // 遊びの始め・終わりでは全部リセットする (前の演出の残骸を残さない)。
  function reset() {
    for (const f of flights) f.el.remove();
    for (const m of marks) m.c.className = m.c.className.replace(' ' + m.cls, '');
    for (const d of dusts) d.el.remove();
    for (const tr of trails) tr.el.remove();
    flights = []; queue = []; done = null; pending = null; intro = null; limit = 0; cellPos.length = 0;
    marks = []; dusts = []; dustOrigin = null; trails = [];
    batch = 0; // A04 9 周目: 批次もリセット (検査は決定的に)
    puffN = 0; // A04 10 周目: 粉の次数もリセット (検査は決定的に)
    filled = 0; // A04 5 周目: 沈みの段もリセット
    grid.className = grid.className.replace(' box-intro', '');
    shade.style.opacity = '0';
    stageRect = null;
    clearCells();
    grid.style.transform = '';
    wrap.style.transform = ''; wrap.style.opacity = ''; wrap.style.filter = '';
    lid.style.opacity = '0'; lid.style.transform = 'translateY(-112%)';
    hideRibbon();
  }

  return { startFly, complete, update, reset };
}
