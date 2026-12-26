// 078: ナオの案内。緑の線 (e.link) が初めて画面の中に出た時、1 回だけ
// 「緑の線の先に ナオがいる」を 2.5 秒出す。
// タテの「盾の後ろへ まわりこもう」と同じ帯 (js/tateguide.js の緑版)。
// 字は 18px より大きく、ふちを付ける。DOM の物だけ。
// 遊びの計算 (js/sim/) は変えない。js/textframe.js から毎コマ呼ぶ。
const TEXT = '緑の線の先に ナオがいる';
const DUR = 2.5;    // 出す秒

// 丸い影を n 本重ねて、太いふちにする (js/porttext.js と同じ作り方)。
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

export function createNaoGuide(root) {
  let el = null, tried = false;
  let shown = false;   // この回ですでに出したか
  let left = 0;        // 残り秒

  function ensure() {
    if (el != null || tried) return;
    tried = true;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    const host = (root && root.appendChild) ? root : document.body;
    if (host == null) return;
    el = document.createElement('div');
    el.id = 'nao-guide';
    el.textContent = TEXT;
    el.style.cssText =
      'position:absolute; display:none; pointer-events:none; white-space:nowrap;' +
      'top:110px; left:50%; transform:translateX(-50%); line-height:1;' +
      'background:#2c9e58; border:0.16rem solid #26221c; border-radius:10px;' +
      'padding:0.25rem 0.9rem; font-size:34px; font-weight:900; color:#ffffff;' +
      'letter-spacing:0.08em; text-shadow:' + outline(8, 3, '#26221c') + ';';
    host.appendChild(el);
  }

  function hide() { if (el != null) el.style.display = 'none'; }

  // 緑の線が画面の中にあるか (中点の screen 座標を見る)。
  function onScreen(S, toScreen) {
    if (typeof toScreen !== 'function') return false;
    if (typeof window === 'undefined') return false;
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.kind !== 'nao' || !e.link) continue;
      let t = null;
      for (let j = 0; j < es.length; j++) if (es[j].id === e.link) { t = es[j]; break; }
      if (t == null || t.hp <= 0) continue;
      const p = toScreen((e.x + t.x) / 2, 0.8, (e.z + t.z) / 2);
      if (p.ok && p.x >= 0 && p.x <= window.innerWidth &&
          p.y >= 0 && p.y <= window.innerHeight) return true;
    }
    return false;
  }

  function update(S, screen, dt, toScreen) {
    ensure();
    if (el == null) return;
    if (screen !== 'play' || S == null) { hide(); return; }
    // 始めて緑の線が画面の中に出た刻み (1 回だけ)。
    if (!shown && onScreen(S, toScreen)) {
      shown = true;
      left = DUR;
    }
    if (left <= 0) { hide(); return; }
    left -= dt;
    if (left <= 0) { hide(); return; }
    el.style.display = '';
  }

  function reset() { shown = false; left = 0; hide(); }

  return { update, reset };
}
