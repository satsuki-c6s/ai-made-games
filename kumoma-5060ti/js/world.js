// 舞台: 浮かぶ島々・橋・道・雲の門・空の灯台・雲の海・滝・遠景
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from './palette.js';
import { canvasTex, grassTexture, soilTexture, rockTexture, plankTexture, pathTexture, stoneTexture, metalTexture, roughNoiseTexture, brushedRoughTexture, normalFromTexture } from './textures.js';

// ---- ステージごとの光の時間帯 (I35・I34 3 周目) ----
// ステージ 1 夜明け (青と金) / ステージ 2 昼の終わり (金と白い雲) / ステージ 3 夕焼けから宵 (橙と紫)。
// 空・霧・明かり・雲の海の色を applyStageLook が切り替える。どのステージも
// 遊ぶ画面の明るさの平均 40 以上 (雲の海の地の輝度は 60 以上を選ぶ)。
// 3 周目 (回 127): 地平の染みをステージごとの模様に変えた (夜明け = 金 → 紫の帯 → 金の地平 /
// 昼 = 白 → 淡い青 → 金の地平 / 宵 = 桃 → 紫 → 炉橙)。play 画面の背景は fog + 地平 + 雲の海
// なので、ここが時間帯の «色相» を持つ。さらに 霧の濃さ (near/far)・空の天頂の星・
// 雲の柱/海の光の帯/太陽の映りの tint・太陽の光輪の大きさ も表から切り替える。

// 雲の海の模様: 地の色 + 大きな光の团 (macro) + 暗い影の团 + 光を受ける团 3 色。
// macro は play の距離から読める «雲の团の集まり» の形を作る層 (globalAlpha で半分に)。
function makeSeaTex(pal) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = pal.base; g.fillRect(0, 0, w, h);
    // macro: 大きな柔らかい光の团 26 個 (半径 70〜140・alpha は半分の層)
    g.save(); g.globalAlpha = 0.55;
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 70 + Math.random() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, pal.light[i % 3]);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.restore();
    // 波のような筋 (回 141): 横に長い 楕円 (光 + 影) を 薄く 重ねる。上から 見た play 画面で
    // 雲の海が «一枚の 板» ではなく «流れる 雲の 波» として 読める 層 (macro の 下、光の 团の 上)。
    g.save(); g.globalAlpha = 0.5;
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 50 + Math.random() * 80;
      const dark = Math.random() < 0.45;
      g.save(); g.translate(x, y); g.rotate(Math.random() * Math.PI);
      g.scale(1, 0.16 + Math.random() * 0.1);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      cg.addColorStop(0, dark ? pal.shadow : pal.light[i % 3]);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
    g.restore();
    // 影 (暗い团)
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 24 + Math.random() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, pal.shadow);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // 光を受ける雲の団 (明るく柔らかく)
    for (let i = 0; i < 220; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 18 + Math.random() * 62;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const k = Math.random();
      gr.addColorStop(0, k < 0.5 ? pal.light[0] : k < 0.8 ? pal.light[1] : pal.light[2]);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }, [4, 4]);
}

// 雲の海のパレット (5 色の明度違いと金の光だけ・ART「色の出し方」)
const SEA_PALS = {
  // 夜明け: 桃金の海 (炉橙と桃雲の明度違い) + 金の光。影は紫がかった青 (夜明けの «青» を海にも出す)
  1: { base: '#d8b09a', shadow: 'rgba(148,116,138,0.36)', light: ['rgba(255,224,176,0.44)', 'rgba(242,192,176,0.40)', 'rgba(255,242,228,0.32)'] },
  // 昼の終わり: 白い金の海
  2: { base: '#e9dcc0', shadow: 'rgba(200,180,150,0.26)', light: ['rgba(255,250,238,0.45)', 'rgba(255,230,178,0.42)', 'rgba(244,248,252,0.35)'] },
  // 夕焼けから宵: 桃の海 + 紫の影 (宵の «紫» を海にも出す)
  3: { base: '#eaa88e', shadow: 'rgba(148,112,138,0.30)', light: ['rgba(255,214,175,0.55)', 'rgba(240,185,195,0.50)', 'rgba(255,240,225,0.40)'] },
};

// 夜明けの空 (NOTES の決まりの «暁藍 → 桃雲 → 炉橙» + 紫の帯): 金の地平 → 炉橙 →
// 桃雲 → 紫の帯 → 暁藍 → 深い暁藍の天頂。地平気味に横雲の筋 (金/桃 + 高い位置に紫)。
// 注意: CanvasTexture は flipY=true → canvas の上端が球の下 (地平より下) に対応する。
function makeDawnTex() {
  // 回 141: 128×512 → 256×1024 (横雲の 筋と 星が ぼやけず 読める 解像度)
  return canvasTex(256, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0.00, '#f4d8ac');  // 雲の海に溶ける (球の下) — 金の光
    gr.addColorStop(0.16, '#ffdca4');
    gr.addColorStop(0.28, '#ffb46e');  // 炉橙 (地平)
    gr.addColorStop(0.40, '#f0b9c3');  // 桃雲
    gr.addColorStop(0.52, '#9c86ad');  // 紫の帯
    gr.addColorStop(0.68, '#3a5f8f');  // 暁藍
    gr.addColorStop(1.00, '#27405f');  // 天頂 (深い暁藍)
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 地平気味に横雲の筋 (金の光 / 桃雲)
    for (let i = 0; i < 20; i++) {
      const x = Math.random() * w, y = h * (0.20 + Math.random() * 0.30);
      const r = w * (0.15 + Math.random() * 0.4);
      g.save(); g.translate(x, y); g.scale(1, 0.16);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      const warm = Math.random() < 0.65;
      cg.addColorStop(0, warm ? 'rgba(255,222,168,0.20)' : 'rgba(240,185,195,0.16)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
    // 紫の帯気上に薄い横雲の筋 6 本 (空の層が見える)
    for (let i = 0; i < 6; i++) {
      const x = Math.random() * w, y = h * (0.46 + Math.random() * 0.20);
      const r = w * (0.18 + Math.random() * 0.35);
      g.save(); g.translate(x, y); g.scale(1, 0.14);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      cg.addColorStop(0, 'rgba(214,190,220,0.12)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
    // 高い 巻雲 (回 141): 紫の 帯の 上の 薄い 筋 (最後の 光を 受ける 薄い 雲)。
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * w, y = h * (0.55 + Math.random() * 0.26);
      const r = w * (0.22 + Math.random() * 0.4);
      g.save(); g.translate(x, y); g.scale(1, 0.07);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      cg.addColorStop(0, 'rgba(255,226,190,0.10)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
    // 天頂の星 (夜明け: 太陽が出る前の最後の星)。flipY なので canvas の下端が天頂。
    // 回 141: 解像度が 2 倍になったので 星の 半径も 2 倍 (見かけの 大きさは unchanged)。
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * w, y = h * (0.70 + Math.random() * 0.29);
      const a = 0.22 + Math.random() * 0.5;
      g.fillStyle = `rgba(255,246,228,${a.toFixed(2)})`;
      g.beginPath(); g.arc(x, y, Math.random() < 0.18 ? 3.2 : 2.0, 0, 7); g.fill();
    }
  });
}

// 地平の染みの模様 (3 ステージ)。中心は透明 (雲の海模様が見え)・ふちはそのステージの
// fog 色に溶ける。夜明けは金の地平 → 紫の帯 → 金 (空の紫の帯を play 画面にも出す)。
// 3 周目 (回 127): 1 枚の模様を tint するのではなく 模様そのものをステージごとに持つ。
export const HORIZON_PALS = {
  1: [[0.00, 'rgba(255,226,176,0)'], [0.50, 'rgba(255,226,176,0.12)'], [0.75, 'rgba(156,134,173,0.34)'], [0.92, 'rgba(238,207,162,0.72)'], [1.00, 'rgba(238,207,162,0.80)']],
  2: [[0.00, 'rgba(255,250,238,0)'], [0.50, 'rgba(255,250,238,0.12)'], [0.75, 'rgba(174,203,230,0.30)'], [0.92, 'rgba(244,226,190,0.70)'], [1.00, 'rgba(244,226,190,0.78)']],
  3: [[0.00, 'rgba(255,214,180,0)'], [0.50, 'rgba(240,185,195,0.13)'], [0.75, 'rgba(201,143,160,0.36)'], [0.92, 'rgba(240,169,136,0.72)'], [1.00, 'rgba(240,169,136,0.80)']],
};
function makeHorizonTex(pal) {
  return canvasTex(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    for (const [o, c] of pal) gr.addColorStop(o, c);
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  });
}

// 昼の終わりの空 (金と白い雲): 明るい金の地平 → 淡い青 → 明るい青の天頂 + 白い雲の筋。
function makeDayTex() {
  // 回 141: 128×512 → 256×1024 (雲の 筋が ぼやけず 読める)
  return canvasTex(256, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0.00, '#f0e2c8');  // 雲の海に溶ける (球の下)
    gr.addColorStop(0.18, '#f8ecd2');
    gr.addColorStop(0.30, '#ffe8ae');  // 金 (地平)
    gr.addColorStop(0.42, '#f2ecdc');  // 淡い帯
    gr.addColorStop(0.55, '#d8e6f0');  // 淡い青
    gr.addColorStop(0.75, '#aecbe6');  // 明るい青
    gr.addColorStop(1.00, '#96bade');  // 天頂 (明るい青)
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 地平気味に白い雲の筋 (金の帯 + 白)
    for (let i = 0; i < 18; i++) {
      const x = Math.random() * w, y = h * (0.2 + Math.random() * 0.32);
      const r = w * (0.16 + Math.random() * 0.42);
      g.save(); g.translate(x, y); g.scale(1, 0.16);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      const warm = Math.random() < 0.5;
      cg.addColorStop(0, warm ? 'rgba(255,236,190,0.18)' : 'rgba(255,255,255,0.20)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
    // 高い 巻雲 (回 141): 青の 帯の 上の 白い 薄い 筋
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * w, y = h * (0.55 + Math.random() * 0.26);
      const r = w * (0.22 + Math.random() * 0.4);
      g.save(); g.translate(x, y); g.scale(1, 0.07);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      cg.addColorStop(0, 'rgba(255,255,255,0.12)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
  });
}

// ステージごとの光の時間帯の表 (空・霧・地平・明かり・太陽・雲の海・景色の tint)
// fogNear/fogFar: 霧の濃さ (夜明けは朝霧で近め・昼の終わり は晴れて遠め・宵は中間)。
// cloud/band/glint: 雲の柱・海の光の帯・太陽の映り (additive) の tint。sunScale: 太陽の光輪の大きさ。
const STAGE_LOOKS = {
  // 夜明け: 青と金
  1: { sky: 'dawn', fog: 0xeecfa2, fogNear: 95, fogFar: 470,
       hemiSky: 0x9db4dd, hemiGround: 0xd9b98e, hemiInt: 0.85,
       sunColor: 0xffe2b4, sunInt: 1.95, sunTint: 0xffe9c4, sunScale: 1.0, sea2: 0xc49a90,
       cloud: 0xf6e8da, band: 0xffe6b8, glint: 0xffe0b0, puff: 0xffe8ce },
  // 昼の終わり: 金と白い雲
  2: { sky: 'day', fog: 0xf4e2be, fogNear: 130, fogFar: 560,
       hemiSky: 0xbcd2ea, hemiGround: 0xe9dcc0, hemiInt: 0.9,
       sunColor: 0xfff2dc, sunInt: 2.05, sunTint: 0xfff8ec, sunScale: 0.8, sea2: 0xdcccae,
       cloud: 0xffffff, band: 0xfff4dc, glint: 0xfff2d8, puff: 0xfffef6 },
  // 夕焼けから宵: 橙と紫
  3: { sky: 'dusk', fog: 0xf0a988, fogNear: 110, fogFar: 520,
       hemiSky: 0x8f7fa8, hemiGround: 0xe8a988, hemiInt: 0.85,
       sunColor: 0xffd0a4, sunInt: 2.0, sunTint: 0xffd9b4, sunScale: 1.1, sea2: 0xc98f92,
       cloud: 0xffe2d0, band: 0xffd9a8, glint: 0xffcf9a, puff: 0xffd8c2 },
};
// 太陽の光輪の基準の大きさ (applyStageLook が sunScale で変える。updateScenery が読む)
const SUN_BASE = { x: 150, y: 95 };

export function buildWorld(scene, stage = 1) {
  const api = {};
  // この舞台の物 (島・道・門・灯台・滝・雲の房) は全部 root に入る。
  // ステージが変わったら古い root を dispose して作り直す (空・海・明かりは共有なので触らない)。
  const root = new THREE.Group();
  scene.add(root);
  api.group = root;
  api.stage = stage;

  // ---- ステージ 2 の舞台データ (別の並びの島 7・分岐道・空の道) ----
  // 道は 4 区間: 門の島→分岐岩 / 北枝 (北の島→合流の島) / 南枝 (南の島→合流の島) / 合流→灯台の島。
  // 経路 2 本 = [前 + 北枝 + 後] と [前 + 南枝 + 後]。敵はどちらか 1 本を通る。
  const STAGE2 = stage === 2 ? {
    isles: [
      { p: new THREE.Vector3(-38, 0, 10), r: 6.5 },   // 門の島
      { p: new THREE.Vector3(-25, 0.8, 5), r: 2.6 },  // 分岐の岩 (道が 2 本に分かれる所・記念碑を載せるので少し広め)
      { p: new THREE.Vector3(-15, 1.5, -5), r: 5.5 }, // 北の島 (北枝)
      { p: new THREE.Vector3(-13, 0.5, 15), r: 5.5 }, // 南の島 (南枝)
      { p: new THREE.Vector3(2, 1.8, 4), r: 5.5 },    // 合流の島
      { p: new THREE.Vector3(17, 1, -6), r: 5.5 },    // 島 D
      { p: new THREE.Vector3(30, 2.5, 6), r: 8 },     // 灯台の島
    ],
    segs: [
      // 0: 門の島 → 分岐の岩
      [[-39.5, 0.25, 10.5], [-36, 0.3, 9.2], [-32, 0.5, 7.6], [-28.5, 0.7, 6.2], [-25, 0.8, 5]],
      // 1: 分岐の岩 → 北の島 → 合流の島
      [[-25, 0.8, 5], [-22, 1.05, 1], [-18.5, 1.35, -2.5], [-15, 1.5, -5], [-9.5, 1.6, -5.5], [-4, 1.7, -1], [2, 1.8, 4]],
      // 2: 分岐の岩 → 南の島 → 合流の島
      [[-25, 0.8, 5], [-21.5, 0.7, 8.5], [-17, 0.55, 12], [-13, 0.5, 15], [-7, 0.7, 14], [-1.5, 1.2, 9], [2, 1.8, 4]],
      // 3: 合流の島 → 島 D → 灯台の島
      [[2, 1.8, 4], [7, 1.5, 0], [12, 1.2, -3], [17, 1, -6], [22, 1.4, -3], [26.5, 2, 2], [29, 2.75, 5.5]],
    ],
    routes: [[0, 1, 3], [0, 2, 3]],
    // 鳥の空の道: 門の島の上を高く飛び、島々の上を越えて灯台の島のそばへ
    bird: [[-42, 6.5, 12], [-32, 7.5, 5], [-20, 8.5, -5], [-6, 9, -3], [6, 8.5, 2], [16, 7.5, 2], [25.5, 6.8, 8.5]],
    slots: [
      [-35.5, 12], [-40.5, 8],           // 門の島
      [-17.5, -7.5], [-12.5, -2.5],      // 北の島
      [-15.8, 17.2], [-10, 17],          // 南の島
      [4.5, 6.5], [6.5, 4.5],            // 合流の島
      [15, -8.5], [19.5, -7.5],          // 島 D
      [25.5, 8.5], [34, 3], [30.5, 11],  // 灯台の島
    ],
    falls: [
      { i: 0, ang: 2.8 }, // 門の島
      { i: 2, ang: 4.2 }, // 北の島
      { i: 3, ang: 2.6 }, // 南の島
      { i: 5, ang: 3.5 }, // 島 D
      { i: 6, ang: 4.6 }, // 灯台の島
    ],
    lighthouse: new THREE.Vector3(30, 2.5, 6),
  } : null;

  // ---- ステージ 3 の舞台データ (長い列の島 8・長い道 1 本・空の道 2 本) ----
  // 道は 1 本の長い区間: 門の島 → 島 6 つ → 灯台の島 (S 字 curve・全長 ~130)。
  // 鳥の空の道は 2 本: 北の高道と南の低道 (どちらも門の島の上から灯台の島のそばへ)。
  const STAGE3 = stage === 3 ? {
    isles: [
      { p: new THREE.Vector3(-56, 0, -6), r: 6.5 },   // 門の島
      { p: new THREE.Vector3(-40, 1, 4), r: 5 },
      { p: new THREE.Vector3(-25, 0.5, -6), r: 5.5 },
      { p: new THREE.Vector3(-10, 1.5, 4), r: 5 },
      { p: new THREE.Vector3(5, 0.5, -7), r: 5.5 },
      { p: new THREE.Vector3(20, 1.5, 1), r: 5 },
      { p: new THREE.Vector3(34, 1, -7), r: 5 },
      { p: new THREE.Vector3(49, 2.5, 2), r: 8 },     // 灯台の島
    ],
    segs: [
      // 1 本の長い区間。道の y は島の草より 0.25 高い (ステージ 1〜2 と同じ)
      [[-59, 0.25, -8], [-56, 0.25, -6], [-51, 0.5, -2], [-45, 0.9, 2], [-40, 1.25, 4],
       [-34, 1.0, 1], [-30, 0.85, -3], [-25, 0.75, -6], [-19, 1.1, -2], [-14, 1.45, 1],
       [-10, 1.75, 4], [-4, 1.4, 0], [1, 1.0, -4], [5, 0.75, -7], [11, 1.1, -4],
       [16, 1.45, -1], [20, 1.75, 1], [26, 1.5, -2], [30, 1.35, -5], [34, 1.25, -7],
       [39, 1.6, -4], [44, 2.2, 0], [47, 2.6, 2]],
    ],
    routes: [[0]],
    // 鳥の空の道 2 本: 北の高道 / 南の低道 (高さが違う 2 本)
    birds: [
      [[-60, 7, -8], [-48, 8, -2], [-34, 9, -8], [-18, 9.5, -4], [-2, 9, -8], [14, 8.5, -3], [30, 8, -8], [45, 7, -2]],
      [[-58, 6.5, -2], [-44, 7.5, 8], [-28, 8, 6], [-12, 8.5, 10], [4, 8, 5], [20, 7.5, 8], [36, 7, 4], [47, 6.5, 6]],
    ],
    slots: [
      [-53.5, -9.5], [-58.5, -3],          // 門の島
      [-38, 7], [-43.5, 6.5],              // 島 2
      [-23, -10], [-26.5, -2.5],           // 島 3
      [-7.5, 6.5], [-12.5, 6.5],           // 島 4
      [8, -10], [2.5, -10],                // 島 5
      [22.5, 3.5],                         // 島 6
      [36.5, -9.5],                        // 島 7
      [45.5, 5.5], [52.5, 4], [46, -1.5], // 灯台の島
    ],
    // 滝の角度は道から離れる様に計算する (bestFallAngle)
    falls: [{ i: 0 }, { i: 2 }, { i: 4 }, { i: 6 }, { i: 7 }],
    lighthouse: new THREE.Vector3(49, 2.5, 2),
  } : null;

  // ---- 素材 (canvas 模様は textures.js・ART「質感」) ----
  // 材質ごとに roughness と metalness を変える。金属 (brassMat) は PMREM の環境 map で映り込む (main.js)。
  const roughTex = roughNoiseTexture();
  const brushRough = brushedRoughTexture();
  const grassTex = grassTexture([3, 3]);
  const rockTex = rockTexture([2, 2]);
  // 石畳の道: repeat [1,2] で石は約 0.5m 角 (前の回の [1,6] はノイズ用だった間隔)
  const pathTex = pathTexture([1, 2]);
  // I31 3 周目: 同じ canvas の明度から法線模様を作る (ひび・板目・目地が光で読める)。
  // normalScale は控えめ (0.45〜0.7) で「模様を深くしない」。roughnessMap で面ごとの揺らぎ。
  const NS = (s) => new THREE.Vector2(s, s);
  const rockNrm = normalFromTexture(rockTex, 1.0);
  const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, normalMap: normalFromTexture(grassTex, 0.8), normalScale: NS(0.5), roughnessMap: roughTex, roughness: 0.96, metalness: 0 });
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, normalMap: rockNrm, normalScale: NS(0.7), roughnessMap: roughTex, roughness: 0.92, metalness: 0.02 });
  const pathMat = new THREE.MeshStandardMaterial({ map: pathTex, normalMap: normalFromTexture(pathTex, 0.9), normalScale: NS(0.6), roughnessMap: roughTex, roughness: 0.88, metalness: 0.02 });
  const metalTex = metalTexture();
  const brassMat = new THREE.MeshStandardMaterial({ color: C.brass, map: metalTex, normalMap: normalFromTexture(metalTex, 0.5), normalScale: NS(0.3), roughnessMap: brushRough, metalness: 0.85, roughness: 0.34, envMapIntensity: 2.8 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: rockTex, normalMap: rockNrm, normalScale: NS(0.6), color: 0xbfae9a, roughnessMap: roughTex, roughness: 0.88, metalness: 0.02 });
  // 島の土の層 (鉄岩の明度違い)
  const soilTex = soilTexture([2, 2]);
  const soilMat = new THREE.MeshStandardMaterial({ map: soilTex, normalMap: normalFromTexture(soilTex, 0.8), normalScale: NS(0.6), roughnessMap: roughTex, roughness: 0.95, metalness: 0 });
  // 橋の木の板 (明るい鉄岩色の木理 + 板目 + 節 + 釘頭)
  const plankTex = plankTexture([1, 1]);
  const plankMat = new THREE.MeshStandardMaterial({ map: plankTex, normalMap: normalFromTexture(plankTex, 0.9), normalScale: NS(0.7), roughnessMap: roughTex, roughness: 0.85, metalness: 0 });
  // 置き場の台 (明るい石)
  const padTex = stoneTexture([1, 1]);
  const padMat = new THREE.MeshStandardMaterial({ map: padTex, normalMap: normalFromTexture(padTex, 0.7), normalScale: NS(0.45), color: 0xd8ccb8, roughnessMap: roughTex, roughness: 0.9, metalness: 0.02 });
  // 草の間の小さな花 (桃雲・5 色のうち)
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf0b9c3, roughness: 0.9, metalness: 0 });

  // ---- 環境 (空・太陽・明かり・霧・雲の海・地平): 1 度だけ作ってステージ間で共有する ----
  let sea1, sea2;
  const amb = scene.userData.__ambient;
  if (amb) {
    sea1 = amb.sea1; sea2 = amb.sea2;
  } else {
  // 空 (グラデーション)
  // 注意: CanvasTexture は flipY=true → canvas の上端が球の下 (地平より下) に対応する。
  // 天頂の暁藍は canvas の下端に置く。
  // 回 141: 128×512 → 256×1024 (横雲の 筋と 星が ぼやけず 読める)
  const skyTex = canvasTex(256, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0.00, '#e8b49a');  // 雲の海に溶ける (球の下)
    gr.addColorStop(0.18, '#ffc9a0');
    gr.addColorStop(0.30, '#ff8a4a');  // 炉橙 (地平)
    gr.addColorStop(0.42, '#f0b9c3');  // 桃雲
    gr.addColorStop(0.55, '#8f7fa8');  // 紫の帯
    gr.addColorStop(0.75, '#3a5f8f');  // 暁藍
    gr.addColorStop(1.00, '#2c4a72');  // 天頂 (深い暁藍)
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 地平気味に横雲の筋 (桃雲/白)
    for (let i = 0; i < 16; i++) {
      const x = Math.random() * w, y = h * (0.22 + Math.random() * 0.3);
      const r = w * (0.15 + Math.random() * 0.4);
      g.save(); g.translate(x, y); g.scale(1, 0.16);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      const warm = Math.random() < 0.6;
      cg.addColorStop(0, warm ? 'rgba(255,217,200,0.14)' : 'rgba(240,185,195,0.12)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
    // 高い 巻雲 (回 141): 紫の 帯の 上の 薄い 桃の 筋 (宵の 光を 受ける)
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * w, y = h * (0.55 + Math.random() * 0.26);
      const r = w * (0.22 + Math.random() * 0.4);
      g.save(); g.translate(x, y); g.scale(1, 0.07);
      const cg = g.createRadialGradient(0, 0, 0, 0, 0, r);
      cg.addColorStop(0, 'rgba(255,214,190,0.10)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.restore();
    }
    // 天頂の星 (夕焼けから宵: 宵の最初の星。canvas の下端が天頂)
    // 回 141: 解像度が 2 倍になったので 星の 半径も 2 倍 (見かけの 大きさは unchanged)。
    for (let i = 0; i < 30; i++) {
      const x = Math.random() * w, y = h * (0.74 + Math.random() * 0.25);
      const a = 0.16 + Math.random() * 0.3;
      g.fillStyle = `rgba(255,244,232,${a.toFixed(2)})`;
      g.beginPath(); g.arc(x, y, Math.random() < 0.15 ? 3.0 : 1.8, 0, 7); g.fill();
    }
  });
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(800, 32, 24),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(sky);

  // 太陽の光輪
  const sunTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,240,210,0.95)');
    gr.addColorStop(0.25, 'rgba(255,180,110,0.55)');
    gr.addColorStop(1, 'rgba(255,140,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  // 太陽の光輪と核: 遊ぶ/タイトル カメラ (pitch 0.72・fov 50) は地平より下しか映さず、
  // 画の上ふちは水平より約 16° 下にある。 elev 33° の光輪はどんな画にも入らなかったため、
  // 地平の帯 (雲の海が溶ける所) に「雲の海に沈む太陽」として置く。平行光 (影) の向きは変えない。
  const VIEW_AZ = Math.atan2(-15.2, -35.9); // デフォルトカメラ (yaw 0.4・dist 52) から舞台中心への方位
  const sunAz = VIEW_AZ + 0.45;
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, fog: false, depthWrite: false }));
  sun.scale.set(150, 95, 1);
  sun.position.set(11.2 + Math.sin(sunAz) * 150, -10.5, 34.9 + Math.cos(sunAz) * 150);
  scene.add(sun);
  // 太陽の核 (光輪の中の小さい明るい面・地平に座る太陽の faces を持たせる)
  const sunCoreTex = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,246,228,0.95)');
    gr.addColorStop(0.5, 'rgba(255,205,150,0.5)');
    gr.addColorStop(1, 'rgba(255,170,110,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunCoreTex, fog: false, depthWrite: false, transparent: true, opacity: 0.9,
  }));
  sunCore.scale.set(46, 46, 1);
  sunCore.position.copy(sun.position);
  scene.add(sunCore);

  // ---- 明かり ----
  const hemi = new THREE.HemisphereLight(0x9db4dd, 0xe8a988, 0.85); // 暁藍の空 + 桃雲の海 (applyStageLook がステージごとに変える)
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffd9b0, 2.0);
  sunLight.position.set(120, 90, -70);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const sc = sunLight.shadow.camera;
  sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 20; sc.far = 320;
  sunLight.shadow.bias = -0.0004;
  // 柔らかい 影 (回 141): この three ビルドの PCF は shadow.radius で vogel disk 5 tap の
  // 広がり を 取る (mapSize 2048 の texel 比)。radius 4.5 で 影の ふちが 約 0.3 m ぼやけ、
  // 島が 雲の海に 落とす 影が «柔らかい» として 読める (ART「柔らかい 影」)。
  sunLight.shadow.radius = 4.5;
  scene.add(sunLight);
  // 霧は地平の炉橙〜桃に揃える (雲の海と空が同じ色で溶ける)
  scene.fog = new THREE.Fog(0xf0a988, 110, 520);

  // ---- 雲の海 ----
  // 初期の模様は夕焼けのパレット (ステージ 3 の色)。applyStageLook がステージごとに
  // 模様と色を差し替える ( sea1 は repeat [4,4]・sea2 は [7,7] の clone)。
  const seaTex = makeSeaTex(SEA_PALS[3]);
  const seaMat = new THREE.MeshStandardMaterial({ map: seaTex, roughness: 1, color: 0xffffff });
  sea1 = new THREE.Mesh(new THREE.CircleGeometry(700, 48), seaMat);
  sea1.rotation.x = -Math.PI / 2; sea1.position.y = -18;
  sea1.receiveShadow = true; // 島影が雲の海に落ちる (太陽の平行光)
  sea2 = new THREE.Mesh(new THREE.CircleGeometry(700, 48), seaMat.clone());
  sea2.material.map = seaTex.clone(); sea2.material.map.repeat.set(7, 7); sea2.material.map.needsUpdate = true;
  sea2.rotation.x = -Math.PI / 2; sea2.position.y = -27; sea2.material.color.set(0xc98f92); // 奥は紫寄り
  scene.add(sea1, sea2);

  // 地平の染み: 雲の海の上有 transparent な円盤。中心は透明 (雲模様が見え)、
  // 遠ざかるほどそのステージの時間帯の色 (夜明け 金→紫→金 / 昼 白→淡い青→金 /
  // 宵 桃→紫→炉橙) へ fog と同じ色で溶ける。模様は applyStageLook がステージごとに差し替える。
  const horizon = new THREE.Mesh(new THREE.CircleGeometry(690, 64),
    new THREE.MeshBasicMaterial({ map: makeHorizonTex(HORIZON_PALS[3]), transparent: true, depthWrite: false }));
  horizon.rotation.x = -Math.PI / 2; horizon.position.y = -17.4;
  scene.add(horizon);
  // ---- 景色の 2 周目 (回 75): 雲の柱・鳥の群れ・太陽の海の映り・流れる光の帯 ----
  // 全部 ambiant (ステージ間で共有)。updateScenery を api.animate から毎フレーム呼ぶ
  // (飾りなのでポーズ中やタイトルでも実時間で動く)。camera は smoke のように無い事がある。
  const _sq = new THREE.Quaternion(), _se = new THREE.Euler(),
    _sm = new THREE.Matrix4(), _sp = new THREE.Vector3(), _ss = new THREE.Vector3();
  // 雲の柱の模様: 縦に並んだ柔らかな雲の团
  const colTex = canvasTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 5; i++) {
      const x = 64 + (Math.random() - 0.5) * 30, y = 26 + i * 19 + (Math.random() - 0.5) * 8;
      const r = 22 + Math.random() * 16;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,240,226,0.5)');
      gr.addColorStop(0.6, 'rgba(244,214,204,0.2)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.save(); g.translate(x, y); g.scale(1, 0.75); g.translate(-x, -y);
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
    }
  });
  // 雲の柱: 雲の海から立ちのぼる縦の柱 (6 本 × 4 層 = 24 枚のビルボード・draw call 1)
  const COL_MAX = 24;
  const colGeo = new THREE.PlaneGeometry(1, 1);
  const colFade = new THREE.InstancedBufferAttribute(new Float32Array(COL_MAX), 1);
  colFade.setUsage(THREE.DynamicDrawUsage);
  colGeo.setAttribute('aFade', colFade);
  const colMat = new THREE.MeshBasicMaterial({ map: colTex, transparent: true, depthWrite: false, color: 0xfff2e2 });
  colMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
  };
  const colMesh = new THREE.InstancedMesh(colGeo, colMat, COL_MAX);
  colMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  colMesh.frustumCulled = false;
  colMesh.renderOrder = 2;
  scene.add(colMesh);
  const colParts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 1.15;
    const dist = 150 + Math.random() * 150;
    const x0 = Math.cos(a) * dist, z0 = Math.sin(a) * dist;
    const baseY = -16.5, span = 24 + Math.random() * 8;
    const w = 13 + Math.random() * 9, h = 9 + Math.random() * 5;
    const speed = 0.014 + Math.random() * 0.008; // 1 回の立ちのぼり 40〜70 秒 (ゆっくり)
    for (let k = 0; k < 4; k++) {
      colParts.push({ x0, z0, baseY, span, w, h, speed, off: (k / 4 + Math.random() * 0.12) % 1, ph: Math.random() * 7 });
    }
  }
  // 鳥の群れ (飾り・敵ではない): 遠くをゆっくり円周飞行する暗いシルエット。
  // 体 (ダートの 4 三角形) + 羽 2 枚 (aWing の符号で逆向きに回す羽ばたきシェーダー)。
  const FLOCK_MAX = 11;
  const flockGeo = (() => {
    const pos = [], wing = [];
    const nose = [0, 0, 0.95], tail = [0, 0.06, -0.85], l = [-0.2, 0, -0.12], r = [0.2, 0, -0.12], keel = [0, -0.15, -0.25];
    const tri = (a, b, c, w) => { pos.push(...a, ...b, ...c); wing.push(w, w, w); };
    tri(nose, l, tail, 0); tri(nose, tail, r, 0);
    tri(tail, keel, l, 0); tri(tail, r, keel, 0);
    tri([-0.12, 0.02, 0.3], [-0.12, 0.02, -0.28], [-1.05, 0.06, 0.02], -1);
    tri([0.12, 0.02, 0.3], [0.12, 0.02, -0.28], [1.05, 0.06, 0.02], 1);
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g2.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
    g2.computeVertexNormals();
    return g2;
  })();
  const flockPhase = new THREE.InstancedBufferAttribute(new Float32Array(FLOCK_MAX), 1);
  flockPhase.setUsage(THREE.DynamicDrawUsage);
  flockGeo.setAttribute('aPhase', flockPhase);
  const flockUniforms = { uTime: { value: 0 } };
  const flockMat = new THREE.MeshBasicMaterial({ color: 0x4a4038, side: THREE.DoubleSide });
  flockMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = flockUniforms.uTime;
    sh.vertexShader = 'attribute float aWing;\nattribute float aPhase;\nuniform float uTime;\n' + sh.vertexShader;
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
	if (aWing != 0.0) {
		float ang = sin(uTime * 5.5 + aPhase) * 0.7 * aWing;
		float cA = cos(ang), sA = sin(ang);
		vec3 pivot = vec3(aWing * 0.12, 0.02, 0.0);
		vec3 rel = transformed - pivot;
		transformed.x = pivot.x + rel.x * cA - rel.y * sA;
		transformed.y = pivot.y + rel.x * sA + rel.y * cA;
	}`);
  };
  const flockMesh = new THREE.InstancedMesh(flockGeo, flockMat, FLOCK_MAX);
  flockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flockMesh.frustumCulled = false;
  scene.add(flockMesh);
  const flock = [];
  for (let i = 0; i < FLOCK_MAX; i++) {
    flockPhase.setX(i, Math.random() * Math.PI * 2);
    flock.push({
      a0: (i / FLOCK_MAX) * Math.PI * 2 + Math.random() * 0.5,
      w: 0.03 + Math.random() * 0.018, // 1 周 2〜3 分 (ゆっくり飛ぶ)
      r: 88 + Math.random() * 40,
      y: 10 + Math.random() * 9,
      s: 1.7 + Math.random() * 0.9,
      ph: Math.random() * 7,
    });
  }
  flockPhase.needsUpdate = true;
  // 太陽の雲の海への映り: 太陽の真下の海に長い加算合成の面 (ゆっくり揺らめく)
  const glintTex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,236,200,0.85)');
    gr.addColorStop(0.45, 'rgba(255,196,140,0.35)');
    gr.addColorStop(1, 'rgba(255,170,110,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const glintGeo = new THREE.PlaneGeometry(1, 1); glintGeo.rotateX(-Math.PI / 2);
  const glintMat = new THREE.MeshBasicMaterial({
    map: glintTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, color: 0xffd9a8, opacity: 0.12,
  });
  const sunGlint = new THREE.Mesh(glintGeo, glintMat);
  sunGlint.position.set(11.2 + Math.sin(sunAz) * 92, -17.2, 34.9 + Math.cos(sunAz) * 92);
  sunGlint.rotation.y = sunAz; // 長い軸 (ローカル z) を太陽の向きへ
  sunGlint.scale.set(34, 1, 130);
  sunGlint.renderOrder = 2;
  scene.add(sunGlint);
  // 雲の海を流れる光の帯 (光を受けて動く)
  const bandTex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,232,196,0.5)');
    gr.addColorStop(0.6, 'rgba(250,214,180,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const seaBandGeo = new THREE.PlaneGeometry(1, 1); seaBandGeo.rotateX(-Math.PI / 2);
  const seaBandMat = new THREE.MeshBasicMaterial({
    map: bandTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, color: 0xffe2b8, opacity: 0.06,
  });
  const seaBand = new THREE.Mesh(seaBandGeo, seaBandMat);
  seaBand.position.set(-40, -17.3, 60);
  seaBand.scale.set(190, 1, 120);
  seaBand.renderOrder = 2;
  scene.add(seaBand);
  const seaBandBase = seaBand.position.clone();
  // ---- 雲の海に 漂う 生きた 雲の 層 (回 141) ----
  // 雲の海は 平らな 円盤なので 遠くから 見ると «一枚の 板» に見える。その 上に 光を 受ける
  // 雲の 団 (上が 暖かい 白・下が 冷たい 影) を ビルボードで 一層 置く。ゆっくり 流れ、
  // 場の 端では フェードして 入れ替わる (wrap の 瞬間が 見えない)。島は depthTest で 隠し、
  // 遠い 団は 霧に 溶ける (fog on)。draw call +1 (InstancedMesh・44 枚 = 88 三角形)。
  const PUFF_MAX = 44;
  const PUFF_HALF = 360; // 場の 半分 (wrap の 境界)
  const puffTex = canvasTex(128, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // 下の 冷たい 影の 団 → 上の 暖かい 光を 受ける 団 (光の 受ける 面が 上にある 雲)
    const blob = (x, y, r, warm) => {
      const gr = g.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
      if (warm) {
        gr.addColorStop(0, 'rgba(255,252,246,0.85)');
        gr.addColorStop(0.65, 'rgba(250,238,228,0.42)');
      } else {
        gr.addColorStop(0, 'rgba(224,210,222,0.55)');
        gr.addColorStop(0.65, 'rgba(208,194,210,0.30)');
      }
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.save(); g.translate(x, y); g.scale(1, 0.62); g.translate(-x, -y);
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
    };
    blob(w * 0.50, h * 0.64, w * 0.24, false);
    blob(w * 0.36, h * 0.48, w * 0.28, true);
    blob(w * 0.64, h * 0.52, w * 0.24, true);
  });
  const puffGeo = new THREE.PlaneGeometry(1, 1);
  const puffFade = new THREE.InstancedBufferAttribute(new Float32Array(PUFF_MAX), 1);
  puffFade.setUsage(THREE.DynamicDrawUsage);
  puffGeo.setAttribute('aFade', puffFade);
  const puffMat = new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, depthWrite: false, color: 0xffffff });
  puffMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
  };
  const puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, PUFF_MAX);
  puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  puffMesh.frustumCulled = false;
  puffMesh.renderOrder = 2;
  scene.add(puffMesh);
  const puffParts = [];
  for (let i = 0; i < PUFF_MAX; i++) {
    const a = Math.random() * Math.PI * 2;
    const rr = 40 + Math.sqrt(Math.random()) * 300; // 40..340 (島の 真下は 空ける)
    const dir = a + (Math.random() - 0.5) * 0.8; // ほぼ 接線方向へ 流れる
    const sp = 0.5 + Math.random() * 0.7; // 0.5〜1.2 m/s (雲の海の 模様と 同じくらいの ゆっくり)
    puffParts.push({
      x: Math.cos(a) * rr, z: Math.sin(a) * rr,
      vx: Math.cos(dir) * sp, vz: Math.sin(dir) * sp,
      y: -15.8 + Math.random() * 2.2, // -15.8..-13.6 (sea1 の 上・島の 岩の 底より 上)
      w: 22 + Math.random() * 26, h: 7 + Math.random() * 6,
      ph: Math.random() * 7, bob: 0.25 + Math.random() * 0.3,
    });
  }
  // 毎フレームの更新 (飾り: 実時間 t とカメラだけを読む)
  const updateScenery = function (t, camera) {
    // 太陽の呼吸: 光輪がゆっくり膨らむ・縮む
    const pulse = 1 + Math.sin(t * 0.33) * 0.045;
    sun.scale.set(SUN_BASE.x * pulse, SUN_BASE.y * pulse, 1);
    // 太陽の映り: ゆっくり揺らめく
    glintMat.opacity = Math.max(0.06, 0.13 + 0.035 * Math.sin(t * 0.5) + 0.02 * Math.sin(t * 0.83 + 1.7));
    sunGlint.scale.set(34 * (1 + 0.06 * Math.sin(t * 0.42)), 1, 130 * (1 + 0.05 * Math.sin(t * 0.31 + 0.8)));
    // 流れる光の帯: ゆっくり drifted + 揺らめく
    seaBand.position.x = seaBandBase.x + Math.sin(t * 0.013) * 90;
    seaBand.position.z = seaBandBase.z + Math.cos(t * 0.011) * 70;
    seaBandMat.opacity = 0.055 + 0.02 * Math.sin(t * 0.21 + 2);
    // 雲の柱: 立ちのぼって消える (位相は t の関数なのでポーズ中も続く)
    let n = 0;
    for (const c of colParts) {
      const k = ((t * c.speed + c.off) % 1 + 1) % 1;
      const y = c.baseY + k * c.span;
      const aIn = Math.min(1, k * 4), aOut = Math.min(1, (1 - k) * 2.5);
      colFade.setX(n, 0.32 * aIn * aOut);
      const s = c.w * (0.75 + k * 0.5);
      const x = c.x0 + Math.sin(t * 0.05 + c.ph) * 5;
      const z = c.z0 + Math.cos(t * 0.043 + c.ph) * 4;
      if (camera) _sq.copy(camera.quaternion); else _sq.identity();
      _sm.compose(_sp.set(x, y, z), _sq, _ss.set(s, c.h * (0.85 + k * 0.35), 1));
      colMesh.setMatrixAt(n, _sm);
      n++;
    }
    colMesh.instanceMatrix.needsUpdate = true;
    colFade.needsUpdate = true;
    // 雲の 層: ゆっくり 流れて 場の 端で フェード (wrap の 瞬間が 見えない) + 上下に ゆらぐ
    let pn = 0;
    for (const c of puffParts) {
      let x = c.x + c.vx * t, z = c.z + c.vz * t;
      x = ((x + PUFF_HALF) % (2 * PUFF_HALF) + 2 * PUFF_HALF) % (2 * PUFF_HALF) - PUFF_HALF;
      z = ((z + PUFF_HALF) % (2 * PUFF_HALF) + 2 * PUFF_HALF) % (2 * PUFF_HALF) - PUFF_HALF;
      const kx = (x + PUFF_HALF) / (2 * PUFF_HALF), kz = (z + PUFF_HALF) / (2 * PUFF_HALF);
      const ex = Math.min(1, Math.min(kx, 1 - kx) / 0.10);
      const ez = Math.min(1, Math.min(kz, 1 - kz) / 0.10);
      puffFade.setX(pn, 0.5 * ex * ez * (0.8 + 0.2 * Math.sin(t * 0.07 + c.ph)));
      const y = c.y + Math.sin(t * 0.05 + c.ph) * c.bob;
      const s = c.w * (1 + 0.05 * Math.sin(t * 0.04 + c.ph * 2));
      if (camera) _sq.copy(camera.quaternion); else _sq.identity();
      _sm.compose(_sp.set(x, y, z), _sq, _ss.set(s, c.h, 1));
      puffMesh.setMatrixAt(pn, _sm);
      pn++;
    }
    puffMesh.instanceMatrix.needsUpdate = true;
    puffFade.needsUpdate = true;
    // 鳥の群れ: ゆっくり円周飞行 + 羽ばたき (uTime) + 内向きに少し傾く
    flockUniforms.uTime.value = t;
    n = 0;
    for (const b of flock) {
      const th = b.a0 + t * b.w;
      const R = b.r + Math.sin(t * 0.07 + b.ph) * 6;
      const x = Math.cos(th) * R;
      const z = Math.sin(th) * R;
      const y = b.y + Math.sin(t * 0.11 + b.ph) * 1.6;
      const yaw = Math.atan2(-Math.sin(th), Math.cos(th)); // 進行方向 (円接線)
      _se.set(0.06 * Math.sin(t * 0.09 + b.ph), yaw, 0.14, 'YXZ');
      _sq.setFromEuler(_se);
      _sm.compose(_sp.set(x, y, z), _sq, _ss.set(b.s, b.s, b.s));
      flockMesh.setMatrixAt(n, _sm);
      n++;
    }
    flockMesh.instanceMatrix.needsUpdate = true;
  };
  scene.userData.__ambient = { sea1, sea2, sky, horizon, hemi, sunLight, sun, sunCore, duskTex: skyTex, seaTexs: {}, seaTexsDeep: {}, horizonTexs: {}, colMesh, flockMesh, sunGlint, seaBand, puffMesh, updateScenery };
  }

  // ---- ステージごとの光の時間帯 ----
  // ステージ 1 夜明け (青と金) / ステージ 2 昼の終わり (金と白い雲) /
  // ステージ 3 夕焼けから宵 (橙と紫)。空・霧・地平・明かり・太陽・雲の海を替える。
  // play 画面は見下ろしで空の球が見えないので、地平の円盤の染みと fog の色も
  // 一緒に替えて、遊びの画面でも時間帯の違いが見える様に。
  function applyStageLook(stg) {
    const a = scene.userData.__ambient;
    if (!a) return;
    const L = STAGE_LOOKS[stg] || STAGE_LOOKS[1];
    // 空 (模様はステージごとに 1 度だけ作って缓存)
    if (L.sky === 'dawn' && !a.dawnTex) a.dawnTex = makeDawnTex();
    if (L.sky === 'day' && !a.dayTex) a.dayTex = makeDayTex();
    a.sky.material.map = L.sky === 'dawn' ? a.dawnTex : L.sky === 'day' ? a.dayTex : a.duskTex;
    a.sky.material.needsUpdate = true;
    // 霧 (色 + 濃さ: 夜明けは朝霧で近め・昼の終わり は晴れて遠め・宵は中間) と地平の染み
    scene.fog.color.set(L.fog);
    scene.fog.near = L.fogNear;
    scene.fog.far = L.fogFar;
    if (!a.horizonTexs[stg]) a.horizonTexs[stg] = makeHorizonTex(HORIZON_PALS[stg]);
    a.horizon.material.map = a.horizonTexs[stg];
    a.horizon.material.needsUpdate = true;
    // 明かり (半球光 + 平行光) と太陽の光輪/核
    a.hemi.color.set(L.hemiSky);
    a.hemi.groundColor.set(L.hemiGround);
    a.hemi.intensity = L.hemiInt;
    a.hemiBaseInt = L.hemiInt; // bossMood (I42) の基準の強さ
    a.sunLight.color.set(L.sunColor);
    a.sunLight.intensity = L.sunInt;
    a.sunBaseInt = L.sunInt;
    a.sun.material.color.set(L.sunTint);
    a.sunCore.material.color.set(L.sunTint);
    SUN_BASE.x = 150 * L.sunScale; SUN_BASE.y = 95 * L.sunScale;
    // 景色の tint (雲の柱・海の光の帯・太陽の映り): 時間帯の光を飾りにも乗せる
    a.colMesh.material.color.set(L.cloud);
    a.seaBand.material.color.set(L.band);
    a.sunGlint.material.color.set(L.glint);
    a.puffMesh.material.color.set(L.puff); // 雲の 層の tint (時間帯の 光を 受ける 色)
    // 雲の海 (模様 + 奥の層の色)。sea2 は sea1 と同じ模様の clone (repeat [7,7])。
    if (!a.seaTexs[stg]) {
      a.seaTexs[stg] = makeSeaTex(SEA_PALS[stg]);
      const deep = a.seaTexs[stg].clone();
      deep.repeat.set(7, 7);
      deep.needsUpdate = true;
      a.seaTexsDeep[stg] = deep;
    }
    sea1.material.map = a.seaTexs[stg];
    sea2.material.map = a.seaTexsDeep[stg];
    sea2.material.color.set(L.sea2);
  }
  applyStageLook(stage);

  // ---- 道 (曲線) (橋や島の装飾がこの曲線に従う) ----
  // ステージ 1: 道 1 本。ステージ 2: 4 区間を 2 経路に組み合わせる (分岐道)。
  const CTRL1 = [
    [-38, 0.25, -9.5], [-33, 0.25, -7], [-28, 0.5, -3.5], [-22, 1.0, 0.5],
    [-15, 1.75, 5], [-11, 1.75, 2.5], [-6, 1.3, -1.5], [0.5, 0.8, -5.5],
    [5, 0.75, -7], [11, 0.9, -5], [16, 1.5, -1.5], [21, 2.2, 1], [26, 2.75, 3],
  ].map(a => new THREE.Vector3(...a));
  const SEG_CTRL = stage === 2 ? STAGE2.segs.map(cs => cs.map(a => new THREE.Vector3(...a)))
    : stage === 3 ? STAGE3.segs.map(cs => cs.map(a => new THREE.Vector3(...a))) : [CTRL1];
  const SEG_N = stage === 1 ? 400 : stage === 3 ? 320 : 160; // サンプリング密度 (ステージ 1 は元の 400 のまま)
  const segs = SEG_CTRL.map(ctrl => {
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'catmullrom', 0.25);
    const pts = curve.getSpacedPoints(SEG_N);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + pts[i].distanceTo(pts[i - 1]);
    return { pts, cum, len: cum[cum.length - 1], spans: [] };
  });
  // 経路 = 区間の合成 (継ぎ目の点は重複させない)。各経路は自分の PTS/CUM を持つ。
  const ROUTE_SEGS = stage === 2 ? STAGE2.routes : [[0]];
  const routes = ROUTE_SEGS.map(idxs => {
    const pts = [], cum = [0];
    for (const si of idxs) {
      const seg = segs[si];
      for (let i = (pts.length ? 1 : 0); i < seg.pts.length; i++) pts.push(seg.pts[i]);
    }
    for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + pts[i].distanceTo(pts[i - 1]);
    return { pts, cum, len: cum[cum.length - 1] };
  });
  const pathLen = routes[0].len;

  api.routeCount = routes.length;
  api.pathLen = pathLen;
  api.pathLenFor = (route = 0) => (routes[route] || routes[0]).len;
  api.sample = function (d, outPos, outDir, route = 0) {
    const R = routes[route] || routes[0];
    d = Math.max(0, Math.min(R.len - 0.001, d));
    let i = 1;
    while (i < R.cum.length - 1 && R.cum[i] < d) i++;
    const t = (d - R.cum[i - 1]) / (R.cum[i] - R.cum[i - 1]);
    outPos.lerpVectors(R.pts[i - 1], R.pts[i], t);
    if (outDir) outDir.subVectors(R.pts[i], R.pts[i - 1]).normalize();
    return outPos;
  };
  // 区間内のサンプリング (橋・道のリボン・装飾の作り方に使う)
  function sampleSeg(seg, d, outPos, outDir) {
    d = Math.max(0, Math.min(seg.len, d));
    let i = 1;
    while (i < seg.cum.length - 1 && seg.cum[i] < d) i++;
    const t = (d - seg.cum[i - 1]) / (seg.cum[i] - seg.cum[i - 1]);
    outPos.lerpVectors(seg.pts[i - 1], seg.pts[i], t);
    if (outDir) outDir.subVectors(seg.pts[i], seg.pts[i - 1]).normalize();
    return outPos;
  }

  // ---- 島 (草の上面 + 土の層 + 細って消える岩の底) ----
  // 箱ではなく、角度ごとにゆがめた重ね岩。静的な geometry は最後にまとめて描く。
  // 置き場の座標は島の作り方 (草のうねりの平坦化) でも使うのでここで先に置く。
  const slotAnchors = stage === 2 ? STAGE2.slots : stage === 3 ? STAGE3.slots : [
    [-33, -5], [-38.5, -11],       // 門の島
    [-17, 2.5], [-12.5, 7],        // 島 2
    [3, -10], [8, -4.5],           // 島 3
    [23, 6.5], [29.5, 0.5], [31, 6], // 灯台の島
  ];
  const ISLES = stage === 2 ? STAGE2.isles : stage === 3 ? STAGE3.isles : [
    { p: new THREE.Vector3(-36, 0, -8), r: 7 },   // 門の島
    { p: new THREE.Vector3(-15, 1.5, 5), r: 6 },
    { p: new THREE.Vector3(5, 0.5, -7), r: 6.5 },
    { p: new THREE.Vector3(27, 2.5, 3), r: 8 },   // 灯台の島
  ];
  const grassGeos = [], soilGeos = [], rockGeos = [], flowerGeos = [];
  // 草のうねりを平坦にする所 (置き場 / 門 / 灯台の台座): 足の下からうねりが出ない。
  const FLATS = [];
  for (const [fx, fz] of slotAnchors) FLATS.push({ x: fx, z: fz, r: 1.9 });
  {
    const g0 = segs[0].pts[0];
    FLATS.push({ x: g0.x, z: g0.z, r: 3.2 });
    const lp = ISLES[ISLES.length - 1].p;
    FLATS.push({ x: lp.x, z: lp.z, r: 4.2 });
  }
  // 草の上面の高さ (位置の滑らかな関数 → シームが割れない)。ふちでは 0 に収束
  // (スカートと土の層がつながる)。平坦化の所では 0 に寄せる。
  function topBump(x, z, seed, r) {
    const s1 = seed * 2.3, s2 = seed * 4.1;
    const d = Math.hypot(x, z) / r;
    const t = Math.max(0, Math.min(1, (d - 0.7) / 0.3));
    let b = (1 - t * t * (3 - 2 * t)) * (0.17 * Math.sin(x * 0.5 + s1) * Math.cos(z * 0.44 + s2)
      + 0.08 * Math.sin(x * 1.1 + s2) * Math.sin(z * 0.9 + s1));
    for (const f of FLATS) {
      const fd = Math.hypot(x - f.x, z - f.z);
      if (fd < f.r) { const ft = fd / f.r; b *= ft * ft * (3 - 2 * ft); }
    }
    return b;
  }
  // 草の上面: 極座標の円盤 (内輪あり → うねりが読める) + 開いた円柱のスカート
  function topDisc(r, seed, seg, rings) {
    const pos = [], uv = [], idx = [];
    for (let ri = 0; ri <= rings; ri++) {
      const rr = (ri / rings) * r;
      for (let si = 0; si <= seg; si++) {
        const a = (si / seg) * Math.PI * 2;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        pos.push(x, topBump(x, z, seed, r), z);
        uv.push(x / (2 * r) + 0.5, z / (2 * r) + 0.5);
      }
    }
    for (let ri = 0; ri < rings; ri++) {
      for (let si = 0; si < seg; si++) {
        const a = ri * (seg + 1) + si, b = a + seg + 1;
        if (ri === 0) idx.push(a, b + 1, b);
        else idx.push(a, b + 1, b, a, a + 1, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // 角度の関数で半径をゆがめる (シームの頂点が同じ角度なので割れない)
  function radialNoise(geo, seed, amt) {
    const pos = geo.attributes.position;
    const s1 = seed * 1.7, s2 = seed * 3.1, s3 = seed * 5.3;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const k = 1 + amt * (Math.sin(a * 3 + s1) * 0.5 + Math.sin(a * 7 + s2) * 0.3 + Math.sin(a * 11 + s3) * 0.2);
      pos.setX(i, x * k); pos.setZ(i, z * k);
    }
    geo.computeVertexNormals();
    return geo;
  }
  function makeIslandGeos(r, seed) {
    const grass = [], soil = [], rock = [];
    // 草の上面 (ふちをゆがめ + うねり) とスカート (土の層へつながる)
    const top = topDisc(r, seed, 28, 5);
    radialNoise(top, seed, 0.1);
    grass.push(top);
    const skirt = new THREE.CylinderGeometry(r, r * 0.97, 1.4, 28, 1, true);
    skirt.translate(0, -0.7, 0);
    radialNoise(skirt, seed, 0.1);
    grass.push(skirt);
    // 草の房 (うねった面に座める)。13 → 18 房 (I04 4周目: 上面が草として読める量)
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.25 + Math.random() * 0.6);
      const tx = Math.cos(a) * rr, tz = Math.sin(a) * rr;
      const t = new THREE.ConeGeometry(0.13 + Math.random() * 0.08, 0.3 + Math.random() * 0.2, 5);
      t.translate(tx, topBump(tx, tz, seed, r) + 0.14, tz);
      grass.push(t);
    }
    // 桃雲の小さな花 (5 色のうち・小さな面だけ)
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.3 + Math.random() * 0.5);
      const fx = Math.cos(a) * rr, fz = Math.sin(a) * rr;
      const f = new THREE.IcosahedronGeometry(0.06 + Math.random() * 0.04, 0);
      f.translate(fx, topBump(fx, fz, seed, r) + 0.16, fz);
      flowerGeos.push(f);
    }
    // ふちの苔の斑 (I04 4周目): 草のふちとスカートのあいだに土色の薄い斑。
    // 「草 → 土 → 岩」の段が上面のふちから読める。うねりより少し下 (草にめり込まない)。
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = r * (0.78 + Math.random() * 0.08);
      const mx = Math.cos(a) * rr, mz = Math.sin(a) * rr;
      const m = new THREE.CylinderGeometry(r * (0.1 + Math.random() * 0.08), r * (0.14 + Math.random() * 0.08), 0.1, 9);
      m.translate(mx, topBump(mx, mz, seed, r) - 0.07, mz);
      soil.push(m);
    }
    // 草の上の小さな石の群れ (I04 4周目): 2 群れ (2〜3 個)。上面が «草と土と石» として読める
    for (let c = 0; c < 2; c++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.3 + Math.random() * 0.4);
      const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
      const n = 2 + (c % 2);
      for (let i = 0; i < n; i++) {
        const sx = cx + (Math.random() - 0.5) * 0.7, sz = cz + (Math.random() - 0.5) * 0.7;
        const s = 0.14 + Math.random() * 0.18;
        const st = new THREE.DodecahedronGeometry(s, 0);
        st.rotateX(Math.random() * 3); st.rotateY(Math.random() * 3);
        st.translate(sx, topBump(sx, sz, seed, r) + s * 0.3, sz);
        rock.push(st);
      }
    }
    // 土の斑 (草から土が見える所)
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.2 + Math.random() * 0.4);
      const px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
      const s = new THREE.CylinderGeometry(r * (0.14 + Math.random() * 0.1), r * (0.18 + Math.random() * 0.12), 0.08, 10);
      s.translate(px, topBump(px, pz, seed, r) + 0.02, pz);
      soil.push(s);
    }
    // 土の層 (草と岩のあいだ)
    const soilG = new THREE.CylinderGeometry(r * 0.97, r * 0.84, 1.0, 24, 1);
    radialNoise(soilG, seed + 1, 0.12);
    soilG.translate(0, -1.9, 0);
    soil.push(soilG);
    // 岩の底: ゆがめた岩を重ねて細って雲の海へ消える (I04 4周目)。
    // 段ごとに違う角度へ回す (radialNoise の位相がずれる → 重ね岩の輪郭が揃わない)・
    // 中心は深いほど少しずらす (積み重ねが傾く)。先は海より下へ沈む。
    let y = -2.4;
    const layers = [[0.86, 0.66, 0.55, 18], [0.66, 0.42, 0.5, 16], [0.42, 0.2, 0.55, 12], [0.2, 0.1, 0.55, 12], [0.1, 0.0, 0.6, 10]];
    for (let li = 0; li < layers.length; li++) {
      const [r0, r1, h, seg] = layers[li];
      const g = new THREE.CylinderGeometry(r * r0, r * r1, r * h, seg, 2);
      radialNoise(g, seed + y, 0.22);
      g.rotateY(seed * 1.7 + li * 0.9); // 段ごとに Noise の向きを変える (重ね岩が揃わない)
      const off = r * 0.02 * li; // 深いほど中心をずらす (傾き・半径に対して小さく保つ)
      g.translate(Math.sin(seed * 2.9 + li * 1.7) * off, y - r * h / 2, Math.cos(seed * 3.7 + li * 2.3) * off);
      rock.push(g);
      y -= r * h;
    }
    // はみ出す岩の板 (I04 4周目): 側面の途中に大きな岩 3 枚を埋め込む。
    // 円錐の滑らかな輪郭を切り、横から見た時に «重ねた岩» として読める。
    for (let i = 0; i < 3; i++) {
      const a = seed * 2.1 + i * 2.4;
      const s = new THREE.DodecahedronGeometry(r * 0.2, 0);
      s.scale(1.5, 0.75, 1.0);
      s.rotateY(a * 1.3); s.rotateZ(Math.sin(a) * 0.5);
      s.translate(Math.cos(a) * r * 0.52, -2.4 - r * (0.5 + i * 0.45), Math.sin(a) * r * 0.52);
      rock.push(s);
    }
    // 縦の岩のヒレ (島の側面に垂れる岩の筋)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + seed;
      const f = new THREE.DodecahedronGeometry(r * 0.17, 0);
      f.scale(0.55, 2.3, 0.55);
      f.rotateZ(Math.cos(a) * 0.3); f.rotateX(-Math.sin(a) * 0.3);
      f.translate(Math.cos(a) * r * 0.48, -2.4 - r * (0.5 + i * 0.22), Math.sin(a) * r * 0.48);
      rock.push(f);
    }
    // 垂れ岩の団 (3 → 5)
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = new THREE.DodecahedronGeometry(r * (0.1 + Math.random() * 0.12), 0);
      d.translate(Math.cos(a) * r * (0.25 + Math.random() * 0.3),
        y + r * (0.3 + Math.random() * 0.8), Math.sin(a) * r * (0.25 + Math.random() * 0.3));
      rock.push(d);
    }
    // ふちの石
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.7 + Math.random() * 0.22);
      const s = 0.28 + Math.random() * 0.45;
      const st = new THREE.DodecahedronGeometry(s, 0);
      st.rotateX(Math.random() * 3); st.rotateY(Math.random() * 3);
      st.translate(Math.cos(a) * rr, s * 0.35, Math.sin(a) * rr);
      rock.push(st);
    }
    return { grass, soil, rock };
  }
  function addIsle(p, r, seed) {
    const { grass, soil, rock } = makeIslandGeos(r, seed);
    for (const g of grass) { g.translate(p.x, p.y, p.z); grassGeos.push(g); }
    for (const g of soil) { g.translate(p.x, p.y, p.z); soilGeos.push(g); }
    for (const g of rock) { g.translate(p.x, p.y, p.z); rockGeos.push(g); }
  }
  for (const isle of ISLES) addIsle(isle.p, isle.r, isle.r * 1.3);
  // 遠景の島 (同じ mesh にまとめて入れる)。位置と半径は記録する (回 75: 遠景の滝の置き場所に使う)
  const farIsl = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.7;
    const dist = 130 + Math.random() * 140;
    const p = new THREE.Vector3(Math.cos(a) * dist - 5, -6 + Math.random() * 8, Math.sin(a) * dist);
    const r = 3 + Math.random() * 5;
    farIsl.push({ p, r });
    addIsle(p, r, i * 2.7 + 1);
  }

  // ---- 橋 (木の板の橋: 床は道の曲線に従い、道が橋の上を通る。板は明るい鉄岩色の木理) ----
  const bridgeGeos = [];
  {
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
    const Z = new THREE.Vector3(0, 0, 1);
    const XA = new THREE.Vector3(1, 0, 0);
    function beam(from, to, thick) {
      const dv = new THREE.Vector3().subVectors(to, from);
      const len = dv.length();
      if (len < 0.01) return;
      const g = new THREE.BoxGeometry(thick, thick, len);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, dv.normalize()));
      g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      bridgeGeos.push(g);
    }
    // 区間 seg の [d0, d1] に橋を作る (床 + 支柱 + 手すり + 通し梁 + 支柱 + 床下のアーチ + 橋台)。
    // スパンは seg.spans に入る (装飾の除外用)。
    function buildBridge(seg, d0, d1) {
      seg.spans.push([d0, d1]);
      // 床 (板目のリボン。前の回より少し広くして板が通し梁まで張り出す)
      const N = Math.max(8, Math.round((d1 - d0) / 0.5));
      const pos = [], uv = [], idx = [];
      const W = 1.6; // 床は支柱より少し張り出す (板が梁まで乗る、I04 4周目)
      for (let i = 0; i <= N; i++) {
        const d = d0 + (i / N) * (d1 - d0);
        sampleSeg(seg, d, p, dir);
        side.crossVectors(up, dir).normalize();
        pos.push(p.x - side.x * W, p.y + 0.05, p.z - side.z * W);
        pos.push(p.x + side.x * W, p.y + 0.05, p.z + side.z * W);
        const v = (d - d0) / 1.6;
        uv.push(0, v, 1, v);
        if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const deck = new THREE.BufferGeometry();
      deck.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      deck.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      deck.setIndex(idx);
      deck.computeVertexNormals();
      bridgeGeos.push(deck);
      // 支柱と手すり (2 本) + 通し梁 + 横渡り + 床下のアーチ
      const prev = { l: null, r: null, sl: null, sr: null, c: null, bl: null, br: null };
      let pi = 0;
      for (let d = d0 + 0.8; d <= d1 - 0.4; d += 2.2, pi++) {
        sampleSeg(seg, d, p, dir);
        side.crossVectors(up, dir).normalize();
        const pts = {}, base = {};
        for (const s of [-1, 1]) {
          const bx = p.x + side.x * s * 1.52, bz = p.z + side.z * s * 1.52;
          const post = new THREE.BoxGeometry(0.22, 0.72, 0.22); // 支柱を太く (I04 4周目)
          post.translate(bx, p.y + 0.36, bz);
          bridgeGeos.push(post);
          const cap = new THREE.ConeGeometry(0.17, 0.15, 4); // 支柱の冠 (四すい・頂が読める)
          cap.rotateY(Math.PI / 4);
          cap.translate(bx, p.y + 0.79, bz);
          bridgeGeos.push(cap);
          const key = s === -1 ? 'l' : 'r';
          pts[key] = new THREE.Vector3(bx, p.y + 0.72, bz);
          base[key] = new THREE.Vector3(bx, p.y + 0.14, bz);
        }
        for (const key of ['l', 'r']) {
          if (prev[key]) {
            beam(prev[key], pts[key], 0.13); // 上の手すり (太く)
            // 下の手すり はロープのように垂らす (I04 4周目): 真ん中を 0.1 落とした 2 区間
            const a0 = prev[key].clone().setY(prev[key].y - 0.32);
            const a1 = pts[key].clone().setY(pts[key].y - 0.32);
            const mid = a0.clone().add(a1).multiplyScalar(0.5); mid.y -= 0.1;
            beam(a0, mid, 0.08); beam(mid, a1, 0.08);
          }
          // 斜めの支え (I04 4周目): 一方の支柱の根元から隣の支柱の頂へ。向きはスパンごとに
          // 交互 → 横から見た時に «橋の truss» として読める (細い格子ではなく)。
          const pb = prev[key === 'l' ? 'bl' : 'br'];
          if (pb) {
            if (pi % 2 === 0) beam(pb, pts[key], 0.08);
            else beam(base[key], prev[key], 0.08);
          }
        }
        // 通し梁 (床の下の両ふち: 横から見た時に橋が 1 本の梁で読める)
        for (const s of [-1, 1]) {
          const key = s === -1 ? 'sl' : 'sr';
          const cp = new THREE.Vector3(p.x + side.x * s * 1.42, p.y + 0.02, p.z + side.z * s * 1.42);
          if (prev[key]) beam(prev[key], cp, 0.13);
          prev[key] = cp;
        }
        // 横渡り (床の下・支柱の上を横断)
        const cross = new THREE.BoxGeometry(3.3, 0.12, 0.2);
        cross.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(XA, side));
        cross.translate(p.x, p.y - 0.06, p.z);
        bridgeGeos.push(cross);
        // 床下のアーチ (支柱のあいだに垂れた曲線の支え)
        const c2 = new THREE.Vector3(p.x, p.y - 0.02, p.z);
        if (prev.c) {
          const mid = prev.c.clone().add(c2).multiplyScalar(0.5);
          mid.y = p.y - 0.55;
          beam(prev.c, mid, 0.11);
          beam(mid, c2, 0.11);
        }
        prev.c = c2;
        prev.l = pts.l; prev.r = pts.r;
        prev.bl = base.l; prev.br = base.r;
      }
      // 橋台 (両ふちの石の山: 橋が浮かないで石に座る。道の両ふちの外に置く)
      for (const [dd, sgn] of [[d0, -1], [d1, 1]]) {
        sampleSeg(seg, dd + sgn * 0.7, p, dir);
        side.crossVectors(up, dir).normalize();
        for (const s of [-1, 1]) {
          const sz = 0.4 + Math.random() * 0.25;
          const st = new THREE.DodecahedronGeometry(sz, 0);
          st.rotateX(Math.random() * 3); st.rotateY(Math.random() * 3);
          st.translate(p.x + side.x * s * 1.15, p.y + 0.1, p.z + side.z * s * 1.15);
          rockGeos.push(st);
        }
        const ub = new THREE.DodecahedronGeometry(0.62, 0);
        ub.rotateX(Math.random() * 3);
        ub.translate(p.x, p.y - 0.45, p.z);
        rockGeos.push(ub);
      }
    }
    function addBridge(a, b) {
      // ステージ 1: 道全体を 1 本の曲線として走査 (元のそのまま)
      const seg = segs[0];
      let d0 = -1, d1 = -1;
      for (let i = 0; i < seg.pts.length; i++) {
        const da = Math.hypot(seg.pts[i].x - a.p.x, seg.pts[i].z - a.p.z);
        const db = Math.hypot(seg.pts[i].x - b.p.x, seg.pts[i].z - b.p.z);
        if (d0 < 0) { if (da > a.r * 0.95) d0 = seg.cum[i]; }
        else if (db < b.r * 0.95) { d1 = seg.cum[i]; break; }
      }
      if (d0 < 0 || d1 <= d0) return;
      buildBridge(seg, d0, d1);
    }
    function addBridgeSeg(seg, a, b) {
      // ステージ 2: 区間内で「島 a に入る → 出る → 島 b に入る」を走査する
      // (区間は島をまたいでいるので、先頭からただ「a の外」を探すと島の上まで橋になる)
      let d0 = -1, d1 = -1, inA = false;
      for (let i = 0; i < seg.pts.length; i++) {
        const da = Math.hypot(seg.pts[i].x - a.p.x, seg.pts[i].z - a.p.z);
        const db = Math.hypot(seg.pts[i].x - b.p.x, seg.pts[i].z - b.p.z);
        if (d0 < 0) {
          if (da <= a.r * 0.95) inA = true;
          else if (inA) d0 = seg.cum[i];
        } else if (d1 < 0 && db < b.r * 0.95) { d1 = seg.cum[i]; break; }
      }
      if (d0 < 0 || d1 <= d0) return;
      buildBridge(seg, d0, d1);
    }
    if (stage === 2) {
      addBridgeSeg(segs[0], ISLES[0], ISLES[1]); // 門の島 → 分岐の岩
      addBridgeSeg(segs[1], ISLES[1], ISLES[2]); // 分岐の岩 → 北の島
      addBridgeSeg(segs[1], ISLES[2], ISLES[4]); // 北の島 → 合流の島
      addBridgeSeg(segs[2], ISLES[1], ISLES[3]); // 分岐の岩 → 南の島
      addBridgeSeg(segs[2], ISLES[3], ISLES[4]); // 南の島 → 合流の島
      addBridgeSeg(segs[3], ISLES[4], ISLES[5]); // 合流の島 → 島 D
      addBridgeSeg(segs[3], ISLES[5], ISLES[6]); // 島 D → 灯台の島
    } else if (stage === 3) {
      // ステージ 3: 1 本の長い区間に島が 8 つ並ぶ。addBridgeSeg は「島 a に入る →
      // 出る → 島 b に入る」を区間内で走査するので、島と島の間の橋だけができる。
      for (let i = 0; i < ISLES.length - 1; i++) addBridgeSeg(segs[0], ISLES[i], ISLES[i + 1]);
    } else {
      addBridge(ISLES[0], ISLES[1]);
      addBridge(ISLES[1], ISLES[2]);
      addBridge(ISLES[2], ISLES[3]);
    }
  }

  // 道のリボン (区間ごとに 1 枚)
  function buildRibbon(seg) {
    const N = stage === 1 ? 240 : Math.max(24, Math.round(seg.len * 2.6));
    const W = 1.0;
    const pos = [], uv = [], idx = [];
    const p = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= N; i++) {
      const d = (i / N) * seg.len;
      sampleSeg(seg, d, p, dir);
      side.crossVectors(up, dir).normalize();
      pos.push(p.x - side.x * W, p.y + 0.07, p.z - side.z * W);
      pos.push(p.x + side.x * W, p.y + 0.07, p.z + side.z * W);
      uv.push(0, i / N * 20, 1, i / N * 20);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const ribbon = new THREE.Mesh(geo, pathMat);
    ribbon.receiveShadow = true;
    root.add(ribbon);
  }
  for (const seg of segs) buildRibbon(seg);

  // ---- 土の道の床 (I04 3 周目): 島の上の石の道の下に、側面スカート付きの土の床 ----
  // 橋の上 (spans) では置かない (床がすでに土の床の役割)。道の両ふちから土が読める。
  {
    const p = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const seg of segs) {
      const inSpan = (d) => seg.spans.some(([a, b]) => d > a - 0.6 && d < b + 0.6);
      let d = 1.5;
      while (d < seg.len - 1.5) {
        if (inSpan(d)) { d += 0.5; continue; }
        let d1 = d;
        while (d1 < seg.len - 1.5 && !inSpan(d1 + 0.5)) d1 += 0.5;
        // trough: 上面 (W 1.5) + 両ふちのスカート (草まで下りて浮かない)
        const N = Math.max(2, Math.round((d1 - d) / 0.5));
        const pos = [], uv = [], idx = [];
        const W = 1.5;
        for (let i = 0; i <= N; i++) {
          const dd = d + (i / N) * (d1 - d);
          sampleSeg(seg, dd, p, dir);
          side.crossVectors(up, dir).normalize();
          const yT = p.y + 0.04, yB = p.y - 0.3; // 道の y は草より 0.25 高い → スカートは草に届く
          pos.push(p.x - side.x * W, yT, p.z - side.z * W); // lt
          pos.push(p.x - side.x * W, yB, p.z - side.z * W); // lb
          pos.push(p.x + side.x * W, yT, p.z + side.z * W); // rt
          pos.push(p.x + side.x * W, yB, p.z + side.z * W); // rb
          const v = dd / 1.6;
          uv.push(0, v, 0, v, 1, v, 1, v);
          if (i < N) {
            const k = i * 4;
            // 上面 (上向き)
            idx.push(k, k + 6, k + 2, k, k + 4, k + 6);
            // 左スカート (+side の外側)
            idx.push(k, k + 1, k + 5, k, k + 5, k + 4);
            // 右スカート (-side の外側)
            idx.push(k + 2, k + 6, k + 3, k + 2, k + 7, k + 6);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        soilGeos.push(geo);
        d = d1 + 0.5;
      }
    }
  }

  // ---- 道の装飾: 両ふちの石と小さな灯 (敵の通る道が一目で分かるように) ----
  const postGeos = [], orbGeos = [];
  // 道の灯 (I07 2 周目: 2.4→2.6 で輝度 0.96→1.04。ブルームの halo が道の筋として読める量)
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffc9a0, emissive: C.ember, emissiveIntensity: 2.6 });
  // 道の灯の柱は石の柱 (I04 4周目): 鉄岩の明度違い。島の素材 (石) と揃える
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6b5d51, roughness: 0.95 });
  {
    const p = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let k = 0;
    for (const seg of segs) {
      const inSpan = (d) => seg.spans.some(([a, b]) => d > a - 0.5 && d < b + 0.5);
      // ふちの石 (橋の上は支柱があるので置かない)
      for (let d = 2; d < seg.len - 2; d += 2.4) {
        if (inSpan(d)) continue;
        sampleSeg(seg, d, p, dir);
        side.crossVectors(up, dir).normalize();
        for (const s of [-1, 1]) {
          if (Math.random() < 0.14) continue; // 空缺 22% → 14% (I04 4周目: 道の両ふちが連続して読める)
          const sz = 0.14 + Math.random() * 0.16;
          const g = new THREE.DodecahedronGeometry(sz, 0);
          g.rotateX(Math.random() * 3); g.rotateY(Math.random() * 3);
          g.translate(p.x + side.x * s * (1.15 + Math.random() * 0.25), p.y - 0.1,
            p.z + side.z * s * (1.15 + Math.random() * 0.25));
          rockGeos.push(g);
        }
      }
      // 小さな灯 (両ふちに交互)
      for (let d = 5; d < seg.len - 3; d += 7) {
        sampleSeg(seg, d, p, dir);
        side.crossVectors(up, dir).normalize();
        const s = (k % 2 === 0) ? 1 : -1; k++;
        const lx = p.x + side.x * s * 1.5, lz = p.z + side.z * s * 1.5;
        const post = new THREE.CylinderGeometry(0.05, 0.07, 1.2, 6);
        post.translate(lx, p.y + 0.35, lz);
        postGeos.push(post);
        const orb = new THREE.SphereGeometry(0.14, 8, 8);
        orb.translate(lx, p.y + 0.98, lz);
        orbGeos.push(orb);
      }
    }
  }

  // ---- 空の道 (ステージ 2: 1 本 / ステージ 3: 鳥が使う 2 本) ----
  // 薄い桃の光のリボン + 途中の小さな灯 (道の灯と同じ mesh にまとめて描く) で
  // 「鳥の通る空の道」が一目で分かるようにする。
  // ステージ 3 は 2 本: 北の高道と南の低道 (高さが違う 2 本が別々のルートを引く)。
  const BIRD_CTRL = stage === 2 ? [STAGE2.bird] : stage === 3 ? STAGE3.birds : [];
  api.birdPaths = [];
  for (const birdCtrl of BIRD_CTRL) {
    const bcurve = new THREE.CatmullRomCurve3(birdCtrl.map(a => new THREE.Vector3(...a)), false, 'catmullrom', 0.25);
    const bpts = bcurve.getSpacedPoints(200);
    const bcum = [0];
    for (let i = 1; i < bpts.length; i++) bcum[i] = bcum[i - 1] + bpts[i].distanceTo(bpts[i - 1]);
    const blen = bcum[bcum.length - 1];
    const birdPath = {
      len: blen,
      sample(d, outPos, outDir) {
        d = Math.max(0, Math.min(blen - 0.001, d));
        let i = 1;
        while (i < bcum.length - 1 && bcum[i] < d) i++;
        const t = (d - bcum[i - 1]) / (bcum[i] - bcum[i - 1]);
        outPos.lerpVectors(bpts[i - 1], bpts[i], t);
        if (outDir) outDir.subVectors(bpts[i], bpts[i - 1]).normalize();
        return outPos;
      },
    };
    api.birdPaths.push(birdPath);
    {
      const N = 160, W = 0.45;
      const pos = [], uv = [], idx = [];
      const p = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i <= N; i++) {
        const d = (i / N) * blen;
        birdPath.sample(d, p, dir);
        side.crossVectors(up, dir).normalize();
        pos.push(p.x - side.x * W, p.y, p.z - side.z * W);
        pos.push(p.x + side.x * W, p.y, p.z + side.z * W);
        uv.push(0, i / N * 16, 1, i / N * 16);
        if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: 0xf0b9c3, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide,
      }));
      ribbon.renderOrder = 1;
      root.add(ribbon);
      // 小さな灯 (道の灯と同じ mesh にまとめて draw call を増やさない)
      const p2 = new THREE.Vector3();
      for (let d = 5; d < blen - 3; d += 8) {
        birdPath.sample(d, p2);
        const orb = new THREE.SphereGeometry(0.12, 8, 8);
        orb.translate(p2.x, p2.y, p2.z);
        orbGeos.push(orb);
      }
      // 端の印 (I23 3 周目): 始まりと終わりに少し大きな灯。空の道の入口と出口が読める。
      for (const dEnd of [0.6, blen - 0.6]) {
        birdPath.sample(dEnd, p2);
        const orb = new THREE.SphereGeometry(0.24, 8, 8);
        orb.translate(p2.x, p2.y, p2.z);
        orbGeos.push(orb);
      }
    }
  }
  api.birdPath = api.birdPaths[0] || null; // 前の回の参照との互換 (ステージ 2 は従来通り 1 本)

  // ---- 分岐の記念碑 (ステージ 2): 分岐の岩に立つ石の柱と 2 本の矢印 ----
  // 2 本の枝それぞれの進む向きへ石の矢印が向き、顶上の玉が光る (道の灯と同じ mesh に入る・draw call +0)。
  // 置き場所は 2 枝の挟間 (方向の角の二等分線) の岩の上: 両方の道の中心線から 1.3 以上離れる。
  if (stage === 2) {
    const B = ISLES[1].p; // 分岐の岩 (seg0 の終点 / seg1・seg2 の始点)
    const dA = new THREE.Vector3(), dB = new THREE.Vector3();
    const pA = new THREE.Vector3(), pB = new THREE.Vector3();
    sampleSeg(segs[1], 2.5, pA, dA); // 北枝の進む向き
    sampleSeg(segs[2], 2.5, pB, dB); // 南枝の進む向き
    const wx = dA.x + dB.x, wz = dA.z + dB.z;
    const wl = Math.hypot(wx, wz) || 1;
    const mx = B.x + (wx / wl) * 1.8, mz = B.z + (wz / wl) * 1.8;
    const my = B.y; // 島の上面 (topBump は ±0.25 程度なので基を 0.35 沈めて浮かないようにする)
    // 石の柱 (先細り) + 上の蓋 (四すい)
    const col = new THREE.CylinderGeometry(0.13, 0.2, 1.7, 7);
    col.translate(mx, my + 0.5, mz);
    rockGeos.push(col);
    const cap = new THREE.ConeGeometry(0.24, 0.3, 4);
    cap.rotateY(Math.PI / 4);
    cap.translate(mx, my + 1.5, mz);
    rockGeos.push(cap);
    // 石の矢印 2 本 (平らにした錐・それぞれの枝の向きへ)
    for (const dd of [dA, dB]) {
      const arrow = new THREE.ConeGeometry(0.17, 0.55, 4);
      arrow.rotateX(Math.PI / 2);    // tip を +z へ
      arrow.scale(1, 0.45, 1);       // 縦に薄い板にする
      arrow.rotateY(Math.atan2(dd.x, dd.z));
      arrow.translate(mx + dd.x * 0.34, my + 0.98, mz + dd.z * 0.34);
      rockGeos.push(arrow);
    }
    // 基の小さな石 (石塚の感じ)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      const g = new THREE.DodecahedronGeometry(0.12 + (i % 2) * 0.05, 0);
      g.rotateX(a); g.rotateY(a * 1.7);
      g.translate(mx + Math.cos(a) * 0.3, my - 0.05, mz + Math.sin(a) * 0.3);
      rockGeos.push(g);
    }
    // 顶上の光る玉 (道の灯と同じ mesh)
    const orb = new THREE.SphereGeometry(0.11, 8, 8);
    orb.translate(mx, my + 1.72, mz);
    orbGeos.push(orb);
  }

  // ---- 静的 geometry をまとめる (draw call を減らす) ----
  function mergeMesh(list, mat) {
    if (!list.length) return null;
    const geos = list.map(g => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(geos, false);
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
    return m;
  }
  mergeMesh(grassGeos, grassMat);
  mergeMesh(soilGeos, soilMat);
  mergeMesh(rockGeos, rockMat);
  mergeMesh(bridgeGeos, plankMat);
  mergeMesh(postGeos, postMat);
  mergeMesh(orbGeos, lampMat);
  mergeMesh(flowerGeos, flowerMat);

  // ---- 浮く岩の欠片 (I04 3 周目): 島の下/そばに浮く小さな岩。ゆっくり上下して回る ----
  const shardData = [];
  for (const isle of ISLES) {
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = isle.r * (1.15 + Math.random() * 0.5);
      shardData.push({
        x: isle.p.x + Math.cos(a) * rr,
        y: isle.p.y - isle.r * (0.55 + Math.random() * 0.75),
        z: isle.p.z + Math.sin(a) * rr,
        s: 0.25 + Math.random() * 0.4,
        ph: Math.random() * Math.PI * 2,
      });
    }
  }
  const shardMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), rockMat, shardData.length);
  shardMesh.castShadow = true;
  root.add(shardMesh);
  const _shardObj = new THREE.Object3D();
  function updateShards(t) {
    for (let i = 0; i < shardData.length; i++) {
      const s = shardData[i];
      _shardObj.position.set(s.x, s.y + Math.sin(t * 0.4 + s.ph) * 0.22, s.z);
      _shardObj.rotation.set(s.ph, t * 0.12 + s.ph, s.ph * 0.7);
      _shardObj.scale.setScalar(s.s);
      _shardObj.updateMatrix();
      shardMesh.setMatrixAt(i, _shardObj.matrix);
    }
    shardMesh.instanceMatrix.needsUpdate = true;
  }
  updateShards(0);

  // ---- 置き場 ---- (slotAnchors は島の所で定義)
  const slots = [];
  const padGeo = new THREE.CylinderGeometry(0.95, 1.1, 0.18, 14);
  const ringGeo = new THREE.TorusGeometry(1.0, 0.05, 8, 28);
  {
    for (const [x, z] of slotAnchors) {
      // 島の上面 (草のうねり) に座める。島の上に無い場合のみ道の y を使う
      let gy = null;
      for (const isle of ISLES) {
        if (Math.hypot(x - isle.p.x, z - isle.p.z) < isle.r * 0.95) {
          gy = isle.p.y + topBump(x, z, isle.r * 1.3, isle.r);
          break;
        }
      }
      if (gy === null) {
        let best = 0, bd = 1e9;
        const RP = routes[0].pts;
        for (let i = 0; i < RP.length; i += 4) {
          const dd = (RP[i].x - x) ** 2 + (RP[i].z - z) ** 2;
          if (dd < bd) { bd = dd; best = i; }
        }
        gy = RP[best].y;
      }
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(x, gy - 0.02, z);
      pad.receiveShadow = true;
      pad.userData.slot = slots.length;
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({
        color: 0xf0b9c3, emissive: C.peach, emissiveIntensity: 0.55, transparent: true, opacity: 0.8,
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, gy + 0.1, z);
      root.add(pad, ring);
      slots.push({ pos: new THREE.Vector3(x, gy + 0.07, z), pad, ring });
    }
  }
  api.slots = slots;

  // ---- 雲の門 ----
  const gate = new THREE.Group();
  {
    const p0 = new THREE.Vector3(), d0 = new THREE.Vector3();
    api.sample(0, p0, d0);
    for (const s of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 4.6, 10), stoneMat);
      pillar.position.set(s * 2.1, 2.3, 0);
      pillar.castShadow = true;
      gate.add(pillar);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.32, 10, 26, Math.PI), stoneMat);
    arch.position.y = 4.5; arch.castShadow = true;
    gate.add(arch);
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.85, 24), new THREE.MeshBasicMaterial({
      color: 0xffd9c8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
    }));
    veil.position.y = 2.5;
    gate.add(veil);
    gate.userData.veil = veil;
    gate.position.copy(p0);
    gate.rotation.y = Math.atan2(d0.x, d0.z) + Math.PI;
    root.add(gate);
    api.gatePos = p0.clone();
  }

  // ---- 空の灯台 ----
  // 石の台座 (二段) → 石の細い塔本体 (真鍮の帯 3 + 支え 4 + 光る窓 3) →
  // 真鍮の渡り板 (手すり付き) → 炉橙に光る灯室 → 真鍮の屋根と宝頂。
  // 塔のまわりに桃雲の光る輪 (クリスタルリング)。灯室から炉橙の光のビーム 2 向きの
  // 円錐 (加算合成・先へ行くほど薄くなる模様の面 + 明るい芯) が回転し、雲の海に
  // 光の団が跟着して動く (光の筋が雲の海を照らす)。宝頂からは空へ光の柱が立ちのぼる
  // (どの島からでも灯台の位置が読める高さの印)。命が減ると (flicker) 光が弱まり、
  // 灯室・塔の真ん中・台座のふちが赤く光る (局所的・ゆっくり消す・点滅の決まりを守る)。
  // 静的な部品は素材ごとに merge して draw call を抑える (石 1・真鍮 1・窓 1・紋 1)。
  const lighthouse = new THREE.Group();
  let beamGroup, lampMesh, crystalRing, redRim, lampHalo, lampLight, crownRing, runeMesh;
  let beamMat, coreMat, haloMat, seaGlowMat, windowMesh, seaGlowA, seaGlowB, pillarMat, seaPoolMat, seaPool;
  let victoryRings = []; // 勝ちの光の輪 (I37・勝利で灯台の光が大きく広がる)
  let victorySeaRings = []; // 勝ちの光の海の輪 (I37 2周目・雲の海を大きく走る光)
  {
    // --- 石の部品 (台座 2 段 + 塔本体 + 支え 4) を 1 mesh に merge ---
    // 支えの角度は道の来る方向 (ローカル -x = 角度 π) を避けて選ぶ
    const stoneGeos = [];
    const step = new THREE.CylinderGeometry(3.9, 4.3, 0.5, 16); step.translate(0, 0.25, 0);
    const base = new THREE.CylinderGeometry(2.7, 3.4, 1.2, 14); base.translate(0, 1.1, 0);
    const tower = new THREE.CylinderGeometry(0.85, 1.5, 9, 14); tower.translate(0, 6.2, 0);
    stoneGeos.push(step.toNonIndexed(), base.toNonIndexed(), tower.toNonIndexed());
    // 塔の首のカラー (渡り板の下に石の輪を噛ませて塔の終わりを見せる)
    const collar = new THREE.CylinderGeometry(1.02, 1.24, 0.5, 14); collar.translate(0, 10.45, 0);
    stoneGeos.push(collar.toNonIndexed());
    for (const a of [0.7, 2.1, 4.2, 5.6]) {
      const b = new THREE.CylinderGeometry(0.14, 0.4, 3.2, 5);
      b.translate(Math.cos(a) * 1.42, 3.3, Math.sin(a) * 1.42);
      stoneGeos.push(b.toNonIndexed());
    }
    // 台座のふちの小さな石の柱 6 本 (道の来る方向 -x は戸の所在なので避ける)
    for (const a of [0.4, 1.4, 2.4, 3.5, 4.5, 5.5]) {
      const p = new THREE.CylinderGeometry(0.13, 0.17, 0.55, 6);
      p.translate(Math.cos(a) * 3.55, 0.75, Math.sin(a) * 3.55);
      stoneGeos.push(p.toNonIndexed());
    }
    const stoneMesh = new THREE.Mesh(mergeGeometries(stoneGeos), stoneMat);
    stoneMesh.castShadow = true; stoneMesh.receiveShadow = true;
    lighthouse.add(stoneMesh);
    // --- 真鍮の部品 (帯 3 + 渡り板 + 手すり + 灯室の柱 4 + 屋根 + 宝頂) を 1 mesh に ---
    const brassGeos = [];
    for (const [y, r] of [[3.2, 1.41], [5.6, 1.24], [8.0, 1.06]]) {
      const band = new THREE.TorusGeometry(r, 0.09, 8, 22);
      band.rotateX(Math.PI / 2); band.translate(0, y, 0);
      brassGeos.push(band.toNonIndexed());
    }
    const gallery = new THREE.CylinderGeometry(1.5, 1.3, 0.3, 14); gallery.translate(0, 10.85, 0);
    brassGeos.push(gallery.toNonIndexed());
    const rail = new THREE.TorusGeometry(1.42, 0.05, 6, 20);
    rail.rotateX(Math.PI / 2); rail.translate(0, 11.55, 0);
    brassGeos.push(rail.toNonIndexed());
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.3;
      const post = new THREE.CylinderGeometry(0.04, 0.04, 0.6, 5);
      post.translate(Math.cos(a) * 1.42, 11.25, Math.sin(a) * 1.42);
      brassGeos.push(post.toNonIndexed());
    }
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.CylinderGeometry(0.06, 0.06, 1.5, 5);
      post.translate(Math.cos(a) * 0.78, 11.75, Math.sin(a) * 0.78);
      brassGeos.push(post.toNonIndexed());
    }
    const roof = new THREE.ConeGeometry(1.2, 1.25, 12); roof.translate(0, 13.05, 0);
    brassGeos.push(roof.toNonIndexed());
    const spire = new THREE.CylinderGeometry(0.045, 0.045, 0.9, 5); spire.translate(0, 14.0, 0);
    brassGeos.push(spire.toNonIndexed());
    const orb = new THREE.SphereGeometry(0.15, 8, 6); orb.translate(0, 14.5, 0);
    brassGeos.push(orb.toNonIndexed());
    const brassMesh = new THREE.Mesh(mergeGeometries(brassGeos), brassMat);
    brassMesh.castShadow = true;
    lighthouse.add(brassMesh);
    // --- 光る窓 3 枚 (塔の表面に出す・炉橙・ブルーム閾値 0.82 を超える強度) ---
    const winGeos = [];
    for (const [y, a] of [[4.2, 0.9], [6.8, 3.6], [9.2, 5.2]]) {
      const r = 1.5 - 0.65 * (y - 1.7) / 9;
      const w = new THREE.BoxGeometry(0.16, 0.44, 0.12);
      w.rotateY(-a);
      w.translate(Math.cos(a) * (r + 0.02), y, Math.sin(a) * (r + 0.02));
      winGeos.push(w.toNonIndexed());
    }
    // 戸 (道の来る方向 = ローカル -x・炉橙に光る面)。窓と同じ material を使うので
    // draw call は増えない (光る面の作り込み)。
    {
      const a = Math.PI;
      const r = 1.5 - 0.65 * (2.3 - 1.7) / 9;
      const db = new THREE.BoxGeometry(0.14, 0.8, 0.5);
      db.rotateY(-a);
      db.translate(Math.cos(a) * (r + 0.02), 2.3, Math.sin(a) * (r + 0.02));
      const dc = new THREE.CylinderGeometry(0.25, 0.25, 0.14, 10);
      dc.rotateZ(Math.PI / 2); dc.rotateY(-a);
      dc.translate(Math.cos(a) * (r + 0.02), 2.7, Math.sin(a) * (r + 0.02));
      winGeos.push(db.toNonIndexed(), dc.toNonIndexed());
    }
    windowMesh = new THREE.Mesh(mergeGeometries(winGeos),
      new THREE.MeshStandardMaterial({ color: 0x332211, emissive: C.ember, emissiveIntensity: 2.4 }));
    lighthouse.add(windowMesh);
    // --- 灯室 (炉橙に光る) ---
    lampMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.3, 12),
      new THREE.MeshStandardMaterial({ color: 0x332211, emissive: C.ember, emissiveIntensity: 2.8 }));
    lampMesh.position.y = 11.7;
    lighthouse.add(lampMesh);
    // --- 光る輪 (桃雲のクリスタルリング) ---
    crystalRing = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.07, 8, 44),
      new THREE.MeshStandardMaterial({ color: 0xf0b9c3, emissive: C.peach, emissiveIntensity: 2.2 }));
    crystalRing.position.y = 6.5; crystalRing.rotation.x = Math.PI / 2.6;
    lighthouse.add(crystalRing);
    // --- 塔の表面の桃雲の紋 (縦に並んだ光る小面 3 筋・光る面の作り込み) ---
    // 窓の角度 (0.9 / 3.6 / 5.2) と重ねない角度に置く。テーパーに沿って半径を合わせる。
    const runeGeos = [];
    for (const a of [2.0, 4.3, 5.9]) {
      for (const y of [3.6, 5.2, 6.8, 8.4]) {
        const r = 1.5 - 0.65 * (y - 1.7) / 9;
        const w = new THREE.BoxGeometry(0.08, 0.5, 0.1);
        w.rotateY(-a);
        w.translate(Math.cos(a) * (r + 0.02), y, Math.sin(a) * (r + 0.02));
        runeGeos.push(w.toNonIndexed());
      }
    }
    runeMesh = new THREE.Mesh(mergeGeometries(runeGeos),
      new THREE.MeshStandardMaterial({ color: 0x221118, emissive: C.peach, emissiveIntensity: 2.0 }));
    lighthouse.add(runeMesh);
    // --- 灯室のまわりに回る真鍮の冠の輪 (クリスタル輪と逆向きにゆっくり回る) ---
    const crownGeos = [];
    const crownT = new THREE.TorusGeometry(1.0, 0.045, 6, 24);
    crownT.rotateX(Math.PI / 2);
    crownGeos.push(crownT.toNonIndexed());
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2;
      const bead = new THREE.SphereGeometry(0.07, 6, 5);
      bead.translate(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0);
      crownGeos.push(bead.toNonIndexed());
    }
    crownRing = new THREE.Mesh(mergeGeometries(crownGeos), brassMat);
    crownRing.position.y = 11.7;
    lighthouse.add(crownRing);
    // --- ふちが赤く光る輪 (命が減った時だけ出す: 灯室のまわり + 台座のふち) ---
    const rim1 = new THREE.TorusGeometry(1.05, 0.06, 8, 28);
    rim1.rotateX(Math.PI / 2); rim1.translate(0, 11.02, 0);
    const rim2 = new THREE.TorusGeometry(4.0, 0.07, 8, 36);
    rim2.rotateX(Math.PI / 2); rim2.translate(0, 0.5, 0);
    const rim3 = new THREE.TorusGeometry(1.25, 0.05, 6, 26);
    rim3.rotateX(Math.PI / 2); rim3.translate(0, 6.2, 0);
    redRim = new THREE.Mesh(mergeGeometries([rim1.toNonIndexed(), rim2.toNonIndexed(), rim3.toNonIndexed()]),
      new THREE.MeshStandardMaterial({
        color: 0x1a0505, emissive: 0xff3a2a, emissiveIntensity: 0,
        transparent: true, opacity: 0,
      }));
    redRim.visible = false;
    lighthouse.add(redRim);
    // --- 回る光のビーム (灯室から 2 向き・先へ行くほど薄くなる) ---
    // cone の側面の uv: v=0 が底 (灯側の広い面)・v=1 が頂 (先)。CanvasTexture は
    // flipY なので canvas 上端 = v=1 = 先 (透明度最大) になるよう描く。
    const beamTex = canvasTex(8, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0.00, 'rgba(255,255,255,0)');
      gr.addColorStop(0.55, 'rgba(255,255,255,0.30)');
      gr.addColorStop(1.00, 'rgba(255,255,255,0.85)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    beamGroup = new THREE.Group();
    beamGroup.position.y = 11.7;
    beamMat = new THREE.MeshBasicMaterial({
      color: 0xffb070, map: beamTex, transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false,
    });
    // 芯のビーム (明るい細い円錐・主のビームと同じ向きに跟着する)
    coreMat = new THREE.MeshBasicMaterial({
      color: 0xffd9a8, map: beamTex, transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false,
    });
    for (const s of [1, -1]) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.0, 22, 12, 1, true), beamMat);
      beam.rotation.z = -s * Math.PI / 2;
      beam.position.x = s * 11.4;
      beamGroup.add(beam);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.6, 22, 8, 1, true), coreMat);
      core.rotation.z = -s * Math.PI / 2;
      core.position.x = s * 11.4;
      beamGroup.add(core);
    }
    lighthouse.add(beamGroup);
    // --- 灯室のまわりの柔らかな光 (ハロー) ---
    const glowTex = canvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0.00, 'rgba(255,200,140,0.85)');
      gr.addColorStop(0.35, 'rgba(255,160,100,0.30)');
      gr.addColorStop(1.00, 'rgba(255,140,90,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    haloMat = new THREE.SpriteMaterial({
      map: glowTex, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    lampHalo = new THREE.Sprite(haloMat);
    lampHalo.position.y = 11.7; lampHalo.scale.set(7, 7, 1);
    lighthouse.add(lampHalo);
    lampLight = new THREE.PointLight(0xff9a5c, 30, 55, 1.8);
    lampLight.position.y = 11.7;
    lighthouse.add(lampLight);
    // --- 宝頂から空へ立ちのぼる光の柱 (どの島からでも灯台の位置が読める高さの印) ---
    // 下 (宝頂) が明るく上へ行くほど透明になる縦グラデの加算合成の面。
    const pillarTex = canvasTex(8, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0.00, 'rgba(255,255,255,0)');
      gr.addColorStop(0.70, 'rgba(255,255,255,0.22)');
      gr.addColorStop(1.00, 'rgba(255,255,255,0.50)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.95, 26, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffc890, map: pillarTex, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false,
      }));
    pillar.position.y = 27.6;
    pillarMat = pillar.material;
    lighthouse.add(pillar);
    // --- 勝ちの光の輪 (I37): 灯台から大きく広がる輪 3 つ (勝利でだけ出す) ---
    // 加算合成の torus。勝利時は 2.6 秒かけて半径 ~27 倍まで広がりながら消える。
    // 局所的な面だけで、画面全体の点滅ではない (点滅の決まりを守る)。
    for (let i = 0; i < 3; i++) {
      const rg = new THREE.TorusGeometry(1, 0.055, 8, 56);
      rg.rotateX(Math.PI / 2);
      const rm = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({
        color: i === 1 ? 0xffd9b0 : C.ember, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      rm.position.y = 0.6 + i * 0.25;
      rm.visible = false;
      lighthouse.add(rm);
      victoryRings.push(rm);
    }
    // --- 雲の海の光の団 (ビームと同じ速さで回る・光の筋が海を照らす) ---
    seaGlowMat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xffc8a0, transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    seaGlowA = new THREE.Sprite(seaGlowMat);
    seaGlowB = new THREE.Sprite(seaGlowMat);
    seaGlowA.scale.set(17, 10, 1); seaGlowB.scale.set(17, 10, 1);
    root.add(seaGlowA, seaGlowB);
    const lhp = stage === 2 ? STAGE2.lighthouse : stage === 3 ? STAGE3.lighthouse : new THREE.Vector3(27, 2.5, 3);
    lighthouse.position.copy(lhp);
    root.add(lighthouse);
    // --- 勝ちの光の海の輪 (I37 2周目): 雲の海を大きく走る光の輪 2 つ ---
    // 灯台の根元から海面 (~-17) を伝って 4.2 秒かけて半径 ~55 倍まで広がる。
    // 「灯台の光が大きく広がる」を海まで見せる 2 周目の足し物。立ち 0.4 秒の包絡付き
    // (点滅の決まり: 0.3 秒以上かけて明るくし、ゆっくり戻す)。加算合成の局所的な面だけ。
    for (let i = 0; i < 2; i++) {
      const sg = new THREE.RingGeometry(0.94, 1, 80, 1);
      sg.rotateX(-Math.PI / 2);
      const sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xffb27a : C.peach, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
      }));
      sm.position.set(lhp.x, -17.05 + i * 0.14, lhp.z);
      sm.visible = false;
      root.add(sm);
      victorySeaRings.push(sm);
    }
    api.lighthousePos = lhp.clone();
    // --- 雲の海の光の池 (灯台の真下の海に常に薄い光の团・光の筋が海を照らす土台) ---
    seaPool = new THREE.Mesh(new THREE.PlaneGeometry(30, 30),
      new THREE.MeshBasicMaterial({
        map: glowTex, color: 0xff9a6a, transparent: true, opacity: 0.1,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
      }));
    seaPool.rotation.x = -Math.PI / 2;
    seaPool.position.set(lhp.x, -17.5, lhp.z);
    seaPoolMat = seaPool.material;
    root.add(seaPool);
  }

  // ---- 滝 (島のふちから雲の海へ: 反りのある水板 + 落ちる粒 + 下での霧 + 足場の水花) ----
  // 島 4 つすべてに置く (灯台の島を含む)。角度は橋や道の出口から離して選ぶ。
  // 粒の数は重さを見て決める (回 56 の点検): bench (生き敵 88) で三角形 327227 /
  // draw call 120 / fps 60 (目安 100 万 / 300) なので余裕が大きい。粒 320 + 霧 72 +
  // 水花 96 + 薄い輪 12 (三角形 ~1000・draw call +2) は lightweight と判断。
  // 2 周目 (回 56): 水板を広く・明るくして横の揺らぎを足し、足場に水花 (はねる粒と
  // 薄い輪) を置いて「水が霧になる」接点を見せる。
  // 3 周目 (回 102): 点検写真で (a) 水板がまだ «細い糸» に見え、(b) 足場より下で
  // 水が «空中で切れて» いる (雲の海 -18 と水板の終端 -16.2 のあいだが空白) のを直す。
  //   1) 足場の雲の海の上に薄い水色の团 (海に溶ける接点・呼吸するように脈動) を置く
  //   2) 水板の模様のコントラストを上げる (筋 44 本のアルファ下限 0.1→0.12・明るい筋
  //      12→16 本・アルファ 0.5→0.58・板の opacity 0.85→0.88)
  //   3) 粒を重さの余裕から増やす (水滴 320→448・霧 72→88・水花 96→120)。回 102 の
  //      点検 bench (生き敵 88) で三角形 354351 / draw call 146 / fps 60.2 (目安 100 万 /
  //      300) なので、追加 ~600 三角形・draw call +1 は余裕。薄い輪は spawn 確率を
  //      0.06→0.05 に下げて容量 12 のまま生きている数をプール内に収める。
  // 4 周目 (回 148): 点検写真で «上からの出所が見えない» «水板が細い糸» «下の霧が
  //   読めない» のを直す。draw call は +0 (すべて既存のプールと水板の範囲の中)。
  //   1) 島のふちに «水がこぼれるための浅い溜まり» (海に溶ける团と同じプールの
  //      使い回し・POOL_MAX 8→10: 海 4 + 上 4)。滝の上の端が «島から溢れた水» として読める。
  //   2) 水板の弧をさらに広く (thLen 2.1→2.5・rBot 1.65→1.85 で下が広がる)。
  //   3) 水滴 448→560・霧を少し大きく明るく (alpha 0.5→0.58・s1 と高さの帯を少し上げる)。
  //   4) 海に溶ける团の縁に «泡» (水花プールの使い回し・draw call +0)。
  //      重さ: 回 146 の点検 bench (生き敵 88) で三角形 377115 / draw call 149 /
  //      fps 60.2 (目安 100 万 / 300)。追加は水滴 +112×2=224 三角形・团 +4×24=96 程度。
  const fallTex = canvasTex(64, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // 縦の筋 (全長の筋だけ描いて上下にタイルしても途切れないように)
    for (let i = 0; i < 44; i++) {
      const x = Math.random() * w;
      const wd = 1 + Math.random() * 2.6;
      g.fillStyle = `rgba(255,240,225,${(0.12 + Math.random() * 0.36).toFixed(3)})`;
      g.fillRect(x - wd / 2, 0, wd, h);
    }
    // 明るい筋 (短く・上下の端で途切れないよう 3 回描く・3 周目: 12→16 本)
    for (let i = 0; i < 16; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const len = h * (0.25 + Math.random() * 0.3);
      g.fillStyle = 'rgba(255,248,238,0.58)';
      g.fillRect(x, y, 1.6, len);
      g.fillRect(x, y - h, 1.6, len);
      g.fillRect(x, y + h, 1.6, len);
    }
    // 左右のふちを柔らかく (destination-in で横のアルファだけ掛ける)
    const eg = g.createLinearGradient(0, 0, w, 0);
    eg.addColorStop(0.00, 'rgba(0,0,0,0)');
    eg.addColorStop(0.16, 'rgba(0,0,0,1)');
    eg.addColorStop(0.84, 'rgba(0,0,0,1)');
    eg.addColorStop(1.00, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = eg; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }, [1, 2.5]);
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;

  // 水板: 開いた円柱の一部 (島を包むように反る)。頂点色の alpha で上下のふちを溶かす
  // (vertexColors + itemSize 4 の color 属性 = USE_COLOR_ALPHA。three r187 で確認)。
  const fallMat = new THREE.MeshBasicMaterial({
    map: fallTex, transparent: true, opacity: 0.88, depthWrite: false,
    side: THREE.DoubleSide, vertexColors: true, color: 0xfff0e0,
  });
  const FALL_BOT = -16.2; // 雲の海 (-18) の上。ここで霧が立つ
  // ステージ 3: 滝の角度は道から離れる様に計算する (bestFallAngle)。ステージ 1〜2 は
  // 手選みの角度のまま (見た目を変えない)。
  // 島の上を通る道の入退場角度 (atan2) を集めて、そのどれよりも遠い角度を選ぶ。
  function bestFallAngle(isle) {
    const angs = [];
    for (const pt of segs[0].pts) {
      const dx = pt.x - isle.p.x, dz = pt.z - isle.p.z;
      if (Math.hypot(dx, dz) < isle.r * 1.2) angs.push(Math.atan2(dz, dx));
    }
    if (!angs.length) return 0;
    let best = 0, bestScore = -1;
    for (let a = 0; a < Math.PI * 2; a += 0.02) {
      let minD = 1e9;
      for (const ra of angs) {
        let dd = Math.abs(a - ra) % (Math.PI * 2);
        if (dd > Math.PI) dd = Math.PI * 2 - dd;
        if (dd < minD) minD = dd;
      }
      if (minD > bestScore) { bestScore = minD; best = a; }
    }
    return best;
  }
  const FALLS = stage === 2 ? STAGE2.falls
    : stage === 3 ? STAGE3.falls.map(f => ({ i: f.i, ang: bestFallAngle(ISLES[f.i]) }))
    : [
      { i: 0, ang: 2.15 }, // 門の島
      { i: 1, ang: 1.75 }, // 島 2 (前の回の 0.6 は橋と重なる位置だった)
      { i: 2, ang: 4.75 }, // 島 3
      { i: 3, ang: 0.20 }, // 灯台の島
    ];
  const fallSheets = [];
  for (const f of FALLS) {
    const isle = ISLES[f.i];
    const topY = isle.p.y + 0.12;
    const H = topY - FALL_BOT;
    const rTop = 1.1, rBot = 1.85, thLen = 2.5; // 4 周目: 弧をさらに広く・下が広がる (細い糸に見えていた)
    // heightSegments を上げる: フェード帯 (上 0.9・下 3.2) のあいだに頂点がないと
    // 頂点色の alpha が上下の輪だけで全部 0 になり、板が見えなくなる (回 10 で踏んだ)
    const geo = new THREE.CylinderGeometry(rTop, rBot, H, 12, 12, true,
      Math.PI / 2 - f.ang - thLen / 2, thLen);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 4);
    for (let i2 = 0; i2 < pos.count; i2++) {
      const y = pos.getY(i2);
      const kTop = Math.min(1, Math.max(0, (H / 2 - y) / 0.9));
      const kBot = Math.min(1, Math.max(0, (y + H / 2) / 3.2));
      const a = kTop * kTop * (3 - 2 * kTop) * kBot * kBot * (3 - 2 * kBot);
      col[i2 * 4] = 1; col[i2 * 4 + 1] = 1; col[i2 * 4 + 2] = 1; col[i2 * 4 + 3] = a;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    // 軸を島のふちの内側に置いて、弧の外側が水面になる (上に r-0.3・下に r+0.15 ぐらいつく)
    const ax = isle.p.x + Math.cos(f.ang) * (isle.r - 1.3);
    const az = isle.p.z + Math.sin(f.ang) * (isle.r - 1.3);
    const mesh = new THREE.Mesh(geo, fallMat);
    mesh.position.set(ax, (topY + FALL_BOT) / 2, az);
    mesh.renderOrder = 1;
    root.add(mesh);
    fallSheets.push({ topY, botY: FALL_BOT, ax, az, ang: f.ang });
  }
  api.falls = fallSheets; // 滝の位置 (I29 3周目: audio.js の環境音の駆動に main.js から使う)

  // 落ちる粒 (水滴): yaw ビルボードの細い面。プールから使い回す (回 7 の流儀)
  const dropTex = canvasTex(32, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h / 2); g.scale(0.9, 2.2);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 14);
    gr.addColorStop(0, 'rgba(255,244,230,0.95)');
    gr.addColorStop(0.55, 'rgba(255,236,220,0.4)');
    gr.addColorStop(1, 'rgba(255,236,220,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
    g.restore();
  });
  const DROPS_MAX = 560; // 4 周目: 448→560 (重さの余裕・回 146 の点検 bench 三角形 377115)
  const dropGeo = new THREE.PlaneGeometry(0.16, 0.62);
  const dropFade = new THREE.InstancedBufferAttribute(new Float32Array(DROPS_MAX), 1);
  dropFade.setUsage(THREE.DynamicDrawUsage);
  dropGeo.setAttribute('aFade', dropFade);
  const dropMat = new THREE.MeshBasicMaterial({ map: dropTex, transparent: true, depthWrite: false, color: 0xfff2e4 });
  dropMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
  };
  const dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, DROPS_MAX);
  dropMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dropMesh.frustumCulled = false;
  dropMesh.renderOrder = 2;
  root.add(dropMesh);
  const drops = [];
  for (let i = 0; i < DROPS_MAX; i++) {
    drops.push({ s: i % fallSheets.length, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  }
  function respawnDrop(p) {
    const sh = fallSheets[p.s];
    const th = Math.PI / 2 - sh.ang + (Math.random() - 0.5) * 2.1; // 弧の上のふち (弧 2.5 に合わせて広げる)
    const R = 1.25 + Math.random() * 0.4;
    p.x = sh.ax + Math.sin(th) * R;
    p.z = sh.az + Math.cos(th) * R;
    p.y = sh.topY - Math.random() * 1.2;
    p.vx = Math.sin(th) * 0.22 + (Math.random() - 0.5) * 0.1; // 少し外へはねる
    p.vz = Math.cos(th) * 0.22 + (Math.random() - 0.5) * 0.1;
    p.vy = -(3.5 + Math.random() * 2.5);
  }
  for (const p of drops) { respawnDrop(p); p.y = FALL_BOT + Math.random() * (p.y - FALL_BOT + 2); }

  // 下の霧: 滝の足場で立ちのぼって広がる柔らかな面 (full billboard)
  const mistTex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,238,224,0.55)');
    gr.addColorStop(0.55, 'rgba(250,220,205,0.22)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const MIST_MAX = 88; // 3 周目: 72→88
  const mistGeo = new THREE.PlaneGeometry(1, 1);
  const mistFade = new THREE.InstancedBufferAttribute(new Float32Array(MIST_MAX), 1);
  mistFade.setUsage(THREE.DynamicDrawUsage);
  mistGeo.setAttribute('aFade', mistFade);
  const mistMat = new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, color: 0xffe9d9 });
  mistMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
  };
  const mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, MIST_MAX);
  mistMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mistMesh.frustumCulled = false;
  mistMesh.renderOrder = 3;
  root.add(mistMesh);
  const mists = [];
  for (let i = 0; i < MIST_MAX; i++) {
    mists.push({ s: i % fallSheets.length, life: 0, maxLife: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2 });
  }
  function respawnMist(m, phase) {
    const sh = fallSheets[m.s];
    m.maxLife = 2.2 + Math.random() * 1.4;
    m.life = m.maxLife * (phase !== undefined ? phase : 1);
    const a = Math.random() * Math.PI * 2, rr = Math.random() * 1.5;
    m.x = sh.ax + Math.cos(sh.ang) * 1.2 + Math.cos(a) * rr;
    m.z = sh.az + Math.sin(sh.ang) * 1.2 + Math.sin(a) * rr;
    m.y = sh.botY + 0.5 + Math.random() * 1.8; // 4 周目: 帯を少し上へ (足場が読める高さに)
    m.vx = Math.cos(sh.ang) * 0.12 + (Math.random() - 0.5) * 0.15;
    m.vz = Math.sin(sh.ang) * 0.12 + (Math.random() - 0.5) * 0.15;
    m.vy = 0.25 + Math.random() * 0.3; // ゆっくり立ちのぼる
    m.s0 = 0.8 + Math.random() * 0.5;
    m.s1 = 2.5 + Math.random() * 1.4; // 4 周目: 少し大きく (下の «霧になる» が読める量)
  }
  for (const m of mists) respawnMist(m, Math.random()); // 位相をずらして最初から立っている

  // 足場の水花 (2 周目): 水滴が足場で消える所に跳ねる粒と薄い輪 (使い回しプール)。
  // 量は小さい (道や雲の海を隠さない)。粒は加算合成で life で消す (回 7 の流儀)。
  const SPLASH_MAX = 120; // 3 周目: 96→120 (水滴が増えた分の水花)
  const splashGeo = new THREE.PlaneGeometry(0.11, 0.36);
  const splashFade = new THREE.InstancedBufferAttribute(new Float32Array(SPLASH_MAX), 1);
  splashFade.setUsage(THREE.DynamicDrawUsage);
  splashGeo.setAttribute('aFade', splashFade);
  const splashMat = new THREE.MeshBasicMaterial({
    map: dropTex, transparent: true, depthWrite: false,
    color: 0xfff4e6, blending: THREE.AdditiveBlending,
  });
  splashMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
  };
  const splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_MAX);
  splashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splashMesh.frustumCulled = false;
  splashMesh.renderOrder = 2;
  root.add(splashMesh);
  const splashes = [];
  for (let i = 0; i < SPLASH_MAX; i++) splashes.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
  function spawnSplash(x, y, z, dx, dz, vy) {
    let s = null;
    for (const q of splashes) if (q.life <= 0) { s = q; break; }
    if (!s) s = splashes[(Math.random() * splashes.length) | 0]; // 満杯なら古い物を上書き
    s.x = x; s.y = y; s.z = z;
    const sp = 0.7 + Math.random() * 0.9;
    s.vx = dx * sp + (Math.random() - 0.5) * 0.5; // 水面から外へはねる
    s.vz = dz * sp + (Math.random() - 0.5) * 0.5;
    s.vy = vy !== undefined ? vy : 1.1 + Math.random() * 1.3; // 4 周目: 团の縁の泡は低い跳ね
    s.maxLife = 0.4 + Math.random() * 0.3;
    s.life = s.maxLife;
  }
  // 薄い輪: 足場の霧の面に走って広がる (加算合成・水平)
  const RINGF_MAX = 12;
  const ringfGeo = new THREE.RingGeometry(0.8, 1.0, 26);
  ringfGeo.rotateX(-Math.PI / 2);
  const ringfFade = new THREE.InstancedBufferAttribute(new Float32Array(RINGF_MAX), 1);
  ringfFade.setUsage(THREE.DynamicDrawUsage);
  ringfGeo.setAttribute('aFade', ringfFade);
  const ringfMat = new THREE.MeshBasicMaterial({
    color: 0xffe9d6, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  ringfMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
  };
  const ringfMesh = new THREE.InstancedMesh(ringfGeo, ringfMat, RINGF_MAX);
  ringfMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ringfMesh.frustumCulled = false;
  ringfMesh.renderOrder = 2;
  root.add(ringfMesh);
  const ringfs = [];
  for (let i = 0; i < RINGF_MAX; i++) ringfs.push({ x: 0, y: 0, z: 0, life: 0, maxLife: 1, s0: 0.6, s1: 2.2 });
  function spawnRingf(x, y, z) {
    let r = null;
    for (const q of ringfs) if (q.life <= 0) { r = q; break; }
    if (!r) r = ringfs[(Math.random() * ringfs.length) | 0];
    r.x = x; r.y = y; r.z = z;
    r.maxLife = 0.7 + Math.random() * 0.3;
    r.life = r.maxLife;
    r.s0 = 0.5 + Math.random() * 0.2;
    r.s1 = 1.9 + Math.random() * 0.7;
  }

  // 海に溶ける团 (3 周目): 滝の足場・雲の海の上に薄い水色の面 1 枚ずつ。水板は -16.2
  // で終るが雲の海は -18 (sea1 は ±0.4 で揺れる)。このあいだが空白で滝が «空中で
  // 切れて» 見えた (回 102 の点検写真)。团を -17.3 (sea1 の最高点 -17.6 より上) に
  // 置いて «水が海に注いで溶ける» 接点を作る。通常合成 (加算でなく、ブルームの
  // «光る物だけが光る» 線にかからない)。呼吸するようにゆっくり脈動させる。
  const poolTex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,246,236,0.8)');
    gr.addColorStop(0.5, 'rgba(250,230,216,0.34)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const POOL_MAX = 10; // 4 周目: 8→10 (海に溶ける团 4〜5 + 上の溜まり 4〜5)
  const poolGeo = new THREE.CircleGeometry(1, 24);
  poolGeo.rotateX(-Math.PI / 2);
  const poolFade = new THREE.InstancedBufferAttribute(new Float32Array(POOL_MAX), 1);
  poolFade.setUsage(THREE.DynamicDrawUsage);
  poolGeo.setAttribute('aFade', poolFade);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, color: 0xfff0e2 });
  poolMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
  };
  const poolMesh = new THREE.InstancedMesh(poolGeo, poolMat, POOL_MAX);
  poolMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  poolMesh.frustumCulled = false;
  poolMesh.renderOrder = 1;
  root.add(poolMesh);
  const seaPools = fallSheets.map((sh) => ({
    x: sh.ax + Math.cos(sh.ang) * 1.2, z: sh.az + Math.sin(sh.ang) * 1.2,
    y: -17.3, r: 2.6 + Math.random() * 0.8, ph: Math.random() * 7,
  }));
  // 上の溜まり (4 周目): 島のふち・滝の角度に «水がこぼれる浅い溜まり» を 1 枚ずつ。
  // 海に溶ける团と同じプール (draw call +0)。草の上面はふちで 0 に収束する作りなので
  // p.y + 0.10 に置けば草に座り、内側はうねりに少し隠れて «くぼみの水» として読める。
  // 置き場が近すぎる滝は溜まりを省く (溜まりが台を覆うのを防ぐ)。ステージ 2/3 に
  // 置き場のそばを通過する滝が 1 つずつある (点検の stage 1 は 4 滝すべて残る)。
  const topPools = [];
  for (const sh of fallSheets) {
    let ok = true;
    for (const s of slots) if (Math.hypot(s.pos.x - sh.ax, s.pos.z - sh.az) < 2.4) { ok = false; break; }
    if (ok) topPools.push({ x: sh.ax, z: sh.az, y: sh.topY - 0.02, r: 1.15, ph: Math.random() * 7 });
  }
  const allPools = seaPools.concat(topPools);

  // 滝の更新 (水板の模様を流す + 粒と霧と水花のプール)
  const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fe = new THREE.Euler(),
    _fp = new THREE.Vector3(), _fs = new THREE.Vector3();
  function updateFalls(dt, t, camera) {
    // 模様を下へ流す (offset.y が増えると内容が下動く。前の回の -t*0.7 は上を向いていた)
    // 横の揺らぎ: offset.x をゆっくり振って縦の筋が左右に揺れる (2 周目)
    fallTex.offset.y = t * 0.55;
    fallTex.offset.x = Math.sin(t * 0.7) * 0.05;
    // 粒: 落下 → 下に達したら上からやり直し (常に全部生きている)
    let n = 0;
    for (const p of drops) {
      p.vy -= 5.0 * dt; if (p.vy < -9) p.vy = -9;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const sh = fallSheets[p.s];
      if (p.y < sh.botY + 0.6) {
        // 足場で水花: はねる粒と薄い輪 (確率で。量はプール内に収まる)
        if (Math.random() < 0.45) {
          const dx = p.x - sh.ax, dz = p.z - sh.az;
          const dl = Math.hypot(dx, dz) || 1;
          spawnSplash(p.x, sh.botY + 0.45, p.z, dx / dl, dz / dl);
        }
        if (Math.random() < 0.05) { // 3 周目: 水滴が増えたので確率を少し下げる (輪は容量 12 のまま)
          spawnRingf(sh.ax + Math.cos(sh.ang) * 1.2, sh.botY + 0.5, sh.az + Math.sin(sh.ang) * 1.2);
        }
        if (Math.random() < 0.05) { // 4 周目: 海に溶ける团の縁に泡 (水花プールの使い回し)
          const pl = seaPools[p.s];
          const fa = Math.random() * Math.PI * 2;
          spawnSplash(pl.x + Math.cos(fa) * pl.r * 0.7, pl.y + 0.15, pl.z + Math.sin(fa) * pl.r * 0.7,
            Math.cos(fa) * 0.5, Math.sin(fa) * 0.5, 0.9 + Math.random() * 0.5);
        }
        respawnDrop(p);
      }
      const aIn = Math.max(0, Math.min(1, (sh.topY - p.y) / 1.4));
      const aOut = Math.max(0, Math.min(1, (p.y - sh.botY) / 3.0));
      dropFade.setX(n, 0.8 * aIn * aOut);
      if (camera) _fq.setFromEuler(_fe.set(0, Math.atan2(camera.position.x - p.x, camera.position.z - p.z), 0));
      else _fq.identity();
      _fm.compose(_fp.set(p.x, p.y, p.z), _fq, _fs.set(1, 1, 1));
      dropMesh.setMatrixAt(n, _fm);
      n++;
    }
    dropMesh.count = n;
    dropMesh.instanceMatrix.needsUpdate = true;
    dropFade.needsUpdate = true;
    // 霧: 生命周期に応じて広がり・立ちのぼり・フェード
    n = 0;
    for (const m of mists) {
      m.life -= dt;
      if (m.life <= 0) respawnMist(m);
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      const k = m.life / m.maxLife; // 1 → 0
      const s = m.s0 + (1 - k) * (m.s1 - m.s0);
      const aIn = Math.min(1, (1 - k) * 4), aOut = Math.min(1, k * 2.2);
      mistFade.setX(n, 0.5 * aIn * aOut); // 雲の海を隠さない量
      if (camera) _fq.copy(camera.quaternion); else _fq.identity();
      _fm.compose(_fp.set(m.x, m.y, m.z), _fq, _fs.set(s, s, 1));
      mistMesh.setMatrixAt(n, _fm);
      n++;
    }
    mistMesh.count = n;
    mistMesh.instanceMatrix.needsUpdate = true;
    mistFade.needsUpdate = true;
    // 水花の粒: 重力で跳ねて life で消す (yaw ビルボード)
    n = 0;
    for (const s of splashes) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vy -= 6.0 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = Math.max(0, s.life / s.maxLife);
      splashFade.setX(n, 0.5 * k * k);
      if (camera) _fq.setFromEuler(_fe.set(0, Math.atan2(camera.position.x - s.x, camera.position.z - s.z), 0));
      else _fq.identity();
      _fm.compose(_fp.set(s.x, s.y, s.z), _fq, _fs.set(1, 1, 1));
      splashMesh.setMatrixAt(n, _fm);
      n++;
    }
    splashMesh.count = n;
    splashMesh.instanceMatrix.needsUpdate = true;
    splashFade.needsUpdate = true;
    // 薄い輪: 広がりながらフェード (水平・加算)
    n = 0;
    for (const r of ringfs) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const k = Math.max(0, r.life / r.maxLife); // 1 → 0
      const sc = r.s0 + (1 - k) * (r.s1 - r.s0);
      const aIn = Math.min(1, (1 - k) * 5), aOut = Math.min(1, k * 2);
      ringfFade.setX(n, 0.35 * aIn * aOut);
      _fm.compose(_fp.set(r.x, r.y, r.z), _fq.identity(), _fs.set(sc, 1, sc));
      ringfMesh.setMatrixAt(n, _fm);
      n++;
    }
    ringfMesh.count = n;
    ringfMesh.instanceMatrix.needsUpdate = true;
    ringfFade.needsUpdate = true;
    // 海に溶ける团 + 上の溜まり: 呼吸するようにゆっくり脈動 (位相は島ごとにずらす)
    n = 0;
    for (const p of allPools) {
      const s = p.r * (1 + 0.07 * Math.sin(t * 0.8 + p.ph));
      poolFade.setX(n, 0.3 + 0.05 * Math.sin(t * 0.5 + p.ph * 1.7));
      _fm.compose(_fp.set(p.x, p.y, p.z), _fq.identity(), _fs.set(s, 1, s));
      poolMesh.setMatrixAt(n, _fm);
      n++;
    }
    poolMesh.count = n;
    poolMesh.instanceMatrix.needsUpdate = true;
    poolFade.needsUpdate = true;
  }

  // ---- 雲の房 (島まわりの柔らかな雲・ゆっくり動く) ----
  const puffTex = canvasTex(128, 128, (g, w, h) => {
    for (let i = 0; i < 5; i++) {
      const x = 64 + (Math.random() - 0.5) * 44, y = 64 + (Math.random() - 0.5) * 30;
      const r = 26 + Math.random() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,232,214,0.55)');
      gr.addColorStop(0.6, 'rgba(240,185,195,0.22)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
  // 雲の房 14 個: 島のまわり 10 + 遠景 4 (島と地平の間にも雲の層が見える)
  const puffs = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random();
    const far = i >= 10;
    const dist = far ? 95 + Math.random() * 60 : 26 + Math.random() * 70;
    const m = new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0.34 + Math.random() * 0.2 });
    const s = new THREE.Sprite(m);
    const sc = (far ? 26 : 16) + Math.random() * 20;
    s.scale.set(sc, sc * 0.55, 1);
    s.position.set(Math.cos(a) * dist - 5, -13 + Math.random() * 9, Math.sin(a) * dist);
    s.userData.base = s.position.clone();
    s.userData.ph = Math.random() * 7;
    root.add(s);
    puffs.push(s);
  }

  // ---- 遠景の滝 (回 75 の 2 周目): 遠景の島の 3 つに滝を置く ----
  // 既定の視点 (カメラから舞台中心へ) に近い順に 3 つ選ぶ。水板は全部 1 mesh に
  // merge (本体の滝と同じ fallMat を共有するので模様の流れも同じ速さ)。足場の霧は
  // 雲の房 (puffs) に入れて一緒に揺らす。draw call: 水板 +1・霧 +3。
  {
    const viewAz = Math.atan2(-35.9, -15.2); // 既定カメラから舞台中心への方位 (atan2(z, x))
    const angDiff = (a, b) => {
      let d = (a - b) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return Math.abs(d);
    };
    const picks = farIsl
      .map((f) => ({ f, d: angDiff(Math.atan2(f.p.z, f.p.x), viewAz) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    const geos = [];
    for (const pk of picks) {
      const f = pk.f;
      const ai = Math.atan2(f.p.z, f.p.x);
      const topY = f.p.y + 0.1, botY = -16.0;
      const H = topY - botY;
      // 本体の滝と同じ作り方 (開いた円柱の一部 + 頂点色の alpha で上下を溶かす)
      const geo = new THREE.CylinderGeometry(0.5, 0.9, H, 8, 6, true, Math.PI / 2 - ai - 0.95, 1.9);
      const pos = geo.attributes.position;
      const col = new Float32Array(pos.count * 4);
      for (let i2 = 0; i2 < pos.count; i2++) {
        const y = pos.getY(i2);
        const kTop = Math.min(1, Math.max(0, (H / 2 - y) / 0.8));
        const kBot = Math.min(1, Math.max(0, (y + H / 2) / 2.6));
        const a = kTop * kTop * (3 - 2 * kTop) * kBot * kBot * (3 - 2 * kBot);
        col[i2 * 4] = 1; col[i2 * 4 + 1] = 1; col[i2 * 4 + 2] = 1; col[i2 * 4 + 3] = a;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
      geo.translate(f.p.x + Math.cos(ai) * (f.r - 0.8), (topY + botY) / 2, f.p.z + Math.sin(ai) * (f.r - 0.8));
      geos.push(geo);
      // 足場の霧 (雲の房に入れて一緒に揺らす)
      const m = new THREE.Sprite(new THREE.SpriteMaterial({
        map: mistTex, transparent: true, depthWrite: false, opacity: 0.3 + Math.random() * 0.12,
      }));
      const ms = 5 + Math.random() * 3;
      m.scale.set(ms, ms * 0.6, 1);
      m.position.set(f.p.x + Math.cos(ai) * (f.r + 0.6), -15.4, f.p.z + Math.sin(ai) * (f.r + 0.6));
      m.userData.base = m.position.clone();
      m.userData.ph = Math.random() * 7;
      root.add(m);
      puffs.push(m);
    }
    if (geos.length) {
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, fallMat);
      mesh.renderOrder = 1;
      root.add(mesh);
    }
  }

  // ---- 更新 ----
  let flickerT = 0, hurtT = 0, livesRatio = 1;
  let victoryT = -1; // 勝ちの光 (I37): -1 = 非表示。勝利で main.js が victoryBurst() を呼ぶ。
  api.flicker = function () { flickerT = 0.7; hurtT = 1.6; };
  // 門の光膜の盛り上がり (I42): ボスの出現・最後の波で門がゆっくり明るくなる。
  // 立ち 0.6 秒 → 保ち 0.5 秒 → 消え 1.6 秒 (局所的な面だけで点滅の決まりを守る)。
  let gateSurgeT = -1, gateSurgeK = 1;
  api.gateSurge = function (strength = 1) {
    gateSurgeT = 0;
    gateSurgeK = Math.max(0.2, Math.min(1.5, strength || 1));
  };
  // 門の緊張 (I03 4周目): 準備の時間の残り 5 秒間で光膜の脈動が速く明るくなる (0..1)。
  // 「門が開こうとしている」がカウントダウンと一緒に読める。main.js の frame から
  // 毎フレーム呼ばれる (build 以外や一時停止中は 0 になり、盛り上がり (gateSurge)
  // とは重ならない)。光るのは門の小さな面だけで点滅の決まりを守る。
  let gateTension = 0;
  api.gateTension = function (k) { gateTension = Math.max(0, Math.min(1, k || 0)); };
  // 道の灯の盛り上がり (I42 3周目の取り残しを直したもの): 最後の波とボスの波で
  // 道の灯がゆっくり明るくなる。立ち 0.6 秒 → 保ち 0.5 秒 → 消え 1.6 秒
  // (gateSurge と同じ包絡・光るのは小さな灯の面だけで点滅の決まりを守る)。
  // 灯は merge された 1 mesh なので全灯が 1 つの包絡で明るくなる
  // (門の盛り上がり (gateSurge) と道側の盛り上がり (pathFlare) が 一組で 読める)。
  let pathFlareT = -1, pathFlareK = 1;
  const LAMP_BASE = 2.6; // lampMat の基準の輝度 (I07 2周目で決めた量)
  api.pathFlare = function (strength = 1) {
    pathFlareT = 0;
    pathFlareK = Math.max(0.2, Math.min(1.5, strength || 1));
  };
  // ボスの気分光 (I42): ボスの波のあいだ半球光と平行光がゆっくり暗くなる (1.2 秒かけて)。
  // off にすると同じ速さで戻る。光の変化は 0.3 秒以上かける (点滅の決まり)。
  let moodK = 0, moodTarget = 0;
  api.bossMood = function (on) { moodTarget = on ? 1 : 0; };
  // 命の割合 (灯台の光の弱さに使う)。main.js の frame から毎フレーム呼ばれる。
  api.setLivesRatio = function (r) { livesRatio = Math.max(0, Math.min(1, r || 0)); };
  // 勝ちの光 (I37): 灯台の光が大きく広がる (輪 3 つ + 灯台の光が明るくなる)。
  // 包絡は 0.5 秒で立ち → 保つ → 2.4 秒かけて消す (画面全体の点滅ではない = 点滅の決まり)。
  api.victoryBurst = function () { victoryT = 0; };
  api.endVictory = function () {
    victoryT = -1;
    for (const r of victoryRings) { r.visible = false; r.material.opacity = 0; }
    for (const r of victorySeaRings) { r.visible = false; r.material.opacity = 0; }
  };
  api.animate = function (dt, t, camera) {
    // 景色の飾り (回 75): 雲の柱・鳥の群れ・太陽の映り・光の帯 (ambiant に 1 度だけ作る)
    const ambS = scene.userData.__ambient;
    if (ambS && ambS.updateScenery) ambS.updateScenery(t, camera);
    sea1.material.map.offset.x = t * 0.004; sea1.material.map.offset.y = t * 0.002;
    sea2.material.map.offset.x = -t * 0.003;
    // 二层の海: sea2 は逆向きにゆっくり回りながら上下に揺れる (層の drift が読める)
    sea2.rotation.z = t * 0.0035;
    sea2.position.y = -27 + Math.sin(t * 0.21) * 0.6;
    for (const s of puffs) {
      // ゆっくり揺れるだけ (teleport しない)
      s.position.x = s.userData.base.x + Math.sin(t * 0.05 + s.userData.ph) * 6;
      s.position.z = s.userData.base.z + Math.cos(t * 0.04 + s.userData.ph) * 4;
      s.position.y = s.userData.base.y + Math.sin(t * 0.11 + s.userData.ph) * 0.6;
    }
    sea1.position.y = -18 + Math.sin(t * 0.3) * 0.4;
    updateShards(t); // 浮く岩の欠片 (I04 3 周目)
    // 灯台: 回る光のビームと雲の海の光の団 (ビームと同じ速さで跟着して動く)
    const ry = t * 0.55;
    beamGroup.rotation.y = ry;
    crystalRing.rotation.z = t * 0.4;
    crownRing.rotation.y = -t * 0.7; // 冠の輪はクリスタル輪と逆向きに
    seaGlowA.position.set(api.lighthousePos.x + Math.cos(ry) * 40, -17.25, api.lighthousePos.z - Math.sin(ry) * 40);
    seaGlowB.position.set(api.lighthousePos.x - Math.cos(ry) * 40, -17.25, api.lighthousePos.z + Math.sin(ry) * 40);
    updateFalls(dt, t, camera);
    // ボスの気分光 (I42): moodK が 1.2 秒かけて目標へ動く (変化は 0.3 秒以上)。
    if (moodK !== moodTarget) {
      const step = dt / 1.2;
      moodK += Math.max(-step, Math.min(step, moodTarget - moodK));
    }
    const ambL = scene.userData.__ambient;
    if (ambL && ambL.hemiBaseInt) {
      ambL.hemi.intensity = ambL.hemiBaseInt * (1 - 0.22 * moodK);
      ambL.sunLight.intensity = ambL.sunBaseInt * (1 - 0.16 * moodK);
    }
    // 門の光膜 (I42): 通常の脈動 + 盛り上がり (立ち 0.6 秒 → 保ち → 消え 1.6 秒)。
    let surgeEnv = 0;
    if (gateSurgeT >= 0) {
      gateSurgeT += dt;
      const gt = gateSurgeT;
      if (gt > 2.7) {
        gateSurgeT = -1;
      } else {
        const rise = Math.min(1, gt / 0.6);
        const hold = gt < 1.1 ? 1 : Math.max(0, 1 - (gt - 1.1) / 1.6);
        surgeEnv = rise * rise * (3 - 2 * rise) * hold * hold * (3 - 2 * hold);
      }
    }
    const veil = gate.userData.veil;
    // 緊張の脈動 (I03 4周目): 残り 5 秒間は速い sin (5.5 rad/s) で +0..0.20 の明るさ。
    // 通常の脈動 (2.2 rad/s) と surge (波の始め) とは重ならない。
    const tenPulse = gateTension * (0.10 + 0.10 * Math.sin(t * 5.5));
    veil.material.opacity = 0.45 + Math.sin(t * 2.2) * 0.12 + 0.3 * surgeEnv * gateSurgeK + tenPulse;
    const veilSc = 1 + 0.1 * surgeEnv * gateSurgeK + gateTension * 0.03;
    veil.scale.set(veilSc, veilSc, 1);
    // 道の灯 (I42 3周目): 包絡で明るくなる (ピークで基準の 2 倍まで・ブルームの halo が
    // 道の筋として太くなる)。終わりには基準の 2.6 に戻す (残った明るさがない)。
    let pEnv = 0;
    if (pathFlareT >= 0) {
      pathFlareT += dt;
      const pt = pathFlareT;
      if (pt > 2.7) {
        pathFlareT = -1;
      } else {
        const rise = Math.min(1, pt / 0.6);
        const hold = pt < 1.1 ? 1 : Math.max(0, 1 - (pt - 1.1) / 1.6);
        pEnv = rise * rise * (3 - 2 * rise) * hold * hold * (3 - 2 * hold);
      }
    }
    // I07 4 周目: 道の灯は毎フレームゆっくり呼吸する (振幅 5%・最低 2.6×0.95=2.47 で
    // リニア輝度 0.985 ≥ 閾値 0.82)。halo が脈動して「道の灯」が静止画でも読める。
    // 盛り上がり (pathFlare) はこの上に掛かる (ピーク 5.2×呼吸 で 4.94〜5.46)。
    lampMat.emissiveIntensity = LAMP_BASE * (1 + 0.05 * Math.sin(t * 1.1)) * (1 + pEnv * pathFlareK);
    // 被弾 (命の減り): 光が弱まり、ふちが赤く光る。赤いふちは局所的な小さな面だけ
    // (~1.5Hz の脈動・0.16 秒で立ち 0.5 秒かけて消す) で点滅の決まりを守る。
    if (flickerT > 0) flickerT -= dt;
    let hurtEnv = 0;
    if (hurtT > 0) {
      hurtT -= dt;
      const p = Math.max(0, hurtT) / 1.6;
      hurtEnv = Math.min(1, (1 - p) / 0.1, p / 0.3);
    }
    // 勝ちの光 (I37): 包絡 0.5 秒で立ち → 3.4 秒まで保つ → 2.4 秒かけて消す。
    // 灯台の光 (灯室・窓・輪・ビーム・ハロー・海の光の团) を大きく明るくし、
    // 光の輪 3 つが灯台から大きく広がる (局所的な面だけで点滅の決まりを守る)。
    let vicEnv = 0;
    if (victoryT >= 0) {
      victoryT += dt;
      const vt = victoryT;
      if (vt > 6.2) {
        victoryT = -1; // 終わり (輪は 3.7 秒までに全部広がり隠済み)
      } else {
        const rise = Math.min(1, vt / 0.5);
        const fall = vt < 3.4 ? 1 : Math.max(0, 1 - (vt - 3.4) / 2.4);
        vicEnv = rise * rise * (3 - 2 * rise) * (fall * fall * (3 - 2 * fall));
        for (let i = 0; i < victoryRings.length; i++) {
          const rt = vt - i * 0.55; // ずらしながら広がる
          const m = victoryRings[i];
          if (rt <= 0 || rt > 2.6) { m.visible = false; continue; }
          m.visible = true;
          const k = rt / 2.6;
          const sc = 1 + k * 26;
          m.scale.set(sc, 1, sc);
          m.material.opacity = 0.55 * (1 - k) * (1 - 0.35 * k);
        }
        // 海の輪 (I37 2周目): 灯台の根元から海面を伝ってゆっくり広がる (4.2 秒・半径 ~55 倍)。
        // 立ち 0.4 秒の包絡を掛けてから消えへ (点滅の決まりを守る・局所的な面だけ)。
        for (let i = 0; i < victorySeaRings.length; i++) {
          const rt = vt - 0.4 - i * 0.9;
          const m = victorySeaRings[i];
          if (rt <= 0 || rt > 4.2) { m.visible = false; continue; }
          m.visible = true;
          const k = rt / 4.2;
          const rise = Math.min(1, rt / 0.4);
          const sc = 1 + k * 54;
          m.scale.set(sc, 1, sc);
          m.material.opacity = 0.4 * rise * (1 - k) * (1 - 0.5 * k);
        }
      }
    }
    // 命が減ると灯台の光は弱まる (満灯 2.8 → 残命わずか 2.0 ベース)
    const lampBase = 2.0 + 0.8 * livesRatio;
    const flick = flickerT > 0
      ? 1 + Math.sin(t * 40) * 1.0 * Math.max(0, flickerT / 0.7)
      : 1 + Math.sin(t * 1.7) * 0.09;
    lampMesh.material.emissiveIntensity = lampBase * flick * (1 - 0.45 * hurtEnv) * (1 + 1.7 * vicEnv);
    windowMesh.material.emissiveIntensity = 2.4 * (1 - 0.5 * hurtEnv) * (0.9 + 0.1 * Math.sin(t * 2.3)) * (1 + 1.2 * vicEnv);
    // I07 4 周目: クリスタル輪もゆっくり呼吸 (振幅 5%・最低 2.2×0.95=2.09 で輝度 1.195 ≥ 0.82)。
    crystalRing.material.emissiveIntensity = 2.2 * (1 + 0.05 * Math.sin(t * 0.8 + 2)) * (1 - 0.4 * hurtEnv) * (1 + 1.0 * vicEnv);
    // 紋も命の割合に追従する (満灯 2.0 → わがとき 1.5 ベース)
    runeMesh.material.emissiveIntensity = 2.0 * (0.75 + 0.25 * livesRatio) *
      (1 - 0.45 * hurtEnv) * (0.9 + 0.1 * Math.sin(t * 2.1 + 1)) * (1 + 1.2 * vicEnv);
    coreMat.opacity = 0.22 * (1 - 0.55 * hurtEnv) * (0.85 + 0.15 * Math.sin(t * 1.7 + 0.4)) * (1 + 1.4 * vicEnv);
    pillarMat.opacity = 0.35 * (0.85 + 0.15 * Math.sin(t * 1.7)) * (1 - 0.5 * hurtEnv) * (1 + 1.0 * vicEnv);
    seaPoolMat.opacity = (0.09 + 0.03 * Math.sin(t * 1.7 + 2)) * (1 - 0.5 * hurtEnv) * (1 + 1.2 * vicEnv);
    beamMat.opacity = 0.35 * (1 - 0.55 * hurtEnv) * (0.85 + 0.15 * Math.sin(t * 1.7)) * (1 + 1.4 * vicEnv);
    lampLight.intensity = 30 * (0.55 + 0.45 * livesRatio) * (1 - 0.5 * hurtEnv) * (1 + 1.2 * vicEnv);
    haloMat.opacity = (0.4 + 0.08 * Math.sin(t * 1.7)) * (1 - 0.55 * hurtEnv) * (1 + 0.8 * vicEnv);
    seaGlowMat.opacity = (0.16 + 0.05 * Math.sin(t * 1.7 + 1)) * (1 - 0.6 * hurtEnv) * (1 + 1.5 * vicEnv);
    const haloSc = 7 * (1 + 2.0 * vicEnv);
    lampHalo.scale.set(haloSc, haloSc, 1);
    if (hurtEnv > 0.01) {
      redRim.visible = true;
      redRim.material.opacity = Math.min(1, hurtEnv * 1.4);
      redRim.material.emissiveIntensity = 3.4 * hurtEnv * (0.55 + 0.45 * Math.sin(t * Math.PI * 3));
    } else {
      redRim.visible = false;
    }
  };

  // カメラの狙い点 (舞台の中心)。ステージが変わったら main.js がこれに合わせる。
  api.center = stage === 2 ? new THREE.Vector3(-4, 1, 4) : stage === 3 ? new THREE.Vector3(-3, 1, -1) : new THREE.Vector3(-4, 1, -1);
  // カメラの動き回れる範囲と「全体が見える」距離の材料 (I45): 島的位置から計算する。
  // bounds = main.js の camTarget が動ける範囲 (島のふち + 余白 M)。
  // extent = 中心から島のふちまでの最大の距離 (ステージの広さ。戻り時の寄る距離に使う)。
  {
    const M = 9; // 島のふちからの余白 (島の外側も少し見せる)
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, extent = 0;
    for (const isle of ISLES) {
      minX = Math.min(minX, isle.p.x - isle.r);
      maxX = Math.max(maxX, isle.p.x + isle.r);
      minZ = Math.min(minZ, isle.p.z - isle.r);
      maxZ = Math.max(maxZ, isle.p.z + isle.r);
      extent = Math.max(extent, Math.hypot(isle.p.x - api.center.x, isle.p.z - api.center.z) + isle.r);
    }
    api.bounds = { minX: minX - M, maxX: maxX + M, minZ: minZ - M, maxZ: maxZ + M };
    api.extent = extent;
  }
  // この舞台の root を破棄する (空・海・明かりは共有なので触らない)
  api.dispose = function () {
    scene.remove(root);
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (m.normalMap) m.normalMap.dispose();
        if (m.roughnessMap) m.roughnessMap.dispose();
        m.dispose();
      }
    });
  };

  return api;
}
