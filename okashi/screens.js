// screens.js — 題と終わりの画面 (回 29 A07・回 51 は 3 周目)。絵だけ。遊びの logic は触らない。
// 題: お菓子がケースの中にゆっくり積もる (RULES 7 の題の画面)。
// 終わり: 完成した箱を並べる (RULES 6)。点と最高点は main.js の字が出す。
import * as THREE from 'three';

export const TITLE_PILE = {
  fallSpeed: 130,   // px/秒 (ゆっくり。遊ぶ落ちの 70〜430 より遅い)
  spawnEvery: 0.5,  // 秒 (1 個ずつずれて落ちて積もる。8 周目: この間隔も
                    // handGap で 0.88〜1.12 に不同的 — 名目は其のまま)
  prefill: 7,       // 始めから 1 段分積んである (写真でも積もりが見える為)
  cap: 18,          // = heights の和 (5 周目)。最大 3 段 — 2 周目の「3 段見える」は其のまま。
  cols: 7,
  squash: 0.12,     // 秒 (RULES 9: 着いてつぶれて戻るの時間と同じ)
  // --- 3 周目 (回 51): 積もりの「見せ方」の足し物。上の表の数字は其のまま ---
  settle: 0.12,     // 秒 (つぶれが戻ったあと、很小にはねて収まる)
  settleAmp: 0.025, // はねの振幅 (縦 +0.025・横 -0.02 が頂点)
  hold: 2.5,        // 秒 (満杯のケースを置いてから次の山へ。題が止まらない)
  fade: 0.25,       // 秒 (山を捨てる縮みの時間)
  // --- 6 周目 (回 84): 山捨ての「列ごとのずれ」。前は 18 個全部が同じコマに
  // 縮んで消えた (同時に消える絵)。列ごとに fadeStep ずつ遅れて、左から右へ
  // 「掃いていく」絵。ずれは landT の負の値で持つ (state は其のまま)。
  fadeStep: 0.04,   // 秒 (列ごとのずれ。6 列目までで 0.24 秒)
  shadow: { op0: 0.05, op1: 0.18, s0: 0.55, s1: 1.0, dx: 7, dy: 9 }, // 落ちの影 (奥行き)
  // --- 4 周目 (回 62): 積もりの「着いた後」と「落ちの速さ」の足し物 ---
  rest: 0.09,       // 透明度 (着いた後の影はうすい — お菓子が「のっている」絵)
  restScale: 0.95,  // 着いた後の影の広がり (落ちの影より很小)
  speedJitter: 0.24, // 落ちの速さのばらつき (0.88〜1.12 倍。決定的 — 検査でも同じ)
  dust: { n: 5, life: 0.32, r0: 2.5, r1: 13, op0: 0.32, spread: 15 }, // 着いた粉 (很小)
  // --- 5 周目 (回 73): 「積もり」と「手置き」の足し物。上の表の数字は其のまま ---
  heights: [2, 3, 3, 2, 3, 2, 3], // 列ごとの高さ (でこぼこの空 — 壁でなく「積もり」)
  tilt: 0.05,       // ラジアン (±2.9 度。着いた時の手置きの傾き。決定的)
};

// --- 7 周目 (回 95): 山は巡りごとに替わる。前はばらつきが i だけで.index され
// いた為、2 巡目の山は 1 巡目と完全な再演だった (速さ・傾き・種類・でこぼこ
// 全部同じ) — 題の画面を長く置く人は同じ山を繰り返し見ていた。巡り数 cycle を
// 3  kinds のばらつの位相に入れる (決定的・cycle 0 は其のまま — 前の回の絵)。
// heights は回すだけ (和と最大は其のまま — cap と「3 段見える」は壊れない)。
export function pileHeights(cycle = 0) {
  const H = TITLE_PILE.heights, n = H.length;
  const k = ((cycle % n) + n) % n;
  return H.slice(k).concat(H.slice(0, k));
}

// 落ちの速さのばらつき (決定的): 場所 i のごとの比 0.88〜1.12。
// 同じ速さで全部が落ちると機械的 — 1 個ずつ少し違う速さで「積もる」絵。
// 7 周目: 位相に cycle × 0.53 (巡りごとに別の並び — cycle 0 は其のまま)。
export function pileSpeedFactor(i, cycle = 0) {
  return 1 - TITLE_PILE.speedJitter / 2
    + TITLE_PILE.speedJitter * ((i * 0.6180339887 + cycle * 0.53) % 1);
}

// 落ちの傾き (決定的): 場所 i のごとに ±tilt ラジアン。着いたお菓子が
// 「機械に置かれた」でなく「手で置かれた」絵。端の値は其のまま (傾きのみの足し物)。
// 7 周目: 位相に cycle × 0.29 (速さと別の定数 — 巡りごとに別の傾き方)。
export function pileTilt(i, cycle = 0) {
  return (((i * 0.6180339887 + 0.37 + cycle * 0.29) % 1) - 0.5) * 2 * TITLE_PILE.tilt;
}

// --- 10 周目 (回 128): 落ち始めの高さは 1 個ずつ違う (「置き場所」の轴) ---
// 前は全お菓子がちょうど同じ高さ (boardY - 40) から落ちていた — 速さ・傾き・
//種類・出発の拍は手置きでも、**落ちの始まり方**だけが定位置の Stamp だった。
//名目 40 px (其のまま) を中心に ±6 px の很小的な手ずれ: 黄金比の列 (決定的・
//周期なし)。位相に cycle × 0.47 (速さ 0.53・傾き 0.29・種類 0.37 と別の定数 —
//巡りごとに別の落ち始めの高さ)。ケースの上 (boardY) より必ず上 (34 px 以上)。
export function pileRise(i, cycle = 0) {
  return 34 + 12 * ((i * 0.6180339887 + 0.19 + cycle * 0.47) % 1); // 34〜46 px 上 (名目 40 ± 6)
}

// --- 8 周目 (回 106): 「並べる」の拍は手置きのリズム ---
// 前は 題のお菓子が ちょうど 0.5 秒ごと・終わりの箱が ちょうど 0.06 秒ごとに
// 出る完全な格子だった (メトロノーム — 速さ・傾き・種類は 7 周目で不同的でも、
// 「出発の拍」だけが機械だった)。間隔ごとの比 0.88〜1.12 (落ちの速さの
// ばらつきと同じ幅) を黄金比の列で決め、**足し算**で次の時刻へ進める:
// 間隔は常に正 → 順番は保つ (構造で守られる — clamp に頼らない)、
// 最初はそのままでよい (即出発・0.00 秒)。
export function handGap(i, phase = 0) {
  return 1 - 0.12 + 0.24 * ((i * 0.6180339887 + phase) % 1);
}

// 終わりの箱の傾き: 黄金比の列で 1 箱ずつ (±1.6 度 — 前の css の最大の傾きと
// 同じ幅)。前は nth-child(3n+k) の 3 種が 3 箱ごとに繰り返す脚本だった
// (7 周目の題の山と同じ敵 — i だけで index された繰り返し。1・4・7 箱目が
// 同じ傾き)。css の var(--tilt) は其のまま — 値だけ inline で入れる。
export function boxTilt(i) {
  return (((i * 0.6180339887 + 0.73) % 1) - 0.5) * 2 * 1.6;
}

// リボンの帯も黄金比の列 (3 色)。前の i % 3 は 3 箱ごとの繰り返しだった。
// 隣り合う箱は同じ色にならない (i と i+1 の frac は必ず帯の境目を越える —
// 0.618 の性質)。検査 (test-screens) で 8 箱まで確かめる。
export function boxRibbon(i) {
  return Math.min(2, Math.floor(((i * 0.6180339887 + 0.11) % 1) * 3));
}

// --- 9 周目 (回 117): 箱の結び目と帯の幅は 1 箱ずつ違う ---
// 前は全箱が同じ ±28 度の輪と 8 px の帯 (箱本体は同一の Stamp — 帯の色と
// 傾きと delay 之外は cloning)。手で作った贈り物の箱: 輪の角度と帯の幅が
// 1 箱ずつ很小的に違う (黄金比の列)。css は var(--knot-l/--knot-r/--bandw)
// を使い、fallback は前の値 (-28/28 度・8 px — 検査の端其のまま)。
export function boxKnot(i) {
  const f = (i * 0.6180339887 + 0.41) % 1;
  const g = (i * 0.6180339887 + 0.67) % 1;
  return { l: -34 + 12 * f, r: 22 + 12 * g };
}
export function boxBand(i) {
  return 7 + 2 * ((i * 0.6180339887 + 0.83) % 1);
}

// --- 10 周目 (回 128): 箱の本体の大きさも 1 箱ずつ違う (同一性の轴) ---
// 前は箱本体が全箱同一の 54 × 40 (輪の角度・帯の幅・色・傾きは手置きでも、
// 大きさが克隆のままだった — 手包みの贈り物の箱: 大きさが 1 箱ずつ很小的に違う)。
// 名目 54 × 40 (其のまま) ±2.5 / ±2 px — 黄金比の列 (決定的)。ふた・帯・結び目
// は css の相対位置 (left/right 50%・-3px 等) の為、大きさに追随する。
export function boxSize(i) {
  return {
    w: 51.5 + 5 * ((i * 0.6180339887 + 0.59) % 1),
    h: 38 + 4 * ((i * 0.6180339887 + 0.71) % 1),
  };
}

// はじけるずれも手置きの拍: 0.06 秒 × handGap の足し算 (最初 0.00 秒 — 其のまま)。
export function boxPopDelay(i) {
  let d = 0;
  for (let k = 0; k < i; k++) d += 0.06 * handGap(k, 0.67);
  return d;
}

// --- 9 周目 (回 117): 山の種類は黄金比の列 — 回し脚本でない ---
// 前は種類が (out.length + cycle) % 5 + 1 の完全な回し (1・2・3・4・5・1・2…
// のメトロノーム — title.png の一段目が ドーナツ・三角・四角・星・エクレア・
// ドーナツ・三角 と読める脚本)。終わりの帯の i % 3 脚本は回 106 が直したが、
// この i % 5 の回しは辿らなかった (同じ敵が在る所の全て — 回 105 の教訓)。
// 黄金比の列なら: 隣り合うslotは必ず違う (差 0.618 mod 1 は always バケツ幅
// 0.2 より大きい)、cap の中で 5 種類全部出る、位相 (0.37) は [0,0.2)∪(0.8,1)
// でない為 巡りごとに全slotの種類が替わる (完全な再演でない)。
export function pileKind(i, cycle = 0) {
  return Math.floor(((i * 0.6180339887 + cycle * 0.37) % 1) * 5) + 1;
}

// 積もる順: 段 0 を左から、次いで段 1 — ただし各列は heights まで (5 周目:
// でこぼこの空 — 均一な壁でなく「積もり」の絵)。種類は 9 周目: 黄金比の列
// (pileKind — 回し脚本でない)。巡りごとに山そのものが替わる (7 周目)。
export function pileSlots(count, cycle = 0) {
  const out = [];
  const H = pileHeights(cycle);
  const rows = Math.max(...H);
  for (let r = 0; r < rows && out.length < count; r++) {
    for (let c = 0; c < TITLE_PILE.cols && out.length < count; c++) {
      if (r >= H[c]) continue;
      out.push({ c, r, kind: pileKind(out.length, cycle) });
    }
  }
  return out;
}

// 題の画面: ケースの中にゆっくり積もるお菓子。protos は main.js の見本を使う。
export function createTitlePile({ scene, protos, boardX, boardY, cell }) {
  const group = new THREE.Group();
  scene.add(group);
  let t = 0, spawned = 0, holdT = 0, cycles = 0;
  let nextGapT = 0; // 8 周目: 次の出発の時刻 (手置きの拍 — 足し算で進む)
  let slots = pileSlots(TITLE_PILE.cap, cycles); // 7 周目: 巡りごとに替わる (reset で作り直す)
  const items = [];
  // 落ちの影 (3 周目): 楕円 1 枚使い回しの geometry。線 (z 2) の前・お菓子 (z 6) の後ろ。
  const shadowGeo = new THREE.CircleGeometry(cell * 0.42, 20);
  const dustGeo = new THREE.CircleGeometry(1, 10); // 着いた粉 (4 周目)
  function make(slot, i) {
    const obj = protos[slot.kind].clone(true);
    obj.rotation.z = pileTilt(i, cycles); // 5 周目: 手置きの很小の傾き (決定的・7 周目: 巡りごと)
    group.add(obj);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({
      color: 0x4a2c1a, transparent: true, opacity: 0, depthWrite: false,
    }));
    shadow.position.z = 3;
    shadow.visible = false;
    group.add(shadow);
    // 着いた粉 (4 周目): 很小の丸 n 個。着いた瞬間に四方へ開いてしむ。
    // A10 5 周目 (軽さ): 粉 n 粒は材質を 1 つ使い回す — お菓子 1 個の粉は
    // 透明度が全部同じ値で動く為、粒ごとの material は いらない物だった。
    const D = TITLE_PILE.dust;
    const dust = [];
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xf3e7cd, transparent: true, opacity: 0, depthWrite: false,
    });
    // 9 周目: 粉の向きと広がりはお菓子ごとに違う (前は全お菓子同じ 5 角と
    // 同じ広がり — 同一の Stamp)。黄金比の列で決定的 (検査でも同じ)。
    const dustRot = ((i * 0.6180339887 + 0.29) % 1) * Math.PI * 2;
    const dustSpread = 0.85 + 0.3 * ((i * 0.6180339887 + 0.53) % 1);
    // 10 周目: 粒の角度も 1 粒ずつ違う — 5 粒は (d/n) × 2π の完全な等角の
    // 五角形だった (回 122 のドーナツの粒と同じ敵 — 等を辿った)。±0.30 rad
    // (基本の間隔 2π/5 ≈ 1.26 の半分 0.63 の内 — 粒の順番は交差しない)。
    // 2 次元の黄金比 (d は 0.618・i は 0.7548 の位相) で決定的。
    const dustJit = [];
    for (let d = 0; d < D.n; d++) {
      dustJit.push(((((d + 1) * 0.6180339887 + i * 0.7548776662 + 0.61) % 1) - 0.5) * 2 * 0.3);
    }
    for (let d = 0; d < D.n; d++) {
      const m = new THREE.Mesh(dustGeo, dustMat);
      m.position.z = 4;
      m.visible = false;
      group.add(m);
      dust.push(m);
    }
    return {
      obj, shadow, dust, dustRot, dustSpread, dustJit,
      col: slot.c, // 6 周目: 山捨てのずれ (列ごとの掃き) のために持つ
      x: boardX + (slot.c + 0.5) * cell,
      y: boardY + (11 - slot.r + 0.5) * cell,
      y0: boardY - pileRise(i, cycles), // 10 周目: 落ち始めの高さが 1 個ずつ違う (名目 40 ± 6)
      speed: TITLE_PILE.fallSpeed * pileSpeedFactor(i, cycles), // 4 周目: 1 個ずつ少し違う速さ (7 周目: 巡りごと)
      kind: slot.kind, // 7 周目: 検査が巡りごとの種類の違いを言える為
      state: 'wait', landT: 0, dustT: -1,
    };
  }
  // 着いた後の影 (4 周目): お菓子のしたにうすい影を残す — 「のっている」絵。
  function restShadow(it) {
    const S2 = TITLE_PILE.shadow;
    it.shadow.position.set(it.x + S2.dx, it.y + S2.dy, 3);
    it.shadow.scale.set(1.15 * TITLE_PILE.restScale, 0.5 * TITLE_PILE.restScale, 1);
    it.shadow.material.opacity = TITLE_PILE.rest;
    it.shadow.visible = true;
  }
  // 着いた粉 (4 周目): お菓子の下の両はしから四方へ。決定的な向き (検査でも同じ)。
  function puffDust(it) {
    const D = TITLE_PILE.dust;
    for (let d = 0; d < it.dust.length; d++) {
      const a = (d / D.n) * Math.PI * 2 + it.dustRot + it.dustJit[d]; // 10 周目: 粒の角度も 1 粒ずつ違う
      const rr = D.spread * it.dustSpread; // 9 周目: お菓子ごとに違う広がり
      it.dust[d].position.set(it.x + Math.cos(a) * rr, it.y - cell * 0.32 + Math.sin(a) * 3, 4);
      it.dust[d].scale.set(D.r0, D.r0, 1);
      it.dust[d].material.opacity = D.op0;
      it.dust[d].visible = true;
    }
    it.dustT = 0;
  }
  function reset() {
    // A10 5 周目 (軽さ): 粉も group から外す。前は山捨てのあと粉が scene に
    // 残った為、巡り 1 回ごとに 18 × 5 の見えない mesh が積み上がり、題の
    // 画面を長く置くほど重くなる (増え続ける物はこれだけだった)。
    for (const it of items) { group.remove(it.obj); group.remove(it.shadow); for (const m of it.dust) group.remove(m); }
    items.length = 0; t = 0; holdT = 0; nextGapT = 0; // 8 周目: 拍も itsumo に
    slots = pileSlots(TITLE_PILE.cap, cycles); // 7 周目: 次の巡りの山 (巡りごとに替わる)
    // 始めから prefill 個は積んである (写真でも「積もる」が見える為)。
    for (let i = 0; i < TITLE_PILE.prefill; i++) {
      const it = make(slots[i], i);
      it.obj.position.set(it.x, it.y, 6);
      it.state = 'landed';
      restShadow(it); // 4 周目: 積んである所もうすい影 ( grounded )
      items.push(it);
    }
    spawned = TITLE_PILE.prefill;
  }
  function setVisible(v) { group.visible = v; }
  function update(dt) {
    if (!group.visible) return;
    t += dt;
    // 8 周目: 出発は手置きの拍 (0.5 秒 × handGap — 巡りごとに位相が山と一緒に
    // 替わる)。最初の 1 個は itsumo (nextGapT 0 — 端は其のまま)。
    while (spawned < slots.length && t >= nextGapT) {
      const i = spawned;
      const it = make(slots[i], i);
      it.obj.position.set(it.x, it.y0, 6);
      it.state = 'fall'; it.shadow.visible = true;
      items.push(it);
      spawned++;
      nextGapT += TITLE_PILE.spawnEvery * handGap(i, 0.11 + cycles * 0.41);
    }
    let allLanded = spawned >= slots.length;
    for (const it of items) {
      if (it.state === 'fall') {
        it.obj.position.y += it.speed * dt; // 4 周目: 1 個ずつ少し違う速さ
        // 影 (3 周目): 着くに近づくほど大きく濃く — 落ちの奥行きが読める。
        const S = TITLE_PILE.shadow;
        const k = Math.min(Math.max(1 - (it.y - it.obj.position.y) / (it.y - it.y0), 0), 1);
        it.shadow.position.set(it.obj.position.x + S.dx, it.obj.position.y + S.dy, 3);
        const s = S.s0 + (S.s1 - S.s0) * k;
        it.shadow.scale.set(1.15 * s, 0.5 * s, 1);
        it.shadow.material.opacity = S.op0 + (S.op1 - S.op0) * k;
        if (it.obj.position.y >= it.y) {
          it.obj.position.y = it.y;
          restShadow(it); // 4 周目: 影は残す (うすく) — 落ちの影が「着いた影」になる
          it.state = 'squash'; it.landT = 0;
          it.obj.scale.set(1.08, 0.88, 1); // RULES 9: 着いてつぶれる
          puffDust(it); // 4 周目: 着いた所に很小の粉
        }
      } else if (it.state === 'squash') {
        it.landT += dt;
        const k = Math.min(it.landT / TITLE_PILE.squash, 1);
        it.obj.scale.set(1.08 - 0.08 * k, 0.88 + 0.12 * k, 1);
        if (k >= 1) { it.state = 'settle'; it.landT = 0; }
      } else if (it.state === 'settle') {
        // 3 周目: つぶれが戻ったあと很小にはねて収まる (両端 0 の正弦。端の値は不変)。
        it.landT += dt;
        const k = Math.min(it.landT / TITLE_PILE.settle, 1);
        const s = Math.sin(Math.PI * k);
        it.obj.scale.set(1 - 0.8 * TITLE_PILE.settleAmp * s, 1 + TITLE_PILE.settleAmp * s, 1);
        if (k >= 1) { it.obj.scale.set(1, 1, 1); it.state = 'landed'; }
      } else if (it.state === 'fade') {
        it.landT += dt;
        // 6 周目: landT は負から始まる (列ごとにずれて掃われる)。負の間は
        // 其のままの大きさで待つ (k は 0 で挟む — 縮めすぎない)。
        const k = Math.min(Math.max(it.landT / TITLE_PILE.fade, 0), 1);
        it.obj.scale.set(1 - k, 1 - k, 1);
        it.shadow.visible = false; it.shadow.material.opacity = 0; // 山捨ては影も消す
      }
      // 着いた粉 (4 周目): 開いてしむ (life 秒で消える。state 之外で進む)。
      if (it.dustT >= 0) {
        it.dustT += dt;
        const D = TITLE_PILE.dust;
        const k = Math.min(it.dustT / D.life, 1);
        for (const m of it.dust) {
          const s = D.r0 + (D.r1 - D.r0) * k;
          m.scale.set(s, s, 1);
          m.material.opacity = D.op0 * (1 - k);
          if (k >= 1) m.visible = false;
        }
        if (k >= 1) it.dustT = -1;
      }
      if (it.state !== 'landed') allLanded = false;
    }
    // 3 周目: 満杯を置いてから縮んで消え、山を替えてまた積む (題の画面が止まらない)。
    if (allLanded) {
      holdT += dt;
      if (holdT >= TITLE_PILE.hold) for (const it of items) {
        // 6 周目: 列ごとに fadeStep ずつ遅れて掃う (左から右)。影は其のまま
        // 同時に消す (お菓子が待っている間、影だけが残らない)。
        it.state = 'fade'; it.landT = -it.col * TITLE_PILE.fadeStep;
        it.shadow.visible = false; it.shadow.material.opacity = 0;
      }
    } else holdT = 0;
    if (items.length && items.every(it => it.state === 'fade' && it.landT >= TITLE_PILE.fade)) {
      cycles++;
      reset();
    }
  }
  reset();
  return { update, reset, setVisible, group, items, get cycles() { return cycles; } };
}

// 終わり: てんを 0 から数え上げる (4 周目)。終わりカードは灰色がかり (0.8 秒)
// のあとに出る為、元素が「見えてから」数え始める (hidden の間は待つ)。
// ease-out (速く上がってゆっくり止まる)。rAF が無い環境はすぐ終わりの数。
export function countUp(el, target, dur = 0.9) {
  const n = Math.max(0, Math.floor(Number(target) || 0));
  if (!el) return;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
  if (!raf || !(dur > 0)) { el.textContent = String(n); return; }
  let t0 = -1, first = -1;
  const tick = (now) => {
    if (t0 < 0) {
      if (first < 0) first = now;
      // まだ見えていない (カードは灰色がかりの 0.8 秒あと)。4 秒待って
      // 見えなければあきらめる (もう一度が押された為、永久に rAF を回さない)。
      if (el.offsetParent == null) {
        if (now - first > 4000) { el.textContent = String(n); return; }
        raf(tick); return;
      }
      t0 = now;
    }
    const k = Math.min((now - t0) / (dur * 1000), 1);
    const e = 1 - Math.pow(1 - k, 3); // ease-out: 端 (0 と n) は正確
    el.textContent = String(Math.round(n * e));
    if (k < 1) raf(tick);
  };
  raf(tick);
}

// 終わり画面: 完成した箱を並べる (RULES 6)。max まで并べ、多い時は「ほか N」。
export function overBoxSpec(boxes, max = 8) {
  const n = Math.max(0, Math.floor(Number(boxes) || 0));
  if (n === 0) return { empty: true, shown: 0, extra: 0 };
  const shown = Math.min(n, max);
  return { empty: false, shown, extra: n - shown };
}

export function renderOverBoxes(container, boxes, max = 8) {
  const doc = container.ownerDocument;
  const spec = overBoxSpec(boxes, max);
  container.textContent = '';
  if (spec.empty) {
    const s = doc.createElement('span');
    s.className = 'over-empty';
    s.textContent = 'この回は、箱はできていません';
    container.appendChild(s);
    return spec;
  }
  for (let i = 0; i < spec.shown; i++) {
    const b = doc.createElement('div');
    // 8 周目: 帯の色と傾きは黄金比の列 (3 箱ごとの繰り返しでない。css の .v1/.v2
    // と var(--tilt) は其のまま — 値だけ 1 箱ずつ違う)。
    b.className = `mini-box v${boxRibbon(i)}`;
    b.title = '完成した箱';
    // 8 周目: はじけるずれも手置きの拍 (0.06 秒 × handGap の足し算 — 最初の箱は
    // 0.00 秒の其のまま)。css の mb-pop は其のまま。
    b.style.animationDelay = `${boxPopDelay(i).toFixed(2)}s`;
    b.style.setProperty('--tilt', `${boxTilt(i).toFixed(2)}deg`);
    // 9 周目: 結び目の輪と帯の幅も 1 箱ずつ (css の var の値だけ inline)。
    const kn = boxKnot(i);
    b.style.setProperty('--knot-l', `${kn.l.toFixed(1)}deg`);
    b.style.setProperty('--knot-r', `${kn.r.toFixed(1)}deg`);
    b.style.setProperty('--bandw', `${boxBand(i).toFixed(1)}px`);
    // 10 周目: 大きさも 1 箱ずつ inline (css の .mini-box の 54 × 40 は
    // fallback のまま — 値だけ 1 箱ずつ違う。写真 (over.png) で読める轴)。
    const sz = boxSize(i);
    b.style.width = `${sz.w.toFixed(1)}px`;
    b.style.height = `${sz.h.toFixed(1)}px`;
    const knot = doc.createElement('i');
    knot.className = 'mb-knot'; // 結び目と輪 (css)
    b.appendChild(knot);
    container.appendChild(b);
  }
  if (spec.extra > 0) {
    const s = doc.createElement('span');
    s.className = 'over-extra';
    s.textContent = `ほか ${spec.extra}`;
    container.appendChild(s);
  }
  return spec;
}

// A08 7 周目: 数が 変わった時に 1 回だけ はじける (css の num-pop・0.18 秒・明滅でない)。
// 目が変わりに向く — 「点と箱の数は一目で分かる」の答え。main.js の setNum と
// chipColor が呼ぶ。再トリガは class を外して reflow して付け直す (badge-pop と同じ型)。
export function popNum(e) { e.classList.remove('num-pop'); void e.offsetWidth; e.classList.add('num-pop'); }