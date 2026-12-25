// I35: 後処理の仕上げ — 周辺減光 (vignette) + 分割トーン + 軽い彩度。
// 置き所: OutputPass の **後ろ** (display space)。OutputPass が ACES + sRGB を
// 1 回行ったあとの sRGB エンコード値を 読むので、这里的な 調整量が
// 画面上の 見た目に ほぼそのまま 効く (linear のままだと ACES が 転がして
// 狙った量に ならない)。EffectComposer は 最後の enabled pass を
// 画面に 出すので、この pass が 最後になる (test-post が 番人)。
//
// 色の決まり (I04): tint は 5 色の組みから つくる。
//   影 → すみれいろ / 光 → きんいろ。それぞれの rgb を 輝度 1 に
//   正規化したものを 掛け算 tint に する (輝度を 変えず 色相だけ 寄せる)。
//   新しい色相は 増やさない。
import * as THREE from 'three';
import { PAL } from './palette.js';

// 調整量 (「軽く」の 上限は test-post/test-palette が 検査する)
// 回 81 (I35 2周目): 点検写真 (play.png) で 画面が 霞んで 平坦に 見える
// のが 目立った → 「周辺減光を 一段 強める」+「軽い S 曲線の コントラスト」を
// 足した。fog と bloom が 全体を 平らに する のを 後処理で 戻す 位置付け。
// 数値は 全部 「軽く」の 上限の 内側 (vig ≤ 0.35・sat ≤ 1.15・tint ≤ 0.15・
// contrast ≤ 0.25) に 収める。
export const GRADE = {
  vignette: 0.30,   // 四隅が 30% 暗くなる (回 81: 0.24 → 0.30。中央は 触らない)
  vigInner: 0.55,   // 減光が 始まり始める 半径 (0=中央・1=四隅)
  vigOuter: 1.00,   // 減光が 満杯の 半径
  contrast: 0.20,   // S 曲線の 量 (回 81 新設。影を 深く・光を 明るく・
                    // 中間は 据え置き。彩度や tint と 重ねても 「軽く」の 範囲)
                    // 回 118 (I44): 0.16 → 0.20 — 霧と 露出の 変更と 一组で
                    // 影を 一段 深くして 道と 走り手の 輪郭を 戻す
                    // (上限 0.25 の 内側)。
  sat: 1.12,        // 彩度 +12% (回 47: 1.07 → 1.12。霞んだ 5 色を 5 色に。
                    // test-post/test-palette の 上限 1.15 の 内側)
  tintAmt: 0.09,    // 分割トーンの 量 (影/光 とも 9% まで)
};

// 回 184 (I49 3周目): 時間帯ごとの grade — 「明るい所と暗い所の差で
// 奥行きが分かる」を コースごとに 強める。applyStageMood が 空と 光を
// 切り替える のと 一緒に setCourseVisible から 呼ぶ (main.js)。
//   night/dawn: S 曲線と 周辺減光を 強めて 影を 深く — 光る物 (縁・門・
//     頭頂の 光球) と 照らされる面の 差が 広がる。
//   day: コントラストを 下げる — 太陽 3.50 の 上面が S 曲線の 上半分で
//     持ち上げられ 白飛び (輝度 ≥235) に ならなく なる 方向。
//   morning: 中間 — 開放感を 保ち つつ 輪郭は 残す。
//   dusk: GRADE の 既定と 同じ (R1 = かぜのたすきみち — 点検の 写真が
//     前々と 比べられる 形を 保つ。buildStage の 初期値と同じ 流儀)。
// 数値は 全部 「軽く」の 上限の 内側 (contrast ≤ 0.25・sat ≤ 1.15・
// vignette ≤ 0.35 かつ ≥ 0.1 — test-post/test-palette が 番人)。
export const MOOD_GRADE = {
  dusk: { contrast: GRADE.contrast, sat: GRADE.sat, vignette: GRADE.vignette },
  morning: { contrast: 0.17, sat: 1.14, vignette: 0.24 },
  night: { contrast: 0.25, sat: 1.10, vignette: 0.34 },
  day: { contrast: 0.15, sat: 1.15, vignette: 0.22 },
  dawn: { contrast: 0.22, sat: 1.12, vignette: 0.30 },
  // 回 205 (I41 4周目): 深夜 — 夜より一段 影を 深く (星と 月の 下)。
  //   彩度は 少し 下げる (紫砂の 単色系を すっきり させて 光る物と 月の 白を 立てる)。
  midnight: { contrast: 0.24, sat: 1.08, vignette: 0.33 },
};

// 未知の mood は dusk へ (applyStageMood と 同じ 安全側)。
export function moodGrade(mood) {
  return MOOD_GRADE[mood] || MOOD_GRADE.dusk;
}

// grade pass (ShaderPass) の uniform に 時間帯の 値を 書き込む。
// tint (すみれ/きんいろ) と vigInner/vigOuter は 全時間帯 で 据え置き —
// 色相は 増やさ ない (I04)。
export function applyMoodGrade(pass, mood) {
  const g = moodGrade(mood);
  pass.uniforms.uContrast.value = g.contrast;
  pass.uniforms.uSat.value = g.sat;
  pass.uniforms.uVignette.value = g.vignette;
}

function rgb01(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}
// 輝度 1 に 正規化した 掛け算 tint (r/l, g/l, b/l)
function lumTint(hex) {
  const [r, g, b] = rgb01(hex);
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return new THREE.Vector3(r / l, g / l, b / l);
}

export function makeGradeShader() {
  return {
    name: 'GradePass',
    uniforms: {
      tDiffuse: { value: null },
      uVignette: { value: GRADE.vignette },
      uVig: { value: new THREE.Vector2(GRADE.vigInner, GRADE.vigOuter) },
      uContrast: { value: GRADE.contrast },
      uSat: { value: GRADE.sat },
      uTintAmt: { value: GRADE.tintAmt },
      uShadowTint: { value: lumTint(PAL.violet) },  // すみれいろ = 影
      uHighTint: { value: lumTint(PAL.gold) },      // きんいろ = 光
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float uVignette;
      uniform vec2 uVig;
      uniform float uContrast;
      uniform float uSat;
      uniform float uTintAmt;
      uniform vec3 uShadowTint;
      uniform vec3 uHighTint;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(tDiffuse, vUv);
        vec3 col = tex.rgb;
        // 軽い コントラスト (S 曲線・回 81): fog と bloom が 全体を 平らに
        // する のを 戻す。col²(3-2col) は 0.5 の 周りで 影を 深く・光を 明るく
        // する 曲線。まず clamp (曲線は [0,1] の 外で 発散する — 表示そのもの
        // も 1 で 切れるので 損は ない)。
        col = clamp(col, 0.0, 1.0);
        col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);
        // 彩度 (軽く): 灰から 離す だけ。色相は 変えない。
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSat);
        // 分割トーン: 影は すみれ・光は きんいろ へ 掛け算で 寄せる。
        // smoothstep の 境界は 明示 (edge0 < edge1 — 回 14 の 規約)。
        vec3 tint = mix(uShadowTint, uHighTint, smoothstep(0.30, 0.80, l));
        col *= mix(vec3(1.0), tint, uTintAmt);
        // 周辺減光: 中央 (d≈0) は 1.0・四隅 (d=1) だけ uVignette 分 暗く。
        float d = length(vUv - 0.5) * 1.41421356;
        col *= 1.0 - uVignette * smoothstep(uVig.x, uVig.y, d);
        gl_FragColor = vec4(col, tex.a);
      }
    `,
  };
}