// 093h: 画面のゆれの切り替え (1 か所だけの小さな state)。
//   設定の板 (js/settingsui.js) が setShake で入れ、カメラ (js/view/camera.js) が
//   shakeOn で読む。「切」の時はゆれの大きさが 0 になる。遊びの計算 (js/sim/) は触れない。
let on = true;
export function setShake(v) { on = !!v; }
export function shakeOn() { return on; }
