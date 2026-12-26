// 094c: 軽い表示 (入 / 切)。1 か所だけの小さな state (js/shake.js と同じ流儀)。
//   設定の板 (js/settingsui.js) が setLight で入れ、js/view.js が lightApply で
//   受け取って影を止め setPixelRatio を 1 にする (ロボや床の色は変えない)。
//   土けむり (js/view/horde.js) と紙ふぶき (js/view/blast.js) は dustRate / confN
//   で数が半分になる。遊びの計算 (js/sim/) は触れない。
let on = false;
let applyFn = null;
export function setLight(v) { on = !!v; if (applyFn) applyFn(on); }
export function lightOn() { return on; }
// js/view.js が作られる時に 1 回呼ぶ (覚えた状態をその場で効かせてから返す)。
export function lightApply(fn) { applyFn = fn; if (fn) fn(on); }
// 土けむりの出す確率の掛け数 (軽い表示 «入» の時 半分)。
export function dustRate() { return on ? 0.5 : 1; }
// 紙ふぶきの枚数 (軽い表示 «入» の時 半分)。
export function confN(n) { return on ? Math.ceil(n / 2) : n; }