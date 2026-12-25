// overfx.js — 終わりのお菓子が上から順に少し灰色がかる 0.8 秒 (RULES 9・A11)。
// 絵だけ。遊びの logic は触らない。画面は暗くしない (お菓子が灰色になるだけ)。
// 灰色がかりは材質の色の変更 (material を 1 回 clone して、reset で元の色に戻す)。
import * as THREE from 'three';

export const OVER_WASH = 0.8;     // 全体の秒数 (RULES 9: 0.8 秒で灰色がかる)
export const OVER_STEP = 0.035;   // 段ごとのずれ (上の段から順に)
export const OVER_COL = 0.01;     // A11 3 周目: 列ごとのずれ (左から順に少し遅れて
                                  // 上的なめらかに。11 段 + 6 列でも 0.8 秒に収まる:
                                  // 0.385 + 0.06 + 0.35 = 0.795)
export const OVER_FADE = 0.35;    // 1 個のかかる時間
export const OVER_SINK = 0.06;    // A11 3 周目: 灰色がかると同時に少しだけ暗く沈む
                                  // (「灰色で元気がなくなる」絵。画面は暗くしない:
                                  //  お菓子 1 個の内の 6% だけ)
export const GRAY_HEX = 0x8f8a84; // 灰色
export const GRAY_K = 0.72;       // 「少し灰色」: 完全に灰にせず 72% だけ混ぜる

export function createOverFx({ candyLayer, boardY, cell, boardX = 0 }) {
  let prepped = false, t = -1;
  const items = []; // { mats, origs, delay } — 本体は material が 2 つ (前面・側面) の物がある (回 34)
  const gray = new THREE.Color(GRAY_HEX);

  // material を 1 回だけ clone する (clone は参照を共有する為、1 個を変えると
  // 全部変わる)。元の色を覚えて、reset で戻せる様に。
  function prep() {
    if (prepped) return;
    // A10 3 周目 (軽さ): 盤の上のお菓子 (visible な group) だけ。隠れた池の物は
    // material を clone しなくてよい (次回の start でまた clone する) —
    // 終わり 1 回あたりの clone の山 (お菓子 ~90 個分) が減る。
    for (const top of candyLayer.children) {
      if (!top.visible) continue;
      top.traverse(o => {
        if (!o.isMesh) return;
        // material が 1 つでも配列でも、全部 clone して分ける (共有 material の元は壊さない)。
        const wasArr = Array.isArray(o.material);
        const mats = (wasArr ? o.material : [o.material]).map(m => m.clone());
        o.material = wasArr ? mats : mats[0];
        const r = Math.round(11.5 - (o.position.y - boardY) / cell);
        const row = Math.max(0, Math.min(11, r));
        const col = Math.max(0, Math.min(6, Math.round((o.position.x - boardX) / cell - 0.5)));
        items.push({ mats, origs: mats.map(m => m.color.clone()), delay: (11 - row) * OVER_STEP + col * OVER_COL });
      });
    }
    prepped = true;
  }

  function apply() {
    for (const it of items) {
      const k = Math.max(0, Math.min(1, (t - it.delay) / OVER_FADE));
      const e = k * k * (3 - 2 * k); // やわらかくかかって、やわらかく止まる (線形ではない)
      const sink = 1 - OVER_SINK * e; // 3 周目: かかるほど少し沈む (端は 1)
      for (let i = 0; i < it.mats.length; i++) {
        it.mats[i].color.copy(it.origs[i]).lerp(gray, GRAY_K * e).multiplyScalar(sink);
      }
    }
  }

  return {
    // 終わりの瞬間に 1 回呼ぶ: 上の段から順に灰色がかり始める。
    start() { prep(); t = 0; apply(); },
    // 毎フレーム進める。灰色がかりが終わったフレームだけ true を返す
    // (終わりカードはそこから出す)。色は灰色のまま残す (次の始まりで reset)。
    update(dt) {
      if (t < 0) return false;
      t += dt;
      apply();
      if (t >= OVER_WASH) { t = -1; return true; }
      return false;
    },
    // 遊びの始めに呼ぶ: 元の色に戻す (前の回の灰色を残さない)。
    reset() {
      t = -1;
      for (const it of items) for (let i = 0; i < it.mats.length; i++) it.mats[i].color.copy(it.origs[i]);
      // A10 2 周目 (長く遊んでも): 次回の start で作り直す。
      // 前の回の終わりのあとに初めて盤に出るお菓子 (池の新しい追加) は、
      // 古い items が前の clone しか見ていない為、灰色がかりから漏れる。
      // 毎回 prep し直せば、その時に居る全部のお菓子がかる。
      // (古い clone は不要になる為、溜まらない。色は上で元に戻してある。)
      items.length = 0;
      prepped = false;
    },
  };
}
