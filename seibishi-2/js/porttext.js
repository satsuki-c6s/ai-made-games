// 港の大波の字 (034): DOM の字だけ。遊びの計算 (js/sim/) は変えない。
// createPortText(opts) → { update(S, dt, screen) }。main.js が毎コマ呼ぶ (hud.js は 400 線を
// 超えているので、ここに分けた)。opts.big は まん中の大きな字の取りまとめ
// (js/bigtext.js の 1 つ。039b)。
//   ・S.time 33〜35 (最初の大波の 7〜5 秒前): 「海のそばへ さそいこもう」を js/guide.js の
//     showGuide に頼む (097。1 周に 1 回だけ。出すきっかけの決まりはそのまま)
//   ・警告 2 秒の間: 「大波!」52px と 3 本の右向き矢印 (毎回)
//   ・大波が終わって、その波で 5 体より多く落ちた時: 「海で N 体 直った!」金色 1.2 秒
//     (039b: bigtext の showBig('sea', …) を 1 回だけ。強さ 3 でもっとも強い)
//   ・港の間だけ: 右上の「直した」の下に「海で N」
// 字は 18px より大きく、ふちを付ける (index.html の ART)。毎コマ DOM を触るのは、
// 表示が変わった時だけ。
export function createPortText(opts) {
  const big = (opts && opts.big) || null;       // 039b: まん中の大きな字の取りまとめ
  const guide = (opts && opts.guide) || null;   // 097: 案内の字の取りまとめ
  let els = null;
  let lastTime = -1;
  let lastPhase = 'calm';
  let runKills = 0;
  let seaN = -1;
  let invited = false;   // 097: この周で誘いの字を頼んだか
  const vis = { warn: null, seaLine: null };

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
    const hud = document.getElementById('hud') || document.body;
    const mk = (id, css) => {
      const d = document.createElement('div');
      d.id = id;
      d.style.cssText =
        'position:absolute; margin:0; pointer-events:none; white-space:nowrap;' +
        'line-height:1; display:none;' + css;
      hud.appendChild(d);
      return d;
    };
    // 097: 青帯の誘い («海のそばへ さそいこもう») は js/guide.js の showGuide に出す。
    // 警告の字 (大波!) と 3 本の矢印。
    const warn = mk('pt-warn',
      'top:16%; left:50%; transform:translateX(-50%);' +
      'font-size:52px; font-weight:900; color:#ffffff;' +
      'text-shadow:' + outline(10, 4, '#26221c') + ';');
    warn.textContent = '大波!  ▶ ▶ ▶';
    // 039b: 「海で N 体 直った!」の大きな字は js/bigtext.js が出す (強さ 3)。
    // 右上の「直した」の下に常時 (港の間だけ)。
    const seaLine = mk('pt-sea-line',
      'right:1.08rem; font-size:20px; font-weight:800; color:#ffffff;' +
      'text-align:right; text-shadow:' + outline(8, 3, '#26221c') + ';');
    const hr = document.getElementById('hud-right');
    if (hr && hr.offsetHeight) seaLine.style.top = (hr.offsetTop + hr.offsetHeight + 6) + 'px';
    else seaLine.style.top = '96px';
    const num = document.createElement('span');
    seaLine.appendChild(document.createTextNode('海で '));
    seaLine.appendChild(num);
    els = { warn, seaLine, num };
  }

  function setVis(key, el, on) {
    if (vis[key] === on) return;
    vis[key] = on;
    el.style.display = on ? 'block' : 'none';
  }

  function update(S, dt, screen) {
    ensure();
    if (els == null) return;
    const port = S != null && S.stage === 'port' && S.wave != null;
    // 新しい周 (時間が戻った) … 「1 回だけ」の印をリセット。
    if (S != null && typeof S.time === 'number') {
      if (lastTime >= 0 && S.time < lastTime - 1) {
        lastPhase = 'calm';
        invited = false;   // 097: 新しい周ではまた誘う
        if (big) big.cancel('sea');
      }
      lastTime = S.time;
    }
    const playing = screen === 'play';
    // 1) 誘い (33〜35 秒の間に 1 回だけ頼む。097: 字は js/guide.js が出す)。
    const inv = port && playing && S.time >= 33 && S.time < 35;
    if (inv && !invited && guide != null) {
      invited = true;
      guide.showGuide('海のそばへ さそいこもう', 2);
    }
    // 2) 警告の字 (警告 2 秒の間、毎回)。
    const warnOn = port && playing && S.wave.phase === 'warn';
    // 3) 波の終わり: その波で 5 体より多く落ちたら 金色の字 1.2 秒 (039b: bigtext に 1 回だけ頼む)。
    if (port) {
      const ph = S.wave.phase;
      if (ph === 'run' && lastPhase !== 'run') runKills = S.seaKills;
      if (ph === 'calm' && lastPhase === 'run') {
        const n = S.seaKills - runKills;
        if (n > 5 && big) {
          big.showBig('sea', '海で ' + n + ' 体 直った!', 1.2, {
            top: '33%',
            fontSize: '58px',
            color: '#ffc21f',
            textShadow: outline(12, 5, '#26221c') + ',' + outline(12, 8, '#ffffff'),
          });
        }
      }
      lastPhase = ph;
    } else {
      lastPhase = 'calm';
    }
    // 4) 「海で N」(港の間だけ。遊ぶ所と 選択・ポーズ の間)。
    const seaOn = port && (playing || screen === 'choice' || screen === 'paused');
    // 遊ぶ所で無い間 (選択・ポーズ・終わり) は、大きな «海で» の字も消す (今のまま)。
    if (!playing && big) big.cancel('sea');
    setVis('warn', els.warn, warnOn);
    setVis('seaLine', els.seaLine, seaOn);
    if (seaOn && seaN !== S.seaKills) {
      seaN = S.seaKills;
      els.num.textContent = String(seaN);
    }
  }

  return { update };
}