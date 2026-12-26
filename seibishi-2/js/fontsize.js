// 094c: 字の大きさ (ふつう / 大きい)。CSS の変数 1 つ (--txt-scale) だけ。
//   設定の板 (js/settingsui.js) が setBig で入れ、HTML の字 (index.html の HUD の数字と
//   css/guide.css の案内の字) が var(--txt-scale) を読む。大きい = 1.2 倍・ふつう = 1。
//   遊びの計算 (js/sim/) も three.js も触れない。
let big = false;
export function setBig(v) {
  big = !!v;
  if (typeof document !== 'undefined' && document.documentElement && document.documentElement.style) {
    document.documentElement.style.setProperty('--txt-scale', big ? '1.2' : '1');
  }
}
export function bigOn() { return big; }