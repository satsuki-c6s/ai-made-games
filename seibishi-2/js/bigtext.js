// まん中の大きな字 (039b): いつも 1 つだけ、強さの順に出す取りまとめ。
// createBigText() → { showBig(kind, text, seconds, style), cancel(kind), update(dt), reset(), current() }
//   main.js が 1 つ作り、js/combo.js・js/blasttext.js・js/porttext.js に big として渡す。
//   frame ループで毎コマ update(dt) を呼ぶ (はね・うすく・消えの時間刻み)。
// 強さの表 (BIG_KINDS):
//   大物の名前 (043a) (4) > 海で / 風で / 床が / フォークで (3) > 連鎖 (2) > まとめて (1)
//   ・強い字が来たら、出ている弱い字はその場で消して新しい方を出す。
//   ・強い字が出ている間に来た弱い字は出さない (showBig は false。呼んだ側は右上の
//     小さい数だけを出す)。
//   ・同じ強さなら新しい方に変える。
// 色・ふち・大きさ・はね方は呼び側が style で渡す (今の見た目のまま):
//   style.top        … '24%' や px (関数でも可: 毎コマ評価される。大物の棒でずらす用)
//   style.fontSize   … '58px'
//   style.color      … '#ffc21f'
//   style.textShadow … 影 (bigOutline で作る)
//   style.background … ぬり (background-clip:text になる。連鎖の黄 → だいだい)
//   style.rotate     … 度 (連鎖は -5)
//   style.pop        … { dur, scale }: 出た時 0.15 秒 1 + scale 倍ではねる
//   style.fade       … 消える何秒前からうすくするか (まとめて・連鎖は 0.25)
//   style.dy         … うすくしながら上がる px (まとめては -20)
//   style.onSteal    … 強い字に取られた時に呼ぶ (まとめては小さい数を戻す為)
// DOM の無い環境 (node の test) では element を作らない (current() で状態を見る)。
export const BIG_KINDS = {
  boss: 4,                              // 大物の名前 «大いかり が現れた!» (043a: 一番強い)
  sea: 3, wind: 3, floor: 3, fork: 3,   // 海で (034)。風で・床が・フォークで (これから。3 の先放入)
  rain: 3,                              // 部品の雨 (084: «部品の雨»)
  kin: 3,                               // 金のゴツ 直った! (084a)
  maigo: 3,                             // 迷子のロボ ただいま! (088)
  torokko: 3,                           // 暴走トロッコ! (088b)
  chain: 2,                              // 連鎖 (039)
  combo: 1,                              // まとめて (017)
  liftfly: 1,                            // はね飛ばし (053b: «はね飛ばし N!»)
};

// 丸い影を n 本重ねて、太いふちにする (js/combo.js の作法)。
export function bigOutline(n, r, color) {
  const sh = [];
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const dx = (Math.round(Math.cos(a) * r * 100) / 100).toFixed(1);
    const dy = (Math.round(Math.sin(a) * r * 100) / 100).toFixed(1);
    sh.push(dx + 'px ' + dy + 'px 0 ' + color);
  }
  return sh.join(',');
}

const BASE_W = 1280;   // 051b: 860px の限りは 1280×720 の時の px (ほかの大きさは同じ割合)。

export function createBigText() {
  let el = null;
  let tried = false;                   // element を作りに行ったか (無環境では再試行しない)
  let cur = null;                      // { kind, strength, text, left, style, popT, lastTop }

  function ensure() {
    if (el != null || tried) return;
    tried = true;
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const hud = document.getElementById('hud') || document.body;
    if (hud == null || typeof hud.appendChild !== 'function') return;
    el = document.createElement('div');
    el.id = 'big-text';
    el.style.cssText =
      'position:absolute; left:50%; margin:0; pointer-events:none;' +
      'font-weight:900; white-space:nowrap; line-height:1; display:none;' +
      'transform:translateX(-50%);';
    hud.appendChild(el);
  }

  function hideEl() {
    if (el) { el.style.display = 'none'; el.style.opacity = '0'; }
  }

  function topOf(s) {
    return typeof s.top === 'function' ? s.top() : s.top;
  }

  // 強い順に 1 つだけ出す。取った時 true、弱い字で断った時 false を返す。
  function showBig(kind, text, seconds, style) {
    const st = BIG_KINDS[kind];
    if (st == null) return false;               // 知らない種は出さない
    ensure();
    const s = style || {};
    if (cur != null) {
      if (st < cur.strength) return false;      // 弱い字: 出さない (小さい数だけ)
      if (st > cur.strength && typeof cur.style.onSteal === 'function') cur.style.onSteal();
    }
    cur = { kind, strength: st, text, left: seconds, style: s, popT: s.pop ? s.pop.dur : 0, lastTop: null };
    if (el) {
      el.textContent = text;
      el.style.fontSize = s.fontSize || '48px';
      el.style.color = s.color || '#ffd02e';
      el.style.textShadow = s.textShadow || 'none';
      if (s.background) {
        el.style.background = s.background;
        el.style.webkitBackgroundClip = 'text';
        el.style.backgroundClip = 'text';
      } else {
        el.style.background = 'none';
        el.style.webkitBackgroundClip = 'border-box';
        el.style.backgroundClip = 'border-box';
      }
      const top = topOf(s);
      if (top != null) { el.style.top = top; cur.lastTop = top; }
      el.style.opacity = '1';
      el.style.display = '';
      el.style.transform = 'translateX(-50%)';
      // 051b: 字を入れた後、はねて大きくなった所の幅 (el.offsetWidth × (1 + はねの倍率))
      // が 860px (@1280×720・ほかの大きさは同じ割合) をこえる時は、こえないように
      // 字の大きさを小さくする。全部の種類の字に同じ決まり。計算 (js/sim/) は変えない。
      const vw = (typeof window !== 'undefined' && window.innerWidth) || BASE_W;
      const lim = 860 * vw / BASE_W;
      const grow = 1 + (s.pop ? s.pop.scale : 0);
      let fs = parseFloat(el.style.fontSize) || 48;
      let guard = 0;
      while (el.offsetWidth > 0 && el.offsetWidth * grow > lim && guard++ < 4) {
        fs = Math.max(18, Math.floor(fs * lim / (el.offsetWidth * grow)));
        el.style.fontSize = fs + 'px';
      }
    }
    return true;
  }

  // kind の字を出している時だけ消す (kind なしなら何でも)。
  function cancel(kind) {
    if (cur != null && (kind == null || cur.kind === kind)) { cur = null; hideEl(); }
  }

  function update(dt) {
    if (cur == null) return;
    cur.left -= dt;
    if (cur.left <= 0) { cur = null; hideEl(); return; }
    const s = cur.style;
    if (cur.popT > 0) cur.popT = Math.max(0, cur.popT - dt);
    let sc = 1;
    if (s.pop && cur.popT > 0) sc = 1 + s.pop.scale * (cur.popT / s.pop.dur);
    let op = 1, dy = 0;
    if (s.fade && cur.left < s.fade) {
      const p = 1 - cur.left / s.fade;          // 0 → 1
      op = 1 - p;
      dy = (s.dy || 0) * p;
    }
    if (el) {
      const top = topOf(s);
      if (top != null && top !== cur.lastTop) { el.style.top = top; cur.lastTop = top; }
      el.style.transform = 'translateX(-50%)' +
        (s.rotate ? ' rotate(' + s.rotate + 'deg)' : '') +
        ' translateY(' + dy.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
      el.style.opacity = op.toFixed(2);
    }
  }

  function reset() { cur = null; hideEl(); }

  // 点検用: いま出ている字 { kind, text } か null (いつも 1 つ以下)。
  function current() { return cur == null ? null : { kind: cur.kind, text: cur.text }; }

  return { showBig, cancel, update, reset, current };
}