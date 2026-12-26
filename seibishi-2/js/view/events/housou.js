// 場内放送の絵 (088a): 屋上 (okujo) の出来事 (js/sim/events/housou.js) の絵だけ。
//   右上からスピーカーの絵 (黄 #ffd02e と #4a4458) が出て、音の輪を出す (DOM)。
//   帯に S.event.text を出し続ける (高さ 50px・橙 #ff8a1f・上から 96px・残時間の細い棒)。
//   kindごとの絵 (three.js) は housoufx.js: screw = 床のねじ (js/view/screws.js が onAir を見る)・
//     tool = 主人公のまわりに黄色の速い線・rest = 普通の敵の目が ⌒・♪ がゆれる。
// DOM が無い環境 (node の test) では element を作らない (bigtext.js と同じ決まり)。
// 帯は phase 'on' の間だけ出す (warn の 2 秒は名前の帯 «場内放送» が出るので重なる)。
// スピーカーは warn と on の両方で出す。残時間の棒は on の間、残り ÷ ev.dur。
// 遊びの計算 (js/sim/) は変えない。絵だけ。
import { buildHousouFx, syncHousouFx } from './housouflx.js';

const C_YELLOW = '#ffd02e';   // スピーカーの黄
const C_DARK = '#4a4458';     // スピーカーの濃い部分
const C_BAND = '#ff8a1f';     // 帯の橙
const BAND_TOP = 96;          // 帯の上からの px
const BAND_H = 50;            // 帯の高さ px (097b: 40 → 50。字と棒の重なりを直す)
const SLIDE_T = 0.3;          // スピーカーがすべりこむ秒
const WARN = 2;               // 予告の秒 (js/sim/events/housou.js の warn と同じ)

function makeEl(tag, css, parent) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const el = document.createElement(tag);
  if (css != null) el.style.cssText = css;
  if (parent != null && typeof parent.appendChild === 'function') parent.appendChild(el);
  return el;
}

// 一番外の要素を #hud (無ければ body) に付ける (bigtext.js の 57〜66 行と同じ決まり)。
// 同じ id の古い要素があれば取りのぞく (場所の選び直しや再遊戯で 2 つに増やさない)。
function attachToHud(el, id) {
  if (el == null) return;
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  el.id = id;
  const old = document.getElementById(id);
  if (old != null && old !== el && old.parentNode != null) old.parentNode.removeChild(old);
  const hud = document.getElementById('hud') || document.body;
  if (hud != null && typeof hud.appendChild === 'function') hud.appendChild(el);
}

// 右上のスピーカー (DOM): 濃い箱 + 黄のラッパ (左に開く) + 丸い.driver。
function buildSpeaker() {
  const root = makeEl('div',
    'position:absolute; top:150px; right:26px; width:120px; height:96px;' +
    'pointer-events:none; display:none;');
  if (root == null) return null;
  // 音の輪 3 つ (ラッパの口から広がる。sync で now から決める)。
  const rings = [];
  for (let i = 0; i < 3; i++) {
    rings.push(makeEl('div',
      'position:absolute; left:2px; top:28px; width:40px; height:40px; margin:-20px 0 0 -20px;' +
      'border:3px solid ' + C_YELLOW + '; border-radius:50%; opacity:0;', root));
  }
  // ラッパ (黄。左が口・右が細い)。
  makeEl('div',
    'position:absolute; left:14px; top:13px; width:56px; height:70px;' +
    'background:' + C_YELLOW + ';' +
    'clip-path:polygon(100% 30%, 100% 70%, 0 100%, 0 0);', root);
  // 箱 (濃い。ラッパの右についている)。
  makeEl('div',
    'position:absolute; left:66px; top:24px; width:30px; height:48px;' +
    'background:' + C_DARK + '; border-radius:5px;', root);
  // driver (箱の上の黄い丸と濃い丸)。
  makeEl('div',
    'position:absolute; left:72px; top:34px; width:18px; height:18px; border-radius:50%;' +
    'background:' + C_YELLOW + ';', root);
  makeEl('div',
    'position:absolute; left:77px; top:39px; width:8px; height:8px; border-radius:50%;' +
    'background:' + C_DARK + ';', root);
  // ねじ 2 つ (箱の黄い小さな点)。
  makeEl('div',
    'position:absolute; left:78px; top:58px; width:5px; height:5px; border-radius:50%;' +
    'background:' + C_YELLOW + ';', root);
  makeEl('div',
    'position:absolute; left:78px; top:27px; width:5px; height:5px; border-radius:50%;' +
    'background:' + C_YELLOW + ';', root);
  attachToHud(root, 'housou-speaker');
  return { root, rings };
}

// 帯 (DOM): 橙の帯 + 白い字 (S.event.text) + 残時間の細い棒。
//   097j: 帯のはばを字の長さに合わせる (width:max-content・nowrap・左右のあき 28px・
//     一番せまい時 260px)。長い字 ( «ただいま、工具が 大いそがし!» など) のはみ出しを直す。
//     字は流れの中 (flex の子) に置いて、max-content の幅に字の長さが効るようにする。
//     残時間の棒も帯のはばに合わせてのびる (左右 14px のあき)。スピーカーはそのまま。
function buildBand() {
  const root = makeEl('div',
    'position:absolute; top:' + BAND_TOP + 'px; left:50%; transform:translateX(-50%);' +
    'height:' + BAND_H + 'px; width:max-content; min-width:260px; padding:0 28px;' +
    'box-sizing:border-box; background:' + C_BAND + ';' +
    'border:3px solid ' + C_DARK + '; border-radius:8px;' +
    'display:none; align-items:center; justify-content:center; pointer-events:none;');
  if (root == null) return null;
  // 字は帯の真ん中に (24px のまま・折り返さない)。帯の幅はここの長さで決まる。
  const text = makeEl('div',
    'font-size:24px; font-weight:900; color:#fff8e8; white-space:nowrap; line-height:1;' +
    'text-shadow:-2px -2px 0 ' + C_DARK + ',2px -2px 0 ' + C_DARK +
    ',-2px 2px 0 ' + C_DARK + ',2px 2px 0 ' + C_DARK + ';', root);
  // 棒は帯の下のふちの内がわ (bottom:5px・高さ 5px)。左右 14px のあき。
  const bar = makeEl('div',
    'position:absolute; left:14px; bottom:5px; height:5px; width:100%;' +
    'background:#fff3d0; border-radius:3px; opacity:0.9;', root);
  attachToHud(root, 'housou-band');
  return { root, text, bar };
}

export function buildHousou(scene) {
  const V = { fx: buildHousouFx(scene), speaker: buildSpeaker(), band: buildBand(), shownAt: -1 };
  return V;
}

export function syncHousou(V, sim, now, kick) {
  const ev = sim.event;
  const on = ev != null && ev.id === 'housou' && (ev.phase === 'warn' || ev.phase === 'on');
  if (!on) {
    if (V.band != null) V.band.root.style.display = 'none';
    if (V.speaker != null) V.speaker.root.style.display = 'none';
    V.shownAt = -1;
    syncHousouFx(V.fx, null, sim, now);
    return;
  }
  // 帯の字と残時間の棒: phase 'on' の間だけ出す (warn は名前の帯と重なる)。
  //   棒は on の間の残り (WARN + ev.dur - ev.t) ÷ ev.dur。
  if (V.band != null) {
    const b = V.band;
    if (ev.phase === 'on') {
      if (b.root.style.display === 'none') { b.root.style.display = 'flex'; if (V.shownAt < 0) V.shownAt = now; }
      if (b.text.textContent !== ev.text) b.text.textContent = ev.text;
      const left = Math.max(0, WARN + ev.dur - ev.t);
      b.bar.style.width = 'calc((100% - 28px) * ' + (left / ev.dur).toFixed(3) + ')';
    } else {
      b.root.style.display = 'none';
    }
  }
  // スピーカー: 右からすべりこむ + 音の輪 3 つ (1 秒に 1 巡 ring)。
  if (V.speaker != null) {
    const sp = V.speaker;
    if (sp.root.style.display === 'none') { sp.root.style.display = 'block'; if (V.shownAt < 0) V.shownAt = now; }
    const u = Math.min(1, (now - V.shownAt) / SLIDE_T);
    sp.root.style.transform = 'translateX(' + ((1 - u) * 140).toFixed(1) + 'px)';
    for (let i = 0; i < sp.rings.length; i++) {
      const p = (now * 1.1 + i / 3) % 1;               // 0 → 1 の巡り
      const r = sp.rings[i];
      r.style.transform = 'scale(' + (0.4 + p * 2.0).toFixed(2) + ')';
      r.style.opacity = (0.85 * (1 - p)).toFixed(2);
    }
  }
  // kindごとの three.js の絵 (tool の線・rest の ♪ と ⌒)。
  syncHousouFx(V.fx, ev, sim, now);
}
