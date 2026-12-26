// 091b: 10,000 体 たっせい のお祝い (js/goldend.js)。
//   終わり (勝ち・負け) の画面に、金の帯 «ロボ一万 たっせい! 金色の作業服が 使えます»
//   と 紙ふぶき 200 を 1 回だけ出す (5 秒で消える)。DOM の物だけ。
//   js/textframe.js が 1 回だけ呼ぶ。遊びの計算 (js/sim/) は変えない。
const CONF_N = 200;
const CONF_COLORS = ['#ffc21a', '#fff0a8', '#ffd02e', '#ffffff', '#ff8a1f'];

let styleDone = false;
function ensureStyle() {
  if (styleDone || typeof document === 'undefined') return;
  styleDone = true;
  const st = document.createElement('style');
  st.textContent =
    '@keyframes goldfall { from { transform: translateY(-6vh) rotate(0deg); }' +
    ' to { transform: translateY(110vh) rotate(760deg); } }';
  document.head.appendChild(st);
}

// createGoldEnd(body) → { noteEnd(crossed, screen), reset }
export function createGoldEnd(body) {
  let band = null;
  let conf = null;
  let t1 = 0;
  let t2 = 0;

  function hideBand() {
    clearTimeout(t1); clearTimeout(t2);
    if (band) { band.remove(); band = null; }
    if (conf) { conf.remove(); conf = null; }
  }

  // crossed: その回で total が 10,000 に届いた所。勝ち・負けの画面の時だけ出す。
  function noteEnd(crossed, screen) {
    if (!crossed || (screen !== 'win' && screen !== 'lose') || !body) return;
    hideBand();
    ensureStyle();

    // 金の帯 (画面上部。5 秒でうすくなって消える)。
    band = document.createElement('div');
    band.textContent = 'ロボ一万 たっせい! 金色の作業服が 使えます';
    band.style.cssText = 'position:fixed;left:50%;top:7vh;transform:translateX(-50%);' +
      'padding:14px 34px;background:linear-gradient(#ffe27a,#ffc21a);' +
      'border:5px solid #6e4a26;border-radius:14px;font-size:30px;font-weight:900;' +
      'color:#5a3a00;text-shadow:0 2px 0 #fff0a8;z-index:80;pointer-events:none;' +
      'white-space:nowrap;transition:opacity 0.6s;';
    body.appendChild(band);
    t1 = setTimeout(() => { if (band) band.style.opacity = '0'; }, 4600);
    t2 = setTimeout(hideBand, 5400);

    // 紙ふぶき 200 (金と白。5 秒でまとめて消す)。
    conf = document.createElement('div');
    conf.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:79;';
    for (let i = 0; i < CONF_N; i++) {
      const p = document.createElement('div');
      const w = 7 + Math.random() * 7;
      p.style.cssText = 'position:absolute;top:-6vh;left:' + (Math.random() * 100).toFixed(2) + 'vw;' +
        'width:' + w.toFixed(1) + 'px;height:' + (w * 0.6).toFixed(1) + 'px;' +
        'background:' + CONF_COLORS[i % CONF_COLORS.length] + ';border-radius:2px;' +
        'animation:goldfall ' + (2.4 + Math.random() * 1.6).toFixed(2) + 's linear ' +
        (Math.random() * 0.9).toFixed(2) + 's infinite;';
      conf.appendChild(p);
    }
    body.appendChild(conf);
    t2 = setTimeout(hideBand, 5400);
  }

  return { noteEnd, reset: hideBand };
}