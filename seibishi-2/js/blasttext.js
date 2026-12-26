// 連鎖の字 (039。バク): DOM の字だけ。遊びの計算 (js/sim/) は変えない。
// createBlastText(opts) → { update(S, screen, dt, toScreen) }。main.js が毎コマ呼ぶ。
//   opts.big … まん中の大きな字の取りまとめ (js/bigtext.js の 1 つ。039b)。
//   ・続けてはじけている間 (S.chain.n >= 3): 最後にはじけた所の少し上に数をだす
//     («3» «4» «5» … だんだん大きく)。
//   ・終わりに S.chainEnd があれば、大きな «連鎖 8!» を bigtext の showBig('chain', …)
//     で 1.4 秒だけ出す (強さ 2。字のまん中を上から 200px (1280×720)・大きさは 56px まで・
//     黄 → だいだい のぬり・濃いふち 10px・少しかたむけて・ぽんと出て、消える 0.25 秒前に
//     うすく)。強い字 (海で…) が出ている間は bigtext が出さない。«まとめて» の大きな字は
//     弱い所以が出ない (右上の小さい数だけ)。// 字は 18px より大きく、ふちを付ける。毎コマ DOM を触るのは、表示が変わった時だけ。
// 051b: 数の場所を決めた後、上の 3 つの板 (まん中の時計・左上の工具の一覧・
// 右上の板) と重なる時はずらす (時計は板の下へ・工具と板は横へ)。計算は変えない。
import { isBoss } from './sim/kinds/roles.js';

const BASE_W = 1280, BASE_H = 720;   // 板の寸法は 1280×720 の時の px (ほかの大きさは同じ割合)。

// 051b: 数の場所 (left, top = まん中下・translate(-50%,-100%)) と、数の幅と高さから、
// 上の 3 つの板と重なる所をずらした [left, top] を返す。
//   時計 (x 380〜900・y 0〜100。大物の体力の棒が出ている間は y 150 まで) → 板の下へ。
//   左上の工具 (x 0〜180・y 0〜440) と 右上の板 (x 1080〜1280・y 0〜190) → 横へ。
// 051j: 数のまん中の y を 90 より小さくしない・x は 60〜1220 に収める。
function avoidPanels(left, top, w, h, bossOn) {
  const W = (typeof window !== 'undefined' && window.innerWidth) || BASE_W;
  const H = (typeof window !== 'undefined' && window.innerHeight) || BASE_H;
  const kx = W / BASE_W, ky = H / BASE_H;
  const l = left - w / 2, r = left + w / 2, t = top - h;
  // 時計の板: 重なる時は板の下へ (top は数のしたの端なので、板の下端 + 高さ)。
  const cy2 = (bossOn ? 150 : 100) * ky;
  if (r > 380 * kx && l < 900 * kx && top > 0 && t < cy2) top = cy2 + h;
  // 左上の工具の一覧: 横へ (板の右のふちの外へ)。
  if (left - w / 2 < 180 * kx && top > 0 && top - h < 440 * ky) left = 180 * kx + w / 2;
  // 右上の板: 横へ (板の左のふちの外へ)。
  if (left + w / 2 > 1080 * kx && top > 0 && top - h < 190 * ky) left = 1080 * kx - w / 2;
  // 051j: 数のまん中 (top - h/2) を上から 90 より下へ出さない。
  const cyMin = 90 * ky;
  if (top - h / 2 < cyMin) top = cyMin + h / 2;
  // 051j: x は 60〜1220 に収める。
  if (left < 60 * kx) left = 60 * kx;
  else if (left > 1220 * kx) left = 1220 * kx;
  return [left, top];
}
export function createBlastText(opts) {
  const big = (opts && opts.big) || null;       // 039b: まん中の大きな字の取りまとめ
  let els = null;
  // DOM の無い環境 (node の test など) では null を返す (壊れない為)。
  const byId = (id) => (typeof document !== 'undefined' &&
    typeof document.getElementById === 'function' ? document.getElementById(id) : null);
  let lastN = -1;          // 数をだしている時の S.chain.n (変わったら ぽんとはねる)
  let popT = 0;            // はねの残り秒
  let lastEnd = null;      // 見た事のない S.chainEnd の物
  const vis = { num: false };

  // 丸い影を n 本重ねて、太いふちにする (js/combo.js と同じ作り方)。
  function outline(n, r, color) {
    const sh = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const dx = (Math.round(Math.cos(a) * r * 100) / 100).toFixed(1);
      const dy = (Math.round(Math.sin(a) * r * 100) / 100).toFixed(1);
      sh.push(dx + 'px ' + dy + 'px 0 ' + color);
    }
    return sh.join(',');
  }

  function ensure() {
    if (els != null || typeof document === 'undefined') return;
    const hud = byId('hud') || document.body;
    if (hud == null || typeof hud.appendChild !== 'function') return;   // DOM の無い環境では作らない
    const mk = (id, css) => {
      const d = document.createElement('div');
      d.id = id;
      d.style.cssText =
        'position:absolute; margin:0; pointer-events:none; white-space:nowrap;' +
        'line-height:1; display:none;' + css;
      hud.appendChild(d);
      return d;
    };
    // 最後にはじけた所の上の数 (だんだん大きく)。
    const num = mk('chain-num',
      'left:0; top:0; font-size:34px; font-weight:900; color:#ffd02e;' +
      'text-shadow:' + outline(10, 4, '#2a2230') + ',' + outline(10, 7, '#ffffff') + ';');
    els = { num };
  }

  function setVis(key, el, on) {
    if (vis[key] === on) return;
    vis[key] = on;
    el.style.display = on ? 'block' : 'none';
  }

  function update(S, screen, dt, toScreen) {
    ensure();
    if (els == null) return;
    const playing = screen === 'play' && S != null;
    if (popT > 0) popT = Math.max(0, popT - dt);

    // --- 1) 続けてはじけている間: 最後にはじけた所の少し上の数 ---
    let n = 0;
    let bx = 0, bz = 0;
    if (playing && S.chain != null && S.chain.n >= 3 && S.blasts != null) {
      n = S.chain.n;
      // 最後にはじけた所 (done の中で t が一番小さい物) を探す。
      let best = null;
      const bs = S.blasts;
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        if (b.done && (best == null || b.t < best.t)) best = b;
      }
      if (best != null) { bx = best.x; bz = best.z; }
    }
    const numOn = playing && n >= 3;
    // 051b: 大物の体力の棒が出ているか (時計の板が y 150 までになる為)。
    let bossOn = false;
    if (playing && S.enemies != null) {
      for (let i = 0; i < S.enemies.length; i++) {
        if (isBoss(S.enemies[i].kind)) { bossOn = true; break; }
      }
    }
    setVis('num', els.num, numOn);
    if (numOn) {
      if (n !== lastN) { lastN = n; popT = 0.12; }
      const size = Math.min(72, 30 + (n - 3) * 6);
      const s = popT > 0 ? 1 + 0.3 * (popT / 0.12) : 1;
      els.num.textContent = String(n);
      els.num.style.fontSize = size + 'px';
      els.num.style.transform = 'translate(-50%, -100%) scale(' + s.toFixed(3) + ')';
      if (toScreen != null) {
        const p = toScreen(bx, 1.6, bz);
        if (p.ok) {
          // 051b: 数の場所を決めた後、上の 3 つの板と重なる所をずらす。
          const w = els.num.offsetWidth || 0, h = els.num.offsetHeight || 0;
          const pos = avoidPanels(Math.round(p.x), Math.round(p.y), w, h, bossOn);
          els.num.style.left = pos[0] + 'px';
          els.num.style.top = pos[1] + 'px';
        }
      }
    } else if (lastN !== -1) {
      lastN = -1;
    }

    // --- 2) 終わりの «連鎖 N!» (039b: js/bigtext.js の showBig('chain', …) を 1 回だけ) ---
    const ce = playing ? S.chainEnd : null;
    if (ce != null) {
      if (ce !== lastEnd) {
        lastEnd = ce;
        if (big) {
          const size = ce.n >= 15 ? 56 : 48;   // 039a: 大きさは 56px まで。
          big.showBig('chain', '連鎖 ' + ce.n + '!', 1.4, {
            // 039a: 字のまん中を上から 200px (1280×720) に (line-height は 1)。
            top: (200 - size / 2) + 'px',
            fontSize: size + 'px',
            color: '#ffd02e',
            background: 'linear-gradient(#ffe27a 20%, #ff8a1f 90%)',
            textShadow: outline(16, 10, '#2a2230'),
            rotate: -5,
            pop: { dur: 0.15, scale: 0.5 },   // ぽんと出て (0.15 秒)
            fade: 0.25,                        // 消える 0.25 秒前にうすく
          });
        }
      }
    } else if (lastEnd != null) {
      lastEnd = null;
      // 039b: 字が消えた (画面が変わった・終わりの無い) 時、bigtext の «連鎖» も消す。
      if (big) big.cancel('chain');
    }
  }

  return { update };
}