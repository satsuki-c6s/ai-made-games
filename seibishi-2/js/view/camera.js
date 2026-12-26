// カメラの置き場所とゆれ (010 で js/view.js から分けた。見た目は 1 字も変えない)。
// 始めの画面 ('title') と遊び ('play') の 2 つの置き方をここが持つ。
// createCameraRig(camera) → { sync(sim, now), setMode(mode) }。

import { shakeOn } from '../shake.js';   // 093h: 設定の «画面のゆれ» (js/settingsui.js が入れる)

export function createCameraRig(camera) {
  // 始めの画面のカメラ (A15): 遊びのカメラ (RULES 1) は変えない。始めの画面だけは
  // 引いて上げた姿勢にして、主人公とhorizon の工場と煙突が見える所に置く。
  // (RULES 9「始めの画面: 題・主人公・後ろに工場」を満たす為。遊びは 'play' のまま。)
  let camMode = 'play';
  function setMode(mode) { camMode = mode; }

  // まとめて倒しのゆれ (017): kick(力) で 0.22 秒、振幅 0.28 メートルから 0 へしぼむ。
  // 力は 0.28 まで。sync の now (秒) から残り時間を進める。
  let kickRemain = 0, kickAmp = 0, lastNow = 0;
  function kick(force) {
    kickAmp = Math.min(0.28, Math.max(0, force || 0));
    kickRemain = 0.22;
  }

  // sim の state からカメラの位置だけを決める。計算はしない (ゆれの乱数も view 側だけ)。
  function sync(sim, now) {
    const dt = Math.min(0.1, Math.max(0, now - lastNow));
    lastNow = now;
    if (kickRemain > 0) kickRemain = Math.max(0, kickRemain - dt);
    const px = sim.player.x, pz = sim.player.z;
    if (camMode === 'title') {
      // 021: 主人公が円の上を走って大群に追われる場面。カメラは主人公の
      // 進む先 6.2 メートル・円の外側へ 2.4 メートル・高さ 2.3。見る先は
      // 主人公の高さ 1.5 から進む方と逆へ 1.2 メートル (＋右へ少しずらして、
      // 主人公が画面の左下 3 分の 1 に大きく写る様に)。円の外側 (半径 17.5) に
      // いる為、柵 (庭の端) や建物にめりこまない。
      const f = sim.face;
      const fl = Math.hypot(f.x, f.z) || 1;
      const fx = f.x / fl, fz = f.z / fl;          // 進む向き (単位)
      const pl = Math.hypot(px, pz) || 1;
      const ox = px / pl, oz = pz / pl;            // 円の外側 (中心は原点)
      // 見る方向 (水平) d0 = -7.4f - 2.4o の右は (-d0z, d0x)。
      let rx = 7.4 * fz + 2.4 * oz, rz = -7.4 * fx - 2.4 * ox;
      const rl = Math.hypot(rx, rz) || 1;
      rx /= rl; rz /= rl;
      camera.position.set(px + fx * 6.2 + ox * 2.4, 2.3, pz + fz * 6.2 + oz * 2.4);
      camera.lookAt(px - fx * 1.2 + rx * 1.7, 1.5, pz - fz * 1.2 + rz * 1.7);
    } else {
      // カメラ: 主人公の位置 + (0, 17, 10) から (0, 0, -0.5) を見る。向きは変えない。
      camera.position.set(px, 17, pz + 10);
      // 鉄骨が落ちた時 0.1 秒ゆれる(RULES 10)。揺れは描画だけで計算に影響しない。
      // 揺りはしだいに弱まる(落ちた瞬間がいちばん大きい)。A07 2 周目: 小さなロールも足す。
      // 093h: 設定で «切» の時は、ゆれを足すここ 1 か所を止める (大きさは 0)。
      let shakeZ = 0, shakeX = 0;
      if (shakeOn()) {
        if (sim.shakeT > 0) {
          // A07 4 周目: 近い着地ほど強く揺れる (いちばん近い土けむりまでの距離で決める)。
          let near = 14;
          const du = sim.dust;
          if (du) {
            for (let i = 0; i < du.length; i++) {
              const ddx = du[i].x - px, ddz = du[i].z - pz;
              const dd = Math.sqrt(ddx * ddx + ddz * ddz);
              if (dd < near) near = dd;
            }
          }
          const a = (0.35 + 0.65 * Math.min(1, sim.shakeT / 0.1)) * (1 - 0.45 * Math.min(1, near / 12));
          camera.position.x += (Math.random() - 0.5) * 0.5 * a;
          camera.position.y += (Math.random() - 0.5) * 0.4 * a;
          shakeZ = (Math.random() - 0.5) * 0.02 * a;
          // A07 3 周目: 小さなピッチも足す (三軸のゆれ)。明るさに影響しない很小的な量。
          shakeX = (Math.random() - 0.5) * 0.012 * a;
        }
        // A01 6 周目: まとめ倒し (6 体以上の衝撃の輪・と大物) の很小的なゆれ。
        // 振幅は輪の残り秒の 2 乗でしぼむ (当たる瞬間がいちばん大きい)。乱数は view 側だけ。
        const kr = sim.killRings;
        if (kr) {
          for (let i = 0; i < kr.length; i++) {
            const r = kr[i];
            if (!r.boss && r.n < 6) continue;
            const u = Math.max(0, r.t) / r.t0;
            const amp = (r.boss ? 0.3 : 0.1 + Math.min(0.16, (r.n - 5) * 0.02)) * u * u;
            camera.position.x += (Math.random() - 0.5) * amp;
            camera.position.y += (Math.random() - 0.5) * amp * 0.6;
            shakeZ += (Math.random() - 0.5) * 0.01 * u;
          }
        }
        // まとめて倒し (017): kick のゆれ。振幅は残り秒で 0.28 メートルから 0 へ。
        if (kickRemain > 0) {
          const amp = kickAmp * (kickRemain / 0.22);
          camera.position.x += (Math.random() * 2 - 1) * amp;
          camera.position.y += (Math.random() * 2 - 1) * amp * 0.6;
        }
      }
      camera.lookAt(px, 0, pz - 0.5);
      if (shakeZ) camera.rotation.z += shakeZ;
      if (shakeX) camera.rotation.x += shakeX;
    }
  }

  return { sync, setMode, kick };
}