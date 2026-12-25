// 端の矢印・隠れた tire の目印・自分の目印の DOM 更新 (A04 十周目)。
// game.js は 400 目の上限のすぐ下なので、目印 3 つの置き場を 1 つの file に
// 分けた (RULES 11)。毎コマ新しい物を作らない (style の書き込みだけ)。
// els = { arrow, edge, peek, me } (index.html の div)。vis は tireVisibility の
// 戻り値。self = { show, x, y } (頭の projection。arrow.js の tireScreenPos)。
// canvasOff は canvas の画面の中での左上 (letterbox のぶん)。playing は
// screen === 'play' の時だけ true (止めると終わりでは目印を出さない)。
export function updateMarkers(els, vis, self, canvasOff, playing) {
  const ar = vis.arrow;
  const showArrow = ar.show && playing;
  for (const el of [els.arrow, els.edge]) { // 黒ふち付きの矢印 (ART)
    el.style.display = showArrow ? 'block' : 'none';
    if (showArrow) {
      el.style.left = (canvasOff.x + ar.x) + 'px';
      el.style.top = (canvasOff.y + ar.y) + 'px';
      el.style.transform = `translate(-50%,-50%) rotate(${ar.rot.toFixed(1)}deg)`;
    }
  }
  const pk = els.peek; // 隠れた tire の目印 (tire の絵形)
  const showPeek = vis.peek.show && playing;
  pk.style.display = showPeek ? 'block' : 'none';
  if (showPeek) {
    pk.style.left = (canvasOff.x + vis.peek.x) + 'px';
    pk.style.top = (canvasOff.y + vis.peek.y) + 'px';
  }
  const ms = els.me; // 隠れた自分の目印 (赤いスカーフ色の三角。頭の上)
  const showMe = self.show && playing;
  ms.style.display = showMe ? 'block' : 'none';
  if (showMe) {
    ms.style.left = (canvasOff.x + self.x) + 'px';
    ms.style.top = (canvasOff.y + self.y) + 'px';
  }
}