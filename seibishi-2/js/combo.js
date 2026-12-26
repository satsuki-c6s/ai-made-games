// まとめて倒した時の手ごたえ (017・029a で字だけ直した)。js/main.js から毎コマ呼ぶ。
// 遊びの計算 (js/sim) は変えない。
// createCombo(opts) → { update(S, dt) → { freeze, shake, count }, reset() }
//   opts.play(k, n)        … 音を鳴らす (main.js が audio.play に繋ぐ)。
//   opts.big               … まん中の大きな字の取りまとめ (js/bigtext.js の 1 つ)。
//                            強さ 1 ( weakest)。強い字 (連鎖・海で…) が出ている間は
//                            大きな字を出さず、右上の小さい数だけ出す (039b)。
//   opts.reducedMotion     … true で止まりとゆれを無しにする (prefers-reduced-motion)。
// 数え方: S.kills が前のコマから増えた数を、長さ 18 の輪の配列 (60 コマで 0.3 秒) に入れる。
// 始まり: 0.3 秒の合計が 10 を超えたコマに 1 回だけ …
//   freeze = 0.05 (main.js がこの間 S.step を進めない。絵は描き続ける)
//   shake = 1 (カメラの kick。振幅 0.28 メートルから 0 へ 0.22 秒)
//   音 play('matomete', 数)
// 次の止まりとゆれは、前の始まりから 1.2 秒たってから (止まりすぎない)。
// 029a: S.time が前のコマから 0.3 秒より多く進んでいた時 (画面がかくれていた時など) は、
//   その間に直した数を数えず、0 から数え直す (字も出さない)。
// 字 (029a → 039b):
//   数えている間 … 右上の「直した」の板のすぐ下に小さく「まとめて 83」だけ
//     (30px・太い字・数の段階で 3 色・濃いふち 4px・右よせ)。増えるたびに 1.15 倍にぽんとはねる。
//     港の時は「海で N」の行の下 (もう 1 行ぶん下) に置く (039b)。
//   数が 0.45 秒とぎれた時 … 大きな字 «まとめて 146! 大そうじ!» を js/bigtext.js の
//     showBig('combo', …) で 1.1 秒だけ出す (強さ 1)。強い字が出ている間は出さない
//     (右上の小さい数だけ)。10 体までの時は出さない。大物の体力の棒が出ている間は、
//     大きな字を上から 30% の所に下げる。
// 音・止まり・ゆれは、今のまま (始まった時に 1 回)。
// 043a: 大きな字が出ている間 (phase 'burst') に直した分は、前の数に足さない。
//   大きな字はそのまま 1.1 秒で消える。次に数え始めるのは今の決まり
//   (0.3 秒の合計が 10 をこえた時) の時だけで、いつも 0 から。
// 098: この遊びで一番多かった «まとめて» の数を覚える所 (整備日報の
// «まとめて直した一番多い数» が comboBest() を読む)。数え終わった時の count の
// 一番大きい物。数えている途中で遊びが終わった時も、その途中の数を比べる。
// 新しい遊びの始まり (js/textframe.js の reset) で resetComboBest() が 0 に戻す。
// play の計算 (js/sim/) は変えない。
let best = 0;
export function comboBest() { return best; }
export function resetComboBest() { best = 0; }

export function createCombo(opts) {
  const play = (opts && opts.play) || null;
  const big = (opts && opts.big) || null;       // 039b: まん中の大きな字の取りまとめ
  const reduced = (opts && opts.reducedMotion != null) ? !!opts.reducedMotion
    : (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const RING = 18;                    // 0.3 秒 (60 コマ)
  const ring = new Array(RING).fill(0);
  let ri = 0, sum = 0;
  let lastKills = -1;
  let t = 0;
  let lastTime = -1;                  // 前のコマの S.time (0.3 秒の飛びチェック用)
  let lastStart = -1e9;               // 前の「始まり」の時刻 (1.2 秒の取り決め)

  // 字の状態。
  let smallEl = null;                 // 小さな字 (数えている間は右上の板の下)
  let tActive = false;
  let killsAtStart = 0;               // 字の数の基準 (S.kills - killsAtStart が今の数)
  let count = 0;
  let lastKillT = 0;
  let popT = 0;
  let phase = 'count';                // 'count' | 'burst'
  let burstT = 0;
  let tier = -1;

  // 太い濃いふち #2a2230 を n 方向の影で重ねる。
  function outline(n, r, color) {
    const sh = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const cx = Math.round(Math.cos(a) * 100) / 100;
      const cy = Math.round(Math.sin(a) * 100) / 100;
      sh.push((cx * r).toFixed(1) + 'px ' + (cy * r).toFixed(1) + 'px 0 ' + color);
    }
    return sh.join(',');
  }

  const byId = (id) => (typeof document !== 'undefined' &&
    typeof document.getElementById === 'function' ? document.getElementById(id) : null);

  function ensureEls() {
    // 098: document が無い所 (node の点検) と、getElementById の無いスタブでも止まらない。
    if (smallEl || typeof document === 'undefined' ||
        typeof document.getElementById !== 'function') return;
    const hud = document.getElementById('hud') || document.body;
    // 029a: 小さな字は右上の「直した」の板のすぐ下 (右よせ・濃いふち 4px)。
    // 039b: 港の時は「海で N」の行の下 (もう 1 行ぶん下)。
    smallEl = document.createElement('div');
    smallEl.id = 'combo-small';
    smallEl.style.cssText =
      'position:absolute; right:1.08rem; margin:0; pointer-events:none;' +
      'font-size:30px; font-weight:800; white-space:nowrap; line-height:1; display:none;' +
      'text-align:right; transform-origin:100% 50%;' +
      'text-shadow:' + outline(8, 4, '#2a2230') + ';';
    hud.appendChild(smallEl);
  }

  // 039b: 小さい数の上端。港の時は「海で N」(js/porttext.js の #pt-sea-line) の下。
  function smallTop(S) {
    const hr = byId('hud-right');
    const base = (hr && hr.offsetHeight) ? hr.offsetTop + hr.offsetHeight + 6 : 96;
    if (S != null && S.stage === 'port') {
      const sl = byId('pt-sea-line');
      if (sl && sl.offsetHeight) return sl.offsetTop + sl.offsetHeight + 6;
      return base + 26;               // 「海で」の行 (20px) がまだ無い時は 1 行ぶん推定
    }
    return base;
  }

  // 数の段階 (3 色): 40 体から熱い赤、20 体から橙。小さな字に掛ける。
  function setTier() {
    const tt = count >= 40 ? 2 : count >= 20 ? 1 : 0;
    if (tt === tier) return;
    tier = tt;
    if (smallEl) smallEl.style.color = ['#ffd02e', '#ff8a1f', '#ff5a3c'][tt];
  }

  function setSmallLabel() {
    if (smallEl) smallEl.textContent = 'まとめて ' + count;
  }

  // 小さい数を出す (港の時は「海で」の行の下に置き直す)。
  function showSmall(S) {
    if (!smallEl) return;
    smallEl.style.top = smallTop(S) + 'px';
    smallEl.style.opacity = '1';
    smallEl.style.display = '';
  }

  function startCount(killsNow, sumNow, S) {
    ensureEls();
    // 043a: 大きな字の間にまた数え直しを始めたら、前の大きな字は消す。
    if (big) big.cancel('combo');
    tActive = true;
    killsAtStart = killsNow - sumNow;   // 始まりの数は 0.3 秒の合計から
    count = sumNow;
    lastKillT = t;
    popT = 0.12;
    phase = 'count';
    tier = -1;
    setTier();
    setSmallLabel();
    showSmall(S);
  }

  // 0.45 秒とぎれた時: 大きな字を js/bigtext.js に 1.1 秒頼む (10 体までの時は出さない)。
  // 039b: 強い字 (連鎖・海で…) が出ている間は bigtext が断る → 右上の小さい数だけ。
  function showBurst(S) {
    phase = 'burst';
    burstT = 1.1;
    if (!big) { showSmall(S); return; }
    const suf = count >= 40 ? ' 大そうじ!' : count >= 20 ? ' すごい!' : '';
    const size = [44, 58, 74][Math.max(0, tier)];
    const color = ['#ffd02e', '#ff8a1f', '#ff5a3c'][Math.max(0, tier)];
    const got = big.showBig('combo', 'まとめて ' + count + '!' + suf, 1.1, {
      // 大物の体力の棒が出ている間は、上から 30% の所に下げる (毎コマ見る)。
      top: () => {
        const bossEl = byId('hud-boss');
        return (bossEl && !bossEl.classList.contains('hidden')) ? '30%' : '24%';
      },
      fontSize: size + 'px',
      color,
      textShadow: outline(16, 6, '#2a2230') + ',' + outline(16, 9, '#ffffff'),
      fade: 0.25,
      dy: -20,
      // 039b: 強い字に取られた時、小さい数を戻す。
      onSteal: () => showSmall(S),
    });
    if (got && smallEl) smallEl.style.display = 'none';
    else showSmall(S);
  }

  function endText() {
    tActive = false;
    if (big) big.cancel('combo');
    if (smallEl) smallEl.style.display = 'none';
  }

  function applyStyle(S) {
    if (!smallEl || !tActive) return;
    if (phase === 'count') {
      // 増えるたびに 1.15 倍に、ぽんとはねる (右よせなので右端を起点に)。
      const s = popT > 0 ? 1 + 0.15 * (popT / 0.12) : 1;
      smallEl.style.transform = 'scale(' + s.toFixed(3) + ')';
    }
  }

  function update(S, dt) {
    t += dt;
    let freeze = 0, shake = 0;
    // 029a: S.time が 0.3 秒より多く進んでいた時 (画面がかくれていた時など) は、
    // その間に直した数を数えず、0 から数え直す。字も出さない。
    if (S && typeof S.time === 'number') {
      if (lastTime >= 0 && S.time - lastTime > 0.3 + 1e-6) {
        for (let i = 0; i < RING; i++) ring[i] = 0;
        ri = 0; sum = 0;
        lastKills = S.kills;           // 間に入った数を含めない
        tActive = false;
        count = 0;
        phase = 'count';
        popT = 0;
        tier = -1;
        if (big) big.cancel('combo');
        if (smallEl) smallEl.style.display = 'none';
      }
      lastTime = S.time;
    }
    if (lastKills < 0) lastKills = S.kills;
    let d = S.kills - lastKills;
    lastKills = S.kills;
    if (d < 0) d = 0;
    const prevSum = sum;
    sum -= ring[ri];
    ring[ri] = d;
    sum += d;
    ri = (ri + 1) % RING;

    // 始まり (0.3 秒の合計が 10 を超えたコマ)。音と止まりとゆれは 1.2 秒ごと、字はいつでも。
    if (prevSum <= 10 && sum > 10) {
      if (play) play('matomete', sum);
      if (!tActive || phase === 'burst') startCount(S.kills, sum, S);
      if (!reduced && t - lastStart >= 1.2) {
        lastStart = t;
        freeze = 0.05;
        shake = 1;
      }
    }

    if (tActive) {
      if (d > 0) {
        // 043a: 大きな字の間に直した分は、前の数に足さない (10 秒前の分まで
        // 足されない)。大きな字はそのまま 1.1 秒で消える。次に数え始めるのは
        // 上の「0.3 秒の合計が 10 をこえた」時のだけで、いつも 0 から。
        if (phase !== 'burst') {
          lastKillT = t;
          const c = S.kills - killsAtStart;
          if (c !== count) {
            count = c;
            popT = 0.12;
            setTier();
            setSmallLabel();
          }
        }
      }
      if (phase === 'count') {
        if (t - lastKillT > 0.45) {
          if (count > 10) showBurst(S);
          else endText();
        }
      } else {
        burstT -= dt;
        if (burstT <= 0) endText();
      }
      // 098: 一番多い数を覚える (数えている途中で終わっても、この数は残る)。
      if (count > best) best = count;
      if (popT > 0) popT = Math.max(0, popT - dt);
      applyStyle(S);
    }
    return { freeze, shake, count };
  }

  function reset() {
    for (let i = 0; i < RING; i++) ring[i] = 0;
    ri = 0; sum = 0;
    lastKills = -1;
    t = 0;
    lastTime = -1;
    lastStart = -1e9;
    tActive = false;
    count = 0;
    phase = 'count';
    popT = 0;
    tier = -1;
    if (smallEl) smallEl.style.display = 'none';
  }

  return { update, reset };
}