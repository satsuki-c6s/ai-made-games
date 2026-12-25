// fx.js — れんさの強さの演出 (RULES 9)。絵だけ。遊びの logic は触らない。
// 音は後の頼み (RULES 9 の音の列) なので、この file に音は無い。
import * as THREE from 'three';

// RULES 9 の表: れんさの強さの設定 (字の大きさ・粉・紙吹雪・ふちの光・ゆれ)。
// 1 れんさ: 粉 6 粒 (小さい粒) / 2 れんさ: 字 1.2 倍にはずむ・粉 10 粒 (大きい粒) /
// 3 れんさ: 字 1.5 倍・金色・紙吹雪 30 枚・盤のふち 0.4 秒光る /
// 4 れんさ以上: 字 1.8 倍・紙吹雪 60 枚 (大きい紙吹雪)・ふち 0.6 秒明るい金色・
// 画面 4 px 0.15 秒ゆれる。字のはね (bounce) と傾き (tilt) も段ごとに上げる。
// 表の枚数・秒数は変えない (点検の「合わない」になる)。粒の大きさと光の段は絵の足し物。
// 表の外の軸も段の梯子にする (3〜5 周目: framePeak・ringS1・flashOp・dustSpeed・
// confSpin・glowPx・spread・confFall・ringOp・glowWide・dustFloat・ringLife・
// flashS1・sparkLife・dustLife・confSway)。段が高いほど一つずつ強い。
// 回 60/64: 着く粉 (landPuff)・火の粉を 1 個ずつから散らす・金の字の「きら」。
// 回 66/77/88: はりの呼吸・出口の熱さ・終わりの「とい」・息吐き・
//   れんさの光を積み上がり色の上に重ねる・積み上がりの階段の ramp。
// 回 79 (A02 6 周目): 粉の梯子 4 段 (6 → 10 → 14 → 18) と粒の色 (白 → 金)。
// 回 90 (A02 7 周目): けむり (chainHalo) もふちと同じ色を段ごとに。
// 回 101 (A02 8 周目): 紙吹雪を「降り注ぎ」に — confSpread 秒の内に 1 枚ずつ出発。
// 回 119 (A09 9 周目): 火の粉を波に散らす (真ん中 → 外)・字は光のあと応える。
// 回 123 (A02 10 周目): cascade — 4 軸 (粉 → ふち → 字 → 紙吹雪) を順に到着させ、
//   幅を段ごとに広げる (atFrame/atText/atConf: 3 は 0.04/0.09/0.12・4 以上は
//   0.07/0.12/0.20)。1・2 れんさは其のまま 1 回の弾け。表の秒数・枚数は其のまま。
export function chainFxConfig(chain) {
  if (chain >= 4) return { text: 1.8, gold: true, dust: 18, dustScale: 1.3, dustSpeed: 1.6, dustFloat: 0.9, dustLife: 1.3, dustCol: 0xffe9a8, confetti: 60, confScale: 1.15, confSpin: 1.5, confFall: 1.3, confSway: 1.45, confSpread: 0.9, frame: 0.6, frameGold: true, framePeak: 1, shake: 0.15, ring: 1, ringS1: 150, ringOp: 0.95, ringLife: 0.62, flashOp: 0.55, flashS1: 60, glowPx: 18, glowWide: 30, bounce: 0.4, tilt: 2, spark: 18, sparkSpeed: 1.3, sparkLife: 1.3, haloOp: 0.3, spread: 1.16, atFrame: 0.07, atText: 0.12, atConf: 0.2 };
  if (chain === 3) return { text: 1.5, gold: true, dust: 14, dustScale: 1.25, dustSpeed: 1.45, dustFloat: 1, dustLife: 1.2, dustCol: 0xffd27a, confetti: 30, confScale: 1, confSpin: 1, confFall: 1, confSway: 1, confSpread: 0.45, frame: 0.4, frameGold: false, framePeak: 0.7, shake: 0, ring: 1, ringS1: 110, ringOp: 0.7, ringLife: 0.5, flashOp: 0.4, flashS1: 46, glowPx: 12, glowWide: 0, bounce: 0.35, tilt: 1.75, spark: 12, sparkSpeed: 1, sparkLife: 1, haloOp: 0.22, spread: 1.05, atFrame: 0.04, atText: 0.09, atConf: 0.12 };
  if (chain === 2) return { text: 1.2, gold: false, dust: 10, dustScale: 1.2, dustSpeed: 1.35, dustFloat: 0.75, dustLife: 1.15, dustCol: 0xfff3dd, confetti: 0, confScale: 1, confSpin: 1, confFall: 1, confSway: 1, confSpread: 0, frame: 0, frameGold: false, framePeak: 0, shake: 0, ring: 0, ringS1: 0, ringOp: 0, ringLife: 0.5, flashOp: 0, flashS1: 46, glowPx: 0, glowWide: 0, bounce: 0.25, tilt: 1.25, spark: 0, sparkSpeed: 1, sparkLife: 1, haloOp: 0, spread: 1, atFrame: 0, atText: 0.07, atConf: 0 };
  return { text: 1, gold: false, dust: 6, dustScale: 0.85, dustSpeed: 1, dustFloat: 1, dustLife: 1, dustCol: 0xfff3dd, confetti: 0, confScale: 1, confSpin: 1, confFall: 1, confSway: 1, confSpread: 0, frame: 0, frameGold: false, framePeak: 0, shake: 0, ring: 0, ringS1: 0, ringOp: 0, ringLife: 0.5, flashOp: 0, flashS1: 46, glowPx: 0, glowWide: 0, bounce: 0, tilt: 0, spark: 0, sparkSpeed: 1, sparkLife: 1, haloOp: 0, spread: 1, atFrame: 0, atText: 0, atConf: 0 };
}

const CONFETTI_COLORS = [0xf0789a, 0xf6cc3c, 0x4f7fd9, 0x63ae4b, 0xe8b33c, 0xfff3dd];
// A11 積み上がり (RULES 9: 段 9 以上にお菓子がある間、ケースのふちがだいだい色で
// ゆっくり明るくなる)。ゆっくり = 明滅 1.5 秒周期 (ART: 1 秒に 3 回より多くしない)。
// 3 周目 (どきどき): 周期は音 (stackTick の 1.5 秒ごと) と同じにし、ピークを音の
// 鳴る瞬間 (1.5・3.0 秒…) の上に置く — 「明るくなる時に音が鳴る」。
// (音の stackTick も 1.5 秒ごと・同じフレームから数える為、ずれていない。)
// 回 99 (A11 7 周目): 心臓の 2 番目の音「どん」— 絵も 2 回打つ。音は 3 周目から
// lub-dub (tick → 0.22 秒後の「どん」) だったが、絵は 1 回だけだった。絵が音に従う。
export const STACK_PERIOD = 1.5;
const STACK_SWELL = 0.3; // ピークの直前の盛り上がり (音は盛りの終わりに鳴る)
export const STACK_DUB = 0.22; // 心臓の 2 番目の音 — sound.js の STACK_DUB と同じ秒
const STACK_DUB_W = 0.1, STACK_DUB_H = 0.42; // 2 番目の盛りの半幅と高さ (主より小さい — 「どん」は小さい)
const STACK_DIVE = 0.13, STACK_VALEY = 0.14; // 主のピークから谷へ沈む秒数と谷の深さ
export function stackPulse(t) { // t = 秒・0〜1・ピーク (=1) は音の瞬間 (1.5・3.0…)
  const u = ((t % STACK_PERIOD) + STACK_PERIOD) % STACK_PERIOD;
  const d = STACK_PERIOD - STACK_SWELL; // 減衰 1.2 秒
  if (u < d) { // lub-dub: 主拍 → 谷 → 2 番目の盛り («どん» の瞬間) → 長い減衰
    const s = Math.min(1, u / STACK_DIVE);
    let base = 1 - (1 - STACK_VALEY) * s * s * (3 - 2 * s); // 1 から谷へやわらかく沈む
    if (u >= STACK_DIVE) base = STACK_VALEY * (1 - (u - STACK_DIVE) / (d - STACK_DIVE));
    if (u > STACK_DUB - STACK_DUB_W && u < STACK_DUB + STACK_DUB_W) {
      const w = Math.sin(Math.PI * (u - STACK_DUB + STACK_DUB_W) / (2 * STACK_DUB_W));
      base += STACK_DUB_H * w * w; // 両はし 0 の很小的な山 (谷から立ち、また沈む)
    }
    return base;
  }
  const x = (u - d) / STACK_SWELL;
  return x * x * (3 - 2 * x); // 0.3 秒で smoothstep に盛り上がる (ピークで 1)
}
// 回 121 (A11 9 周目): 残るほど強く打つ — 心臓は危険の長さごとにゆっくり強くなる。
// 1.5 秒の周期と表の数字は其のまま — 打つの振幅だけがゆっくり上がる (12 秒で上限 ×1.35)。
// 同じ時計は sound.js の stackTick に在る (音も一緒に強くなる)。
export const STACK_HEAT_MAX = 12, STACK_HEAT_GAIN = 0.35;
export const STACK_COLOR_HEX = 0xe8913c; // だいだい色
export const RELEASE_DUR = 0.6; // 回 66 (A11 4 周目): 終わりの「とい」の秒数 (だいだい色の光をしんで去る)
// 回 77 (A11 5 周目): 同じ 0.6 秒は遊び中の「息吐き」とも共用 — 段 9 を下りた時
// も緊張はパッと切れず、ゆっくり沈む (積み上がりの 0.8 秒 ramp と釣り合せて)。
// 段 9・10・11 のどれかにお菓子があるか (音の stackTick と同じ見方)。
export function stackHigh(grid) {
  return !!(grid && grid[9] && (grid[9].some(v => v) || grid[10].some(v => v) || grid[11].some(v => v)));
}
// A11 2 周目 (どきどき): 強さは段ごとに上げる。段が高いほど ふち・はりの光・
// 上の段の地が明るく — 「出口に近づくほど」が一目で分かる (表の外の軸)。
export function stackLevel(grid) {
  if (!grid) return null;
  // A10 3 周目 (軽さ): some(Boolean) — 毎フレームのクロージャ作りを止める。
  for (let r = 11; r >= 9; r--) if (grid[r] && grid[r].some(Boolean)) return r;
  return null;
}
export function stackIntensity(grid) {
  const lv = stackLevel(grid);
  return lv == null ? 0 : 0.55 + 0.225 * (lv - 9); // 段 9: 0.55・10: 0.775・11: 1
}
const BASE_FONT = 30;          // #chain-text の font-size (style.css)
const NORMAL_COLOR = '#b05f1d';
const GOLD_COLOR = '#c8961e';
const FRAME_GLOW = 0xffd27a;   // ふちの光 (3 れんさ・0.4 秒)
const FRAME_GLOW_BRIGHT = 0xffe9a8; // 4 れんさ以上のふち: より明るい金・長い 0.6 秒
const SHAKE_PX = 4;            // 4 れんさ以上: 画面が 4 px ゆれる
const LAND_DUST_DELAY = 0.2;   // 消えた後の落ちの着く粉の待ち (board.js の TIMING.FALL と同じ)
const LAND_DUST_MIN_DIST = 2;  // このマス数以上落ちた物だけ粉を出す (にぎやかにしない)
export const SPARK_WAVE = 0.09; export const TEXT_DELAY = 0.07; // 回 119: 火の粉の波 (真ん中→外) と字の応え

export function createFx({ scene, camera, frame, chainEl, cellCenter, boardX, boardY, boardW, boardH }) {
  const dust = [], confetti = [], rings = [], flashes = [], sparks = [];   // 粒のプール (使い直す)
  // A10 (軽さ): 粒の形は種類ごとに 1 つの geometry を使い回す。
  // material は粒ごとに分ける (色と透明度を粒ごとに動かす為) —
  // 紙吹雪だけ例外 (A10 6 周目): 色は生まれる時に 1 回だけ決まり、透明度は
  // 動かない (降って回転するだけ)。因此 6 色の material を使い回す
  // (最多 ~180 枚の代わりに 6 つ)。粉・火の粉・輪・光の面は透明度を粒ごとに
  // 動かす為、其のまま粒ごとに分ける。
  const dustGeo = new THREE.BoxGeometry(4, 4, 1);
  const sparkGeo = new THREE.BoxGeometry(3, 3, 1); // 火の粉 (3 周目): 粉より小さい金の粒
  const confGeo = new THREE.BoxGeometry(7, 11, 1);
  const confMats = CONFETTI_COLORS.map(hex => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1, depthTest: false }));
  const ringGeo = new THREE.RingGeometry(0.86, 1, 48);
  const flashGeo = new THREE.CircleGeometry(1, 32);
  const glowColor = new THREE.Color(FRAME_GLOW); // ふちの光の色 (毎フレーム作らない)
  const stackColor = new THREE.Color(STACK_COLOR_HEX); // 積み上がりのだいだい色
  let textT = -1;                   // 字のはね (<0 は停止中)
  let textAmp = 0.35, textTilt = 2; // はねの強さと傾き (れんさごとに段違い)
  let frameT = -1;                  // ふちの光 (<0 は停止中)
  let frameDur = 0.4;               // ふちの光の長さ (3 れんさ 0.4 秒・4 れんさ以上 0.6 秒)
  let framePeak = 1;                // ふちの光の明るさの上限 (3 れんさ 0.7・4 れんさ以上 1)
  let haloOp = 0;                   // 盤のまわりのハローの透明度の上限 (3 周目)
  let haloSpread = 1;               // ふちの光の間にハローが広がる比 (4 周目)
  let shakeT = -1;                  // 画面のゆれ (<0 は停止中)
  let stackT = 0, stackHeat = 0;    // 積み上がりの脈動の時計と 危険の長さ (回 121)
  let stackOn = false;              // 回 77: 緊張が在った (息吐きの始まりを測る)
  let intenShown = 0;               // 回 88: 見せかけの強さ (段の階段をゆっくり上げる)
  let frameDirty = false;           // ふちの色を動かした (元に戻すべき)
  const frameBase = frame.material.color.getHex();
  const baseCol = new THREE.Color(frameBase); // 回 66: ふちの元の色 (といの lerp 用)
  // 回 66 (A11 4 周目): 終わりの「とい」 — release() のあと 0.6 秒で光をしんで去る。
  let released = false, fadeT = -1;
  const fadeFrom = new THREE.Color();
  let fadeHaloOp = 0, fadeTintOp = 0, fadeBandOp = 0;
  // A11 2 周目: ふちの光のはり (ケースの後ろに大きい同じ形の面 — ふちから
  // 光がこぼれる絵) と 上の 3 段 (段 9〜11) のうすいだいだい地。積み上がりの
  // 時だけ見える。はりはふちより奥 (z -18) の為、ふちのまわりのみ見える。
  let halo = null;
  if (frame.geometry) {
    halo = new THREE.Mesh(frame.geometry.clone().scale(1.12, 1.12, 1),
      new THREE.MeshBasicMaterial({ color: STACK_COLOR_HEX, transparent: true, opacity: 0, depthWrite: false }));
    halo.position.set(boardX + boardW / 2, boardY + boardH / 2, -18);
    halo.visible = false;
    scene.add(halo);
  }
  const tint = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH / 4),
    new THREE.MeshBasicMaterial({ color: STACK_COLOR_HEX, transparent: true, opacity: 0, depthWrite: false }));
  tint.position.set(boardX + boardW / 2, boardY + boardH / 8, 2.4); // 線 (z 2) の前・お菓子 (z 6) の後ろ
  tint.matrixAutoUpdate = false; tint.updateMatrix(); // A10 9 周目: 動かない — 行列を凍結
  tint.visible = false;
  scene.add(tint);
  // 回 66 (A11 4 周目): 出口の「熱さ」 — 段 11 (出口の段) だけのうすい地。
  // 上の 3 段の地より強い — 「出口に近いほど強い」が所で読める。
  // z 2.4 は地と同じ (お菓子 z 6 の後ろ・お菓子を隠さない)。
  const band = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH / 12),
    new THREE.MeshBasicMaterial({ color: STACK_COLOR_HEX, transparent: true, opacity: 0, depthWrite: false }));
  band.position.set(boardX + boardW / 2, boardY + boardH / 24, 2.4);
  band.matrixAutoUpdate = false; band.updateMatrix(); // A10 9 周目: 動かない — 行列を凍結
  band.visible = false;
  scene.add(band);
  // 盤のまわりの金のハロー (3 周目・A09): ふちの光 (0.4 / 0.6 秒) と同じ間に
  // 盤の外へうすく広がる金の面。ふちより後ろ (z -19) なのでふちのまわりのみ見える。
  let chainHalo = null;
  if (frame.geometry) {
    chainHalo = new THREE.Mesh(frame.geometry.clone().scale(1.1, 1.1, 1),
      new THREE.MeshBasicMaterial({ color: FRAME_GLOW, transparent: true, opacity: 0, depthWrite: false }));
    chainHalo.position.set(boardX + boardW / 2, boardY + boardH / 2, -19);
    chainHalo.visible = false;
    scene.add(chainHalo);
  }
  const camX = camera.position.x, camY = camera.position.y;

  function take(pool, make) {
    // A10 5 周目 (軽さ): find の閉じ込めを作らず、素のループで使う
    // (main.js の glowBox と同じ型。紙吹雪 60 枚で 60 個の閉じ込めが止まる)。
    let it = null;
    for (const p of pool) if (!p.on) { it = p; break; }
    if (!it) {
      it = { on: false, obj: make(), vx: 0, vy: 0, t: 0, life: 0, spin: 0, sway: 0 };
      pool.push(it); scene.add(it.obj);
    }
    it.on = true; it.obj.visible = true;
    // A10 9 周目 (軽さ): 行列は凍結 — 動いている間だけ update() の内で updateMatrix 1 回。
    // 隠れている粒 (多い時池 ~120 個) は毎フレームの行列の組み直しをしない。
    it.obj.matrixAutoUpdate = false;
    return it;
  }

  function spawnDust(x, y, scale, speed, float, lifeMul, col) {
    const d = take(dust, () => new THREE.Mesh(dustGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff3dd, transparent: true, opacity: 1, depthTest: false })));
    // 回 79: 粒の色も段ちがい (1・2 は白・3 は金・4 以上は明るい金)。
    // プールは着く粉と共用の為、色は毎回ここでsetする (着く粉も其のままに直す)。
    d.obj.material.color.setHex(col || 0xfff3dd);
    d.obj.scale.set(scale, scale, 1); // 1 れんさは小さい粒・2 れんさは大きい粒 (段ちがい)
    d.obj.position.set(x + (Math.random() - 0.5) * 24, y + (Math.random() - 0.5) * 24, 16);
    d.obj.renderOrder = 6;
    d.obj.float = float; // 検査が追える様に mesh にも持つ (絵は変らない)
    const ang = Math.random() * Math.PI * 2, sp = (60 + Math.random() * 90) * speed;
    d.vx = Math.cos(ang) * sp; d.vy = Math.sin(ang) * sp - 60;
    d.float = float; // 重力の比 (4 周目: 2 れんさは浮いて散る)
    d.t = 0; d.life = (0.5 + Math.random() * 0.2) * (lifeMul || 1); // 5 周目: 2 れんさは長く残る
    d.obj.lifeMul = lifeMul || 1; // 検査が追える様に mesh にも持つ (絵は変らない)
  }

  // 着く粉 (回 60・A05 4 周目): 着いた所のしたから四方へ很小的な粉。
  // strength (0〜1) で粒の速さと濃さ (着地の重さ)。delay > 0 の間は隠れている
  // (消えた後の落ちの着く粉は 0.2 秒後ろに使う)。粉 (0.5 秒) より短く・低く。
  function spawnLandDust(x, y, strength, delay) {
    const d = take(dust, () => new THREE.Mesh(dustGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff3dd, transparent: true, opacity: 1, depthTest: false })));
    d.obj.material.color.setHex(0xfff3dd); // 共用プールの金の粉の色を其のままに戻す (回 79)
    d.obj.scale.set(0.65, 0.65, 1); // れんさの粉より小さい (着地の出来事は小さい)
    d.obj.position.set(x + (Math.random() - 0.5) * 30, y - 2 + Math.random() * 5, 16);
    d.obj.renderOrder = 6;
    const side = Math.random() < 0.5 ? -1 : 1;
    d.vx = side * (30 + Math.random() * 55) * (0.6 + 0.6 * strength); // 床沿に四方へ
    d.vy = -(15 + Math.random() * 35) * (0.5 + 0.5 * strength); // 少し上へはねて
    d.float = 0.55; // ゆっくり沈む (重さのある粉)
    d.op0 = 0.4 + 0.3 * strength; // 強い着地ほど濃い
    d.obj.float = d.float; d.obj.op0 = d.op0; // 検査が追える様に mesh にも持つ (絵は変らない)
    d.t = -(delay || 0);
    d.life = 0.26 + Math.random() * 0.1;
    d.obj.visible = !(delay > 0); // 待ちの間は隠れる (1 コマでも出さない)
  }

  // 組が着いた瞬間 (main.js の land から 1 回): 很小的な粉の足し物。
  function landPuff(x, y, strength) {
    const n = 4 + Math.round(4 * Math.max(0, Math.min(1, strength)));
    for (let i = 0; i < n; i++) spawnLandDust(x, y, strength, 0);
  }

  function spawnConfetti(scale, spinMul, fallMul, swayMul, spread, atConf) {
    const c = take(confetti, () => new THREE.Mesh(confGeo, confMats[0]));
    c.obj.scale.set(scale, scale, 1); // 4 れんさ以上の紙吹雪は少し大きい (段ちがい)
    // A10 6 周目 (軽さ): 色は 6 色の material から 1 つ借りる (毎枚の material 作りを
    // 止め、共用 material の色を書き換えない)。紙吹雪の色は動かない為、絵は其のまま。
    c.obj.material = confMats[(Math.random() * confMats.length) | 0];
    c.obj.position.set(boardX + Math.random() * boardW, boardY - 24 - Math.random() * 60, 25);
    c.obj.renderOrder = 7;
    c.obj.fall = fallMul; // 検査が追える様に mesh にも持つ (絵は変らない)
    c.vx = (Math.random() - 0.5) * 40; c.vy = (130 + Math.random() * 120) * fallMul;
    c.spin = (Math.random() - 0.5) * 10 * spinMul; c.sway = Math.random() * Math.PI * 2;
    c.swayA = 30 * (swayMul || 1); // 5 周目: 4 れんさ以上はよりよれる (幅 43.5)
    c.obj.swayA = c.swayA; // 検査が追える様に mesh にも持つ (絵は変らない)
    c.t = -(atConf + (spread > 0 ? Math.random() * spread : 0)); c.obj.wait = -c.t; c.obj.visible = c.t >= 0; c.life = 2.2; // 回 101: 降り注ぎ — spread 秒の内に 1 枚ずつ出発 (回 102: 待ちの間に visible にしない)。回 123: atConf 秒後に始まりる (cascade)
  }

  // 金の輪 (3 れんさ以上): 消えた所の真ん中から広がる (光を気持ちよく・
  // 1 回のうな明滅。盤のお菓子より奥 (z 4) なのでお菓子を隠さない)。
  // 2 周目 (A09): 主の輪のあと 0.12 秒ずれた小さい残響の輪を 1 つ (波紋の絵)。
  function spawnRing(x, y, delay, s0, s1, op0, life) {
    const r = take(rings, () => new THREE.Mesh(ringGeo,
      new THREE.MeshBasicMaterial({ color: FRAME_GLOW, transparent: true, opacity: 0.85, side: THREE.DoubleSide })));
    r.obj.position.set(x, y, 4);
    r.t = 0; r.life = life || 0.5; r.delay = delay; // 5 周目: 4 れんさ以上は長く残る
    r.s0 = s0; r.s1 = s1; r.op0 = op0;
    r.obj.s1 = s1; // 検査が追える様に mesh にも持つ (絵は変らない)
    r.obj.life = r.life;
    r.obj.scale.set(s0, s0, 1);
    r.obj.material.opacity = op0;
    r.obj.visible = delay <= 0;
  }

  // 金の火の粉 (3 周目・A09): 消えた所の真ん中から四方に散る小さい金の粒。
  // 粉 (白くゆっくり) とは違い速く短く — 「はじけた」が読める (1 回の散り)。
  function spawnSpark(x, y, speed, lifeMul, delay) {
    const s = take(sparks, () => new THREE.Mesh(sparkGeo,
      new THREE.MeshBasicMaterial({ color: FRAME_GLOW, transparent: true, opacity: 1, depthTest: false })));
    s.obj.position.set(x, y, 16);
    s.obj.renderOrder = 6;
    const ang = Math.random() * Math.PI * 2, sp = (150 + Math.random() * 130) * speed;
    s.vx = Math.cos(ang) * sp; s.vy = Math.sin(ang) * sp;
    s.t = -(delay || 0); s.obj.visible = !(delay > 0); s.obj.waveDelay = delay || 0; s.life = (0.3 + Math.random() * 0.2) * (lifeMul || 1); // 回 119: 波の待ち (着く粉・紙吹雪と同じ型)
    s.obj.lifeMul = lifeMul || 1; // 検査が追える様に mesh にも持つ (絵は変らない)
  }

  // やわらかな光の面 (3 れんさ以上): 消えた所の真ん中に、金の小さい面が
  // 0.3 秒で広がってしむ (1 回のフェード。お菓子より奥なので隠さない)。
  function spawnFlash(x, y, op, s1) {
    const f = take(flashes, () => new THREE.Mesh(flashGeo,
      new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.4 })));
    f.obj.position.set(x, y, 4);
    f.t = 0; f.life = 0.3; f.op0 = op;
    f.s1 = s1 || 46; // 5 周目: 4 れんさ以上はより広くこぼれる
    f.obj.s1 = f.s1; // 検査が追える様に mesh にも持つ (絵は変らない)
    f.obj.scale.set(8, 8, 1);
    f.obj.material.opacity = op;
  }

  // 消えた瞬間 (点が足される瞬間) に 1 回呼ぶ。items = 消えたマス { x, y }。
  // moves (回 60) = 消えた後の落ち { x, from, to } 配列 — 落ちたお菓子が着く
  // 瞬間 (LAND_DUST_DELAY 秒後ろ) に着く所へ小さい粉を予約する (2 マス以上だけ)。
  function chainBurst(chain, items, moves) {
    const cfg = chainFxConfig(chain);
    // 3 れんさ以上: 消えた所の真ん中から金の輪と光の面が広がる (残響の輪つき)。
    // 火の粉 (3 周目) も同じ真ん中から四方に散る。
    if (cfg.ring && items.length) {
      let cx = 0, cy = 0;
      for (const it of items) { const p = cellCenter(it.x, it.y); cx += p.x; cy += p.y; }
      cx /= items.length; cy /= items.length;
      let dmax = 0; // 回 119: 波の比の分母 (真ん中からの最大距離 — 単位に依らない)
      for (const it of items) { const p = cellCenter(it.x, it.y); dmax = Math.max(dmax, Math.hypot(p.x - cx, p.y - cy)); }
      // 主の輪の明るさも段ちがい (4 周目: 0.7 → 0.95)。残響は 0.6 倍の比で跟着。
      spawnRing(cx, cy, 0, 14, cfg.ringS1, cfg.ringOp, cfg.ringLife);
      spawnRing(cx, cy, 0.12, 8, Math.round(cfg.ringS1 * 0.64), cfg.ringOp * 0.6, cfg.ringLife);
      spawnFlash(cx, cy, cfg.flashOp, cfg.flashS1);
      // 火の粉 (回 64): 消えたお菓子 1 個ずつから散らす (合計は表の通り)。
      // 粉の散らし方と同じ分け方で、粒の所が「はじけた所」を言う。
      let left = cfg.spark;
      for (let i = 0; i < items.length && left > 0; i++) {
        const n = Math.ceil(left / (items.length - i));
        left -= n;
        const p = cellCenter(items[i].x, items[i].y);
        for (let j = 0; j < n; j++) spawnSpark(p.x, p.y, cfg.sparkSpeed, cfg.sparkLife, dmax > 0 ? Math.hypot(p.x - cx, p.y - cy) / dmax * SPARK_WAVE : 0); // 回 119: 波 — 真ん中から外へ後れて散る
      }
    }
    // 粉 (1 れんさ 6 粒・2 れんさ 10 粒 は表の通り・3 は 14・4 以上は 18 —
    // 回 79: 4 段の梯子)。消えたマスから散る。粒の大きさと色も段ちがい
    // (1・2 は白い粉・3 は金の粉・4 以上は明るい金の粉)。
    let left = cfg.dust;
    for (let i = 0; i < items.length && left > 0; i++) {
      const n = Math.ceil(left / (items.length - i));
      left -= n;
      const p = cellCenter(items[i].x, items[i].y);
      for (let j = 0; j < n; j++) spawnDust(p.x, p.y, cfg.dustScale, cfg.dustSpeed, cfg.dustFloat, cfg.dustLife, cfg.dustCol);
    }
    // 紙吹雪 (3 れんさ 30 枚・4 れんさ以上 60 枚): 盤の上から confSpread 秒の内に降る (回 101)。
    for (let i = 0; i < cfg.confetti; i++) spawnConfetti(cfg.confScale, cfg.confSpin, cfg.confFall, cfg.confSway, cfg.confSpread, cfg.atConf);
    // 字 (盤のすぐ外・お菓子に重ねない): 大きさと色を表の通り、1 回にはねる。
    // はねの強さと傾きも段ちがい (2 < 3 < 4)。はねても盤の上 84 px を越えない。
    if (chain >= 2) {
      chainEl.style.fontSize = `${BASE_FONT * cfg.text}px`;
      chainEl.style.color = cfg.gold ? GOLD_COLOR : NORMAL_COLOR;
      // 金の字にはうすい光のけむり (2 周目: 金色の字が「光る」絵に)。
      // 3 周目: したに刻印の明線 1 本 (青い壁の上でも字のふちが読める・題の h1 と同じ)。
      // 4 周目: 4 れんさ以上は光の 2 段目 ( wider な暖色のけむり) が足る —
      // 「より強く光る」が字の大きさ (1.8 倍) と重なって読める。
      chainEl.style.textShadow = cfg.gold
        ? `0 0 ${cfg.glowPx}px rgba(255, 205, 110, 0.85), 0 2px 0 rgba(255, 246, 232, 0.45)`
          + (cfg.glowWide ? `, 0 0 ${cfg.glowWide}px rgba(255, 170, 60, 0.5)` : '')
        : '';
      // 金の字の 1 回の「きら」(回 64): 字が光って収まる (0.55 秒・明滅でない)。
      // クラスを張り直して再生 (css の chain-glint)。node の mock では無視される。
      if (cfg.gold && chainEl.classList) {
        chainEl.classList.remove('glint');
        void chainEl.offsetWidth;
        chainEl.classList.add('glint');
      }
      textAmp = cfg.bounce; textTilt = cfg.tilt;
      textT = -cfg.atText; // 回 119: 字は光のあと応える。回 123: 応えの待ちも段ごとに (2 は 0.07 の其のまま)
    }
    if (cfg.frame > 0) { frameT = -cfg.atFrame; frameDur = cfg.frame; framePeak = cfg.framePeak; haloOp = cfg.haloOp; haloSpread = cfg.spread; glowColor.setHex(cfg.frameGold ? FRAME_GLOW_BRIGHT : FRAME_GLOW); // 回 123: ふちの光は cascade で粉のあとに始まる (長さは表の 0.4/0.6 の其のまま)
      // 回 90: けむり (chainHalo) もふちと同じ色 — 4 れんさ以上の「明るい」が
      // ふちとけむりの両方で読める (3 れんさは其のままの濃い金)。
      if (chainHalo) chainHalo.material.color.setHex(cfg.frameGold ? FRAME_GLOW_BRIGHT : FRAME_GLOW); }
    if (cfg.shake > 0) shakeT = 0;
    // 消えた後の落ちの着く粉 (回 60): 落ちた所 (着く所のした) に予約。
    // 粉の所はここで 1 回だけ測る (毎フレーム測らない — A10 の軽さの型)。
    if (moves && moves.length) {
      const cw = boardW / 7, ch = boardH / 12;
      for (const mv of moves) {
        if (mv.from - mv.to < LAND_DUST_MIN_DIST) continue; // 落ちたマス数 (正の値)
        const px = boardX + (mv.x + 0.5) * cw;
        const py = boardY + boardH - mv.to * ch; // 着く段のしたのふち
        spawnLandDust(px, py, 0.35, LAND_DUST_DELAY);
        spawnLandDust(px, py, 0.35, LAND_DUST_DELAY);
      }
    }
  }

  function update(dt, grid) {
    // 粉: 散って落ちて、しんで消える。待ち (delay) の間は隠れて動かない。
    for (const d of dust) {
      if (!d.on) continue;
      d.t += dt;
      if (d.t < 0) { d.obj.visible = false; continue; } // 着く粉の待ち (回 60)
      if (!d.obj.visible) d.obj.visible = true; // 待ち明けは見える (回 60)
      if (d.t >= d.life) { d.on = false; d.obj.visible = false; continue; }
      d.vy += 320 * (d.float == null ? 1 : d.float) * dt; // 2 れんさは浮いて散る (4 周目)
      d.obj.position.x += d.vx * dt;
      d.obj.position.y += d.vy * dt;
      d.obj.material.opacity = (d.op0 == null ? 1 : d.op0) * (1 - Math.max(0, (d.t - d.life * 0.5) / (d.life * 0.5)));
      d.obj.updateMatrix(); // A10 9 周目: 動いた時だけ行列を書く (凍結の内)
    }
    // 紙吹雪: よれながら回って落ちる。盤より下か 2.2 秒で消える。
    for (const c of confetti) {
      if (!c.on) continue;
      c.t += dt;
      if (c.t < 0) { c.obj.visible = false; continue; } // 降り注ぎの待ち (回 101)
      if (!c.obj.visible) c.obj.visible = true;
      c.obj.position.y += c.vy * dt;
      c.obj.position.x += (c.vx + Math.sin(c.t * 6 + c.sway) * (c.swayA == null ? 30 : c.swayA)) * dt;
      c.obj.rotation.z += c.spin * dt;
      c.obj.updateMatrix(); // A10 9 周目: 動いた時だけ行列を書く (凍結の内)
      if (c.t >= c.life || c.obj.position.y > boardY + boardH + 20) { c.on = false; c.obj.visible = false; }
    }
    // 金の輪: 0.5 秒で広がってしむ (delay つき = 残響の輪)。
    for (const r of rings) {
      if (!r.on) continue;
      r.t += dt;
      if (r.t < r.delay) { r.obj.visible = false; continue; }
      r.obj.visible = true;
      const k = (r.t - r.delay) / r.life;
      if (k >= 1) { r.on = false; r.obj.visible = false; continue; }
      const e = 1 - (1 - k) * (1 - k); // 速く出て、ゆっくり止まる
      const s = r.s0 + e * (r.s1 - r.s0);
      r.obj.scale.set(s, s, 1);
      r.obj.material.opacity = r.op0 * (1 - k);
      r.obj.updateMatrix(); // A10 9 周目: 動いた時だけ行列を書く (凍結の内)
    }
    // 光の面: 0.3 秒で広がってしむ (1 回のフェード)。
    for (const f of flashes) {
      if (!f.on) continue;
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.on = false; f.obj.visible = false; continue; }
      const e = 1 - (1 - k) * (1 - k);
      const s = 8 + e * ((f.s1 == null ? 46 : f.s1) - 8); // 5 周目: 広がりも段ちがい
      f.obj.scale.set(s, s, 1);
      f.obj.material.opacity = f.op0 * (1 - k);
      f.obj.updateMatrix(); // A10 9 周目: 動いた時だけ行列を書く (凍結の内)
    }
    // 火の粉: 散って少しだけ落ちて、しんで消える (粉より速く短く)。
    for (const s of sparks) {
      if (!s.on) continue;
      s.t += dt;
      if (s.t < 0) { s.obj.visible = false; continue; } if (!s.obj.visible) s.obj.visible = true; // 回 119: 波の待ち
      if (s.t >= s.life) { s.on = false; s.obj.visible = false; continue; }
      s.vy += 200 * dt;
      s.obj.position.x += s.vx * dt;
      s.obj.position.y += s.vy * dt;
      s.obj.material.opacity = 1 - (s.t / s.life) * (s.t / s.life);
      s.obj.updateMatrix(); // A10 9 周目: 動いた時だけ行列を書く (凍結の内)
    }
    // 字のはね: 0.4 秒で元の大きさに戻る (盤のお菓子に重ねない為、上中心)。
    // 3 周目: 減衰ゆえ — 大きく出て・少し 1 を越して沈んで・定まる (端の値は不変)。
    if (textT > -1) {
      textT += dt;
      const k = textT / 0.4;
      if (k >= 1) { textT = -1; chainEl.style.transform = ''; }
      else if (textT >= 0) { // 回 119: 待ちの間 (textT < 0) は字は動かない
        const wob = (1 - k) * (1 - k) * Math.cos(k * Math.PI * 2); // 越大き → 1 → 少し沈む → 1
        chainEl.style.transform = `scale(${(1 + textAmp * wob).toFixed(3)}) rotate(${(Math.sin(k * Math.PI) * -textTilt).toFixed(2)}deg)`;
      }
    }
    // ふちの色: もと → 3 れんさの光 (0.4 秒) → 積み上がりの光 (段 9 以上)。
    // 積み上がりはゆっくり明るくなる (1.5 秒周期・ART の明滅の決まりの内)。
    // 3 周目: 脈動は心臓の形 (stackPulse) — ピークが音 (1.5 秒ごと) と重なる。
    let dirty = false;
    if (frameT > -1) { // 回 123: cascade — 待ち (frameT < 0) の間はふちとけむりを書かない
      frameT += dt;
      const k = frameT / frameDur;
      if (frameT < 0) { /* 待ち: まだ光らない */ }
      else if (k >= 1) {
        frameT = -1; frame.material.color.setHex(frameBase);
        if (chainHalo) { chainHalo.visible = false; chainHalo.material.opacity = 0; chainHalo.scale.set(1, 1, 1); }
      } else {
        frame.material.color.set(frameBase).lerp(glowColor, Math.sin(Math.PI * k) * framePeak); dirty = true;
        // 盤のまわりのハロー (3 周目): ふちの光と同じ間に呼吸する (1 回のフェード)。
        // 4 周目: 同時に外へ広がる (spread まで k に従って) — 「光がこぼれる」絵。
        if (chainHalo) {
          chainHalo.visible = true; chainHalo.material.opacity = Math.sin(Math.PI * k) * haloOp;
          const s = 1 + (haloSpread - 1) * k; chainHalo.scale.set(s, s, 1);
        }
      }
    }
    // 沈み (フェード): 回 66 の終わりの「とい」 (released) と 回 77 の遊び中の
    // 「息吐き」 (stackOn) で共用する — 緊張の終わり方はどちらの場合も 0.6 秒で
    // ゆっくり沈む (パッと切れない)。画面は暗くしない (光る橙色が減るだけ)。
    if (fadeT >= 0) {
      fadeT += dt;
      const k = Math.min(1, fadeT / RELEASE_DUR), e = k * k * (3 - 2 * k);
      frame.material.color.copy(fadeFrom).lerp(baseCol, e);
      if (halo) { halo.visible = k < 1; halo.material.opacity = fadeHaloOp * (1 - e); halo.scale.set(1, 1, 1); }
      tint.visible = k < 1; tint.material.opacity = fadeTintOp * (1 - e);
      band.visible = k < 1; band.material.opacity = fadeBandOp * (1 - e);
      if (k >= 1) fadeT = -1;
      dirty = true;
    }
    if (!released) {
      const lv = stackLevel(grid);
      if (lv != null) {
        fadeT = -1; // 回 77: 息吐きの途中でもう積み上がれば、緊張が戻る (息吐きの取り消し)
        stackOn = true;
        // 回 88 (A11 6 周目): 強さの階段をゆっくり上げる — 段が上がる
        // (9 → 10 → 11) と緊張が 1 コマで跳ねない。始まりコマ (stackT 0)
        // だけは目標に付ける (上がりは 0.8 秒の ramp が取る為)。
        const target = stackIntensity(grid);
        if (stackT === 0) intenShown = target;
        else intenShown += (target - intenShown) * Math.min(1, dt * 3);
        stackT += dt; stackHeat += dt; // 回 121: 熱は危険の長さと一緒に積む
        const ramp = Math.min(1, stackT / 0.8); // 積み上がった瞬間にパッと変えない
        const k = stackPulse(stackT);
        const inten = intenShown;
        // 回 121: 打つ振幅は危険の長さごとに強くなる (12 秒で上限 ×1.35) — 残るほど どきどき。
        frame.material.color.set(frameBase).lerp(stackColor, inten * (0.15 + 0.45 * k * (1 + STACK_HEAT_GAIN * Math.min(1, stackHeat / STACK_HEAT_MAX))) * ramp);
        // 回 88 (A11 6 周目): れんさのふちの光をだいだい色の上に重ねる。
        // 前は積み上がり色がふちを毎フレーム書き換える為、れんさの光
        // (0.4 / 0.6 秒の金) が積み上がり中に 1 も見えていなかった。
        if (frameT >= 0) {
          const gk = frameT / frameDur;
          frame.material.color.lerp(glowColor, Math.sin(Math.PI * gk) * framePeak);
        }
        if (halo) {
          halo.visible = true; halo.material.opacity = inten * (0.05 + 0.18 * k) * ramp;
          // 回 66: はりが脈動と一緒に「呼吸する」 (ピークで最大 3% 広がる) —
          // ケースが心臓に合わせて小さく膨らむ (周期 1.5 秒・ART の明滅の内)。
          const hs = 1 + 0.03 * k * inten; halo.scale.set(hs, hs, 1);
        }
        tint.visible = true; tint.material.opacity = inten * (0.04 + 0.09 * k) * ramp;
        // 回 66: 出口の「熱さ」 — 段 11 だけの地は上の 3 段の地より強い。
        band.visible = true; band.material.opacity = inten * (0.05 + 0.14 * k) * ramp;
        dirty = true;
      } else if (stackOn) {
        // 回 77 (A11 5 周目): 「息吐き」 — 段 9 を下りた時、緊張は 0.6 秒で
        // ゆっくり沈む (終わりの「とい」と同じ長さ)。積み上がりは 0.8 秒の
        // ramp で上がる為、下がりも同じくらいゆっくり — 緊張に始まりと終わり。
        stackOn = false; stackT = 0; stackHeat = 0; // 回 121: 熱も零る (緊張は洗い流される)
        fadeFrom.copy(frame.material.color);
        fadeHaloOp = halo ? halo.material.opacity : 0;
        fadeTintOp = tint.material.opacity;
        fadeBandOp = band.material.opacity;
        fadeT = 0;
        dirty = true;
      } else if (fadeT < 0) {
        // 回 77: 息吐きの間 (fadeT >= 0) は上のフェードが隠す為、ここでは隠さない。
        stackT = 0; stackHeat = 0;
        if (halo) { halo.visible = false; halo.scale.set(1, 1, 1); }
        tint.visible = false;
        band.visible = false;
      }
    }
    if (dirty) frameDirty = true;
    else if (frameDirty) { frame.material.color.setHex(frameBase); frameDirty = false; }
    // 画面のゆれ (4 れんさ以上・0.15 秒・4 px)。
    if (shakeT >= 0) {
      shakeT += dt;
      if (shakeT >= 0.15) { shakeT = -1; camera.position.x = camX; camera.position.y = camY; }
      else {
        camera.position.x = camX + SHAKE_PX * Math.sin(shakeT * 75);
        camera.position.y = camY + SHAKE_PX * 0.7 * Math.cos(shakeT * 60);
      }
    }
  }

  // 遊びの始め・終わり・休む時に全部リセットする (前の演出の残骸を残さない)。
  function reset() {
    for (const d of dust) { d.on = false; d.obj.visible = false; }
    for (const c of confetti) { c.on = false; c.obj.visible = false; }
    for (const r of rings) { r.on = false; r.obj.visible = false; }
    for (const f of flashes) { f.on = false; f.obj.visible = false; }
    for (const s of sparks) { s.on = false; s.obj.visible = false; }
    textT = -1; frameT = -1; shakeT = -1; haloOp = 0; haloSpread = 1;
    if (chainHalo) { chainHalo.visible = false; chainHalo.material.opacity = 0; chainHalo.scale.set(1, 1, 1); chainHalo.material.color.setHex(FRAME_GLOW); } // 回 90: 色は其のままの金に
    stackT = 0; stackHeat = 0; stackOn = false; frameDirty = false; // 回 77/121: 息吐きと熱も消す
    intenShown = 0; // 回 88: 強さの見かけも消す (新しい遊びは清らかな所から)
    released = false; fadeT = -1; // 回 66: といの状態も消す (新しい遊びは清らかな所から)
    if (halo) { halo.visible = false; halo.scale.set(1, 1, 1); }
    tint.visible = false;
    band.visible = false;
    chainEl.style.fontSize = ''; chainEl.style.color = ''; chainEl.style.transform = '';
    chainEl.style.textShadow = '';
    if (chainEl.classList) chainEl.classList.remove('glint');
    frame.material.color.setHex(frameBase);
    camera.position.x = camX; camera.position.y = camY;
  }

  // 回 66 (A11 4 周目): 終わりの「とい」 — だいだい色の緊張が 0.6 秒でしんで
  // 去る (灰色がかり overfx 0.8 秒と一緒に)。他は reset() と同じ型 (endGame が呼ぶ)。
  function release() {
    fadeFrom.copy(frame.material.color);
    fadeHaloOp = halo ? halo.material.opacity : 0;
    fadeTintOp = tint.material.opacity;
    fadeBandOp = band.material.opacity;
    reset();
    released = true; fadeT = 0;
  }

  return { chainBurst, update, reset, landPuff, release };
}