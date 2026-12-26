// 041 → 041b: 出来事の名前の帯 (js/banner.js)。DOM の物だけ。遊びの計算 (js/sim/) は変えない。
// createBanner(root) → { update(S, screen, dt), reset() }
//   main.js が 1 つ作り、frame ループで毎コマ update を呼ぶ (開始時は reset)。
// phase 'warn' の間 (2 秒): 画面上部 (041a: 上から 12.8vh。時計と工具と直した数の下) に、
//   左からすべりこむ橙の帯。
//   帯の大きさ (はば 532px まで・高さ 80px) は css/banner.css が持つ (JS は高さをセットしない)。
//   051j: 帯と旗の全体を x 330〜950 (まん中 640) に収めた。左上の札と
//   画面の外の印と重ならない。帯の場所とはば (x 330〜950) はそのままで良い。
//   051m: 長い名前の字が左右で切れる誤りを直した (fitText の所)。
//   上下に濃いふち 6px・両はしは切りこみのリボンの形。
//   中に名前 (44px・白・濃いふち) と、EVENT_LINES 表の一言 (20px)。
//   S.event.n が 200 より多い時: 名前は「大行進 264 体!!」・帯は赤橙 #ff5a3c。
//   予告の最後の 0.3 秒で右へすべり出る。帯の左右に小さな三角の旗を 3 つずつ。
//   041b: 三角は帯のはしから 14px 外に置く (画面のはしではない)。左上の工具の名前と
//   右上の「海で」の字と重ならない。置き場所は css/banner.css の .eb-flag が持つ
//   (はしからの隔たり 14px + 旗のはば 30px = 帯のはしから 44px)。JS は位置をセットしない。
// 全部倒した時 (S.event.perfect): 金色の帯「みごと! N 体 ぜんぶ直した」+ 紙ふぶき。
// 出来事ごとの一言は EVENT_LINES 表に置く (無い出来事は一言なし)。
// DOM の無い環境 (node の test) では element を作らない (状態だけ持つ)。
import { bigOutline } from './bigtext.js';

export const EVENT_LINES = {
  march: '列がまっすぐ通る。まとめて直そう',
  tanks: 'さわるとはじける。まわりのロボを まきこもう',   // 061: 空気ボンベ
  rain: '影が濃くなったら、そこは 危ない',        // 084: 部品の雨
  kin: '逃げている。工具を向けよう',              // 084a: 金のゴツ
  roller: '機械が まっすぐ渡る。よこに どけよう',  // 086: 地ならし機
  fence: '中にいれば 安全。外は さわらない',      // 086a: 電気の柵
  maigo: 'そばへ いこう。おうちの印 まで',        // 088: 迷子のロボ
  torokko: 'ぐるぐる 回る。輪の中は 安全',          // 088b: 暴走トロッコ
};

const WARN_DUR = 2;        // 予告の秒数 (EVENTS.march.warn と同じ)
const IN_T = 0.25;         // 左からすべりこむ秒数
const OUT_T = 0.3;         // 最後のすべり出る秒数
const PERFECT_DUR = 2.8;   // 金色の帯が出ている秒数
const BIG_N = 200;         // この数より多い時は赤橙の大きい帯

// 紙ふぶきの色 (昼の明るい絵本の色)。
const CONF_COLORS = ['#ff8a1f', '#ffc21f', '#7ec8ff', '#9be56e', '#ff9db4', '#fff3d0'];

// 051m: 帯の内側に字を収める決まり。帯が出る時の 1 回だけ字のはばを測り、
//   帯の内側 (帯のはば − 左右 38px ずつ。切りこみの所に字を置かない) に入らない時だけ
//   字を小さくする: 新しい大きさ = 今の大きさ × 内側のはば ÷ 字のはば (小数は切り捨て)。
//   短い名前は変えない。窓のはばが変わっても、次に出る帯で合う (hide で measuring をやり直す)。
const NAME_FS = 44, NAME_MIN = 26;   // 名前の字 (css の .eb-name から。大きい字)
const SUB_FS = 20, SUB_MIN = 14;     // 一言の字 (css の .eb-sub から。小さい字)
const EDGE_IN = 38;                  // 帯の左右それぞれの切りこみ (字を置かない所)

export function createBanner(root) {
  let el = null, band = null, nameEl = null, subEl = null;
  let tried = false;
  let fitKey = null;     // 051m: いま収めた時の文の目印 (同じ帯では毎コマ測らない)
  let cur = null;          // { mode: 'warn' | 'perfect', t, id, n }
  let perfectFor = null;   // perfect を見た出来事の物 (同じ物を 2 回出さない)
  const conf = [];         // 紙ふぶきのかけら { el, t }

  function ensure() {
    if (el != null || tried) return;
    tried = true;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    const host = (root && root.appendChild) ? root : document.body;
    el = document.createElement('div');
    el.id = 'event-banner';
    el.style.display = 'none';
    band = document.createElement('div');
    band.className = 'eb-band';
    nameEl = document.createElement('div');
    nameEl.className = 'eb-name';
    subEl = document.createElement('div');
    subEl.className = 'eb-sub';
    band.appendChild(nameEl);
    band.appendChild(subEl);
    el.appendChild(band);
    // 帯の左右に小さな三角の旗を 3 つずつ (041b: 帯のはしから 14px 外。位置は css)。
    for (let i = 0; i < 3; i++) {
      const fl = document.createElement('div');
      fl.className = 'eb-flag eb-flag-l eb-fl' + i;
      el.appendChild(fl);
      const fr = document.createElement('div');
      fr.className = 'eb-flag eb-flag-r eb-fl' + i;
      el.appendChild(fr);
    }
    host.appendChild(el);
  }

  function hide() {
    cur = null;
    fitKey = null;   // 051m: 次に出る帯で、また 1 回測り直す (窓のはばが変わっても合う)
    if (el) { el.style.display = 'none'; el.style.transform = 'translateX(-120%)'; }
  }

  // 051m: 字のはばが帯の内側 (帯のはば − 左右 38px ずつ) に入らない時だけ
  //   字を小さくする (小数は切り捨て・min より小さくしない)。収まる時は変えない。
  function fitText(el2, base, min) {
    el2.style.fontSize = '';
    const w = el2.offsetWidth;
    if (w <= 0 || band == null) return;
    const inner = band.clientWidth - EDGE_IN * 2;
    if (inner <= 0 || w <= inner) return;
    const px = Math.max(min, Math.floor(base * inner / w));
    el2.style.fontSize = px + 'px';
  }

  // 帯の色・名前・一言をセットする (大きさは css/banner.css の 80px のまま)。
  function dress(color, edge, name, sub) {
    if (band == null) return;
    band.style.background = color;
    band.style.borderTopColor = edge;
    band.style.borderBottomColor = edge;
    nameEl.textContent = name;
    nameEl.style.textShadow = bigOutline(12, 3, edge);
    subEl.textContent = sub || '';
    subEl.style.display = sub ? '' : 'none';
    // 051m: 帯が出る時の 1 回だけ字のはばを測って収める (毎コマではない)。
    const key = color + '|' + edge + '|' + name + '|' + (sub || '');
    if (key !== fitKey) {
      fitKey = key;
      if (el != null && el.style.display === 'none') el.style.display = '';
      fitText(nameEl, NAME_FS, NAME_MIN);
      fitText(subEl, SUB_FS, SUB_MIN);
    }
  }

  // 紙ふぶきを 36 枚ばらす (出来事 1 回だけ。毎コマではない)。
  function burst() {
    if (el == null || conf.length > 0) return;
    for (let i = 0; i < 36; i++) {
      const p = document.createElement('div');
      p.className = 'eb-conf';
      p.style.left = (4 + Math.random() * 92).toFixed(1) + '%';
      p.style.background = CONF_COLORS[i % CONF_COLORS.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.2).toFixed(2) + 's';
      p.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's';
      el.appendChild(p);
      conf.push({ el: p, t: 3.4 });
    }
  }

  function dropConf(dt) {
    for (let i = conf.length - 1; i >= 0; i--) {
      conf[i].t -= dt;
      if (conf[i].t <= 0) {
        if (conf[i].el.parentNode != null) conf[i].el.parentNode.removeChild(conf[i].el);
        conf.splice(i, 1);
      }
    }
  }

  // warn の帯の位置和図の透明さ (t は予告の始めからの秒)。
  function warnShift(t) {
    if (t < IN_T) {
      const p = t / IN_T;
      return -120 * (1 - p * (2 - p));          // 左からすべりこむ ( ease-out )
    }
    const out = WARN_DUR - OUT_T;
    if (t > out) {
      const q = (t - out) / OUT_T;
      return 120 * q * q;                        // 右へすべり出る
    }
    return 0;
  }

  function update(S, screen, dt) {
    ensure();
    dropConf(dt);
    if (screen !== 'play' || S == null) { hide(); return; }

    const ev = S.event;
    // 全部倒した時の金色の帯 (同じ出来事を 2 回出さない)。
    if (ev != null && ev.perfect && perfectFor !== ev) {
      perfectFor = ev;
      cur = { mode: 'perfect', t: 0, id: ev.id, n: ev.n };
      dress('#ffc21f', '#8a6200',
        'みごと! ' + (ev.n || 0) + ' 体 ぜんぶ直した', '');
      burst();
    }

    if (cur != null && cur.mode === 'perfect') {
      cur.t += dt;
      if (cur.t >= PERFECT_DUR) { hide(); return; }
      if (el != null) {
        const fade = cur.t > PERFECT_DUR - 0.4 ? 1 - (cur.t - (PERFECT_DUR - 0.4)) / 0.4 : 1;
        el.style.display = '';
        el.style.opacity = fade.toFixed(2);
        el.style.transform = 'translateX(0)';
      }
      return;
    }

    // 予告の帯。
    if (ev != null && ev.phase === 'warn') {
      const big = (ev.n || 0) > BIG_N;
      const name = big ? ev.name + ' ' + ev.n + ' 体!!' : ev.name + '!';
      dress(big ? '#ff5a3c' : '#ff8a1f', big ? '#7a1f10' : '#7c3a00',
        name, EVENT_LINES[ev.id] || '');
      if (cur == null || cur.mode !== 'warn' || cur.id !== ev.id) {
        cur = { mode: 'warn', t: 0, id: ev.id, n: ev.n };
      }
      if (el != null) {
        el.style.display = '';
        el.style.opacity = '1';
        el.style.transform = 'translateX(' + warnShift(ev.t || 0).toFixed(1) + '%)';
      }
      return;
    }

    // 出来事が無い (または 'on'): 帯は隠す (金色の帯は上で消している)。
    hide();
  }

  function reset() {
    perfectFor = null;
    for (let i = 0; i < conf.length; i++) {
      if (conf[i].el.parentNode != null) conf[i].el.parentNode.removeChild(conf[i].el);
    }
    conf.length = 0;
    hide();
  }

  // 点検用: いま出ている帯 { mode, id, n } か null。
  function current() { return cur == null ? null : { mode: cur.mode, id: cur.id, n: cur.n }; }

  return { update, reset, current };
}