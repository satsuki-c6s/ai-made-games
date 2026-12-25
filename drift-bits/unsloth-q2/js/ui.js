// HUD と画面 (タイトル・カウント・結果) とミニマップ。
import * as THREE from 'three';
import { ITEMS } from './items.js';
import { COURSES } from './track.js';
import { gapMs, estimateFinishMs } from './rank.js';

const $ = id => document.getElementById(id);

// 道具の形の絵 (canvas で描く・オリジナルの図案)
function drawIcon(ctx, id, S) {
  ctx.clearRect(0, 0, S, S);
  if (!id) return;
  const c = S / 2;
  ctx.lineCap = 'round';
  switch (id) {
    case 'sail': { // 帆柱 + 膨らんだ三角帆 (白帆・金の縁)
      ctx.strokeStyle = '#f4eede';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(c * 0.62, S * 0.12); ctx.lineTo(c * 0.62, S * 0.88); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(c * 0.62, S * 0.16);
      ctx.quadraticCurveTo(c * 1.55, S * 0.45, c * 0.62, S * 0.8);
      ctx.closePath();
      ctx.fillStyle = '#f4eede'; ctx.fill();
      ctx.strokeStyle = '#e0a83c'; ctx.lineWidth = 2; ctx.stroke();
      break;
    }
    case 'whirl': { // つむじ (うずまきの線)
      ctx.strokeStyle = '#79c477';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 5; a += 0.15) {
        const r = S * 0.05 + a * S * 0.027;
        const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
        a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case 'fluff': { // 綿毛 3 粒 (白房 + 軸)
      for (const [fx, fy, fr] of [[0.3, 0.32, 0.15], [0.7, 0.4, 0.12], [0.46, 0.68, 0.13]]) {
        const x = fx * S, y = fy * S, r = fr * S;
        ctx.strokeStyle = '#f4eede';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          ctx.beginPath(); ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke();
        }
        ctx.fillStyle = '#fbfaf2';
        ctx.beginPath(); ctx.arc(x, y, r * 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#9a6a3f';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y + r * 0.4); ctx.lineTo(x, y + r + S * 0.08); ctx.stroke();
      }
      break;
    }
    case 'shield': { // 風見 (輪 + 指針の矢 + 四方の目印)
      ctx.strokeStyle = '#f4eede';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(c, c, S * 0.3, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * S * 0.3, c + Math.sin(a) * S * 0.3);
        ctx.lineTo(c + Math.cos(a) * S * 0.39, c + Math.sin(a) * S * 0.39);
        ctx.stroke();
      }
      ctx.strokeStyle = '#e0a83c';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(c - S * 0.18, c + S * 0.1); ctx.lineTo(c + S * 0.16, c - S * 0.13); ctx.stroke();
      ctx.fillStyle = '#e0a83c';
      ctx.beginPath();
      ctx.moveTo(c + S * 0.25, c - S * 0.18);
      ctx.lineTo(c + S * 0.08, c - S * 0.19);
      ctx.lineTo(c + S * 0.14, c - S * 0.04);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'hay': { // 干し草の束 (茶の丸 + 藁の線 + ひも)
      ctx.fillStyle = '#d8b06a';
      ctx.beginPath(); ctx.ellipse(c, c, S * 0.34, S * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#9a6a3f';
      ctx.lineWidth = 1.5;
      for (let i = -2; i <= 2; i++) {
        const y = c + i * S * 0.08;
        ctx.beginPath(); ctx.moveTo(c - S * 0.3, y); ctx.lineTo(c + S * 0.3, y + S * 0.02); ctx.stroke();
      }
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 2.5;
      for (const x of [c - S * 0.14, c + S * 0.14]) {
        ctx.beginPath(); ctx.moveTo(x, c - S * 0.23); ctx.lineTo(x, c + S * 0.23); ctx.stroke();
      }
      break;
    }
    case 'gust': { // 風の輪 (3 つの弧)
      for (const [r, w, a0, a1] of [[0.15, 3, -0.6, 2.2], [0.27, 3, -0.4, 2.6], [0.39, 2.5, -0.2, 2.9]]) {
        ctx.strokeStyle = '#a8d8f0';
        ctx.lineWidth = w;
        ctx.beginPath(); ctx.arc(c, c, S * r, a0, a1); ctx.stroke();
      }
      break;
    }
  }
}

// 速さの針 (半円ゲージ・0〜120 km/h・金の針と目盛)
function drawGauge(ctx, w, h, kmh) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h - 6, R = w / 2 - 12;
  const MAX = 120;
  // 地 (半円)
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(244,238,222,0.28)';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 2 * Math.PI); ctx.stroke();
  // 目盛 (20 km/h ごと・100 で赤寄りの金)
  for (let v = 0; v <= MAX; v += 20) {
    const a = Math.PI + (v / MAX) * Math.PI;
    const c = Math.cos(a), s = Math.sin(a);
    ctx.strokeStyle = v >= 100 ? '#e0a83c' : 'rgba(244,238,222,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + c * (R - 6), cy + s * (R - 6));
    ctx.lineTo(cx + c * (R + 4), cy + s * (R + 4));
    ctx.stroke();
  }
  // 針 (速さに比例・超えたら端で止める)
  const v = Math.min(MAX, Math.max(0, kmh));
  const a = Math.PI + (v / MAX) * Math.PI;
  ctx.strokeStyle = '#e0a83c';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4));
  ctx.stroke();
  // 中心の玉
  ctx.fillStyle = '#f4eede';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
}

function fmtTime(ms) {
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const d = Math.floor((t % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

// --- タイトル画面 (I16) ---
// 題字「風車谷ドリフト杯」を canvas に描く: 影 + 濃いみのりの縁取り +
// しろ→きののグラデーション + ちゃいろの細い縁。 ART の 5 色から。
function drawTitle(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const text = '風車谷ドリフト杯';
  const size = Math.min(h * 0.62, w / (text.length * 1.06));
  ctx.font = `900 ${size}px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = w / 2, cy = h / 2;
  // 影と濃いみのりの縁取り
  ctx.save();
  ctx.shadowColor = 'rgba(10,25,10,0.65)';
  ctx.shadowBlur = size * 0.16;
  ctx.shadowOffsetY = size * 0.08;
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = '#245c2c'; // みどりを暗くした色
  ctx.strokeText(text, cx, cy);
  ctx.restore();
  // しろ→きののグラデーションで埋める
  const g = ctx.createLinearGradient(0, cy - size * 0.55, 0, cy + size * 0.55);
  g.addColorStop(0, '#fdf8ea');
  g.addColorStop(0.55, '#f4eede');
  g.addColorStop(1, '#e0a83c');
  ctx.fillStyle = g;
  ctx.fillText(text, cx, cy);
  // ちゃいろの細い縁 (文字の輪郭を締める)
  ctx.lineWidth = size * 0.03;
  ctx.strokeStyle = '#9a6a3f';
  ctx.strokeText(text, cx, cy);
}

// コースの小さな形 (タイトル画面の選び方カード用): 輪郭を 1 本に正規化する
const courseShapes = COURSES.map(c => {
  const pts = c.points.map(p => new THREE.Vector3(p[0], 0, p[2]));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
  const sp = curve.getSpacedPoints(96);
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const p of sp) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  return { pts: sp, minX, maxX, minZ, maxZ, length: curve.getLength() };
});

// 小さなコースの形 (陰の太線 + 白線 + 金のスタート地点)
function drawCourseShape(canvas, sh) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const pad = 10;
  const sc = Math.min((w - pad * 2) / (sh.maxX - sh.minX), (h - pad * 2) / (sh.maxZ - sh.minZ));
  const ox = (w - (sh.maxX - sh.minX) * sc) / 2 - sh.minX * sc;
  const oz = (h - (sh.maxZ - sh.minZ) * sc) / 2 - sh.minZ * sc;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  sh.pts.forEach((p, i) => {
    const x = p.x * sc + ox, y = p.z * sc + oz;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(15,35,15,0.75)'; // 線の陰 (白線が読めるように)
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = '#f4eede';
  ctx.lineWidth = 3;
  ctx.stroke();
  // スタート/ゴール地点 (金の点)
  const sx = sh.pts[0].x * sc + ox, sy = sh.pts[0].z * sc + oz;
  ctx.fillStyle = '#e0a83c';
  ctx.beginPath();
  ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

// 効いている時間の道具 (I09): 帆と盾の残り時間の表示
const EFFECT_NAMES = { sail: '追い風の帆', shield: '風見の盾' };
const EFFECT_MAX = { sail: 3, shield: 6 };

export function createUI(track, opts = {}) {
  // 必要な id を一度に確かめる (回 42 の教訓): index.html に無い id が
  // 混ざったら、55 件の pageerror を散らすのではなく、ここで一度ではっきり止める。
  const needIds = ['hud', 'title', 'countdown', 'result', 'result-table', 'msg',
    'hud-pos-row', 'hud-pos', 'hud-lap', 'hud-time', 'hud-lap-tag',
    'hud-speed-v', 'hud-item-canvas', 'hud-item-name', 'hud-item-time',
    'minimap', 'hud-speed-canvas', 'hud-drift-pip-0', 'hud-drift-pip-1', 'hud-drift-pip-2',
    'toasts', 'title-canvas', 'title-courses', 'result-courses'];
  for (const id of needIds) {
    if (!$(id)) throw new Error('UI: index.html に #' + id + ' がない (ui.js と index.html の id を揃えてください)');
  }

  const hud = $('hud');
  const title = $('title');
  const countdown = $('countdown');
  const result = $('result');
  const resultTable = $('result-table');
  const msg = $('msg');
  const elLap = $('hud-lap'), elPos = $('hud-pos'), elTime = $('hud-time');
  const elPosRow = $('hud-pos-row'), elLapTag = $('hud-lap-tag');
  const elSpeed = $('hud-speed-v');
  const iconCanvas = $('hud-item-canvas');
  const iconCtx = iconCanvas.getContext('2d');
  const elItemName = $('hud-item-name');
  const elItemTime = $('hud-item-time');
  const mini = $('minimap');
  const mctx = mini.getContext('2d');
  const gauge = $('hud-speed-canvas');
  const gctx = gauge.getContext('2d');

  // ドリフトの段のランプ (I04): 速さの針の下に 3 つ。
  // 滑った時間で段が上がると灯りが変わる (金 → 橙 → 白熱)。
  const driftPips = [0, 1, 2].map(i => $('hud-drift-pip-' + i));

  // ミニマップのコース輪郭 (正規化済み)。コースを切り替えると setTrack で作り直す (I16)
  let curTrack = track;
  let miniPts, toMini;
  function setTrack(tr) {
    curTrack = tr;
    miniPts = tr.samples.map(s => [s.p.x, s.p.z]);
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const [x, z] of miniPts) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    const pad = 14;
    const sc = Math.min((mini.width - pad * 2) / (maxX - minX), (mini.height - pad * 2) / (maxZ - minZ));
    const ox = (mini.width - (maxX - minX) * sc) / 2 - minX * sc;
    const oz = (mini.height - (maxZ - minZ) * sc) / 2 - minZ * sc;
    toMini = (x, z) => [x * sc + ox, z * sc + oz];
  }
  setTrack(track);

  // --- コースのカード (I16 タイトル / I24 結果で共用) ---
  // クリックは「選ぶだけ」(main.js が結果画面では再戦まで呼ぶ)
  function makeCourseCard(i, small = false) {
    const c = COURSES[i];
    const card = document.createElement('div');
    card.className = small ? 'course-card small' : 'course-card';
    card.dataset.idx = String(i);
    const cv = document.createElement('canvas');
    cv.width = small ? 118 : 150; cv.height = small ? 70 : 96;
    drawCourseShape(cv, courseShapes[i]);
    const name = document.createElement('div');
    name.className = 'cc-name';
    name.textContent = c.name;
    card.appendChild(cv);
    card.appendChild(name);
    if (!small) {
      const info = document.createElement('div');
      info.className = 'cc-info';
      info.textContent = `約 ${Math.round(courseShapes[i].length)} m ・ ${c.desc || ''}`;
      card.appendChild(info);
    }
    card.addEventListener('pointerdown', e => {
      e.stopPropagation(); // 背景のクリック (スタート) と混同しないように
      if (opts.onPickCourse) opts.onPickCourse(i);
    });
    return card;
  }

  // --- タイトル画面 (I16): 題字 + コースの選び方 (3 本の名前と小さな形) ---
  drawTitle($('title-canvas'));
  const coursesBox = $('title-courses');
  const cards = COURSES.map((c, i) => {
    const card = makeCourseCard(i);
    coursesBox.appendChild(card);
    return card;
  });

  // --- 結果画面 (I24): もう一度走るコースの選び方 (クリックで選んで再戦) ---
  const resultCoursesBox = $('result-courses');
  COURSES.forEach((c, i) => resultCoursesBox.appendChild(makeCourseCard(i, true)));
  function setSelected(i) {
    cards.forEach((card, j) => card.classList.toggle('sel', j === i));
  }
  setSelected(0);

  let msgTimer = 0;
  let roulette = 0; // 道具が回っている残り秒数 (>0 なら回している)
  let lastPos = 0;  // 前コマの順位 (順位の光の検出・I09)
  let glowTimer = 0; // 順位の光の残り秒数 (tick で減らす・I09)

  // --- 短い知らせの積み重ね (I32) ---
  // 道具の拾う/使う/当たる・抜いた/抜かれた・ゴールなどの短い知らせを
  // 画面上部中央に縦に積む (重ならない)。最大 3 本・1.1 秒で消える。
  // 消滅は tick(dt) で駆動する (setTimeout にせず、node テストでも確かめられるように)。
  const TOAST_MAX = 3;
  const TOAST_LIFE = 1.1;   // 表示時間 (秒)
  const TOAST_FADE = 0.25;  // 消える間のフェード (秒)
  const toastBox = $('toasts'); // 画面上部中央の入れ物 (#toasts・I32)
  const toasts = [];

  function toast(text, dur = TOAST_LIFE) {
    if (!text) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    toastBox.appendChild(el);
    toasts.push({ el, life: dur });
    // 多すぎたら古い方から捨てる (重ならないように最大 3 本)
    while (toasts.length > TOAST_MAX) {
      const old = toasts.shift();
      old.el.remove();
    }
  }

  function clearToasts() {
    while (toasts.length) toasts.pop().el.remove();
  }

  function show(el, on) { el.classList.toggle('hidden', !on); }

  return {
    setTrack,
    setSelected,
    setPhase(phase) {
      show(title, phase === 'title');
      show(hud, phase === 'race' || phase === 'countdown');
      show(result, phase === 'result');
      if (phase !== 'countdown') show(countdown, false);
      if (phase === 'countdown') {
        clearToasts(); // 再戦では前のレースの知らせを残さない
        // HUD の残り物も掃除する (I09): hud() は race でしか呼ばれないので、
        // 札・順位の光・のこり秒数・ルーレットがカウントダウンに持ち越さない。
        show(elLapTag, false);
        show(elItemTime, false);
        elPosRow.classList.remove('glow-up');
        elPosRow.classList.remove('glow-down');
        glowTimer = 0;
        lastPos = 0;
        roulette = 0;
      }
    },
    countdown(n) {
      show(countdown, true);
      countdown.textContent = n > 0 ? String(n) : 'GO!';
    },
    // 道具の枠: 拾うと回って決まる (ルーレット)、終わったら形の絵と名前。
    // 効いている時間の道具 (帆 3 秒・盾 6 秒) は、効果の形の絵 + 金の残り時間の輪 +
    // 「のこり N.N 秒」を枠に出す (I09)。
    itemSlot(state) {
      const eff = state.effect;
      if (roulette > 0) {
        const idx = Math.floor((0.75 - roulette) * 14) % ITEMS.length;
        drawIcon(iconCtx, ITEMS[idx].id, iconCanvas.width);
        elItemName.textContent = '…';
        show(elItemTime, false);
      } else if (eff && eff.t > 0) {
        drawIcon(iconCtx, eff.kind, iconCanvas.width);
        // 金の残り時間の輪 (アイコンのまわり・残りの割合の弧)
        const frac = Math.max(0, Math.min(1, eff.t / (eff.tMax || EFFECT_MAX[eff.kind] || 1)));
        const c = iconCanvas.width / 2;
        iconCtx.strokeStyle = '#e0a83c';
        iconCtx.lineWidth = 3;
        iconCtx.beginPath();
        iconCtx.arc(c, c, c - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        iconCtx.stroke();
        elItemName.textContent = eff.name || EFFECT_NAMES[eff.kind] || '';
        elItemTime.textContent = 'のこり ' + eff.t.toFixed(1) + ' 秒';
        show(elItemTime, true);
      } else if (state.item) {
        const it = ITEMS.find(i => i.name === state.item);
        drawIcon(iconCtx, it ? it.id : null, iconCanvas.width);
        elItemName.textContent = state.item;
        show(elItemTime, false);
      } else {
        iconCtx.clearRect(0, 0, iconCanvas.width, iconCanvas.height);
        elItemName.textContent = '道具 なし';
        show(elItemTime, false);
      }
    },
    startRoulette() {
      roulette = 0.75; // 0.75 秒回ってから止まる
    },
    hud(state, karts) {
      elLap.textContent = String(Math.min(3, state.lap));
      elPos.textContent = String(state.position);
      elTime.textContent = fmtTime(state.timeMs);
      // 最終周の札 (I09): 3 周目だけ立つ (中央の大きな知らせと併用)
      show(elLapTag, state.lap === 3);
      // 順位の光 (I09): 順位が変わったコマに 0.8 秒。tick(dt) が消す。
      if (lastPos > 0 && state.position !== lastPos) {
        glowTimer = 0.8;
        const up = state.position < lastPos;
        elPosRow.classList.toggle('glow-up', up);
        elPosRow.classList.toggle('glow-down', !up);
      }
      lastPos = state.position;
      const kmh = Math.round(Math.abs(state.speed) * 3.6);
      elSpeed.textContent = String(kmh);
      drawGauge(gctx, gauge.width, gauge.height, kmh);
      // ドリフトの段のランプ (I04): driftStage に合わせて灯る
      const dst = state.driftStage | 0;
      for (let i = 0; i < 3; i++) {
        const on = dst >= i + 1;
        driftPips[i].classList.toggle('on', on);
        driftPips[i].classList.toggle('s' + (i + 1), on);
      }
      this.itemSlot(state);
      // ミニマップ (コースの線 + 8 台の点・自分は大きく)
      mctx.clearRect(0, 0, mini.width, mini.height);
      mctx.strokeStyle = 'rgba(20,40,20,0.55)'; // 線の陰 (白線が読めるように)
      mctx.lineWidth = 5;
      mctx.beginPath();
      miniPts.forEach(([x, z], i) => {
        const [mx, mz] = toMini(x, z);
        i ? mctx.lineTo(mx, mz) : mctx.moveTo(mx, mz);
      });
      mctx.closePath();
      mctx.stroke();
      mctx.strokeStyle = 'rgba(244,238,222,0.9)';
      mctx.lineWidth = 2.5;
      mctx.stroke();
      // 今周走った所の弧 (I09): progress をコース長で割った割合まで金の線が追いつく
      const prog = Number.isFinite(state.progress) ? state.progress : 0;
      const frac = ((prog / curTrack.length) % 1 + 1) % 1;
      const nArc = Math.round(frac * miniPts.length);
      if (nArc > 1) {
        mctx.strokeStyle = 'rgba(224,168,60,0.85)';
        mctx.lineWidth = 3.5;
        mctx.beginPath();
        for (let i = 0; i <= nArc; i++) {
          const [ax, az] = toMini(miniPts[i % miniPts.length][0], miniPts[i % miniPts.length][1]);
          i ? mctx.lineTo(ax, az) : mctx.moveTo(ax, az);
        }
        mctx.stroke();
      }
      // スタート/ゴールの線 (金の短い横断)
      const s0 = curTrack.samples[0];
      const [sx, sz] = toMini(s0.p.x, s0.p.z);
      const nx = -s0.right.x, nz = -s0.right.z; // 線の向き (道の横断)
      mctx.strokeStyle = '#e0a83c';
      mctx.lineWidth = 2.5;
      mctx.beginPath();
      mctx.moveTo(sx + nx * 5, sz + nz * 5);
      mctx.lineTo(sx - nx * 5, sz - nz * 5);
      mctx.stroke();
      karts.forEach((k, i) => {
        const [mx, mz] = toMini(k.pos.x, k.pos.z);
        if (i === 0) {
          mctx.strokeStyle = '#f4eede'; // 自分は輪付きで大きく
          mctx.lineWidth = 2;
          mctx.beginPath(); mctx.arc(mx, mz, 5.5, 0, Math.PI * 2); mctx.stroke();
          mctx.fillStyle = '#e0a83c';
          mctx.beginPath(); mctx.arc(mx, mz, 4, 0, Math.PI * 2); mctx.fill();
        } else {
          mctx.fillStyle = k.def.body;
          mctx.beginPath(); mctx.arc(mx, mz, 2.6, 0, Math.PI * 2); mctx.fill();
        }
      });
      // 自分の進行方向の小さな三角 (I09): k.yaw から向きを描く
      if (karts.length) {
        const pk = karts[0];
        const [px, pz] = toMini(pk.pos.x, pk.pos.z);
        const dx = Math.sin(pk.yaw), dz = Math.cos(pk.yaw); // 進行方向 (x→x・z→y)
        const nx = -dz, nz = dx; // 垂直
        mctx.fillStyle = '#fff6e0';
        mctx.beginPath();
        mctx.moveTo(px + dx * 7, pz + dz * 7);
        mctx.lineTo(px - dx * 3 + nx * 4, pz - dz * 3 + nz * 4);
        mctx.lineTo(px - dx * 3 - nx * 4, pz - dz * 3 - nz * 4);
        mctx.closePath(); mctx.fill();
      }
    },
    message(text, dur = 1.6) {
      msg.textContent = text;
      show(msg, true);
      msgTimer = dur;
    },
    // 短い知らせ (I32): 画面上部中央に積まれる。重ならない・すぐ消える
    toast,
    clearToasts,
    tick(dt) {
      if (msgTimer > 0) {
        msgTimer -= dt;
        if (msgTimer <= 0) show(msg, false);
      }
      if (roulette > 0) roulette -= dt;
      // 順位の光の寿命 (I09): 0.8 秒で消す (setTimeout でなく tick で駆動)
      if (glowTimer > 0) {
        glowTimer -= dt;
        if (glowTimer <= 0) {
          elPosRow.classList.remove('glow-up');
          elPosRow.classList.remove('glow-down');
        }
      }
      // 知らせの寿命 (I32): 残り 0.25 秒でフェード、0 で取り除く
      for (let i = toasts.length - 1; i >= 0; i--) {
        const t = toasts[i];
        t.life -= dt;
        if (t.life <= TOAST_FADE && !t._fading) {
          t._fading = true;
          t.el.classList.add('out');
        }
        if (t.life <= 0) {
          toasts.splice(i, 1);
          t.el.remove();
        }
      }
    },
    // 結果の画面 (I24・I11 深化): 8 台の順位・名前・時間・1 位からの差。
    // ゴールしていない台は「≈」付きの推定時間を出す (8 台全部に時間が出る)。
    // 見出しは順位に合わせて変える (乗り手の動きは main.js の updateRiderMood)。
    results(list, info = {}) {
      resultTable.innerHTML = '';
      const head = document.createElement('tr');
      head.innerHTML = '<th>順位</th><th>カート</th><th>時間</th><th>差</th>';
      resultTable.appendChild(head);
      const leaderMs = list.length && list[0].finished ? list[0].finishTime : 0;
      let myRank = 0, myTime = 0;
      list.forEach((k, i) => {
        const rank = i + 1;
        if (k.isPlayer) { myRank = rank; myTime = k.finishTime; }
        const tr = document.createElement('tr');
        tr.className = k.isPlayer ? 'res-row me' : 'res-row';
        // 順位 (1〜3 位はメダル色の金・しろ・茶)
        const tdRank = document.createElement('td');
        tdRank.className = `res-rank r${rank}`;
        tdRank.textContent = String(rank);
        // カート (車体色の点 + 名前・自分は「(あなた)」)
        const tdName = document.createElement('td');
        const dot = document.createElement('span');
        dot.className = 'res-dot';
        dot.style.background = k.def.body;
        tdName.appendChild(dot);
        const nm = document.createElement('span');
        nm.textContent = k.def.name + (k.isPlayer ? ' (あなた)' : '');
        tdName.appendChild(nm);
        // 時間: ゴール済みは実測・未ゴールは「≈」付きの推定 (I11 深化)
        const tdTime = document.createElement('td');
        if (k.finished) {
          tdTime.textContent = fmtTime(k.finishTime);
        } else if (info.raceTimeMs > 0 && info.trackLength > 0) {
          tdTime.textContent = '≈' + fmtTime(estimateFinishMs(k, info.raceTimeMs, info.trackLength));
          tdTime.className = 'res-est';
        } else {
          tdTime.textContent = '—';
        }
        // 差: 1 位からの時間差 (I11 深化)。1 位と未ゴールは —
        const tdGap = document.createElement('td');
        if (k.finished && rank > 1 && leaderMs > 0) {
          tdGap.textContent = '+' + (gapMs(k, leaderMs) / 1000).toFixed(2);
          tdGap.className = 'res-gap';
        } else {
          tdGap.textContent = '—';
        }
        tr.appendChild(tdRank);
        tr.appendChild(tdName);
        tr.appendChild(tdTime);
        tr.appendChild(tdGap);
        resultTable.appendChild(tr);
      });
      // 見出し: 順位に合わせた知らせ (喜ぶ・がっかりの言葉)。
      // 自分のタイムも添える (I11 深化)
      const titleEl = $('result-title');
      if (titleEl) {
        const base = myRank === 1 ? '優勝！'
          : myRank <= 3 ? 'いい走り！' : '次はうまくやろう！';
        titleEl.textContent = (myTime > 0 && myRank > 0) ? `${base} ${fmtTime(myTime)}` : base;
      }
      const courseEl = $('result-course');
      if (courseEl) courseEl.textContent = info.courseName ? `コース: ${info.courseName}` : '';
    },
  };
}