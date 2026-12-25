// main.js - 「かぞえ丸と五つの塔」の画面 (three.js)。
// 計算は全部 js/rules.js。ここは絵と動きとクリックだけ。

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { STAGES } from './stages.js';
import { createRun, findRoom, canEnter, step, starsForAttempt, firstUnplayedIndex, nextStageIndex, allClearTotal, simulate as simRules } from './rules.js';
import { cloudScale, heroNumHeight, labelBox, labelSideX, HERO_NUM_Y, labelGrow, pxPerWorld } from './layout.js';
import { sfx, music } from './sound.js';
import { drawTitleLogo } from './logo.js';
import { loadRecord, saveRecord } from './record.js';

// ---------- 基本 ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc8ae);
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);

const hemi = new THREE.HemisphereLight(0xfff6e0, 0x7fa886, 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
sun.position.set(6, 12, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
// 3周目 (I25): 影の 範囲を 広げる。土地ごとの 低い sun (夕方の 光) では
// 影が 塔の 背の 1.5 倍以上の 長さまで 伸びる ので、従来 (±14) では 途中で
// 切れる。±20 に 広げても 2048 map なので 1 texel ≈ 0.02 world (十分 細かい)。
// 低い 光の 角度で 面が ざらつかないよう normalBias を 入れる。
sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -12;
sun.shadow.normalBias = 0.04;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);

// ---------- 土地ごとの 光と影 (I25) ----------
// 光の 色が 土地ごとに 変わる (ART「土地ごとの色」)。sun が 影を つけ、
// hemi が 影の 中を 埋める。光の 総量は 草原 (いちばん 明るい 土地) を 超えず、
// 遊ぶ画面の 平均 60〜170・235 以上の画素 12% 未満 (ART「明るさ」) を 崩さない。
// 影の 中は hemi だけなので、hemi を 下げると 影の 輪郭が はっきり する
// (物に 影が ついた 立体に なる)。2周目 (I25): 1周目より一段 影を 出やすく
// した — hemi を 0.8〜0.85 から 0.68〜0.75 へ、sun を 0.1 ほど 上げて
// 照る所の 総量は ほぼ そのまま (白飛びの 予防線を 崩さない)。影の 中だけ
// 暗くなるので 塔の 凹みと 置き物の 影が 読める。hemiGround の色も 5 土地
//すべて 変えて、影の 中の 色まで 土地の 色に 寄せる。
// 3周目 (I25): 光の 角度 (sunPos) を 土地ごとに 変えた。2周目まで sun は
// (6,12,8) 固定で、影が 塔の うしろ (手前カメラから 見えない 方) に 落ちて
// 地面が 平らな 板に 見えていた。横 (|x| が 大きい) から 当てて 影を 塔の
// 横へ 流し、手前 (z 正) から 当てて 部屋の 中と 顔の 方を 照らす。
//   1 草原: 朝の 光が 右から (影は 左うしろへ)
//   2 砂の市場: 高い 昼の光 (影は 短く・足もと中心)
//   3 きのこの森: 左の 葉すきまの 光 (影は 右へ)
//   4 雪山: 低い つめたい 光が 左から (長い 影が 右へ)
//   5 雲の上: 低い 夕焼けの 光が 右から (一番長い 影が 左へ)
// y は 8〜15・z は 4〜7 に 収めて 地面の NdotL を 従来 (0.77) の 近くに 保ち、
// 遊ぶ画面の 平均 60〜170 を 崩さない (影の 分だけ やや 暗くなる 側)。
const PLACE_LIGHT = {
  1: { hemiSky: 0xfff6e0, hemiGround: 0x7fa886, hemi: 0.72, sun: 0xfff2d8, sunI: 1.7, sunPos: [10, 12, 6] },  // 草原: あったかい 朝の光
  2: { hemiSky: 0xffe9c0, hemiGround: 0xb09468, hemi: 0.75, sun: 0xffdca0, sunI: 1.7, sunPos: [8, 13, 6] },   // 砂の市場: あったかい 昼の光
  3: { hemiSky: 0xdcecc4, hemiGround: 0x2f5a3e, hemi: 0.68, sun: 0xf2ecc4, sunI: 1.6, sunPos: [-9, 12, 6] },  // きのこの森: 葉の すきまの 光 (影は 深緑)
  4: { hemiSky: 0xd4e2f4, hemiGround: 0x7a8ca6, hemi: 0.72, sun: 0xe8f2ff, sunI: 1.65, sunPos: [-10, 10, 5] }, // 雪山: つめたい 晴れの光 (影は 青み)
  5: { hemiSky: 0xffcf9e, hemiGround: 0xc08868, hemi: 0.75, sun: 0xffb87a, sunI: 1.7, sunPos: [10, 9, 5] },   // 雲の上: 夕焼けの 金の光
};
function applyPlaceLighting(place) {
  const L = PLACE_LIGHT[place] || PLACE_LIGHT[1];
  hemi.color.setHex(L.hemiSky);
  hemi.groundColor.setHex(L.hemiGround);
  hemi.intensity = L.hemi;
  sun.color.setHex(L.sun);
  sun.intensity = L.sunI;
  sun.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
}

const stageGroup = new THREE.Group();
scene.add(stageGroup);

// ---------- 使い回し (I23) ----------
// 同じ形と材料は 1 回だけ作って 使い回す (draw call と メモリを 抑える)。
// userData.shared を 付けた物は clearStage が 捨てない (面を 超えて 生きる)。
const sharedGeoCache = new Map();
function sharedGeo(key, make) {
  let g = sharedGeoCache.get(key);
  if (!g) { g = make(); g.userData.shared = true; sharedGeoCache.set(key, g); }
  return g;
}
const sharedMatCache = new Map();
function sharedMat(key, make) {
  let m = sharedMatCache.get(key);
  if (!m) { m = make(); m.userData.shared = true; sharedMatCache.set(key, m); }
  return m;
}
const sharedTexCache = new Map();
function sharedTex(key, make) {
  let t = sharedTexCache.get(key);
  if (!t) { t = make(); t.userData.shared = true; sharedTexCache.set(key, t); }
  return t;
}

// ---------- 状態 ----------
let phase = 'title';          // title | select | play | win | lose | allClear | paused
let stageIdx = 0;
let selectFrom = 'title';     // 一覧へ行く前の phase (もどる時に戻る先)
let selectFocus = 1;          // 一覧の キーボードの カーソル (面の id。I12 2周目)
let run = null;               // rules.js の run
let busy = false;
let runGen = 0;              // startStage のたびに増える (動きの間の やり直し/open で古い動きを無効にする)
let winCheer = false;        // 勝ち画面で 大喜びを 続けているか (I19 2周目。buildStage で リセット)
let winSparkAt = -99;        // 歓声中の ちいさな 星の だいたい 次回 時刻 (I19 3周目)
let last = null;              // { result, reason, steps, power, trace }
const stars = new Array(20).fill(0);
const attempts = {};          // 面の id -> 挑戦回数
let finishedAt = null;        // 全部おわりの 日時 (ミリ秒)。記録から 読み、
                              // 最初の 全部おわりで 決める (I32 2周目)
const roomViews = new Map();  // roomId -> { group, content, faceAnchor, faceScale, labelSprite, floorMat, center }
// もくもくの 待つ 動き (ゆらゆらと 呼吸。I14 2周目)。内の group だけ触るので
// 飛びの 動き (content の position/rotation/scale)と 競合しない。
const cloudIdles = [];  // { g, s (体の基数), ph (位相), view }
// 種類の 置き物の 待つ 動き (I17 3周目): うずまきは 回って 回り、びんは ぷかぷか、
// とげは 呼吸する (ART「種類を 色と形で 一目で分かる」)。内の group/メッシュだけ
// 触るので 部屋を 入る 動きと 競合しない (とげは spikeHold で 譲る)。
const typeIdles = [];  // { view, kind, ph, prop?, spikes?, swirl?, liquidMat? }
let roomInst = null;          // { walls, cols, capfeet } 壁・柱・台と足 の InstancedMesh (I23)
let hintHand = null;          // 入る部屋を指さす小さな手 (面 1 だけ。I24)
let towerFlag = null;         // 今いる塔が分かる小さな旗 (全部の面。I24)
let heroBlob = null;          // かぞえ丸の 足もとの やわらかい影 (I25。飛び上がると shrinks)
let hero = null;              // { group, numSprite, faceAnchor }
let standbyPos = new THREE.Vector3();
let heroBase = new THREE.Vector3();   // 待っている位置 (ゆらゆらの基準)

const curStage = () => STAGES[stageIdx] || null;

// ---------- tiny tween ----------
const tweens = [];
function tween(dur, fn, done) { const tw = { t: 0, dur, fn, done, dead: false }; tweens.push(tw); return tw; }
function wait(s) { return new Promise((res) => tween(s, () => {}, res)); }
// 動きを全部やめて終わらせる (done を呼ぶので、待っていた Promise は進んで gen 検査で止まる)。
function cancelTweens() {
  const old = tweens.splice(0, tweens.length);
  for (const tw of old) { if (tw.done) tw.done(); }
}
const easeIO = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

// ---------- 文字 sprite ----------
// 数字の texture は 文字と色ごとに 1 回だけ描いて 使い回す (I23)。
// sprite は 動きごとに 作り直るので、texture だけ cache から 借りる。
const labelTexCache = new Map();
const LABEL_FONT = '900 176px "Hiragino Maru Gothic ProN", "BIZ UDMaru", "Yu Gothic UI", "Noto Sans JP", sans-serif';
const LABEL_REF_H = 236;   // worldH の 換算 基準 (前の canvas の 高さ。I34)
function getLabelTexture(text, color) {
  const key = text + '|' + color;
  let tex = labelTexCache.get(key);
  if (!tex) {
    // 大きく丸い字・濃い縁取り (ART.md)。canvas は 文字を 測って ぴったり
    // 作る (I31): sprite の 四角が 絵と 同じ大きさになり、getState の
    // label 四角が 透明な余白ぶん 大きくなる ことが ない。
    // 高さは 文字の 実際の bounding box で 詰める (I34)。support 無い環境は
    // 換算の 目安 (130/26) に 戻る (字の 大きさは 同じ)。
    const m = document.createElement('canvas').getContext('2d');
    m.font = LABEL_FONT;
    const mt = m.measureText(text);
    const pad = 28;   // 縁取り (44 の 半分) + わずかな 余裕 (I05 4周目: 縁取り 44)
    const asc = mt.actualBoundingBoxAscent != null ? mt.actualBoundingBoxAscent : 130;
    const desc = mt.actualBoundingBoxDescent != null ? mt.actualBoundingBoxDescent : 26;
    // I31 3周目: 3 けた以上の 数字は けたと けたの 間隔を 少し 詰める
    // (0.94)。横の 広がりだけが 減るので 読みやすさは 変えず、側の 札や
    // 上 の 数字が 隣の塔・となりの部屋に 近づく 量を 減らす。
    // 1 文字ずつ 測って 引くので font の 差に 左右されない。
    const chars = Array.from(text);
    const tight = chars.length >= 3;
    const charW = chars.map((ch) => m.measureText(ch).width);
    const adv = tight ? charW.reduce((a, b) => a + b, 0) * 0.94 : mt.width;
    const c = document.createElement('canvas');
    c.width = Math.ceil(adv) + pad * 2;
    c.height = Math.ceil(asc + desc) + pad * 2;
    const g = c.getContext('2d');
    g.font = LABEL_FONT;
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round'; g.miterLimit = 2;
    g.lineWidth = 44; g.strokeStyle = '#2b1c11';   // 濃い縁取り (ART・I05 4周目: 34 → 44)
    // 丸い字 (I05 4周目): 縁取りの うしろに 字の 色で やや 太く 縁取りを
    // 一つ (lineJoin/lineCap が round なので 字の 角が まるく 太る)。
    // そのうしろに 本来の fill。ink は advance の 外へ 最大 22 (縁取り)
    // だけ 出る ので pad 28 に 収まる (canvas の 外へ 切れない)。
    const by = pad + asc;
    if (tight) {
      // 縁取りを 全部 描いてから 字を 全部 乗せる (従来と 同じ 順。隣の
      // 字の 縁取りが 自分の 字の 縁を 隠さない)。
      g.textAlign = 'left';
      let x = (c.width - adv) / 2;
      chars.forEach((ch, i) => { g.strokeText(ch, x, by); x += charW[i] * 0.94; });
      g.strokeStyle = color; g.lineWidth = 14;
      x = (c.width - adv) / 2;
      chars.forEach((ch, i) => { g.strokeText(ch, x, by); x += charW[i] * 0.94; });
      x = (c.width - adv) / 2;
      g.fillStyle = color;
      chars.forEach((ch, i) => { g.fillText(ch, x, by); x += charW[i] * 0.94; });
    } else {
      g.textAlign = 'center';
      const bx = c.width / 2;
      g.strokeText(text, bx, by);
      g.strokeStyle = color; g.lineWidth = 14;
      g.strokeText(text, bx, by);
      g.fillStyle = color;
      g.fillText(text, bx, by);
    }
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;   // sprite と ともに 捨てない (clearStage も 読む)
    tex.userData.aspect = c.width / c.height;   // sprite の 幅は これに 従う (I31)
    tex.userData.refH = c.height;   // makeTextSprite が worldH を 換算する高さ (I34)
    labelTexCache.set(key, tex);
  }
  return tex;
}
// 数字の sprite は「字の高さ」で 作る (I31)。幅は texture の aspect。
// けたの多い数字ほど 横に 広がり、高さは 全部の数字で 同じになる。
// worldH は LABEL_REF_H (前の canvas の 高さ) で 換算する (I34): canvas を
// ぴったり に しても 画面上の 字の 大きさは 従来と 同じ (見た目を変えない)。
function makeTextSprite(text, color, worldH) {
  const tex = getLabelTexture(text, color);
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const k = tex.userData.refH / LABEL_REF_H;
  spr.scale.set(worldH * k * tex.userData.aspect, worldH * k, 1);
  return spr;
}

const KIND_LABEL = {
  enemy: (v) => [String(v), '#ff6a55'],
  boss: (v) => [String(v), '#ffd23a'],
  gold: (v) => ['+' + v, '#ffcf3a'],
  mul: (v) => ['×' + v, '#5ad06a'],
  minus: (v) => ['−' + v, '#c07ae8'],
  div: (v) => ['÷' + v, '#5aa8e8'],
};

// ---------- かぞえ丸 ----------
// 目を回すときのうずまき (canvas の模様。ART「負けて目を回す」)
// 奥の壁の模様 (ART「奥の壁の模様」。土地ごとの canvas 模様)。
// 白地 + 薄暗い形だけを描き、material の color (土地の壁色) がそのまま効くようにする。
function makeWallTexture(place) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  const dark = 'rgba(70,45,25,0.17)';
  const lighter = 'rgba(255,255,255,0.20)';
  // 決まった並びの "でたらめ" (見た目専用。node 側とは無関係)
  let seed = 7 + place * 13;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  if (place === 1) {
    // 草原: 小さな葉とまるい点
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 256, y = rnd() * 256;
      g.fillStyle = i % 2 ? dark : lighter;
      g.beginPath();
      g.ellipse(x, y, 9, 4.5, rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = dark;
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 2.4, 0, Math.PI * 2); g.fill();
    }
  } else if (place === 2) {
    // 砂の市場: 日よけのじま と ひし模様
    for (let y = 0; y < 256; y += 64) {
      g.fillStyle = (y / 64) % 2 ? dark : lighter;
      g.fillRect(0, y, 256, 26);
    }
    g.strokeStyle = dark; g.lineWidth = 3;
    for (let x = 32; x < 256; x += 64) {
      for (let y = 40; y < 256; y += 64) {
        g.beginPath();
        g.moveTo(x, y - 10); g.lineTo(x + 10, y); g.lineTo(x, y + 10); g.lineTo(x - 10, y);
        g.closePath(); g.stroke();
      }
    }
  } else if (place === 3) {
    // きのこの森: 大小のほうし (まるい点) と arc
    for (let i = 0; i < 20; i++) {
      g.fillStyle = i % 2 ? dark : lighter;
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 4 + rnd() * 9, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = dark; g.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 8 + rnd() * 8;
      g.beginPath(); g.arc(x, y, r, Math.PI, Math.PI * 2); g.stroke();
    }
  } else if (place === 4) {
    // 雪山: 小さな雪の結晶 (6 本の線) と点
    g.strokeStyle = lighter; g.lineWidth = 2.5; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 5 + rnd() * 5;
      for (let a = 0; a < 3; a++) {
        const ang = a * Math.PI / 3;
        g.beginPath();
        g.moveTo(x - Math.cos(ang) * r, y - Math.sin(ang) * r);
        g.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
        g.stroke();
      }
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = dark;
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 2, 0, Math.PI * 2); g.fill();
    }
  } else {
    // 雲の上: うずまきの弧
    g.strokeStyle = dark; g.lineWidth = 3.5; g.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 7 + rnd() * 9;
      g.beginPath(); g.arc(x, y, r, rnd() * Math.PI, rnd() * Math.PI + Math.PI * 1.2); g.stroke();
    }
    g.fillStyle = lighter;
    for (let i = 0; i < 10; i++) {
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 3, 0, Math.PI * 2); g.fill();
    }
  }
  // 小さな まるまど (I09 3周目): からまど + 十字のみねらんだ + 玻璃の やわらかい
  // 明かり。repeat 2 なので 壁に 2つ 並ぶ。模様の 薄暗い 線だけで 土地の 壁色を
  // 壊さない (腰壁と 同じ 決まり)。
  for (const wx of [70, 190]) {
    const wy = 92, wr = 22;
    g.fillStyle = 'rgba(70,45,25,0.20)';
    g.beginPath(); g.arc(wx, wy, wr + 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,246,220,0.30)';
    g.beginPath(); g.arc(wx, wy, wr, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(70,45,25,0.26)'; g.lineWidth = 3;
    g.beginPath();
    g.moveTo(wx - wr, wy); g.lineTo(wx + wr, wy);
    g.moveTo(wx, wy - wr); g.lineTo(wx, wy + wr);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.20)'; g.lineWidth = 2;
    g.beginPath(); g.arc(wx, wy, wr + 5, 0, Math.PI * 2); g.stroke();
  }
  // 腰壁 (I09 2周目): したの ほうに かべパネルと てすう。壁を 単なる 板に
  // しない (ART「奥の壁の模様」)。模様は 薄暗い 線だけで 土地の 壁色を 壊さない。
  g.fillStyle = 'rgba(70,45,25,0.20)';
  g.fillRect(0, 166, 256, 6);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(0, 172, 256, 3);
  g.lineWidth = 3;
  for (let p = 0; p < 3; p++) {
    const px = 18 + p * 76;
    g.strokeStyle = 'rgba(70,45,25,0.16)';
    g.strokeRect(px, 190, 62, 50);
    g.strokeStyle = 'rgba(255,255,255,0.10)';
    g.strokeRect(px + 4, 194, 54, 42);
  }
  // したの ふちの AO (I09 2周目): 床に つく ところを しんく して やわらかい影。
  const aoB = g.createLinearGradient(0, 256, 0, 196);
  aoB.addColorStop(0, 'rgba(20,14,8,0.20)');
  aoB.addColorStop(1, 'rgba(20,14,8,0)');
  g.fillStyle = aoB;
  g.fillRect(0, 196, 256, 60);
  // よこ側の すみのおおいかげ (奥行き。ART「やわらかい影」)。
  const aoL = g.createLinearGradient(0, 0, 26, 0);
  aoL.addColorStop(0, 'rgba(20,14,8,0.12)');
  aoL.addColorStop(1, 'rgba(20,14,8,0)');
  g.fillStyle = aoL;
  g.fillRect(0, 0, 26, 256);
  const aoR = g.createLinearGradient(256, 0, 230, 0);
  aoR.addColorStop(0, 'rgba(20,14,8,0.12)');
  aoR.addColorStop(1, 'rgba(20,14,8,0)');
  g.fillStyle = aoR;
  g.fillRect(230, 0, 26, 256);
  // 上の slab の 奥行き (I25): 壁の 上を しんく して 部屋の 奥を 見せる (AO)。
  // repeat.y を 1 に したので gradient は 上に 1回だけ 出る。
  const ao = g.createLinearGradient(0, 0, 0, 96);
  ao.addColorStop(0, 'rgba(20,14,8,0.26)');
  ao.addColorStop(1, 'rgba(20,14,8,0)');
  g.fillStyle = ao;
  g.fillRect(0, 0, 256, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

// 床の 板模様 (I09 2周目): 横に 並ぶ 4 枚の 板と くきもつ。白地なので
// material の color (土地の壁色) がそのまま効く。平らな板の絵に しない (ART)。
function makeFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  const rnd = seededRng(9091);
  for (let p = 0; p < 4; p++) {
    const y0 = p * 64;
    g.fillStyle = p % 2 ? 'rgba(120,90,55,0.05)' : 'rgba(255,255,255,0.05)';
    g.fillRect(0, y0, 256, 64);
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = 'rgba(90,60,35,0.06)';
      g.lineWidth = 1 + rnd() * 1.4;
      const gy = y0 + 10 + rnd() * 44;
      g.beginPath();
      g.moveTo(0, gy);
      g.bezierCurveTo(80, gy + (rnd() - 0.5) * 7, 170, gy + (rnd() - 0.5) * 7, 256, gy);
      g.stroke();
    }
    g.fillStyle = 'rgba(60,40,22,0.15)';
    g.fillRect(0, y0, 256, 3);
    if (p % 2 === 0) {
      g.fillStyle = 'rgba(90,60,35,0.10)';
      g.beginPath();
      g.ellipse(40 + rnd() * 170, y0 + 34, 6, 4, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // ふちの AO (I25 3周目): 床が 壁や 柱に つく 四辺を しんく して やわらかい影。
  // 部屋の 中に 接地の 奥行きが できる (壁の 上端の AO と 対)。中心は 明るい
  // ので 床の 光 (emissive と pool) と もくもくの 影は そのまま 読める。
  const aoEdge = (x0, y0, x1, y1) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(20,14,8,0.16)');
    gr.addColorStop(1, 'rgba(20,14,8,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  };
  aoEdge(0, 0, 0, 30);     // うしろの へり
  aoEdge(0, 256, 0, 226);  // てつの へり
  aoEdge(0, 0, 30, 0);     // ひだりの へり
  aoEdge(256, 0, 226, 0);  // みぎの へり
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
let floorTex = null;
function getFloorTex() {
  if (!floorTex) floorTex = makeFloorTexture();
  return floorTex;
}

// 柱の 縦の 溝と すみの AO (I09 3周目): 柱を 単なる 角柱に しない。
// 白地なので material の color (土地の壁色) がそのまま効く (壁と 同じ 決まり)。
function makeColumnTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 256);
  for (let x = 10; x < 128; x += 27) {
    g.fillStyle = 'rgba(70,45,25,0.10)';
    g.fillRect(x, 0, 7, 256);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(x + 7, 0, 4, 256);
  }
  const aoL = g.createLinearGradient(0, 0, 22, 0);
  aoL.addColorStop(0, 'rgba(20,14,8,0.16)');
  aoL.addColorStop(1, 'rgba(20,14,8,0)');
  g.fillStyle = aoL; g.fillRect(0, 0, 22, 256);
  const aoR = g.createLinearGradient(128, 0, 106, 0);
  aoR.addColorStop(0, 'rgba(20,14,8,0.16)');
  aoR.addColorStop(1, 'rgba(20,14,8,0)');
  g.fillStyle = aoR; g.fillRect(106, 0, 22, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
let columnTex = null;
function getColumnTex() {
  if (!columnTex) columnTex = makeColumnTexture();
  return columnTex;
}

// 今入れる部屋の 床の やわらかい 光の ため (I09 2周目): 床に ぬれる
// あったかい 琥珀の 放射状グラデ。emissive と 一緒に ゆらぐ (明滅ではない)。
function makeGlowPoolTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  // 3周目 (I25): 白飛びの 予防線を 一段 厚く (中心 0.52 → 0.46)。光る動きの
  // 間も 白く 飛ばさない (ART「明るさ」)。見た目の 変化は ごく tiny。
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,196,110,0.46)');
  grad.addColorStop(0.55, 'rgba(255,176,84,0.20)');
  grad.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let glowPoolMat = null;
function getGlowPoolMat() {
  if (!glowPoolMat) {
    glowPoolMat = new THREE.MeshBasicMaterial({ map: makeGlowPoolTexture(), transparent: true, depthWrite: false });
  }
  return glowPoolMat;
}

// やわらかい影のにじみ (塔の下。ART「やわらかい影」)。放射状グラデの plane。
function makeBlobTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(32,26,18,0.30)');
  grad.addColorStop(0.7, 'rgba(32,26,18,0.12)');
  grad.addColorStop(1, 'rgba(32,26,18,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 地面の ざらつき (I25・2周目): 土地ごとの 模様。草原は 草の ふき、砂は
// さざなみ、きのこの森は ほうし、雪山は ふぶきと きらっと、雲の上は うずまき。
// 斑は 暗いのと 明るいのを 対に して あるので 平均の 明るさは ほぼ 変わらない
// (ART「明るさ」の 目標を 崩さない)。土地ごとに 1 枚 作って .cache する。
function makeGroundTexture(place) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  const rnd = seededRng(4242 + place * 97);
  for (let i = 0; i < 14; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 18 + rnd() * 30;
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, i % 2 ? 'rgba(40,36,28,0.10)' : 'rgba(255,255,255,0.10)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 220; i++) {
    g.fillStyle = i % 3 ? 'rgba(30,28,22,0.08)' : 'rgba(255,255,255,0.09)';
    g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1 + rnd() * 2.2, 0, Math.PI * 2); g.fill();
  }
  // 土地ごとの 模様 (暗い線/点 と 明るい線/点 の 対)
  if (place === 1) {
    // 草原: 3 本の 線が はねる 草の ふき
    g.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const x = rnd() * 256, y = rnd() * 256, h = 5 + rnd() * 5;
      g.strokeStyle = 'rgba(46,66,34,0.10)';
      g.lineWidth = 2;
      for (const dx of [-3, 0, 3]) {
        g.beginPath();
        g.moveTo(x + dx * 0.4, y);
        g.quadraticCurveTo(x + dx * 0.8, y - h * 0.6, x + dx, y - h);
        g.stroke();
      }
    }
    for (let i = 0; i < 18; i++) {
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1.6 + rnd() * 1.6, 0, Math.PI * 2); g.fill();
    }
  } else if (place === 2) {
    // 砂の市場: 横に 流れる さざなみ (暗い線と、そのしたの 明るい線)
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const y0 = 18 + i * 34;
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(96,74,40,0.10)';
      g.beginPath();
      g.moveTo(0, y0);
      g.bezierCurveTo(70, y0 + 8, 150, y0 - 8, 256, y0);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.beginPath();
      g.moveTo(0, y0 + 6);
      g.bezierCurveTo(70, y0 + 14, 150, y0 - 2, 256, y0 + 6);
      g.stroke();
    }
  } else if (place === 3) {
    // きのこの森: 舞い落ちる ほうし (明るい点) と 小さな arc (暗い)
    for (let i = 0; i < 26; i++) {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 2 + rnd() * 3.4, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(30,50,30,0.12)';
    g.lineWidth = 2.5;
    for (let i = 0; i < 10; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 4 + rnd() * 6;
      g.beginPath(); g.arc(x, y, r, Math.PI, Math.PI * 2); g.stroke();
    }
  } else if (place === 4) {
    // 雪山: やわらかい ふぶきの 斑 (明るい) と きらっとした 点
    for (let i = 0; i < 7; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 20 + rnd() * 22;
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.13)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 24; i++) {
      g.fillStyle = 'rgba(70,80,95,0.10)';
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1.4 + rnd() * 1.8, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 18; i++) {
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1 + rnd() * 1.4, 0, Math.PI * 2); g.fill();
    }
  } else {
    // 雲の上: うずまきの弧 (暗い) と 光の 点 (明るい)
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(120,70,50,0.10)';
    g.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 5 + rnd() * 8;
      g.beginPath(); g.arc(x, y, r, rnd() * Math.PI, rnd() * Math.PI + Math.PI * 1.2); g.stroke();
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1.6 + rnd() * 2, 0, Math.PI * 2); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 5);
  return tex;
}
const groundTexCache = new Map();
function getGroundTex(place) {
  const p = place || 1;
  let t = groundTexCache.get(p);
  if (!t) { t = makeGroundTexture(p); t.userData.shared = true; groundTexCache.set(p, t); }
  return t;
}

// やわらかい影のにじみ (共有)。塔と 置き物と かぞえ丸の 足もとに 使う (I25)。
let blobMat = null;
function getBlobMat() {
  if (!blobMat) {
    blobMat = new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, depthWrite: false });
  }
  return blobMat;
}
// 地面に やわらかい影を 1 枚。sx/sz は 直径 (rotation 後 x/z 方向)。
function addGroundBlob(parent, x, z, sx, sz, y) {
  const m = new THREE.Mesh(sharedGeo('blobPlane', () => new THREE.PlaneGeometry(1, 1)), getBlobMat());
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y === undefined ? 0.02 : y, z);
  m.scale.set(sx, sz, 1);
  parent.add(m);
  return m;
}

// 星のきらっと (ART「負けた敵は…星がきらっと残る」)。
// やわらかい发光 + 四つのとがの星。見た目専用 (計算には関与しない)。
function makeStarTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  // 3周目 (I25): 发光の core を 0.85 → 0.75 (白飛びの 予防線。星の きらっとは
  // 依然として やわらかく 光る)。星の 色 (#ffdf6e) は そのまま。
  const grad = g.createRadialGradient(0, 0, 4, 0, 0, 60);
  grad.addColorStop(0, 'rgba(255,238,170,0.75)');
  grad.addColorStop(1, 'rgba(255,238,170,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(0, 0, 60, 0, Math.PI * 2); g.fill();
  g.beginPath();
  const R = 44, r = 13;
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 ? r : R;
    const a = i * Math.PI / 4 - Math.PI / 2;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = '#ffdf6e';
  g.fill();
  g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#b8862e';
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 星が ぽっと出て → きらっと → 上へ 流れて しずかに きえる。
// 部屋の動き (enterRoom の待ち) は 塞がない (fire-and-forget の tween)。
// I14 3周目: 主の 星の うしろに「残光の 砂星」が 遅れて 出て、1回 きらっと
// して からゆっくり きえる (星が「残る」を ART どおりに 長引かせる)。
function spawnStarSparkle(pos, count) {
  const tex = makeStarTexture();
  const n = count || 4;
  let left = n;   // 星の texture は 全部の星が きえてから 捨てる (I23: 漏らさない)
  for (let i = 0; i < n; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    const ang = (i / n) * Math.PI * 2 + 0.7;
    const rad = 0.3 + (i % 2) * 0.28;
    const base = new THREE.Vector3(pos.x + Math.cos(ang) * rad, pos.y + Math.sin(ang) * rad * 0.7, pos.z + 0.5);
    spr.position.copy(base);
    const size = 0.3 + (i % 3) * 0.09;
    stageGroup.add(spr);
    const dur = 1.15 + i * 0.18;
    const st = i * 0.055;   // 1 つずつ 現れる (ずらしの 開始。I14 2周目)
    tween(dur, (k) => {
      const kk = Math.min(1, Math.max(0, (k - st) / (1 - st)));
      const pop = kk < 0.25 ? easeIO(kk / 0.25) * 1.2 : 1;                    // ぽん (少しはねる)
      const tw = Math.sin(kk * Math.PI * 6 + i * 1.7);
      const twinkle = 0.78 + 0.22 * Math.sign(tw) * Math.pow(Math.abs(tw), 0.6);  // きらっと (とがりを 強めて)
      const fade = kk > 0.6 ? Math.max(0, 1 - (kk - 0.6) / 0.4) : 1;          // しずかに きえる
      const s = Math.max(0.001, size * pop * twinkle * (0.4 + 0.6 * fade));
      spr.scale.set(s, s, 1);
      spr.position.y = base.y + kk * 0.55;
      spr.position.x = base.x + Math.sin(kk * Math.PI * 2 + i) * 0.07 * kk;   // 上へ 流れる うちに 横へ
      spr.material.rotation = (i % 2 ? -1 : 1) * (kk * 1.6 + i);              // 回る 向きも ばらつかせる
      spr.material.opacity = fade;
    }, () => {
      stageGroup.remove(spr);
      spr.material.dispose();   // texture は 共有 (shared ではないが 星のあいだで 共用)。最後 の 星が 消えたら 捨てる
      if (--left === 0) tex.dispose();
    });
  }
  // 残光の 砂星 (I14 3周目): ちいさな 星が 3 つ、主の 星の うしろ (0.35 以降)
  // に 遅れて 現れ、1回 きらっと して から ゆっくり きえる (1.9〜2.3 秒)。
  // 同じ texture・同じ tween 基盤なので 追加の 管理は 無い (left に 数えるだけ)。
  left += 3;
  for (let i = 0; i < 3; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    const ang = i * 2.1 + 1.3;
    const rad = 0.16 + (i % 2) * 0.2;
    const base = new THREE.Vector3(pos.x + Math.cos(ang) * rad, pos.y + Math.sin(ang) * rad * 0.6, pos.z + 0.4);
    spr.position.copy(base);
    const size = 0.13 + (i % 2) * 0.04;
    stageGroup.add(spr);
    const dur = 1.9 + i * 0.22;
    const st = 0.35 + i * 0.12;   // 遅れて 現れる (主の 星の きらっとの うしろ)
    tween(dur, (k) => {
      const kk = Math.min(1, Math.max(0, (k - st) / (1 - st)));
      const pop = kk < 0.3 ? easeIO(kk / 0.3) : 1;                    // ぽん
      const tw = Math.sin(kk * Math.PI * 3 + i * 2.2);
      const twinkle = 0.7 + 0.3 * Math.sign(tw) * Math.pow(Math.abs(tw), 0.7);  // 1回 の きらっと
      const fade = kk > 0.55 ? Math.max(0, 1 - (kk - 0.55) / 0.45) : 1;        // ゆっくり きえる
      const s = Math.max(0.001, size * pop * twinkle * (0.35 + 0.65 * fade));
      spr.scale.set(s, s, 1);
      spr.position.y = base.y + kk * 0.3;
      spr.position.x = base.x + Math.sin(kk * Math.PI * 2 + i * 1.4) * 0.05 * kk;
      spr.material.rotation = (i % 2 ? 1 : -1) * kk * 1.1;
      spr.material.opacity = 0.65 * fade;
    }, () => {
      stageGroup.remove(spr);
      spr.material.dispose();
      if (--left === 0) tex.dispose();
    });
  }
}

// ほこり/もくもく の ふさ が ちり と はねる (I29 2周目)。小さな ふさが 四方へ
// 散って しずかに きえる。色は ぬるい 灰/薄紫 (白く 飛ばさない・opacity で
// しずかに)。fire-and-forget の tween なので 部屋の 直列な 時間に 足さない。
function spawnDustPuff(pos, count, tint) {
  const geo = sharedGeo('dustPuff', () => new THREE.SphereGeometry(0.09, 10, 8));
  const gen = runGen;
  const n = count || 6;
  for (let i = 0; i < n; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, transparent: true, opacity: 0.7, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    const ang = (i / n) * Math.PI * 2 + 0.9;
    const dx = Math.cos(ang), dz = Math.sin(ang) * 0.6;
    const size = 0.7 + (i % 3) * 0.25;
    m.position.copy(pos);
    stageGroup.add(m);
    tween(0.55 + i * 0.03, (k) => {
      if (gen !== runGen) { m.visible = false; return; }
      const e = easeIO(k);
      m.position.set(pos.x + dx * e * 0.95, pos.y + 0.1 * Math.sin(k * Math.PI), pos.z + dz * e * 0.55);
      const s = Math.max(0.01, size * (0.5 + 0.8 * e) * (1 - k * 0.8));
      m.scale.setScalar(s);
      mat.opacity = 0.7 * (1 - k * k);
    }, () => { stageGroup.remove(m); mat.dispose(); });
  }
}

function makeSwirlTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#2a2320';
  g.lineWidth = 11; g.lineCap = 'round';
  g.beginPath();
  for (let a = 0; a <= Math.PI * 5; a += 0.08) {
    const r = 6 + a * 3.3;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHero() {
  const g = new THREE.Group();
  // rig: つぶれ/のび/ゆらぎの動きはこちら。体のびより (growHero) は g の scale なので
  // 互いに上書きしない。
  const rig = new THREE.Group();
  g.add(rig);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffe3a6, roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), bodyMat);
  body.castShadow = true;
  rig.add(body);
  // 小さなマント (ART「小さなマント」。体より少しだけ見出せる大きさ)。
  // 回 41: 首のところに 小さな結び目 (えり) を 付けて「羽織った物」に見えるように。
  const capeMat = new THREE.MeshStandardMaterial({ color: 0xe0685a, roughness: 0.7 });
  const cape = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), capeMat);
  cape.position.set(0, -0.16, -0.3);
  cape.scale.set(1.05, 0.95, 0.5);
  rig.add(cape);
  const capeKnot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), capeMat);
  capeKnot.position.set(0, 0.12, -0.32);
  rig.add(capeKnot);
  // あほげ (回 74・3周目): きもちが 出る 一本の めば。stem と てん。
  // 動きは animate の あほげ 塊が ahoge.rotation だけ触る (他の動きと 競合しない)。
  const ahoge = new THREE.Group();
  ahoge.position.set(0, 0.46, 0.02);
  const ahogeMat = new THREE.MeshStandardMaterial({ color: 0xf5c878, roughness: 0.6 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.2, 8), ahogeMat);
  stem.position.y = 0.1;
  stem.rotation.z = 0.16;
  ahoge.add(stem);
  const ahogeTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), ahogeMat);
  ahogeTip.position.set(0.032, 0.2, 0);
  ahoge.add(ahogeTip);
  rig.add(ahoge);
  // 大きな目
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const pupMat = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.4 });
  const eyes = [], pupils = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), eyeMat);
    eye.position.set(0.18 * sx, 0.15, 0.4);
    rig.add(eye);
    eyes.push(eye);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), pupMat);
    pup.position.set(0.18 * sx, 0.15, 0.52);
    pup.userData.baseX = 0.18 * sx;
    pup.userData.baseY = 0.15;   // 回 74: 上を 見る きょろきょろ の 基準
    // 瞳の てん (回 41)。瞳の 子なので きょろきょろと まばたきに 付いてくる。
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff6e8 }));
    hl.position.set(0.024 * sx, 0.032, 0.058);
    pup.add(hl);
    rig.add(pup);
    pupils.push(pup);
  }
  // ほっぺの ま.twinkle (にっこりの時だけ。回 41)
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xff9d94, roughness: 0.8 });
  const blush = [];
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), blushMat);
    b.position.set(0.31 * sx, -0.05, 0.4);
    b.scale.set(1, 0.62, 0.4);
    b.visible = false;
    rig.add(b);
    blush.push(b);
  }
  // くち (にっこりの弧)。目を回す 時の 「お」 は 別の くち (回 74)。
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x7a4a30, roughness: 0.6 });
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 8, 16, Math.PI), mouthMat);
  mouth.position.set(0, -0.08, 0.47);
  mouth.rotation.z = Math.PI;
  rig.add(mouth);
  const oMouth = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.02, 8, 14), mouthMat);
  oMouth.position.set(0, -0.1, 0.47);
  oMouth.visible = false;
  rig.add(oMouth);
  // て・あし (短い)。動き (飛び移る・にっこり) で 持ち上げるので base を 覚えておく (回 41)。
  const limbMat = new THREE.MeshStandardMaterial({ color: 0xf5c878, roughness: 0.6 });
  const hands = [], feet = [];
  for (const sx of [-1, 1]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), limbMat);
    hand.position.set(0.48 * sx, -0.08, 0.1);
    hand.userData.base = hand.position.clone();
    rig.add(hand);
    hands.push(hand);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), limbMat);
    foot.position.set(0.2 * sx, -0.5, 0.08);
    foot.scale.set(1, 0.7, 1.2);
    foot.userData.base = foot.position.clone();
    rig.add(foot);
    feet.push(foot);
  }
  // 目を回すときのうずまき (普段は隠してある)
  const swirlTex = makeSwirlTexture();
  // 回 74: material を 個別に (左右が 逆向きに 回せる。texture は 共用)。
  const swirls = [];
  for (const sx of [-1, 1]) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: swirlTex, transparent: true, depthWrite: false }));
    s.scale.set(0.19, 0.19, 1);
    s.position.set(0.18 * sx, 0.15, 0.56);
    s.visible = false;
    rig.add(s);
    swirls.push(s);
  }
  // 目を回している間、頭の上を 3 つの 小さな星が ぐるっと 回る (回 41)。
  // texture は 3 つで 共用。material だけ 個別 (回す 向きが ずれる)。
  const starTex = makeStarTexture();
  const dizzyStars = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false }));
    s.scale.set(0.17, 0.17, 1);
    s.position.set(0, 0.62, 0.1);
    s.visible = false;
    rig.add(s);
    dizzyStars.push(s);
  }
  const faceAnchor = new THREE.Object3D();
  faceAnchor.position.set(0, 0.1, 0.45);
  rig.add(faceAnchor);
  const startText = String(run ? run.power : 0);
  const numSprite = makeTextSprite(startText, '#ffffff', heroNumHeight(run ? run.power : 0));
  numSprite.position.set(0, HERO_NUM_Y, 0);
  g.add(numSprite);
  return { group: g, rig, numSprite, faceAnchor, numText: startText,
    body, cape, hands, feet, blush, dizzyStars, ahoge, oMouth,
    eyes, pupils, mouth, swirls, mood: null };
}

// 顔のきもち: null (ふつう) | 'happy' (にっこり・めを つるん) | 'dizzy' (目を回す)
function setHeroMood(mood) {
  if (!hero) return;
  hero.mood = mood || null;
  for (const e of hero.eyes) e.scale.set(1, 1, 1);
  for (const p of hero.pupils) { p.visible = true; p.scale.set(1, 1, 1); }
  for (const s of hero.swirls) s.visible = false;
  for (const b of hero.blush) b.visible = false;
  for (const s of hero.dizzyStars) s.visible = false;
  for (const h of hero.hands) h.position.copy(h.userData.base);
  hero.mouth.scale.set(1, 1, 1);
  hero.mouth.visible = true;                 // 回 74: 「お」 の くちを 隠す
  hero.oMouth.visible = false;
  hero.ahoge.rotation.set(0, 0, 0);          // 回 74: あほげを 元の 向きへ
  hero.cape.rotation.x = 0;                 // 回 74: 飛びの 後で たなびきが 残らない
  hero.rig.rotation.z = 0;
  if (hero.mood === 'happy') {
    for (const e of hero.eyes) e.scale.y = 0.45;   // 笑って つるんとなった目
    hero.mouth.scale.set(1.5, 1.3, 1);             // おおきな にっこり
    for (const b of hero.blush) b.visible = true;  // ほっぺが てる (回 41)
  } else if (hero.mood === 'dizzy') {
    for (const p of hero.pupils) p.visible = false;
    for (const s of hero.swirls) s.visible = true;
    hero.mouth.visible = false;                    // 回 74: 弧の くちを 隠して
    hero.oMouth.visible = true;                    // 「お」 の くち (まごわごわは 口のかたちで)
    for (const s of hero.dizzyStars) s.visible = true;
  }
}

// まばたき (待つ顔)。0.16 秒 めんこを つぶって ひらく。
function heroBlink() {
  if (!hero || hero.mood) return;
  // 瞳も 同じ つぶれ方で つぶれる (回 41。前は 目だけ つぶれて 瞳が 浮いていた)。
  tween(0.16, (k) => {
    const s = 1 - Math.sin(k * Math.PI) * 0.9;
    for (const e of hero.eyes) e.scale.y = Math.max(0.08, s);
    for (const p of hero.pupils) p.scale.y = Math.max(0.08, s);
  }, () => {
    if (hero && !hero.mood) {
      for (const e of hero.eyes) e.scale.y = 1;
      for (const p of hero.pupils) p.scale.y = 1;
    }
  });
}

// 勝った後の 大喜び: にっこりで 3 回 ぐるぐる 回りながら はねて、
// まわりにも 星が ぽんとはねる (overlay のうしろでも 見える。fire-and-forget なので
// 部屋の 2.5 秒の 待ちには 足らない)。
function heroWinAnim() {
  if (!hero) return;
  setHeroMood('happy');
  const hp = new THREE.Vector3();
  hero.group.getWorldPosition(hp);
  hp.y += 0.35;
  spawnStarSparkle(hp, 5);   // かぞえ丸の まわりに 星が はねる
  // I19 2周目: ちょいおいて もう ひとたく 星を はねる (よろこびが 続く)。
  // gen を 覚えておく (cancelTweens は done を 呼ぶので、間に 次へ 押すと
  // 新しい面にも 星が 出ないよう 止める)。
  const gen = runGen;
  tween(0.85, () => {}, () => {
    if (gen !== runGen || !hero) return;
    const hp2 = new THREE.Vector3();
    hero.group.getWorldPosition(hp2);
    hp2.y += 0.45;
    spawnStarSparkle(hp2, 7);
  });
  // てを ぐーっと上に 挙げる (回 41。はねると 一緒に 上がる)
  for (const h of hero.hands) {
    h.position.y = h.userData.base.y + 0.34;
    h.position.x = h.userData.base.x * 0.82;
  }
  tween(1.6, (k) => {
    const damp = 1 - k * 0.55;   // しだいに おさまって ゆらゆらに 戻る
    hero.rig.position.y = Math.abs(Math.sin(k * Math.PI * 3)) * 0.42 * damp;
    hero.rig.rotation.y = Math.sin(k * Math.PI * 6) * 0.4 * damp;
    hero.rig.rotation.z = Math.sin(k * Math.PI * 3 + 1) * 0.14 * damp;
    // ては はねる たびに ぐんぐん 上がる (だんだん おさまる)
    for (const h of hero.hands) {
      h.position.y = h.userData.base.y + 0.34 + Math.abs(Math.sin(k * Math.PI * 3)) * 0.1 * damp;
    }
  }, () => {
    if (!hero) return;
    // I19 2周目: ここまで 大きく はねて、勝ちの 画面で 続ける (winCheer)。
    // rig と ての 動きは animate の  cheer 塊が 毎フレーム 書くので、
    // ここで 0に 戻さなくてよい (面の 切り替わりは buildStageの 新しい体で リセット)。
    winCheer = true;
    winSparkAt = elapsed;    // I19 3周目: 歓声の ちいさな 星は ここから 数える
  });
}

// 体は増えた数に合わせて少しずつ大きくなる (始めの数から。部屋からはみ出さない範囲)。
function heroScaleFor(power, startPower) {
  return 1 + Math.min(0.3, Math.max(0, power - startPower) * 0.012);
}

function growHero(toScale, dur) {
  if (!hero) return;
  const s0 = hero.group.scale.x;
  const d = dur === undefined ? 0.4 : dur;
  // 目標を 少し 超えてから おさまる (ぽん。回 40)。増えた数が はっきり 伝わる。
  // 白く光らせない (色と emissive は 触らない)。
  const c1 = 1.2, c3 = c1 + 1;
  tween(d, (k) => {
    const e = 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
    const s = s0 + (toScale - s0) * e;
    // 回 73 (3周目): 超えている 間だけ 体が 縦に 少し 伸びる (数が 体に 流れ込む 見せ方)。
    // e ≤ 1 の 時と 終わりは 等倍 (着地は setScalar の まま 正確)。
    const stretch = Math.max(0, e - 1) * 0.45;
    hero.group.scale.set(s, s * (1 + stretch), s);
  }, () => { hero.group.scale.setScalar(toScale); });
}

// 頭の上の数字の置き方 (HERO_NUM_Y) は layout.js (check.js も 同じ式で 点検する)。

function setHeroNumber(v, delta) {
  if (!hero) return;
  const text = String(v);
  if (hero.numText === text) return;   // 変わっていないなら作り直さない
  hero.numText = text;
  const old = hero.numSprite;
  hero.group.remove(old);
  // texture は 使い回し (getLabelTexture) なので shared の物は 捨てない (I23)
  if (old.material.map && !(old.material.map.userData && old.material.map.userData.shared)) old.material.map.dispose();
  old.material.dispose();
  hero.numSprite = makeTextSprite(text, '#ffffff', heroNumHeight(v));
  hero.numSprite.position.set(0, HERO_NUM_Y, 0);
  hero.group.add(hero.numSprite);
  const spr = hero.numSprite;
  const baseW = spr.scale.x, baseH = spr.scale.y;
  // ぽんとはね (回 40 で 一段 良く): 増えた数が 大きいほど 大きく 跳ねる。
  // 縦に 伸びて → 着地で つぶれて → おさまる (つぶれとのび)。
  // 少し 回って おさまる (おどけ。白く光らせない)。
  const d = Math.max(0, delta == null ? 1 : delta);
  const hop = 0.2 + Math.min(0.12, d * 0.008);        // 跳ね高さに 上限付き
  const stretch = 0.3 + Math.min(0.16, d * 0.01);    // つぶれ量に 上限付き
  // 回 73 (3周目): 2どうん はねる — 大きな ぽん と、小さな こだまはね。
  // つぶれは 着地点 (H1/H2) に 合わせる (Gaussian)。0.6 秒 (並列なので
  // 直列の 時間に 足らない。2.5 秒の 計算は 無変更)。
  const H1 = 0.56, H2 = 0.85;
  tween(0.6, (k) => {
    let y = 0;
    if (k < H1) y = Math.sin((k / H1) * Math.PI) * hop;
    else if (k < H2) y = Math.sin(((k - H1) / (H2 - H1)) * Math.PI) * hop * 0.3;
    spr.position.y = HERO_NUM_Y + y;
    const q = Math.exp(-Math.pow((k - H1) / 0.13, 2)) + 0.45 * Math.exp(-Math.pow((k - H2) / 0.09, 2));
    spr.scale.set(baseW * (1 + q * stretch * 0.55), baseH * (1 - q * stretch), 1);
    spr.material.rotation = Math.sin(k * Math.PI * 3) * 0.07 * (1 - k);
  }, () => {
    spr.scale.set(baseW, baseH, 1);
    spr.position.y = HERO_NUM_Y;
    spr.material.rotation = 0;
  });
}

// HUD の数が 上がっていく 見せ方 (玉が着いた瞬間から 0.4 秒で数え上がる)。
// 数え上がる 瞬間に plate が ぽん と 一回だけ 大きくなる (CSS アニメ・白く光らない)。
function countUpHud(from, to) {
  const el = document.getElementById('hud-power');
  if (!el) return;
  if (from === to) { el.textContent = `数 ${to}`; return; }
  el.classList.remove('pop');
  void el.offsetWidth;   // アニメの 作り直し (同じクラスでも 最初から 始まる)
  el.classList.add('pop');
  tween(0.4, (k) => {
    el.textContent = `数 ${Math.round(from + (to - from) * easeIO(k))}`;
  }, () => { el.textContent = `数 ${to}`; });
}

// ---------- もくもく (敵と主) ----------
// 体 (本体 + 8 個のふさ) と 顔 (目・瞳・眉) は InstancedMesh で まとめて描く (I23)。
// したのふさを暗くする的是 instanceColor (同じ材料の 使い回し)。
function makeCloud(value, isBoss) {
  const g = new THREE.Group();
  // 数字が大きいほど体も大きい (ART「もくもく団」)。部屋からはみ出さないよう上限付き。
  const s = cloudScale(isBoss ? 'boss' : 'enemy', value);
  const bodyGeo = sharedGeo('cloudBody', () => new THREE.SphereGeometry(1, 18, 13));
  const bodyMat = sharedMat('cloudBodyMat', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }));
  const body = new THREE.InstancedMesh(bodyGeo, bodyMat, 12);
  body.castShadow = true;
  // 綿雲のような まるいふさ (大小。上のふさとしたのふさで 2 層。したは少しだけ暗い色)
  const matTop = new THREE.Color(isBoss ? 0xf3e8ff : 0xf2f3f8);
  const matLow = new THREE.Color(isBoss ? 0xe4d6f2 : 0xdfe4ee);
  const puffs = [
    [0, 0, 0, 0.42, matTop],            // 本体
    [0.3, 0.12, 0, 0.24, matTop],
    [-0.3, 0.1, 0.05, 0.24, matTop],
    [0.05, 0.3, -0.05, 0.26, matTop],
    [-0.24, 0.24, -0.08, 0.17, matTop],
    [0.24, 0.26, 0.06, 0.15, matTop],
    // したのふさは 上に 寄せる (回 39): 上の部屋の slab の 縁に 掛かる
    // 札と すきまを つくる。体の 下端は -0.35・体倍率。
    [-0.12, -0.15, 0.15, 0.18, matLow],
    [0.2, -0.13, -0.06, 0.16, matLow],
    [-0.02, -0.21, -0.12, 0.14, matLow],
    // 横の「みみ」と 上つの 小さなふさ (I14 2周目: 綿雲を もっと 綿雲らしく)。
    // はみ出しは CLOUD_HALF (0.54) の 内 (0.40+0.13=0.53) なので
    // 体のわきの 数字の 札に 掛からない。上端も 0.51 < 0.56。
    [0.4, -0.02, 0.02, 0.13, matLow],
    [-0.4, 0.0, 0.0, 0.13, matLow],
    [-0.12, 0.4, 0.02, 0.11, matTop],
  ];
  const dummy = new THREE.Object3D();
  puffs.forEach(([px, py, pz, pr, pm], i) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(pr);
    dummy.updateMatrix();
    body.setMatrixAt(i, dummy.matrix);
    body.setColorAt(i, pm);
  });
  g.add(body);
  // め (むっとした顔)。目・瞳・眉も 2 個ずつ InstancedMesh (I23)。
  const eyeGeo = sharedGeo('cloudEye', () => new THREE.SphereGeometry(0.1, 14, 10));
  const eyeMat = sharedMat('cloudEyeMat', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
  const eyes = new THREE.InstancedMesh(eyeGeo, eyeMat, 2);
  const pupGeo = sharedGeo('cloudPupil', () => new THREE.SphereGeometry(0.05, 10, 8));
  const pupMat = sharedMat('cloudPupilMat', () => new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.4 }));
  const pupils = new THREE.InstancedMesh(pupGeo, pupMat, 2);
  const browGeo = sharedGeo('cloudBrow', () => new THREE.BoxGeometry(0.14, 0.035, 0.03));
  // 眉の 2 つと すぼまった 口の 1 つ (計 3 instance。同じ材料なので
  // draw callは 増えない。I14 2周目)
  const brows = new THREE.InstancedMesh(browGeo, pupMat, 3);
  [-1, 1].forEach((sx, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.position.set(0.15 * sx, 0.06, 0.36);
    dummy.updateMatrix();
    eyes.setMatrixAt(i, dummy.matrix);
    dummy.position.set(0.15 * sx, 0.05, 0.45);
    dummy.updateMatrix();
    pupils.setMatrixAt(i, dummy.matrix);
    // 眉は やわらかく (I14 2周目): いからせすぎない 角度と 高さ (こわくしない)
    dummy.position.set(0.15 * sx, 0.18, 0.42);
    dummy.rotation.z = -0.2 * sx;
    dummy.updateMatrix();
    brows.setMatrixAt(i, dummy.matrix);
  });
  // すぼまった 小さな 口 (むっとした 顔。眉の meshの 3番目の instance)
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1.3, 0.9, 1);
  dummy.position.set(0, -0.1, 0.44);
  dummy.updateMatrix();
  brows.setMatrixAt(2, dummy.matrix);
  g.add(eyes, pupils, brows);
  // 目の あけびつ (I29 2周目): instance の 縦 scaleを 書き直す。
  // 主の 出てくる 動きで「落ちている 間 つぶっている 目 → 着地で ぱちっと
  // あかる」に 使う。顔の 四角 (faceAnchor) は 触らないので 重なり検査は 無変更。
  function setEyeOpen(o) {
    [-1, 1].forEach((sx, i) => {
      dummy.position.set(0.15 * sx, 0.06, 0.36);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, Math.max(0.08, o), 1);
      dummy.updateMatrix();
      eyes.setMatrixAt(i, dummy.matrix);
    });
    eyes.instanceMatrix.needsUpdate = true;
  }
  // 瞳の 見やる (I14 3周目): 待つ あいだ 瞳が のろのろ 見回す (animate の
  // cloudIdles が 呼ぶ)。instance の 行列だけ 書き直す (顔の 四角 faceAnchor は
  // 触らないので 顔の 四角の 一致検査は 無変更)。
  function setPupilLook(x, y) {
    [-1, 1].forEach((sx, i) => {
      dummy.position.set(0.15 * sx + x, 0.05 + (y || 0), 0.45);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pupils.setMatrixAt(i, dummy.matrix);
    });
    pupils.instanceMatrix.needsUpdate = true;
  }
  // 冠 (ART「塔の主: 小さな冠をのせた大きなもくもく」)。冠を 1 つの group に
  // まとめるので、出てくる時のゆらゆらと 倒した時の ぽろっと外れが
  // この group だけ触ればできる。宝石 3 つは 小的な球 (色は 金より 暗く、
  // 白く 飛ばさない)。
  let crown = null;
  if (isBoss) {
    crown = new THREE.Group();
    const gold = sharedMat('crownGold', () => new THREE.MeshStandardMaterial({ color: 0xffc83a, roughness: 0.35, metalness: 0.4 }));
    const band = new THREE.Mesh(sharedGeo('crownBand', () => new THREE.CylinderGeometry(0.2, 0.22, 0.1, 16)), gold);
    band.position.y = 0.52;
    crown.add(band);
    const spikeGeo = sharedGeo('crownSpike', () => new THREE.ConeGeometry(0.05, 0.14, 8));
    const spikes = new THREE.InstancedMesh(spikeGeo, gold, 3);
    for (let i = 0; i < 3; i++) {
      dummy.position.set((i - 1) * 0.13, 0.62, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      spikes.setMatrixAt(i, dummy.matrix);
    }
    crown.add(spikes);
    const gemGeo = sharedGeo('crownGem', () => new THREE.SphereGeometry(0.045, 10, 8));
    const gemMat = sharedMat('crownGemMat', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2 }));
    const gems = new THREE.InstancedMesh(gemGeo, gemMat, 3);
    const gemCols = [new THREE.Color(0xd85a6a), new THREE.Color(0x5a8ad8), new THREE.Color(0x5ac87a)];
    for (let i = 0; i < 3; i++) {
      dummy.position.set((i - 1) * 0.12, 0.52, 0.2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      gems.setMatrixAt(i, dummy.matrix);
      gems.setColorAt(i, gemCols[i]);
    }
    crown.add(gems);
    g.add(crown);
  }
  g.scale.setScalar(s);
  const faceAnchor = new THREE.Object3D();
  faceAnchor.position.set(0, 0.06, 0.4);
  g.add(faceAnchor);
  return { group: g, faceAnchor, faceScale: s, crown, setEyeOpen, setPupilLook };
}

// ---------- 部屋の中身 ----------
// ---------- 種類の 置き物の しつくり (I17 3周目) ----------
// ART「種類を 色と形で 一目で分かる」: 宝箱 (帯と 錠)・びん (液と Labels)・
// とげの床 (明るい 頂)・うずまき (濃淡の 巻き)。装飾は 共有 geometry /
// vertexColors / シール 1 枚で 作り、draw call を 増やしすぎない。

// 宝箱の シール: 金の 帯 2 本と 錠の 前 (透明な canvas。plane 1 枚)。
function makeChestDecalTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 96);
  g.fillStyle = '#e8b23a';
  g.fillRect(22, 0, 15, 96);
  g.fillRect(91, 0, 15, 96);
  g.fillStyle = '#d8a03a';
  g.fillRect(52, 26, 24, 36);
  g.fillStyle = '#6a4a10';
  g.beginPath();
  g.arc(64, 40, 6, 0, Math.PI * 2);
  g.fill();
  g.fillRect(61, 40, 6, 13);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// びんの Labels: クリームの 四角と 緑の 星 (透明な canvas。plane 1 枚)。
function makeBottleLabelTex() {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 96, 64);
  g.fillStyle = '#f4e8c8';
  g.fillRect(8, 10, 80, 44);
  g.strokeStyle = '#3fae5c';
  g.lineWidth = 6;
  g.strokeRect(8, 10, 80, 44);
  g.fillStyle = '#3fae5c';
  g.beginPath();   // 四角の 星 (2 つの ひし)
  g.moveTo(48, 16); g.lineTo(55, 32); g.lineTo(48, 48); g.lineTo(41, 32);
  g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(32, 32); g.lineTo(48, 25); g.lineTo(64, 32); g.lineTo(48, 39);
  g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// とげ: 先が 明るい 頂点色の cone (共有。頂点は +y 側)。
function spikeGeo() {
  return sharedGeo('spikeConeV', () => {
    const geo = new THREE.ConeGeometry(0.1, 0.4, 8);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(0x7a3ab0);
    const cTip = new THREE.Color(0xe0b0ff);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + 0.2) / 0.4;   // 0 (根元) 〜 1 (頂)
      c.copy(cBase).lerp(cTip, Math.max(0, Math.min(1, t * 1.2 - 0.2)));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  });
}

// うずまき: 中心が 濃く 外が 明るい 頂点色の tube (共有)。半径で 濃淡を 付ける。
function swirlGeo() {
  return sharedGeo('swirlTubeV', () => {
    const pts = [];
    for (let a = 0; a <= Math.PI * 4.6; a += 0.25) {
      const r = 0.03 + a * 0.019;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 64, 0.05, 8, false);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const cIn = new THREE.Color(0x2a6ab0);
    const cOut = new THREE.Color(0x7ac0f0);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      c.copy(cIn).lerp(cOut, Math.max(0, Math.min(1, r / 0.32)));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  });
}

function makeContent(room, isTop, tx) {
  const g = new THREE.Group();
  let labelSprite = null;
  let faceAnchor = null;
  let faceScale = 1;
  let crown = null;
  let cloudGroup = null;
  let setEyeOpen = null;
  let propGroup = null;    // びんの 内側 group (I17 3周目)
  let corkMesh = null;     // びんの こルク ( pop させる)
  let liquidMatRef = null; // びんの 液の material (ゆらぎ)
  let spikesGroup = null;  // とげの group (しゅんで 持ち上がる)
  let swirlMesh = null;    // うずまきの mesh (回す)
  const [text, color] = KIND_LABEL[room.kind](room.value);
  switch (room.kind) {
    case 'enemy':
    case 'boss': {
      const cloud = makeCloud(room.value, room.kind === 'boss');
      g.add(cloud.group);
      faceAnchor = cloud.faceAnchor;
      faceScale = cloud.faceScale;
      crown = cloud.crown;
      setEyeOpen = cloud.setEyeOpen;
      cloudGroup = cloud.group;   // 待つ 動き (ゆらゆらと 呼吸)は この内側の groupだけ
      // もくもくの 足もとの やわらかい影 (I25 2周目): 床 (-0.6) の すぐ上。
      // 光の ため (pool, -0.585) より した (-0.592) なので、光る部屋では
      // pool が うしろに 描かれて 影が 消えない。体 (下端 -0.35・体倍率) の
      // 浮いた 部屋に 接地の 影を つけて 奥行きを 出す (ART「物に影」)。
      const bs = cloudScale(room.kind === 'boss' ? 'boss' : 'enemy', room.value);
      addGroundBlob(g, 0, 0.06, 1.15 * bs + 0.2, 0.8 * bs + 0.15, -0.592);
      // 数字の 置き方は layout.js (check.js も 同じ式で 点検する)。
      // 一番上は 頭の上、一番上でない は 体のわき (柱の 手前の 札)。
      const lb = labelBox(room.kind, room.value, isTop);
      labelSprite = makeTextSprite(text, color, lb.h);
      const lx = isTop ? 0 : labelSideX(room.kind, room.value, labelSprite.scale.x, tx);
      labelSprite.position.set(lx, lb.y, lb.z);
      g.add(labelSprite);
      break;
    }
    case 'gold': {
      const wood = new THREE.MeshStandardMaterial({ color: 0xb07a3a, roughness: 0.7 });
      const chest = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.4, 0.45, 3, 0.06), wood);
      chest.position.y = -0.45;
      chest.castShadow = true;
      g.add(chest);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.62, 12, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xffc84a, roughness: 0.4, metalness: 0.3 }));
      lid.rotation.z = Math.PI / 2;
      lid.position.y = -0.25;
      g.add(lid);
      // 金の 帯と 錠の シール (I17 3周目): 透明な canvas を 1 枚 貼るだけ
      // (draw call +1)。上端 -0.25 で PROP_TOP.gold (-0.02) より した。
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38),
        new THREE.MeshStandardMaterial({ map: makeChestDecalTex(), transparent: true, depthWrite: false, roughness: 0.5 }));
      decal.position.set(0, -0.45, 0.235);
      g.add(decal);
      const lb = labelBox('gold', room.value, false);
      labelSprite = makeTextSprite(text, color, lb.h);
      labelSprite.position.set(0, lb.y, lb.z);
      g.add(labelSprite);
      break;
    }
    case 'mul': {
      // びん (ART「種類の見分け」: かけ算はびん)。緑のガラスびん + こルク。
      // 部屋の内部 (床の上端 -0.6 〜 天井 0.8) に収める。
      // I17 3周目: 中を 半透明の ガラスに して 光る 液を 見せ、 Labels の
      // シールを 貼る (一目で「药水のびん」)。prop group は 待つ ぷかぷか
      // (animate の typeIdles)が 触る 内側の group。
      const prop = new THREE.Group();
      const glass = new THREE.MeshStandardMaterial({
        color: 0x3fae5c, roughness: 0.25, metalness: 0.15, transparent: true, opacity: 0.55,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.42, 16), glass);
      body.position.y = -0.38;
      body.castShadow = true;
      prop.add(body);
      const shoulder = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      shoulder.position.y = -0.17;
      prop.add(shoulder);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 12), glass);
      neck.position.y = -0.02;
      prop.add(neck);
      corkMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 12),
        new THREE.MeshStandardMaterial({ color: 0xd8b06a, roughness: 0.6 }));
      corkMesh.position.y = 0.09;
      prop.add(corkMesh);
      // 液 (不透明。ガラスの 中なので 半透明の ガラス越しに 見える)
      liquidMatRef = new THREE.MeshStandardMaterial({
        color: 0x46d878, roughness: 0.4, emissive: 0x2f9a52, emissiveIntensity: 0.3,
      });
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.26, 16), liquidMatRef);
      liquid.position.y = -0.45;
      prop.add(liquid);
      // Labels の シール (上端 -0.335 で PROP_TOP.mul (0.135) より した)
      const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.13),
        new THREE.MeshStandardMaterial({ map: makeBottleLabelTex(), transparent: true, depthWrite: false, roughness: 0.6 }));
      seal.position.set(0, -0.4, 0.235);
      prop.add(seal);
      propGroup = prop;
      g.add(prop);
      const lb = labelBox('mul', room.value, false);
      labelSprite = makeTextSprite(text, color, lb.h);
      labelSprite.position.set(0, lb.y, lb.z);
      g.add(labelSprite);
      break;
    }
    case 'minus': {
      // とげの床 (ART「種類の見分け」: 引き算はとげの床)。暗い台 + とげ。
      const plate = new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.1, 0.62, 2, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x5a3a78, roughness: 0.7 }));
      plate.position.set(0, -0.55, 0.1);
      plate.receiveShadow = true;
      g.add(plate);
      // とげは 先が 明るい 頂点色 (I17 3周目): 共有 geometry + vertexColors で
      // draw call を 増やさずに 「とげ」が 一目で 読める。
      const spikeMat = sharedMat('spikeMatV', () =>
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
      spikesGroup = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const sp = new THREE.Mesh(spikeGeo(), spikeMat);
        sp.position.set((i - 2) * 0.26, -0.3, 0.1);
        sp.castShadow = true;
        spikesGroup.add(sp);
      }
      g.add(spikesGroup);
      const lb = labelBox('minus', room.value, false);
      labelSprite = makeTextSprite(text, color, lb.h);
      labelSprite.position.set(0, lb.y, lb.z);
      g.add(labelSprite);
      break;
    }
    case 'div': {
      // うずまき (ART「種類の見分け」: 割り算はうずまき)。青の tube のうずまき。
      // 半径は床 (-0.6) と数字 (下端 0.2) の間に収める。形は swirlGeo (共有)。
      // 中心が 濃く 外が 明るい 頂点色 (I17 3周目): うずまきの 巻きが 一目で 読める。
      // 待つ 回転 (animate の typeIdles)は この mesh の rotation.z だけ触る。
      const swirl = new THREE.Mesh(swirlGeo(),
        sharedMat('swirlMatV', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })));
      swirlMesh = swirl;
      swirl.position.set(0, -0.22, 0);
      swirl.castShadow = true;
      g.add(swirl);
      const lb = labelBox('div', room.value, false);
      labelSprite = makeTextSprite(text, color, lb.h);
      labelSprite.position.set(0, lb.y, lb.z);
      g.add(labelSprite);
      break;
    }
  }
  return { group: g, labelSprite, faceAnchor, faceScale, crown, cloudGroup, setEyeOpen,
    prop: propGroup, cork: corkMesh, liquidMat: liquidMatRef,
    spikes: spikesGroup, swirl: swirlMesh };
}

// ---------- 面を作る ----------
const ROOM_W = 2.4, ROOM_H = 1.8, ROOM_D = 1.8, TOWER_GAP = 3.2;

// 土地ごとの色 (ART「土地ごとの色」)。遊ぶ画面とタイトルの景色で共用する。
const PLACE_COLORS = {
  1: { sky: 0x9fc8ae, ground: 0x7fbf6a, wall: 0xc99a66 },   // 草原: 緑と木の塔 (I21)
  2: { sky: 0xcbb890, ground: 0xc2a870, wall: 0xc8a868 },
  3: { sky: 0x8fb898, ground: 0x4a8a5a, wall: 0x8a6a4a },
  4: { sky: 0x96aac0, ground: 0x8fa0ad, wall: 0x9ab0c8 },
  5: { sky: 0xc9a494, ground: 0xc98f78, wall: 0xd89878 },
};

// ---------- 空と 土地ごとの 置き物 (I21) ----------
// 空は 土地ごとの 縦の グラデーション (canvas)。5 土地すべて 景色を 作り込む (I21/I22)。
// 白く 飛ばさない (ART「明るさ」): 上の端も したの端も 235 を 超えない。
let bgTexture = null;
// sun: { x, y, r, color, alpha } (canvas の 0..1 座標)。やわらかい 光の だまを
// 空に 描く (2周目 I21)。色は 空より 白く 飛ばない 値に 収める (ART「明るさ」)。
function makeSkyTexture(topHex, bottomHex, sun) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#' + topHex.toString(16).padStart(6, '0'));
  grad.addColorStop(1, '#' + bottomHex.toString(16).padStart(6, '0'));
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  if (sun) {
    const sx = sun.x * 256, sy = sun.y * 256, sr = sun.r * 256;
    const rg = g.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr);
    rg.addColorStop(0, sun.color);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = sun.alpha;
    g.fillStyle = rg;
    g.fillRect(0, 0, 256, 256);
    g.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// 土地ごとの 空 (2周目 I25): top/bottom は 縦グラデの 両端、sun は 光の だま。
// bottom は 地平の 色なので、fog の色と 同じ値を 1 か所から 使う
// (空と 地平が segue して 奥行きが 読める。ART「光と影・奥行き」)。
const PLACE_SKY = {
  1: { top: 0x8ab8a2, bottom: 0xb4d4bc, sun: { x: 0.78, y: 0.22, r: 0.34, color: 'rgba(255,246,214,0.55)', alpha: 0.5 } },
  2: { top: 0xbfa87e, bottom: 0xd6c49c, sun: { x: 0.3, y: 0.18, r: 0.3, color: 'rgba(255,238,196,0.5)', alpha: 0.45 } },
  3: { top: 0x6f9c80, bottom: 0x9cc0a2, sun: null },
  4: { top: 0x86a0c2, bottom: 0xb6c8da, sun: null },
  5: { top: 0xd68a76, bottom: 0xe6bc8e, sun: { x: 0.62, y: 0.58, r: 0.42, color: 'rgba(255,206,148,0.5)', alpha: 0.55 } },
};
function setSceneBackground(place) {
  if (bgTexture) { bgTexture.dispose(); bgTexture = null; }   // 面の作り直しで 漏らさない
  const s = PLACE_SKY[place] || PLACE_SKY[1];
  bgTexture = makeSkyTexture(s.top, s.bottom, s.sun);
  scene.background = bgTexture;
  // 奥行き (I25 2周目): 地平の 色に 溶ける やわらかい fog。near/far は
  // fitCameraBox が 塔までの 距離から 決める (塔は かからず、うしろの
  // 地面と 丘だけが 地平に 溶ける)。色は 空の したの端と 同じなので
  // 画面の 地平が 空と 途切れて 見える (白く 飛ばない 色そのもの)。
  if (!scene.fog) scene.fog = new THREE.Fog(s.bottom, 20, 60);
  scene.fog.color.setHex(s.bottom);
}

// 土地の 景色の ゆるい 環境の 動き (I22 2周目で 仕組みだけ・3周目で 埋めた):
// きのこの森の 胞子・雪山の ふりゆきと 時計の 針・雲の上の 雲の 流れと
// ためようの 旗と 金の 光。「ゆっくり 続いて 動く物」だけ を 入れる (明滅ではない)。
// clearStage で 空に する (面の 作り直しで 古い 景色の 動きが 残らない)。
const ambientUpdaters = [];

// 見た目専用の 決まった "でたらめ" (rules.js の計算には関与しない)
function seededRng(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

// 地面に まく 場所作り (塔の 手前と 真ん中は 空ける)
function scatterOnGround(rng, count, halfSpan) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const x = (rng() * 2 - 1) * 13;
    const z = -9 + rng() * 12;   // -9..3 (手前 3 まで)
    if (z > -2.0 && Math.abs(x) < halfSpan + 1.2) continue;
    out.push([x, z]);
  }
  return out;
}

// 木 (草原/きのこの森): 幹と まるい 葉の ふさ 3 つ。葉の色は 土地ごとに 渡せる。
function makeTree(rng, leafCols = [0x4f9a52, 0x5faa5e, 0x6ab868]) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 1.15, 8),
    new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85 }));
  trunk.position.y = 0.57;
  trunk.castShadow = true;
  g.add(trunk);
  const puffs = [[0, 1.45, 0, 0.62], [-0.38, 1.15, 0.1, 0.44], [0.36, 1.22, -0.08, 0.46]];
  puffs.forEach(([px, py, pz, pr], i) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(pr * (0.92 + rng() * 0.16), 12, 9),
      new THREE.MeshStandardMaterial({ color: leafCols[i % leafCols.length], roughness: 0.9 }));
    leaf.position.set(px, py, pz);
    leaf.castShadow = true;
    g.add(leaf);
  });
  return g;
}

// 草原の 置き物 (I21): 遠くの 丘・木・草と 花 (InstancedMesh で draw call を 抑える)・
// やわらかい 雲。塔の 手前には 置かない (遊ぶ所を 隠さない)。
function buildGrasslandDecor(halfSpan) {
  const rng = seededRng(101);
  // 遠くの 丘 (うしろの 景色)
  const hills = [[-9.5, -12.5, 5.5, 0x6fae5c], [2.5, -13.5, 7.0, 0x7cb868], [10.5, -11.5, 4.5, 0x66a454]];
  for (const [hx, hz, hr, hc] of hills) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 16, 10),
      new THREE.MeshStandardMaterial({ color: hc, roughness: 0.95 }));
    hill.position.set(hx, -hr * 0.72, hz);
    hill.scale.set(1, 0.75, 0.6);
    stageGroup.add(hill);
  }
  // 木 (うしろと はしの side)
  const treeSpots = [
    [-(halfSpan + 1.4), -3.8], [halfSpan + 1.6, -4.4],
    [-(halfSpan + 0.4), -7.0], [halfSpan + 0.8, -7.6],
    [-(halfSpan + 3.0), -6.2],
  ];
  for (const [tx, tz] of treeSpots) {
    const tree = makeTree(rng);
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(0.85 + rng() * 0.4);
    stageGroup.add(tree);
    addGroundBlob(stageGroup, tx, tz, 1.7, 1.3);   // 足もとの やわらかい影 (I25)
  }
  // 草 (InstancedMesh: 1 draw call)。2 色の 緑を 混ぜる。
  const spots = scatterOnGround(rng, 70, halfSpan);
  const bladeGeo = new THREE.ConeGeometry(0.05, 0.26, 5);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const grass = new THREE.InstancedMesh(bladeGeo, bladeMat, spots.length);
  const dummy = new THREE.Object3D();
  const colA = new THREE.Color(0x5aa84e), colB = new THREE.Color(0x74bd62);
  spots.forEach(([x, z], i) => {
    dummy.position.set(x, 0.12, z);
    dummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.3);
    dummy.scale.setScalar(0.8 + rng() * 0.6);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    grass.setColorAt(i, i % 2 ? colA : colB);
  });
  stageGroup.add(grass);
  // 花 (茎と 頭を 分けて InstancedMesh)。クリーム・き・ばらの 3 色。
  const fSpots = scatterOnGround(rng, 16, halfSpan);
  const stemGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.17, 5);
  const stems = new THREE.InstancedMesh(stemGeo,
    new THREE.MeshStandardMaterial({ color: 0x4f9a52, roughness: 0.9 }), fSpots.length);
  const headGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const heads = new THREE.InstancedMesh(headGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), fSpots.length);
  const fCols = [0xf5f0dc, 0xf2d24a, 0xe88aa8].map((h) => new THREE.Color(h));
  fSpots.forEach(([x, z], i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.position.set(x, 0.085, z);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 0.2, z);
    dummy.updateMatrix();
    heads.setMatrixAt(i, dummy.matrix);
    heads.setColorAt(i, fCols[i % fCols.length]);
  });
  stageGroup.add(stems, heads);
  // 低い 茂み (I21 3周目・InstancedMesh: 1 draw call)。木の 足もとと はし。
  const bushSpots = [
    [-(halfSpan + 1.0), -4.6], [-(halfSpan + 2.6), -5.4],
    [halfSpan + 1.2, -5.2], [halfSpan + 2.8, -6.6],
    [-(halfSpan + 0.6), -2.6], [halfSpan + 0.9, -3.0],
  ];
  const bushGeo = new THREE.SphereGeometry(0.3, 10, 8);
  const bushes = new THREE.InstancedMesh(bushGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), bushSpots.length);
  const bushCols = [new THREE.Color(0x4a8f4a), new THREE.Color(0x5fa457)];
  bushSpots.forEach(([x, z], i) => {
    dummy.position.set(x, 0.16, z);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(1 + rng() * 0.5, 0.7 + rng() * 0.3, 1 + rng() * 0.4);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
    bushes.setColorAt(i, bushCols[i % 2]);
  });
  stageGroup.add(bushes);
  // 小石 (I21 3周目・InstancedMesh: 1 draw call)。砂色の つぶれた 石。
  const pSpots = scatterOnGround(rng, 10, halfSpan);
  const pebGeo = new THREE.SphereGeometry(0.07, 8, 6);
  const pebbles = new THREE.InstancedMesh(pebGeo,
    new THREE.MeshStandardMaterial({ color: 0xcbb894, roughness: 0.95 }), pSpots.length);
  pSpots.forEach(([x, z], i) => {
    dummy.position.set(x, 0.04, z);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(1 + rng() * 0.8, 0.55, 1 + rng() * 0.6);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
  });
  stageGroup.add(pebbles);
  // 蝶 (I21 3周目・2 匹)。花の 上。クリームと き。羽は 2 枚の plane。
  const wingGeo = new THREE.PlaneGeometry(0.12, 0.09);
  for (const [bx, bz, bc] of [[-(halfSpan + 1.8), -3.2, 0xf2d24a], [halfSpan + 2.2, -4.8, 0xf5f0dc]]) {
    const bfly = new THREE.Group();
    const wingMat = new THREE.MeshStandardMaterial({ color: bc, roughness: 0.8, side: THREE.DoubleSide });
    for (const ws of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, wingMat);
      wing.position.set(ws * 0.06, 0, 0);
      wing.rotation.y = ws * 0.6;
      bfly.add(wing);
    }
    bfly.position.set(bx, 0.62, bz);
    bfly.rotation.y = rng() * Math.PI;
    stageGroup.add(bfly);
  }
  // やわらかい 雲 (白く 飛ばさない 色。影は 付けない)
  for (const [cx, cy, cz] of [[-5.5, 7.2, -11], [6.5, 8.3, -12.5]]) {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xeef3e6, roughness: 1 });
    for (const [px, py, pr] of [[0, 0, 0.85], [0.75, -0.12, 0.6], [-0.7, -0.1, 0.55]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 9), cloudMat);
      puff.position.set(cx + px, cy + py, cz);
      stageGroup.add(puff);
    }
  }
}

// 砂の市場の 日よけの じま (canvas)。テラコッタと クリーム。
function makeAwningTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  for (let x = 0; x < 128; x += 16) {
    g.fillStyle = (x / 16) % 2 ? '#efe0c2' : '#c86a4a';
    g.fillRect(x, 0, 16, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// つぼ (砂の市場の 置き物): から の 胴と 口。
function makePot(rng) {
  const g = new THREE.Group();
  const clay = new THREE.MeshStandardMaterial({ color: 0xb8703f, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), clay);
  body.position.y = 0.3;
  body.scale.set(1, 1.25, 1);
  body.castShadow = true;
  g.add(body);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.14, 10),
    new THREE.MeshStandardMaterial({ color: 0xa8623a, roughness: 0.75 }));
  rim.position.y = 0.62;
  g.add(rim);
  g.scale.setScalar(0.85 + rng() * 0.35);
  return g;
}

// 布の 日よけの 屋台 (I21): 柱 2・counter・じまの よけ。
function makeStall(rng) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6238, roughness: 0.85 });
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.9, 8), wood);
    post.position.set(sx * 1.2, 0.95, 0);
    post.castShadow = true;
    g.add(post);
  }
  const counter = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.62, 0.95, 2, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xa87840, roughness: 0.8 }));
  counter.position.y = 0.31;
  counter.castShadow = true; counter.receiveShadow = true;
  g.add(counter);
  // Counter の 上の 品物 (I21 3周目): 果物。だいだい・あか・きいろみどり。
  const fruitGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const fruitCols = [0xe8923a, 0xc85a48, 0xb8b04a];
  const fruitSpots = [[-0.7, -0.15], [-0.25, 0.15], [0.2, -0.1], [0.65, 0.15]];
  fruitSpots.forEach(([fx, fz], i) => {
    const fruit = new THREE.Mesh(fruitGeo,
      new THREE.MeshStandardMaterial({ color: fruitCols[i % 3], roughness: 0.7 }));
    fruit.position.set(fx, 0.7, fz);
    fruit.scale.setScalar(0.9 + rng() * 0.3);
    fruit.castShadow = true;
    g.add(fruit);
  });
  const awning = new THREE.Mesh(new RoundedBoxGeometry(2.7, 0.1, 1.45, 2, 0.05),
    new THREE.MeshStandardMaterial({ map: makeAwningTexture(), roughness: 0.9 }));
  awning.position.set(0, 1.86, 0.12);
  awning.rotation.x = -0.22;
  awning.castShadow = true;
  g.add(awning);
  // 前の 小さな じゅうたん
  const rug = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.05, 1.1, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xb85a48, roughness: 0.95 }));
  rug.position.set(0, 0.03, 1.15);
  rug.receiveShadow = true;
  g.add(rug);
  return g;
}

// 砂の市場の 置き物 (I21): 遠くの 砂の 丘・日よけの 屋台 2・つぼ・木 Crate。
function buildMarketDecor(halfSpan) {
  const rng = seededRng(202);
  // 遠くの 砂の 丘
  const dunes = [[-8.5, -12.0, 5.5, 0xd2b878], [3.0, -13.5, 6.5, 0xc6aa6c], [10.0, -11.5, 4.5, 0xd6bc80]];
  for (const [dx, dz, dr, dc] of dunes) {
    const dune = new THREE.Mesh(new THREE.SphereGeometry(dr, 16, 10),
      new THREE.MeshStandardMaterial({ color: dc, roughness: 0.95 }));
    dune.position.set(dx, -dr * 0.7, dz);
    dune.scale.set(1, 0.62, 0.6);
    stageGroup.add(dune);
  }
  // 屋台 2 つ (塔の はしの うしろ。遊ぶ所を 隠さない)
  for (const [sx, side] of [[-(halfSpan + 1.5), 1], [halfSpan + 1.7, -1]]) {
    const stall = makeStall(rng);
    stall.position.set(sx, 0, -3.6);
    stall.rotation.y = -side * 0.25;
    stageGroup.add(stall);
    addGroundBlob(stageGroup, sx, -3.6, 3.0, 1.9);   // I25
  }
  // つぼ (屋台の そば)
  const potSpots = [
    [-(halfSpan + 0.2), -2.4], [-(halfSpan + 2.9), -2.9],
    [halfSpan + 0.4, -2.5], [halfSpan + 3.0, -3.0],
  ];
  for (const [px, pz] of potSpots) {
    const pot = makePot(rng);
    pot.position.set(px, 0, pz);
    stageGroup.add(pot);
    addGroundBlob(stageGroup, px, pz, 0.8, 0.7);   // I25
  }
  // 大きな 水がめ (I21 3周目・Crate の そば)。つぼの 大きい 版。
  for (const [jx, jz] of [[-(halfSpan + 2.2), -1.9], [halfSpan + 2.3, -2.0]]) {
    const bigPot = makePot(rng);
    bigPot.scale.multiplyScalar(1.7);
    bigPot.position.set(jx, 0, jz);
    stageGroup.add(bigPot);
    addGroundBlob(stageGroup, jx, jz, 1.2, 1.0);   // I25
  }
  // 遠くの 岩山 (I21 3周目・景色)。砂色の 丸い 岩。fog に 溶ける 奥。
  for (const [mx, mz, mr, mh] of [[-13.5, -16, 2.2, 3.4], [12.5, -17, 2.8, 4.2]]) {
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.75, mr, mh, 10),
      new THREE.MeshStandardMaterial({ color: 0xc2a068, roughness: 0.95 }));
    mesa.position.set(mx, mh / 2 - 0.4, mz);
    stageGroup.add(mesa);
  }
  // 木 Crate 2 つ
  for (const [cx, cz, ry] of [[-(halfSpan + 1.6), -2.2, 0.4], [halfSpan + 1.5, -2.3, -0.3]]) {
    const crate = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.52, 0.52, 2, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.85 }));
    crate.position.set(cx, 0.26, cz);
    crate.rotation.y = ry;
    crate.castShadow = true;
    stageGroup.add(crate);
    addGroundBlob(stageGroup, cx, cz, 0.8, 0.8);   // I25
  }
}

// ---------- 土地 3: きのこの森 (I22) ----------
// 赤い かさ (ART「きのこの森 = 深い緑と赤い かさ」)。白い ぶつの canvas 模様を
// かさに 貼るので、色だけでなく 形 (かさ) でも 一目で 分かる。
function makeMushroomTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#' + baseHex.toString(16).padStart(6, '0');
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(245,238,220,0.92)';
  const spots = [[18, 16, 7], [52, 34, 9], [88, 14, 6], [112, 40, 7], [34, 50, 5], [72, 52, 6]];
  for (const [x, y, r] of spots) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// きのこ: ぶの 上に  spotted な かぶりが 乗る (大小は rng で)。
function makeMushroom(rng, capHex) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.5, 10),
    new THREE.MeshStandardMaterial({ color: 0xefe4cc, roughness: 0.85 }));
  stem.position.y = 0.25;
  stem.castShadow = true;
  g.add(stem);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: makeMushroomTexture(capHex), roughness: 0.7 }));
  cap.position.y = 0.42;
  cap.scale.set(1, 0.8, 1);
  cap.castShadow = true;
  g.add(cap);
  g.scale.setScalar(0.7 + rng() * 0.9);
  return g;
}

// きのこの森の 置き物 (I22): 深い 緑の 丘と 木・赤い かさの きのこ・
// 深緑の しだ (InstancedMesh)。塔の 手前には 置かない。
function buildForestDecor(halfSpan) {
  const rng = seededRng(303);
  // 遠くの 深い 緑の 丘
  const hills = [[-9.5, -12.5, 5.5, 0x3f7a4a], [2.5, -13.5, 7.0, 0x478552], [10.5, -11.5, 4.5, 0x386f42]];
  for (const [hx, hz, hr, hc] of hills) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 16, 10),
      new THREE.MeshStandardMaterial({ color: hc, roughness: 0.95 }));
    hill.position.set(hx, -hr * 0.72, hz);
    hill.scale.set(1, 0.75, 0.6);
    stageGroup.add(hill);
  }
  // 木 (葉は 草原より 暗い 緑。うしろと はし)
  const treeSpots = [
    [-(halfSpan + 1.4), -3.8], [halfSpan + 1.6, -4.4],
    [-(halfSpan + 0.4), -7.0], [halfSpan + 0.8, -7.6],
    [-(halfSpan + 3.0), -6.2],
  ];
  for (const [tx, tz] of treeSpots) {
    const tree = makeTree(rng, [0x2f6a3e, 0x3a7a48, 0x45884f]);
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(0.85 + rng() * 0.4);
    stageGroup.add(tree);
    addGroundBlob(stageGroup, tx, tz, 1.7, 1.3);   // I25
  }
  // きのこ (赤い かさが 主。少し 橙も 混ぜる)
  const shroomSpots = [
    [-(halfSpan + 0.6), -2.6], [-(halfSpan + 2.2), -3.2],
    [halfSpan + 0.7, -2.7], [halfSpan + 2.4, -3.4],
    [-(halfSpan + 3.6), -2.4], [halfSpan + 3.8, -2.5],
  ];
  shroomSpots.forEach(([x, z], i) => {
    const m = makeMushroom(rng, i % 3 === 2 ? 0xd8763c : 0xc84a3c);
    m.position.set(x, 0, z);
    stageGroup.add(m);
    addGroundBlob(stageGroup, x, z, 1.1, 0.9);   // I25
  });
  // 深緑の しだ (InstancedMesh: 1 draw call)
  const spots = scatterOnGround(rng, 56, halfSpan);
  const bladeGeo = new THREE.ConeGeometry(0.06, 0.3, 5);
  const blades = new THREE.InstancedMesh(bladeGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), spots.length);
  const dummy = new THREE.Object3D();
  const colA = new THREE.Color(0x3f8a4a), colB = new THREE.Color(0x357a40);
  spots.forEach(([x, z], i) => {
    dummy.position.set(x, 0.14, z);
    dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
    dummy.scale.setScalar(0.8 + rng() * 0.7);
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
    blades.setColorAt(i, i % 2 ? colA : colB);
  });
  stageGroup.add(blades);

  // 大きな きのこ 2 本 (I22 3周目・しるし): 木より背が 高い 赤かさ。
  // 「きのこの森」が 一目で 分かる 目印 (塔の はしの うしろ)。
  const giantSpots = [[-(halfSpan + 2.9), -5.4, 2.6], [halfSpan + 3.3, -6.2, 2.1]];
  for (const [gx, gz, gs] of giantSpots) {
    const gm = makeMushroom(rng, 0xc84a3c);
    gm.scale.multiplyScalar(gs);
    gm.position.set(gx, 0, gz);
    stageGroup.add(gm);
    addGroundBlob(stageGroup, gx, gz, 1.5 * gs, 1.2 * gs);   // I25
  }

  // 倒れた 木 (I22 3周目): 横向きの 幹と、その 上に 小さい きのこ 2 本。
  // 森の 「おちた 木」の 段 (草より 高く・木より 低い)。
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.7, 10),
    new THREE.MeshStandardMaterial({ color: 0x7a5236, roughness: 0.9 }));
  log.rotation.z = Math.PI / 2;
  log.rotation.y = 0.4;
  log.position.set(-(halfSpan + 1.8), 0.22, -1.6);
  log.castShadow = true;
  stageGroup.add(log);
  addGroundBlob(stageGroup, -(halfSpan + 1.8), -1.6, 2.0, 1.0);   // I25
  for (const [ox, oz, ch] of [[-0.4, 0.1, 0xc84a3c], [0.35, -0.05, 0xd8763c]]) {
    const sm = makeMushroom(rng, ch);
    sm.scale.multiplyScalar(0.55);
    sm.position.set(log.position.x + ox * Math.cos(0.4), 0.40, log.position.z - ox * Math.sin(0.4) + oz);
    stageGroup.add(sm);
  }

  // 舞い上がる 胞子 (I22 3周目): クリームの 小さな 光の 粒が のろのろ
  // 上へ 昇り、高さに 来たら 下へ 戻る (InstancedMesh で 1 draw call)。
  // 明滅ではない (昇る だけの 連続した 動き)。色は 白く 飛ばない 0xe9e4c9。
  const sporeCount = 22;
  const sporeGeo = new THREE.SphereGeometry(0.05, 6, 5);
  const sporeMat = new THREE.MeshBasicMaterial({ color: 0xe9e4c9, transparent: true, opacity: 0.85 });
  const spores = new THREE.InstancedMesh(sporeGeo, sporeMat, sporeCount);
  spores.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const sporeData = [];
  for (let i = 0; i < sporeCount; i++) {
    sporeData.push({
      x: (rng() * 2 - 1) * 12,
      y: 0.2 + rng() * 4.0,
      z: -9 + rng() * 11,
      spd: 0.10 + rng() * 0.14,
      ph: rng() * Math.PI * 2,
    });
  }
  const pDummy = new THREE.Object3D();
  stageGroup.add(spores);
  ambientUpdaters.push((elapsed, dt) => {
    for (let i = 0; i < sporeCount; i++) {
      const d = sporeData[i];
      d.y += d.spd * dt;
      if (d.y > 4.4) d.y = 0.2;
      pDummy.position.set(d.x + Math.sin(elapsed * 0.5 + d.ph) * 0.3, d.y, d.z + Math.cos(elapsed * 0.4 + d.ph) * 0.2);
      pDummy.rotation.set(0, 0, 0);
      pDummy.scale.setScalar(1);
      pDummy.updateMatrix();
      spores.setMatrixAt(i, pDummy.matrix);
    }
    spores.instanceMatrix.needsUpdate = true;
  });
}

// ---------- 土地 4: 雪山の 時計塔 (I22) ----------
// 時計盤 (canvas)。クリーム色の 盤と 濃い 針 (白く 飛ばさない)。
function makeClockTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#efe6d2';
  g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3a4a5a'; g.lineWidth = 6;
  g.beginPath(); g.arc(64, 64, 57, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46);
    g.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
    g.stroke();
  }
  // 針は 10:10 ごろ (おどけた 決まった 時間)
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(64, 64);
  g.lineTo(64 + Math.cos(-2.1) * 24, 64 + Math.sin(-2.1) * 24); g.stroke();
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(64, 64);
  g.lineTo(64 + Math.cos(-0.9) * 36, 64 + Math.sin(-0.9) * 36); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 時計だて (雪山の しるし): 柱と 時計の 盤と 縁。
function makeClockPost() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x5a7086, roughness: 0.7 }));
  pole.position.y = 1.15;
  pole.castShadow = true;
  g.add(pole);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24),
    new THREE.MeshStandardMaterial({ map: makeClockTexture(), roughness: 0.6 }));
  face.position.set(0, 2.15, 0.09);
  g.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6 }));
  rim.position.set(0, 2.15, 0.09);
  rim.castShadow = true;
  g.add(rim);
  // 3 本の 針 (I22 3周目): 盤の うしろではなく **うしろから 1 本ずつ** の 板。
  // pivot を 盤の 中心に 置いて rotation.z だけ 回す (buildSnowDecor の
  // ambientUpdaters が 回す)。 texture の 針 (10:10) より うしろに 重ねず、
  // うしろの 針は 動かない 絵そのまま (2 本ずつ 重ねて 奥行きを 出さない)。
  const hands = {};
  const handCols = { hour: 0x3a4a5a, minute: 0x3a4a5a, second: 0xc86a4a };
  const handLens = { hour: [0.05, 0.30], minute: [0.04, 0.44], second: [0.018, 0.50] };
  for (const key of ['hour', 'minute', 'second']) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.15, 0.115);
    const [w, len] = handLens[key];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.018),
      new THREE.MeshStandardMaterial({ color: handCols[key], roughness: 0.6 }));
    mesh.position.y = len / 2 - 0.04;   // 中心を 少し 越えて 軸を 隠す
    pivot.add(mesh);
    g.add(pivot);
    hands[key] = pivot;
  }
  // 針の 中心の つぼ (どて)。盤の 上の 3 本を とめる。
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6 }));
  hub.position.set(0, 2.15, 0.13);
  g.add(hub);
  // 初期の 針は texture の 10:10 と 揃える (時 -5.41・分 -1.05 ラジアン)。
  hands.hour.rotation.z = -5.41;
  hands.minute.rotation.z = -1.05;
  // つらら (I22 3周目): 縁の したから ぶら下がる 3 本の とげ (下向き)。
  // 白く 飛ばさない 青みの 白 (channel ≤ 235)。
  for (const [ix, il] of [[-0.28, 0.20], [0.02, 0.26], [0.30, 0.16]]) {
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.045, il, 6),
      new THREE.MeshStandardMaterial({ color: 0xd4dde4, roughness: 0.5 }));
    ic.rotation.x = Math.PI;   // とがを 下へ
    ic.position.set(ix, 1.44 - il / 2 + 0.1, 0.09);
    g.add(ic);
  }
  g.userData.hands = hands;
  return g;
}

// 雪の まつ (ART「雪山 = 青と 白木・白く 飛ばさない」): 青みのある 緑の
// こんの 3 段と、上への 雪 (白ではなく 青みの はいる 白 0xe0e6ea)。
function makeSnowPine(rng) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x6a5240, roughness: 0.9 }));
  trunk.position.y = 0.25;
  trunk.castShadow = true;
  g.add(trunk);
  const layers = [
    [0.62, 0.85, 0.85, 0x46687a],
    [0.48, 0.7, 1.35, 0x527688],
    [0.34, 0.55, 1.8, 0x5e8294],
  ];
  for (const [r, h, y, col] of layers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
    cone.position.y = y;
    cone.castShadow = true;
    g.add(cone);
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: 0xe0e6ea, roughness: 0.8 }));
  tip.position.y = 2.16;
  g.add(tip);
  g.scale.setScalar(0.8 + rng() * 0.5);
  return g;
}

// 雪山の 置き物 (I22): 遠くの 雪の 丘・雪の まつ・時計だて・雪の 盛り。
function buildSnowDecor(halfSpan) {
  const rng = seededRng(404);
  // 遠くの 雪の 丘 (白く 飛ばさない 青みの 白)
  const mounds = [[-9.0, -12.5, 6.0, 0xcfd9e0], [2.5, -13.5, 7.5, 0xd8e0e6], [10.0, -11.5, 5.0, 0xc8d4dc]];
  for (const [mx, mz, mr, mc] of mounds) {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(mr, 16, 10),
      new THREE.MeshStandardMaterial({ color: mc, roughness: 0.95 }));
    mound.position.set(mx, -mr * 0.7, mz);
    mound.scale.set(1, 0.66, 0.6);
    stageGroup.add(mound);
  }
  // 時計だて (塔の はしの うしろ。しるしとして 見える)
  const clock = makeClockPost();
  clock.position.set(-(halfSpan + 1.2), 0, -4.6);
  clock.rotation.y = 0.18;
  stageGroup.add(clock);
  addGroundBlob(stageGroup, -(halfSpan + 1.2), -4.6, 1.2, 1.0);   // I25
  // 針は のろのろ 動く (I22 3周目): 秒針 1 周 ~12 秒・分針 1 周 ~2 分・
  // 時針はほぼ 止まった よう (1 周 ~25 分)。「時計塔」が 針で 読める。
  // 明滅ではない (回る だけの 連続した 動き)。
  const hands = clock.userData.hands;
  ambientUpdaters.push((elapsed, dt) => {
    hands.second.rotation.z -= dt * 0.52;
    hands.minute.rotation.z -= dt * 0.052;
    hands.hour.rotation.z -= dt * 0.0042;
  });
  // 雪の まつ (うしろと はし)
  const pineSpots = [
    [-(halfSpan + 0.5), -3.4], [-(halfSpan + 2.6), -4.6],
    [halfSpan + 0.6, -3.5], [halfSpan + 2.7, -4.7],
    [halfSpan + 4.0, -3.0],
  ];
  for (const [px, pz] of pineSpots) {
    const pine = makeSnowPine(rng);
    pine.position.set(px, 0, pz);
    stageGroup.add(pine);
    addGroundBlob(stageGroup, px, pz, 1.6, 1.3);   // I25
  }
  // 手前の 小さな 雪の 盛り (遊ぶ所を 空けて)
  const snowSpots = scatterOnGround(rng, 10, halfSpan);
  const snowGeo = new THREE.SphereGeometry(0.3, 10, 8);
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xdae2e8, roughness: 0.9 });
  const dummy = new THREE.Object3D();
  const drifts = new THREE.InstancedMesh(snowGeo, snowMat, snowSpots.length);
  snowSpots.forEach(([x, z], i) => {
    dummy.position.set(x, 0.02, z);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(0.7 + rng() * 0.9, 0.35 + rng() * 0.3, 0.7 + rng() * 0.9);
    dummy.updateMatrix();
    drifts.setMatrixAt(i, dummy.matrix);
  });
  drifts.receiveShadow = true;
  stageGroup.add(drifts);

  // ふりゆき (I22 3周目): 青みの はいる 白の 小さな 粒が のろのろ 降り、
  // 地面に 着いたら 上へ 戻る (InstancedMesh で 1 draw call)。
  // 白く 飛ばさない (ART): 色は 0xdde4ea (channel ≤ 235) のまま。
  const flakeCount = 55;
  const flakeGeo = new THREE.SphereGeometry(0.045, 6, 5);
  const flakeMat = new THREE.MeshBasicMaterial({ color: 0xdde4ea, transparent: true, opacity: 0.9 });
  const flakes = new THREE.InstancedMesh(flakeGeo, flakeMat, flakeCount);
  flakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const flakeData = [];
  for (let i = 0; i < flakeCount; i++) {
    flakeData.push({
      x: (rng() * 2 - 1) * 13,
      y: rng() * 7,
      z: -10 + rng() * 13,
      spd: 0.35 + rng() * 0.45,
      ph: rng() * Math.PI * 2,
    });
  }
  const fDummy = new THREE.Object3D();
  stageGroup.add(flakes);
  ambientUpdaters.push((elapsed, dt) => {
    for (let i = 0; i < flakeCount; i++) {
      const d = flakeData[i];
      d.y -= d.spd * dt;
      if (d.y < 0.05) { d.y = 7; d.x = (rng() * 2 - 1) * 13; }   // 着地 → 上へ (見た目専用の種あり乱数)
      fDummy.position.set(d.x + Math.sin(elapsed * 0.7 + d.ph) * 0.4, d.y, d.z);
      fDummy.rotation.set(0, 0, 0);
      fDummy.scale.setScalar(1);
      fDummy.updateMatrix();
      flakes.setMatrixAt(i, fDummy.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;
  });
}

// ---------- 土地 5: 雲の上の 城 (I22) ----------
// 夕焼けの 桃色と 金 (ART「雲の上 = 夕焼けの 桃色と 金」)。
// 城の 小さな 塔 (桃の 壁と 金の 屋根と 旗) と、うしろの 雲の 海。
function makeTurret(rng) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.7, 12),
    new THREE.MeshStandardMaterial({ color: 0xd89878, roughness: 0.8 }));
  body.position.y = 0.85;
  body.castShadow = true;
  g.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.9, 12),
    new THREE.MeshStandardMaterial({ color: 0xe0b050, roughness: 0.55 }));
  roof.position.y = 2.12;
  roof.castShadow = true;
  g.add(roof);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a6238, roughness: 0.8 }));
  pole.position.y = 2.78;
  g.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xd06a58, roughness: 0.8 }));
  flag.position.set(0.19, 2.92, 0);
  g.add(flag);
  g.userData.flag = flag;   // ためようの 動き (buildCastleDecor) が 掴む
  g.scale.setScalar(0.8 + rng() * 0.5);
  return g;
}

// 雲の上の 置き物 (I22): 夕焼けに 染まる 雲の 海・遠くの 雲の 丘・
// 城の 小さな 塔 2 本。塔の 手前には 置かない。
function buildCastleDecor(halfSpan) {
  const rng = seededRng(505);
  // 雲の 海 (うしろに 広がる つぶれた ふさ。桃と 金の 2 色)
  const cloudCols = [0xe8b0a0, 0xeac898, 0xe0a090];
  const seaSpots = [
    [-10.5, 0.4, -11.5, 3.2], [-6.0, 0.9, -12.5, 3.8], [-1.0, 0.3, -13.0, 4.2],
    [4.0, 0.8, -12.5, 3.6], [8.5, 0.4, -11.5, 3.2], [12.0, 0.9, -12.0, 2.8],
  ];
  const seaClouds = [];   // 流れる 雲の 海 (I22 3周目)
  seaSpots.forEach(([cx, cy, cz, cr], i) => {
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(cr, 14, 10),
      new THREE.MeshStandardMaterial({ color: cloudCols[i % cloudCols.length], roughness: 1 }));
    cloud.position.set(cx, cy, cz);
    cloud.scale.set(1.3, 0.55, 0.8);
    stageGroup.add(cloud);
    seaClouds.push({ m: cloud, spd: 0.10 + (i % 3) * 0.05, dir: i % 2 ? 1 : -1 });
  });
  // 雲の 海は のろのろ 流れる (I22 3周目): 端に 来たら 反対側へ 戻る。
  // 「雲の上」が 流れる 雲で 読める (明滅ではない 連続した 動き)。
  ambientUpdaters.push((elapsed, dt) => {
    for (const c of seaClouds) {
      c.m.position.x += c.spd * c.dir * dt;
      if (c.m.position.x > 17) c.m.position.x = -17;
      if (c.m.position.x < -17) c.m.position.x = 17;
    }
  });
  // 遠くの 雲の 丘 (上の 段に 小さい ふさ)
  for (const [cx, cy, cz, cr] of [[-4.5, 5.5, -14, 1.6], [6.0, 6.5, -15, 2.0]]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 12, 9),
      new THREE.MeshStandardMaterial({ color: 0xeac0a8, roughness: 1 }));
    puff.position.set(cx, cy, cz);
    puff.scale.set(1.4, 0.6, 0.7);
    stageGroup.add(puff);
  }
  // 城の 小さな 塔 2 本 (はしの うしろ)
  const flags = [];
  for (const [tx, tz] of [[-(halfSpan + 1.3), -4.2], [halfSpan + 1.5, -4.6]]) {
    const turret = makeTurret(rng);
    turret.position.set(tx, 0, tz);
    stageGroup.add(turret);
    addGroundBlob(stageGroup, tx, tz, 1.8, 1.5);   // I25
    if (turret.userData.flag) flags.push(turret.userData.flag);
  }
  // 旗は 夕日に ためよう (I22 3周目): 柱の まわりに のろのろ 回る。
  ambientUpdaters.push((elapsed) => {
    flags.forEach((f, i) => { f.rotation.y = Math.sin(elapsed * 1.6 + i * 1.7) * 0.35; });
  });

  // 金の 光の 粒 (I22 3周目): 夕焼けの 光が 上へ のろのろ のぼる
  // (InstancedMesh で 1 draw call)。色は 金の 0xe8c060 (白く 飛ばない)。
  const sparkCount = 10;
  const sparkGeo = new THREE.SphereGeometry(0.05, 6, 5);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xe8c060, transparent: true, opacity: 0.75 });
  const goldSparks = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  goldSparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const sparkData = [];
  for (let i = 0; i < sparkCount; i++) {
    sparkData.push({
      x: (rng() * 2 - 1) * 11,
      y: 0.4 + rng() * 4.6,
      z: -8 + rng() * 9,
      spd: 0.12 + rng() * 0.15,
      ph: rng() * Math.PI * 2,
    });
  }
  const sDummy = new THREE.Object3D();
  stageGroup.add(goldSparks);
  ambientUpdaters.push((elapsed, dt) => {
    for (let i = 0; i < sparkCount; i++) {
      const d = sparkData[i];
      d.y += d.spd * dt;
      if (d.y > 5.6) d.y = 0.3;
      sDummy.position.set(d.x + Math.sin(elapsed * 0.4 + d.ph) * 0.35, d.y, d.z);
      sDummy.rotation.set(0, 0, 0);
      sDummy.scale.setScalar(1);
      sDummy.updateMatrix();
      goldSparks.setMatrixAt(i, sDummy.matrix);
    }
    goldSparks.instanceMatrix.needsUpdate = true;
  });
}

// 土地ごとの 置き物を 作る (I21/I22)。5 土地すべて 景色が ある。
function buildDecor(place, halfSpan) {
  if (place === 1) buildGrasslandDecor(halfSpan);
  else if (place === 2) buildMarketDecor(halfSpan);
  else if (place === 3) buildForestDecor(halfSpan);
  else if (place === 4) buildSnowDecor(halfSpan);
  else buildCastleDecor(halfSpan);
}

function clearStage() {
  stageGroup.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();   // 草と花の InstancedMesh の GPU 側
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
    }
  });
  stageGroup.clear();
  roomViews.clear();
  cloudIdles.length = 0;
  typeIdles.length = 0;
  titleClouds.length = 0;
  titleTowers.length = 0;
  titleSparks.length = 0;
  ambientUpdaters.length = 0;   // 土地の 環境の 動きも 捨てて から 作り直す (I22 2周目)
  hintHand = null;
  towerFlag = null;
  heroBlob = null;
}

function buildStage(stage) {
  clearStage();
  viewIsTitle = false;
  winCheer = false;          // 前の面の 勝ちの 歓声は 残さない (I19 2周目)
  const pc = PLACE_COLORS[stage.place] || PLACE_COLORS[1];
  setSceneBackground(stage.place);
  applyPlaceLighting(stage.place);
  const wallTex = makeWallTexture(stage.place);

  // 地面 (ざらつき texture で 平らな板に しない。I25)
  const ground = new THREE.Mesh(new RoundedBoxGeometry(60, 0.6, 30, 2, 0.2),
    new THREE.MeshStandardMaterial({ color: pc.ground, roughness: 0.9, map: getGroundTex(stage.place) }));
  ground.position.set(0, -0.3, 0);
  ground.receiveShadow = true;
  stageGroup.add(ground);

  const n = stage.towers.length;
  const maxRooms = Math.max(...stage.towers.map((t) => t.rooms.length));

  // 土地ごとの 置き物 (草原・砂の市場。塔の はみ出しの ぶん 含む)
  buildDecor(stage.place, ((n - 1) / 2) * TOWER_GAP + 1.8);

  stage.towers.forEach((tower, ti) => {
    const tx = (ti - (n - 1) / 2) * TOWER_GAP;
    // 台座 (足元の 広い 台。模型の 塔の 土台 らしく する。I09 2周目)
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + 1.0, 0.24, ROOM_D + 1.0, 2, 0.08),
      new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.9 }));
    plinth.material.color.multiplyScalar(0.82);
    plinth.position.set(tx, 0.12, 0);
    plinth.receiveShadow = true;
    stageGroup.add(plinth);
    const base = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + 0.5, 0.55, ROOM_D + 0.5, 3, 0.12),
      new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.8 }));
    base.position.set(tx, 0.27, 0);
    base.castShadow = true; base.receiveShadow = true;
    stageGroup.add(base);
    // 塔のまわりのやわらかい影 (にじみ。共有 material。I25)
    addGroundBlob(stageGroup, tx, 0, ROOM_W + 2.4, ROOM_D + 2.4);
    // 手前の 小さな 階段 (I09 3周目): 塔に のぼる 一歩。模型の ような 足もと。
    // roomId を 持たないので クリックの raycast に 掛かっても 邪魔しない。
    const stepMat = new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.9 });
    stepMat.color.multiplyScalar(0.78);
    const step = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + 0.5, 0.16, 0.55, 2, 0.06), stepMat);
    step.position.set(tx, 0.08, ROOM_D / 2 + 0.7);
    step.castShadow = true; step.receiveShadow = true;
    stageGroup.add(step);

    tower.rooms.forEach((room, fi) => {
      const rg = new THREE.Group();
      rg.position.set(tx, 1.45 + fi * ROOM_H, 0);
      rg.userData.roomId = room.id;
      stageGroup.add(rg);

      const floorMat = new THREE.MeshStandardMaterial({
        color: pc.wall, roughness: 0.75, emissive: 0x000000, map: getFloorTex(),
      });
      // 床 (厚み: 上端は従来どおり -0.6 のまま、少し厚く・縁を少しはみ出させて slab に見せる)
      const floor = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + 0.1, 0.35, ROOM_D + 0.06, 3, 0.1), floorMat);
      floor.position.y = -0.775;
      floor.castShadow = true; floor.receiveShadow = true;
      rg.add(floor);
      // 床の ふちの 帯 (I09 2周目): slab より 一回り 広くて やや したの 側。
      // 手前から 見ると 「厚みのある床」の 縁が 読める (上の slab の 上端は 触らない)。
      const rimMat = new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.85 });
      const rim = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + 0.24, 0.15, ROOM_D + 0.16, 2, 0.06), rimMat);
      rim.position.y = -0.875;
      rim.castShadow = true;
      rg.add(rim);
      // 今入れる部屋の 床の やわらかい 光の ため (共有 material。refreshGlow が
      // 見せるかを 決める。animate で emissive と 同じ位相で ゆらぐ)
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W - 0.15, ROOM_D - 0.15), getGlowPoolMat());
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = -0.585;
      pool.visible = false;
      rg.add(pool);
      // 奥の壁 (土地ごとの模様)
      const wallMat = new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.85, map: wallTex });
      const wall = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W, ROOM_H - 0.3, 0.22, 3, 0.08), wallMat);
      wall.position.set(0, 0.15, -ROOM_D / 2 + 0.11);
      wall.receiveShadow = true;
      rg.add(wall);
      // はしらの柱 (太く。かざりの台と足つき。I09 2周目でさらに 太く・台を 大きく。
      // 3周目: 縦の 溝の texture で 単なる 角柱に しない)
      const colMat = new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.8, map: getColumnTex() });
      const capMat = new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.7 });
      for (const sx of [-1, 1]) {
        const col = new THREE.Mesh(new RoundedBoxGeometry(0.36, ROOM_H - 0.3, ROOM_D - 0.3, 3, 0.1), colMat);
        col.position.set(sx * (ROOM_W / 2 - 0.17), 0.15, 0);
        col.castShadow = true;
        rg.add(col);
        const cap = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.16, ROOM_D - 0.12, 2, 0.05), capMat);
        cap.position.set(sx * (ROOM_W / 2 - 0.17), 0.83, 0);
        cap.castShadow = true;
        rg.add(cap);
        const foot = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.16, ROOM_D - 0.12, 2, 0.05), capMat);
        foot.position.set(sx * (ROOM_W / 2 - 0.17), -0.52, 0);
        foot.castShadow = true;
        rg.add(foot);
      }

      const content = makeContent(room, fi === tower.rooms.length - 1, tx);
      rg.add(content.group);

      const view = {
        group: rg,
        content: content.group,
        faceAnchor: content.faceAnchor,
        faceScale: content.faceScale,
        labelSprite: content.labelSprite,
        // I31 2周目: 数字の 画面上の 大きさの 下限 (refreshLabelScales) が
        // 側の 札の 位置を 取り直すのに 要る 部屋の情報。
        kind: room.kind,
        value: room.value,
        isTop: fi === tower.rooms.length - 1,
        tx,
        crown: content.crown || null,
        setEyeOpen: content.setEyeOpen || null,
        // I17 3周目: 動きが 触る 置き物の 一部 (こルク・とげ・うずまき)。
        // 待つ 動きは typeIdles が、部屋を 入る 動きは ここから 参照する。
        cork: content.cork || null,
        spikes: content.spikes || null,
        swirl: content.swirl || null,
        floorMat,
        wallMat,
        // 暗さの付け外し用 (基地色を覚えておいて、毎回 copy して掛ける。掛け続ける作りではない)
        tintMats: [
          { mat: floorMat, base: new THREE.Color(pc.wall) },
          { mat: rimMat, base: new THREE.Color(pc.wall).multiplyScalar(0.85) },
          { mat: wallMat, base: new THREE.Color(pc.wall) },
          { mat: colMat, base: new THREE.Color(pc.wall) },
          { mat: capMat, base: new THREE.Color(pc.wall) },
        ],
        glow: false,
        glowPool: pool,
        center: new THREE.Vector3(tx, rg.position.y, 0),
      };
      roomViews.set(room.id, view);
      // もくもくの 待つ 動き (I14 2周目): 内の groupが ゆらゆらと 呼吸する
      if (content.cloudGroup) {
        cloudIdles.push({ g: content.cloudGroup, s: content.faceScale, ph: Math.random() * 6.28, view });
      }
      // 種類の 置き物の 待つ 動き (I17 3周目): うずまき・びん・とげ。
      if (content.prop || content.spikes || content.swirl) {
        typeIdles.push({
          view, kind: room.kind, ph: Math.random() * 6.28,
          prop: content.prop || null, spikes: content.spikes || null,
          swirl: content.swirl || null, liquidMat: content.liquidMat || null,
        });
      }
    });
  });

  // 今いる塔が分かる小さな旗 (I24)。置き場所は refreshHint が今の塔の台座のそばに決める。
  towerFlag = makeTowerFlag();
  towerFlag.visible = false;
  stageGroup.add(towerFlag);
  // 面 1 だけ: 入る部屋を指さす小さな手 (I24)
  if (stage.id === 1) {
    hintHand = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeHandTexture(), transparent: true, depthWrite: false,
    }));
    hintHand.scale.set(0.85, 0.85, 1);
    hintHand.visible = false;
    hintHand.userData.baseY = 0;
    stageGroup.add(hintHand);
  }

  // camera を 先に 決める (I28 2周目): 主の 待ち場所が 画面に 収まるかで
  // 立てる 場所が 決まるため (fitCamera は dist を 返す)。
  const fitDist = fitCamera(stage);
  // かぞえ丸
  hero = makeHero();
  hero.group.scale.setScalar(run ? heroScaleFor(run.power, stage.start) : 1);
  const sb0 = heroStandby(n, fitDist);
  standbyPos.set(sb0.x, 0.55, sb0.z);
  hero.group.position.copy(standbyPos);
  heroBase.copy(standbyPos);
  stageGroup.add(hero.group);
  // 足もとの やわらかい影 (飛び上がると ちいさくなる。I25)
  heroBlob = addGroundBlob(stageGroup, hero.group.position.x, hero.group.position.z, 1.15, 0.9);

  refreshGlow();
  // I31 2周目: 狭い 画面で 数字が 読めない 大きさまで 小さくならないよう、
  // 画面上の 高さの 下限を 超えない 範囲で 大きくする (camera の 後)。
  refreshLabelScales();
}

// ---------- カメラ (失敗の場所見せ) ----------
// 遊ぶ画面の「いちばんの camera 位置」を覚えておく。失敗の場所見せで
// 負けた部屋へ 寄り、終わったら ここへ 戻す (fitCameraBox が 毎回 書き直す)。
const camHome = { pos: new THREE.Vector3(0, 5, 14), target: new THREE.Vector3(0, 5, 0) };
const camLook = new THREE.Vector3(0, 5, 0);   // いま 見ている 点 (lookAt の 目標)

function moveCamera(toPos, toTarget, dur) {
  const fromPos = camera.position.clone();
  const fromTarget = camLook.clone();
  return new Promise((res) => tween(dur, (k) => {
    const e = easeIO(k);
    camera.position.lerpVectors(fromPos, toPos, e);
    camLook.lerpVectors(fromTarget, toTarget, e);
    camera.lookAt(camLook);
  }, res));
}

// 負けた部屋へ 寄る (部屋の真ん前・少し上から)
function focusCameraOn(center) {
  const target = center.clone(); target.y += 0.1;
  const toPos = new THREE.Vector3(center.x, center.y + 0.8, 4.8);
  return moveCamera(toPos, target, 0.45);
}

// いちばんの camera 位置へ 戻る
function restoreCamera(dur) {
  return moveCamera(camHome.pos.clone(), camHome.target.clone(), dur === undefined ? 0.45 : dur);
}

// minRoomPx を渡すと (遊ぶ画面だけ。I28): 縦長でも全部の塔が画面に入ることを
// 最優先にしつつ、部屋が 44 画素以上になる限り camera を寄せる。
// 塔の Actual な範囲は x: ±(W/2 - 0.4)・y: 0 〜 H + 0.6 (台座下 〜 てっぺん)。
// I28 2周目: 横の下限を 塔の Actual な範囲 (W/2 - 0.4) + 0.3 で 計算する。
// 前は W/2 + 0.2 (塔より 0.6 ぶん 余計に 遠く) だと、幅の 狭い画面 (例: 320px)
// で 4 塔の面が 部屋 44 画素の 下限に 届かなかった。戻り値は dist
// (buildStage が 主の 待ち場所に 使う。I28 2周目)。
function fitCameraBox(W, H, minRoomPx) {
  const cy = H * 0.5 + 0.8;
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const tanV = Math.tan(vFov / 2);
  const tanH = tanV * camera.aspect;
  const hDist = (H / 2 + 2.4) / tanV;
  const wDist = (W / 2 + 3.2) / tanH;
  let dist = Math.max(wDist, hDist) + 1.5;
  if (minRoomPx) {
    // 部屋の短い方 (ROOM_H) が minRoomPx 画素になる距離
    const cw = renderer.domElement.clientWidth || window.innerWidth;
    const dMin = ROOM_H * cw / (2 * minRoomPx * tanH);
    // 全部の塔が画面に入る下限 (横: 塔の Actual な範囲 + 0.3 / 縦: cy 基準の範囲 + 1.6)
    const dFitW = (W / 2 - 0.1) / tanH;
    const dFitV = (H / 2 + 1.6) / tanV;
    dist = Math.max(dFitW, dFitV, Math.min(dist, dMin));
  }
  camera.position.set(0, cy + dist * 0.12, dist);
  camera.lookAt(0, cy, 0);
  // fog は 塔までの 距離から (I25 2周目): 塔 (距離 ≈ dist) は かからず、
  // うしろの 丘と 地面の はじ (dist + 6〜25) だけが 地平の 色に 溶ける。
  // 負けた部屋への 寄り (z が 近づく) では fog は 従来どおりで 塔は 常にはっきり。
  if (scene.fog) { scene.fog.near = dist + 2; scene.fog.far = dist + 26; }
  camHome.pos.copy(camera.position);
  camHome.target.set(0, cy, 0);
  camLook.copy(camHome.target);
  return dist;
}

function fitCamera(stage) {
  const n = stage.towers.length;
  const W = n * TOWER_GAP;
  const maxRooms = Math.max(...stage.towers.map((t) => t.rooms.length));
  // 46 画素 target (目標 44 の余裕。I28「部屋は 44 画素以上」)
  return fitCameraBox(W, maxRooms * ROOM_H, 46);
}

// 主の 待ち場所 (I28 2周目・回 63 で 直し): 塔の 左に 立つ (従来どおり)。
// 画面が 狭くて はみ出すようなら 塔に できるだけ 寄せる (塔の 内には 入らない)。
// それでも 収まらない 縦長 (例: 360x800 の 4 塔の面) では 一番左の塔の
// まえ (z 手前) に 立つ。はみ出しは どの 画面でも 無くした (I28b の 検査と 同じ式)。
// I31 2周目: 数字の 画面上の 大きさの 下限 (layout.js の MIN_LABEL_PX)。
// 縦長・狭い 画面では 塔が 引いて 描かれ、数字が 10 画素 前後まで
// 小さく なることが ある (ART「遠くの塔の数字も 読める大きさにする」)。
// 足りない 時だけ world 側で 大きくする (上限 MAX_LABEL_GROW)。体のわきの
// 札は 幅が 変わると 体の ふさと の 間が 変わる ので、新しい 幅で 位置を
// 取り直す (隣の塔の 数字との 重なりは check-labels.mjs で 点検)。
// 基準の 大きさは userData.baseScale に 覚えておき、画面の たびに
// 基準から 掛け直す (掛け続けで 大きくなり続け ない)。
const tmpVec = new THREE.Vector3();
function refreshLabelScales() {
  if (!camera || !renderer) return;
  const ch = renderer.domElement.clientHeight || window.innerHeight || 720;
  const fov = THREE.MathUtils.degToRad(camera.fov);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld(true);
  const apply = (spr, kind, value, isTop, tx) => {
    if (!spr || !spr.visible) return;
    if (!spr.userData.baseScale) spr.userData.baseScale = spr.scale.clone();
    const base = spr.userData.baseScale;
    const wp = spr.getWorldPosition(tmpVec);
    const grow = labelGrow(base.y, pxPerWorld(ch, wp.distanceTo(camera.position), THREE.MathUtils.radToDeg(fov)));
    if (grow === 1 && spr.scale.y === base.y) return;
    spr.scale.set(base.x * grow, base.y * grow, 1);
    if (!isTop && tx !== null && tx !== undefined && (kind === 'enemy' || kind === 'boss')) {
      spr.position.x = labelSideX(kind, value, spr.scale.x, tx);
    }
  };
  for (const view of roomViews.values()) apply(view.labelSprite, view.kind, view.value, view.isTop, view.tx);
  if (hero && hero.numSprite) apply(hero.numSprite, 'hero', 0, true, null);
}

function heroStandby(n, dist) {
  const wantX = -((n - 1) / 2) * TOWER_GAP - TOWER_GAP * 0.9;
  const towerEdge = ((n - 1) / 2) * TOWER_GAP + ROOM_W / 2;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
  const halfW = Math.max(1, (dist - 0.6) * tanH);   // 主の 深さ (z 0.6) での 見える 幅の 半分
  const fits = (x) => Math.abs(x) + 0.5 <= halfW + 0.01;
  if (fits(wantX)) return { x: wantX, z: 0.6 };
  const hugX = -(towerEdge + 0.62);                // 塔に つかず 収まる 一番 左
  if (fits(hugX)) return { x: hugX, z: 0.6 };
  // 塔の まえ (縦長の 狭窄)。I31 3周目: 塔の 真ん前 だと 頭の上の 数字が
  // 下の部屋の 顔と 重なるので、少し 右 (画面の 中心の 方) に 寄せる。
  // 右は 中心に 近いので はみ出しの 検査 (fits) に 影響しない。
  return { x: -((n - 1) / 2) * TOWER_GAP + 0.9, z: 1.9 };
}

// ---------- タイトルの景色 (回 19・回 52 で 2周目) ----------
// 五つの土地の 小さな塔が 5 本 + 手前にかぞえ丸。題のロゴ (DOM の canvas)
// の behind に見える。部屋は 入れない (roomId を 付けないので クリックも 素通り)。
// 回 52: 塔を 少し 奥に 下げて ロゴのうしろは 空に。かぞえ丸は 手前の右の
// 小さな 丘の 上で てを 振る (ボタンに 隠れない)。ロゴのうしろを ゆっくり
// 流れる 雲。
let viewIsTitle = false;
let titleClouds = [];   // { group, spd } (タイトルだけで 流れる)
let titleTowers = [];   // 五つの 小さな塔の group (I32 2周目: 全部おわりで 冠を 載せる)
let titleSparks = [];   // ロゴの まわりを きらめく 星 (I18 3周目。タイトルだけで 呼吸)
let allClearSparkAt = 0; // I32 3周目: 全部おわりのはな火の 時刻 (elapsed 基準)

function makeMiniTower(place, rooms, tx) {
  const pc = PLACE_COLORS[place] || PLACE_COLORS[1];
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: pc.wall, roughness: 0.8 });
  const base = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + 0.4, 0.5, ROOM_D + 0.4, 2, 0.12), mat);
  base.position.set(tx, 0.25, 0);
  base.castShadow = true; base.receiveShadow = true;
  g.add(base);
  for (let fi = 0; fi < rooms; fi++) {
    const y = 1.3 + fi * ROOM_H;
    const floor = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W + 0.1, 0.3, ROOM_D + 0.06, 2, 0.09), mat);
    floor.position.set(tx, y - 0.75, 0);
    floor.castShadow = true; floor.receiveShadow = true;
    g.add(floor);
    const wall = new THREE.Mesh(new RoundedBoxGeometry(ROOM_W, ROOM_H - 0.3, 0.2, 2, 0.08), mat);
    wall.position.set(tx, y + 0.15, -ROOM_D / 2 + 0.1);
    g.add(wall);
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(new RoundedBoxGeometry(0.28, ROOM_H - 0.3, ROOM_D - 0.3, 2, 0.08), mat);
      col.position.set(tx + sx * (ROOM_W / 2 - 0.14), y + 0.15, 0);
      col.castShadow = true;
      g.add(col);
    }
  }
  // 小さな 屋根 (土地の色の 四すい)
  const topY = 1.3 + (rooms - 1) * ROOM_H + 0.95;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(ROOM_W * 0.78, 0.9, 4), mat);
  roof.position.set(tx, topY, 0);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);
  // I32 2周目: 全部おわりの 画面で 冠を 載せる 位置 (屋根のすそ寄り・塔の x)。
  g.userData.tx = tx;
  g.userData.crownY = topY + 0.3;
  return g;
}

function buildTitleScene() {
  clearStage();
  viewIsTitle = true;
  winCheer = false;          // タイトル/ allClear では 歓声の 動きを しない
  setSceneBackground(1);
  applyPlaceLighting(1);
  const ground = new THREE.Mesh(new RoundedBoxGeometry(60, 0.6, 30, 2, 0.2),
    new THREE.MeshStandardMaterial({ color: PLACE_COLORS[1].ground, roughness: 0.9, map: getGroundTex(1) }));
  ground.position.set(0, -0.3, 0);
  ground.receiveShadow = true;
  stageGroup.add(ground);
  // 草原の 置き物 (タイトルは 五つの塔が 並ぶので はみ出しは 8.4 まで)
  buildDecor(1, 8.4);
  // 五つの土地の 塔 (真ん中が いちばん 高い)。少し 奥に 置いて、塔の上は
  // ロゴのうしろの 空に 残す (回 52: ロゴが 塔に 埋まって 読みにくかった の 直し)。
  const roomCounts = [2, 3, 4, 3, 2];
  for (let i = 0; i < 5; i++) {
    const t = makeMiniTower(i + 1, roomCounts[i], (i - 2) * 3.4);
    t.position.z = -2.6;
    stageGroup.add(t);
    titleTowers.push(t);
  }
  // ロゴのうしろを ゆっくり 流れる やわらかい 雲 (白く 飛ばさない 色。
  // 明滅ではない。spd は 1 秒に 動く 幅。はじの 外に 出たら もう 一方から)
  for (const [cx, cy, cz, spd] of [[-6.5, 6.2, -9, 0.22], [5.8, 7.3, -10, -0.18], [0.6, 8.1, -11, 0.14]]) {
    const cg = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xeef3e6, roughness: 1 });
    for (const [px, py, pr] of [[0, 0, 0.8], [0.7, -0.1, 0.55], [-0.65, -0.08, 0.5]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 9), cloudMat);
      puff.position.set(px, py, 0);
      cg.add(puff);
    }
    cg.position.set(cx, cy, cz);
    cg.userData.spd = spd;
    stageGroup.add(cg);
    titleClouds.push(cg);
  }
  // I18 3周目: ロゴの まわりを ゆっくり きらめく きらっと (3D の 星)。
  // ロゴ canvas の きらっとは 静止だが、こちらは 奥行きで 呼吸する
  // (明滅ではない。画面全体の 明るさは 変えない)。textureは 1 つ 共有。
  const sparkTex = makeStarTexture();
  const sparkSpots = [
    [-5.6, 5.2, -2.2, 0.34], [5.6, 5.8, -2.2, 0.30], [-2.9, 6.9, -3.2, 0.26],
    [2.9, 7.1, -3.2, 0.26], [0.2, 7.9, -4.2, 0.30], [7.2, 4.4, -1.6, 0.24],
  ];
  for (let i = 0; i < sparkSpots.length; i++) {
    const [sx, sy, sz, ss] = sparkSpots[i];
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false }));
    spr.position.set(sx, sy, sz);
    spr.userData.ph = i * 1.13;          // 位相を ずらして 1 体ずつ きらめく
    spr.userData.size = ss;
    spr.userData.dir = i % 2 ? -1 : 1;
    spr.scale.set(ss, ss, 1);
    stageGroup.add(spr);
    titleSparks.push(spr);
  }
  // I18 3周目: かぞえ丸の 丘から 塔の 列へ 続く とびいし の みち。
  // 「はじまる 場所」から「塔」へ 目線が 渡る 導き (平らな 板の 絵にしない
  // よう、まるい 石の 列。receiveShadow のみ。動きは 触らない)。
  const stoneGeo = sharedGeo('pathStone', () => new THREE.CylinderGeometry(0.42, 0.5, 0.12, 10));
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd8c9a0, roughness: 0.95 });
  const stones = [[3.1, 4.3, 0.50], [2.3, 3.35, 0.46], [1.5, 2.35, 0.44],
    [0.8, 1.30, 0.42], [0.2, 0.25, 0.40], [-0.35, -0.80, 0.38]];
  for (let i = 0; i < stones.length; i++) {
    const [sx, sz, sr] = stones[i];
    const st = new THREE.Mesh(stoneGeo, stoneMat);
    st.position.set(sx, 0.02, sz);
    st.scale.set(sr / 0.42, 1, sr / 0.42);
    st.rotation.y = i * 0.7;
    st.receiveShadow = true;
    stageGroup.add(st);
  }
  // かぞえ丸は 手前の右の小さな 丘の上 (ボタンは 真ん中に あるので 隠れない)。
  // 頭上の 数字は タイトルでは 隠す (始めの 数 3 が 浮いて 見える の 直し)。
  // ては animate で 振る (titleWave)。
  hero = makeHero();
  hero.group.scale.setScalar(1.22);
  hero.numSprite.visible = false;
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 14),
    new THREE.MeshStandardMaterial({ color: PLACE_COLORS[1].ground, roughness: 0.9 }));
  mound.scale.set(1.3, 0.22, 1.05);
  mound.position.set(3.7, 0.02, 2.6);
  mound.receiveShadow = true;
  stageGroup.add(mound);
  standbyPos.set(3.7, 0.96, 2.6);   // 丘の 上 (つま先が 丘に つく 高さ)
  hero.group.position.copy(standbyPos);
  heroBase.copy(standbyPos);
  stageGroup.add(hero.group);
  fitTitleCamera();
}

function fitTitleCamera() {
  fitCameraBox(17.5, 8.6);
}

// 20 面の 全部が 終わった 画面の 景色 (I32): かぞえ丸と 五つの塔。
// タイトルの 景色を そのまま 使い、かぞえ丸は 合計の星の分だけ
// 大きくなる (「ぐーっと 大きくなった」の 証は からだ)。星は 周りで きらっと。
// I32 2周目: 五つの 塔の 屋根に 冠 (全部の 土地を 越えた しるし)・
// かぞえ丸は にっこり (happy の 顔。タイトルでは てを 振る 代わりに)。
function makeMiniCrown() {
  const g = new THREE.Group();
  const gold = sharedMat('crownGold', () => new THREE.MeshStandardMaterial({ color: 0xffc83a, roughness: 0.35, metalness: 0.4 }));
  const band = new THREE.Mesh(sharedGeo('crownBand', () => new THREE.CylinderGeometry(0.2, 0.22, 0.1, 16)), gold);
  g.add(band);
  const spikeGeo = sharedGeo('crownSpike', () => new THREE.ConeGeometry(0.05, 0.14, 8));
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(spikeGeo, gold);
    sp.position.set((i - 1) * 0.13, 0.1, 0);
    g.add(sp);
  }
  const gem = new THREE.Mesh(sharedGeo('crownGem', () => new THREE.SphereGeometry(0.045, 10, 8)),
    sharedMat('crownGemMat', () => new THREE.MeshStandardMaterial({ color: 0xd85a6a, roughness: 0.3, metalness: 0.2 })));
  gem.position.set(0, 0, 0.2);
  g.add(gem);
  g.scale.setScalar(0.85);
  return g;
}

function buildAllClearScene() {
  buildTitleScene();
  // 五つの 塔に 冠 (全部の 土地を 終わった しるし。屋根の すそに 座らせる)。
  // I32 3周目: 冠は 左から 順に 0.22 秒ずつ ずらして ぽほんと はねて 載る
  // (一気に 並ぶより「越えた 土地が ひとつずつ 増える」順に 読める)。
  // restartAll は runGen を 上げないので tween は 残りうる (回 66 の 教訓):
  // fn と done の 両方で phase を 検査する。
  allClearSparkAt = elapsed;   // はな火は 一拍おいて 始まり始める
  titleTowers.forEach((t, i) => {
    const c = makeMiniCrown();
    c.position.set(t.userData.tx, t.userData.crownY, 0);
    c.scale.setScalar(0.001);
    t.add(c);
    const base = 0.85;              // makeMiniCrown の 自身の scale
    const st = i * 0.22;            // ずらし (秒)
    const dur = 0.7 + st;
    tween(dur, (k) => {
      if (phase !== 'allClear') return;
      const kk = Math.min(1, Math.max(0, (k * dur - st) / 0.7));
      const pop = kk < 0.7 ? easeIO(kk / 0.7) * 1.18 : 1.18 - 0.18 * ((kk - 0.7) / 0.3);
      c.scale.setScalar(Math.max(0.001, base * pop));
    }, () => {
      if (phase === 'allClear') c.scale.setScalar(base);   // 正確に base へ (clone/copy の 決まり)
    });
  });
  // I04 4周目: 合計の星は rules.js の allClearTotal (表示と同じ数)。
  const total = allClearTotal(stars).total;
  const s = 1.12 + Math.min(total, 60) * 0.012;   // 1.12〜1.84 (星 0〜60)
  hero.group.scale.setScalar(s);
  setHeroMood('happy');   // にっこり (まばたき・てぶきの 代わりに 笑って 立つ)
  spawnStarSparkle(hero.group.position, 7);   // fire-and-forget (restartAll で cancelTweens が 消す)
}

// 入れない部屋の 暗さの 冷たい 差色 (I09 3周目。channel は 全部 235 以下)
const CLOSE_COOL = new THREE.Color(0x3a4460);

function refreshGlow() {
  // 今入れる部屋 (今の塔で済んでいない物) の床は やわらかく光る。
  // 入れない部屋 (済んだ部屋・他の塔) は 少し暗くする (ART「入れる部屋」)。
  const playing = !!run && phase === 'play' && !run.result;
  const openIds = new Set();
  // busy の間も「今の塔で済んでいない部屋」は光ったまま (動きの終わりに一斉に
  // 暗くなるはばたきを避ける。クリックは enterRoom 側で busy の間止まる)。
  if (playing) {
    for (const r of run.stage.towers[run.towerIndex].rooms) {
      if (!run.done.has(r.id)) openIds.add(r.id);
    }
  }
  for (const [id, v] of roomViews) {
    const done = run ? run.done.has(id) : false;
    const isOpen = openIds.has(id);
    v.glow = isOpen;
    let tint = 1;
    if (playing) {
      if (done) tint = 0.62;
      else if (!isOpen) tint = 0.78;
    }
    for (const { mat, base } of v.tintMats) {
      mat.color.copy(base).multiplyScalar(tint);
      // 暗い部屋は かすかに 冷たい 色へ (「しまった 部屋」の 気配。ART「入れない部屋」)。
      // 係数は 很小さ (済んだ部屋でも 0.08 ほど) なので 土地の 壁色は 壊れない。
      if (tint < 1) mat.color.lerp(CLOSE_COOL, (1 - tint) * 0.22);
    }
    if (isOpen) {
      v.floorMat.emissive.setHex(0x8a6a20);
      v.floorMat.emissiveIntensity = 0.55;
      // 床の 光が 奥の壁に 少量 ぬめる (I09 3周目。「床が やわらかく光る」の
      // 一段 良く。emissive は map を 経由しないので 模様の 線は 壊れない)。
      v.wallMat.emissive.setHex(0x5a4014);
      v.wallMat.emissiveIntensity = 0.3;
      if (v.glowPool) v.glowPool.visible = true;
    } else {
      v.floorMat.emissive.setHex(0x000000);
      v.floorMat.emissiveIntensity = 0;
      v.wallMat.emissive.setHex(0x000000);
      v.wallMat.emissiveIntensity = 0;
      if (v.glowPool) v.glowPool.visible = false;
    }
  }
  refreshHint();
}

// ---------- I24: 分かりやすさの 3 つ ----------
// 1) 面 1 だけ: 入る部屋を指さす小さな手 (solution 順の 次の 済んでいない部屋)。
// 2) 面 1 だけ: 今の数と相手の数の大小が 入る前に 分かる
//    (勝てない相手の数字は 暗い 青み gray に 変わる。大小の 関係だけを 見せて、
//     答え (勝ち負け) は 教えない。勝敗は 部屋の 順番で 決まるから)。
// 3) 全部の面: 今いる塔の 台座のそばに 小さな旗 (HUD の「とう N/M」と 合わせて分かる)。
const HINT_DIM_COLOR = '#8d94a8';   // 「まだ勝てない」の 暗い 青み gray (面 1)

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
  g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r);
  g.closePath();
}

// 指さしの小さな手 (面 1 だけ)。canvas に 元の形で 描く
// (さしゆびが 左を 指す。既存の 絵文字や ロゴに 似せない)。
function makeHandTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.lineJoin = 'round'; g.lineCap = 'round';
  const OUT = '#2b1c11', SKIN = '#ffe3b8', SLEEVE = '#e07a4a';
  const finger = (grow) => {
    g.lineWidth = 34 + grow * 2;
    g.beginPath(); g.moveTo(54, 118); g.lineTo(152, 124); g.stroke();
  };
  const thumb = (grow) => {
    g.lineWidth = 24 + grow * 2;
    g.beginPath(); g.moveTo(160, 180); g.lineTo(118, 200); g.stroke();
  };
  const bumps = [[162, 100, 19], [192, 96, 20], [218, 108, 18]];
  // darkな縁取りを 全部 先に 描いてから skinで 埋める (内側に 縁取りの 線が 出ない順)
  g.strokeStyle = OUT; g.fillStyle = OUT;
  finger(12);
  for (const [x, y, r] of bumps) { g.beginPath(); g.arc(x, y, r + 7, 0, Math.PI * 2); g.fill(); }
  roundRectPath(g, 131, 105, 110, 102, 33); g.fill();
  thumb(12);
  g.strokeStyle = SKIN; g.fillStyle = SKIN;
  finger(0);
  for (const [x, y, r] of bumps) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  roundRectPath(g, 138, 112, 96, 88, 26); g.fill();
  thumb(0);
  // そで (手首の右端)
  g.fillStyle = OUT; roundRectPath(g, 222, 110, 32, 96, 12); g.fill();
  g.fillStyle = SLEEVE; roundRectPath(g, 227, 116, 24, 84, 9); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 今いる塔が分かる小さな旗 (全部の面)。今の塔の台座の そばに 立てて、
// 風で ぷらぷら (animate)。refreshHint が 位置と 見えるかを 決める。
function makeTowerFlag() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 10),
    new THREE.MeshStandardMaterial({ color: 0x8a5a20, roughness: 0.6 }));
  pole.position.y = 0.75;
  pole.castShadow = true;
  g.add(pole);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffc84a, roughness: 0.4 }));
  ball.position.y = 1.53;
  g.add(ball);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0, 0.62, -0.15, 0, 0, -0.32, 0,
  ]), 3));
  pg.computeVertexNormals();
  const pennant = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({
    color: 0xffc84a, roughness: 0.5, side: THREE.DoubleSide,
  }));
  pennant.position.set(0.02, 1.44, 0);
  g.add(pennant);
  g.userData.pennant = pennant;
  // 旗のてっぺんに 塔の番号 (I24 3周目): HUD を 見なくても 今の塔が 分かる。
  // texture は refreshHint が getLabelTexture で 差し替える (番号は 1〜4 だけ)。
  const num = new THREE.Sprite(new THREE.SpriteMaterial({
    transparent: true, depthWrite: false,
  }));
  num.position.set(0, 1.86, 0);
  num.visible = false;
  g.add(num);
  g.userData.numSprite = num;
  g.userData.numText = null;
  return g;
}

function refreshHint() {
  const playing = !!run && phase === 'play' && !run.result;
  // 1) 指さしの手 (面 1 だけ。動きの間は 隠して、落ち着いてから 次の部屋を 指す)
  if (hintHand) {
    let target = null;
    let nextId = null;
    if (playing && !busy && run.stage.id === 1) {
      nextId = run.stage.solution.find((id) => !run.done.has(id));
      if (nextId) target = roomViews.get(nextId);
    }
    if (target) {
      // 指す部屋が 変わった瞬間に 一回だけ ぽんと 跳ねる (I24 3周目。
      // 動きの終わりに 次の部屋を 指し直す タイミングで 出る)
      if (hintHand.userData.lastId !== nextId) {
        hintHand.userData.lastId = nextId;
        hintHand.userData.popAt = elapsed;
      }
      hintHand.visible = true;
      hintHand.position.set(target.center.x + ROOM_W / 2 + 0.5, target.center.y + 0.05, 0.7);
      hintHand.userData.baseY = hintHand.position.y;
    } else {
      hintHand.visible = false;
      hintHand.userData.lastId = null;
    }
  }
  // 2) 数字の大小 (全部の面。数は 入る前に 比べられる。答えは 教わない)
  if (run) {
    for (const t of run.stage.towers) {
      for (const r of t.rooms) {
        if (r.kind !== 'enemy' && r.kind !== 'boss') continue;
        const v = roomViews.get(r.id);
        if (!v || !v.labelSprite) continue;
        const [text, color] = KIND_LABEL[r.kind](r.value);
        v.labelSprite.material.map = getLabelTexture(text, run.power > r.value ? color : HINT_DIM_COLOR);
      }
    }
  }
  // 3) 今の塔の旗 (全部の面)
  if (towerFlag) {
    if (playing) {
      towerFlag.visible = true;
      const tx = (run.towerIndex - (run.stage.towers.length - 1) / 2) * TOWER_GAP;
      towerFlag.position.set(tx + ROOM_W / 2 + 0.42, 0, 0.85);
      // 旗のてっぺんの 番号を 今の塔に 合わせる (I24 3周目)
      const nTxt = String(run.towerIndex + 1);
      const num = towerFlag.userData.numSprite;
      if (towerFlag.userData.numText !== nTxt) {
        towerFlag.userData.numText = nTxt;
        const tex = getLabelTexture(nTxt, '#ffd76a');
        num.material.map = tex;
        num.material.needsUpdate = true;
        const nh = 0.34;
        num.scale.set(nh * tex.userData.aspect, nh, 1);
        num.visible = true;
      }
    } else {
      towerFlag.visible = false;
    }
  }
}

// ---------- 動き ----------
function jumpHero(to) {
  const from = hero.group.position.clone();
  return new Promise((res) => tween(0.45, (k) => {
    const e = easeIO(k);
    hero.group.position.lerpVectors(from, to, e);
    hero.group.position.y += Math.sin(k * Math.PI) * 0.9;
    // 飛び移る動き: 空中は のび (縦に 伸びて)、着地の瞬間につぶれる
    if (k < 0.8) {
      const st = Math.sin((k / 0.8) * Math.PI);
      hero.rig.scale.set(1 - 0.1 * st, 1 + 0.16 * st, 1);
    } else {
      const sq = (k - 0.8) / 0.2;
      hero.rig.scale.set(1 + 0.14 * sq, 1 - 0.16 * sq, 1);
    }
    // 空中は てを 挙げて あしを しまう・少し 前傾 (回 41。0.45 秒の 中に 収める)
    const fly = Math.sin(k * Math.PI);
    for (const h of hero.hands) {
      h.position.y = h.userData.base.y + 0.3 * fly;
      h.position.x = h.userData.base.x * (1 - 0.18 * fly);
    }
    for (const f of hero.feet) f.position.y = f.userData.base.y + 0.14 * fly;
    hero.rig.rotation.x = 0.1 * fly;
    // 回 74: マントが 風で たなびく (着地で 0 へ。idle の ぷらぷらは rotation.z なので
    // 別の 軸で 競合しない)
    hero.cape.rotation.x = -0.45 * fly;
  }, () => {
    heroBase.copy(to);
    hero.rig.rotation.x = 0;
    hero.cape.rotation.x = 0;
    for (const h of hero.hands) h.position.copy(h.userData.base);
    for (const f of hero.feet) f.position.copy(f.userData.base);
    // 着地のつぶれから やわらかく戻る
    tween(0.14, (k) => {
      hero.rig.scale.set(1.14 - 0.14 * k, 0.84 + 0.16 * k, 1);
    }, () => { hero.rig.scale.set(1, 1, 1); });
    res();
  }));
}

// 数字が玉になって飛ぶ (ART.md「相手の数字が玉になってかぞえ丸へ飛び」)。
// 数字は玉のてっぺんではなく **玉の前面に 乗せる** (数字そのものが玉になる 見せ方)。
// 飛び方は 3 段: ぽぽん と 現れる (大きく 入る) →  flight の 間 やわらかく 鼓動 →
// 着く 直前 ぎゅーっと 吸われて 消える (かぞえ丸が 飲み込む 見せ方)。
// 白く光らせない (色は部屋のkindそのまま・emissive は 従来どおり 0.3)。
// 回 73 (3周目): 玉のうしろに **同じ色の 小さな  Comet の しっぽ** が 4 つ 追いつく
// (飛んでくる 道が はっきり 見える)。しっぽの 位置は 経路の 過去点 (k を 戻して
// 計算するだけ。履歴を 持たない)。数字は 飛びながら ぷらぷら 揺れる (おどけ)。
function spawnOrb(from, to, color, text) {
  const g = new THREE.Group();
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.3 }));
  g.add(orb);
  let numSpr = null;
  if (text) {
    // 数字は 玉の 手前 (カメラ側) に。玉の 径 0.32 に 収まる 大きさ。
    numSpr = makeTextSprite(text, '#ffffff', 0.2);
    numSpr.position.set(0, 0, 0.2);
    g.add(numSpr);
  }
  g.position.copy(from);
  stageGroup.add(g);
  // しっぽ (玉の 色そのもの。白く 光らせない。depthWrite なので 部屋の 物を 隠さない)
  const ghosts = [];
  const ghostGeo = new THREE.SphereGeometry(0.055, 8, 6);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(ghostGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
    stageGroup.add(m);
    ghosts.push(m);
  }
  const tmp = new THREE.Vector3();
  const pathPos = (kk) => {
    tmp.lerpVectors(from, to, easeIO(kk));
    tmp.y += Math.sin(kk * Math.PI) * 0.6;
    return tmp;
  };
  return new Promise((res) => tween(0.45, (k) => {
    const e = easeIO(k);
    g.position.lerpVectors(from, to, e);
    g.position.y += Math.sin(k * Math.PI) * 0.6;
    // 大きさは 3 段 (鼓動は 連続なので 吸われの 値に 掛けて 途切れなく する)
    const pulse = 1 + Math.sin(k * Math.PI * 3) * 0.05;
    let s;
    if (k < 0.15) s = 0.55 + (k / 0.15) * 0.5;               // ぽん と 現れる (0.55 → 1.05)
    else if (k < 0.75) s = pulse;                             // やわらかい 鼓動
    else s = pulse * (1 - easeIO((k - 0.75) / 0.25));         // ぎゅーっと 吸われる
    g.scale.setScalar(Math.max(0.001, s));
    // しっぽ: 経路の 過去点に 置いて 順に 消す (吸われる 瞬間から 一気に 消える)
    const swallow = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1;
    for (let i = 0; i < ghosts.length; i++) {
      const gm = ghosts[i];
      const kk = k - (i + 1) * 0.05;
      if (kk <= 0.02) { gm.material.opacity = 0; continue; }
      gm.position.copy(pathPos(kk));
      const fade = 1 - (i + 1) / (ghosts.length + 1);
      gm.material.opacity = 0.38 * fade * Math.min(1, k / 0.1) * swallow;
      gm.scale.setScalar(Math.max(0.001, s * (0.95 - i * 0.16)));
    }
    // 数字は 飛びながら ぷらぷら (おどけ。吸われの 值に 掛けて 途切れなく)
    if (numSpr) numSpr.material.rotation = Math.sin(k * Math.PI * 4) * 0.12 * (1 - k * 0.6);
  }, () => {
    stageGroup.remove(g);
    for (const gm of ghosts) { stageGroup.remove(gm); gm.material.dispose(); }
    ghostGeo.dispose();
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    res();
  }));
}

// 回 73 (3周目): 玉が 着いた 瞬間、かぞえ丸の 頭の上で 部屋の色 の 輪が 1 回
// 広がって 消える (飲み込みの 着地点が はっきり 見える。白く 光らせない)。
// fire-and-forget (0.32 秒。直列の await に 足さない)。
function arrivalPop(at, color) {
  if (!stageGroup) return;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
  ring.position.copy(at);
  ring.quaternion.copy(camera.quaternion);   // カメラを 向く (遊ぶ画面の 間 camera は 動かない)
  stageGroup.add(ring);
  tween(0.32, (k) => {
    ring.scale.setScalar(0.5 + easeIO(k) * 1.9);
    ring.material.opacity = 0.5 * (1 - k);
  }, () => {
    stageGroup.remove(ring);
    ring.geometry.dispose();
    ring.material.dispose();
  });
}

// 回 73 (3周目): 飲み込む 瞬間、体が ひとくび つぶれて ぷくっと 戻る (0.26 秒)。
// rig だけ触る (growHero は group.scale。breathing は body.scale。競合なし)。
function heroGulp() {
  if (!hero) return;
  tween(0.26, (k) => {
    const s = Math.sin(k * Math.PI);
    hero.rig.scale.set(1 + 0.09 * s, 1 - 0.12 * s, 1 + 0.09 * s);
  }, () => { hero.rig.scale.set(1, 1, 1); });
}

// 数が増えた (または減った) 瞬間: 頭の上の数字が ぽんとはねて、HUD の数も 上がっていく。
// 増えた 時だけ (delta > 0): 部屋の色 の 輪 (arrivalPop) と 飲み込む 動き (heroGulp) が
// 玉の 着地点で 重なる (回 73)。popColor は 玉の 色 (省くと 金の 既定)。
function onNumberChanged(before, popColor) {
  const delta = run.power - before;
  setHeroNumber(run.power, delta);
  countUpHud(before, run.power);
  if (delta > 0 && hero) {
    const hp = new THREE.Vector3();
    hero.faceAnchor.getWorldPosition(hp);
    arrivalPop(hp, popColor === undefined ? 0xffd23a : popColor);
    heroGulp();
  }
}

// かけ算の動き (ART「数字が 2 つに分かれて重なり、大きな 1 つになる」)。
// I17 3周目: こルクが ぽとん と 抜けて、同じ数字が 2 つに分かれて
// お互いの 回りを 1 周して (2 つが 1 つになる 瞬間が はっきり)、重なって
// 大きな 1 つにはねて消える。重なる 瞬間に 緑の 輪 (arrivalPop)。
function mulMergeEffect(v, from, to, text) {
  // こルクが ぽとん と 抜ける (fire-and-forget。直列の 時間に 足さない)。
  // cancelTweens の 途中でも done で 隠れるので 残骸は 出ない。
  if (v.cork) {
    const cork = v.cork;
    tween(0.6, (k) => {
      cork.position.y = 0.09 + k * 0.55;
      cork.position.x = Math.sin(k * Math.PI) * 0.14;
      cork.rotation.z = k * 5;
      cork.rotation.x = k * 3;
    }, () => { cork.visible = false; });
  }
  const sprites = [];
  for (let i = 0; i < 2; i++) {
    const spr = makeTextSprite(text, '#5ad06a', 0.36);
    spr.position.copy(from);
    stageGroup.add(spr);
    sprites.push(spr);
  }
  const baseW = sprites[0].scale.x, baseH = sprites[0].scale.y;
  let ringFired = false;
  return new Promise((res) => tween(0.72, (k) => {
    const mergeK = Math.min(1, k / 0.7);          // 分かれて → 回る → 寄って 重なる
    const popK = Math.max(0, (k - 0.7) / 0.3);    // 大きな 1 つにはねて消える
    const e = easeIO(mergeK);
    // 開いて → 閉じる (分かれて 寄り 重なる)
    const open = Math.sin(Math.min(1, mergeK / 0.55) * Math.PI);
    const ang = mergeK * Math.PI * 2;             // お互いの 回りを 1 周
    for (let i = 0; i < 2; i++) {
      const spr = sprites[i];
      const a = ang + i * Math.PI;
      spr.position.lerpVectors(from, to, e);
      spr.position.x += Math.cos(a) * open * 0.3 + (i === 0 ? -1 : 1) * open * 0.22;
      spr.position.y += Math.sin(a) * open * 0.26 + Math.sin(mergeK * Math.PI) * 0.4;
      const s = 1 + popK * 0.9;
      spr.scale.set(baseW * s, baseH * s, 1);
      spr.material.opacity = popK > 0 ? Math.max(0, 1 - popK) : 1;
    }
    if (!ringFired && k >= 0.7) { ringFired = true; arrivalPop(to, 0x5ad06a); }
  }, () => {
    for (const spr of sprites) {
      stageGroup.remove(spr);
      if (spr.material.map) spr.material.map.dispose();
      spr.material.dispose();
    }
    res();
  }));
}

// 引き算の動き (ART「しゅんと縮む」)。I17 3周目: とげが 持ち上がって
// 数字を 挟み、数字が しゅーっと 縮んで しなり、紫の 玉が 頭の上へ 飛ぶ。
// とげの 待つ 呼吸は spikeHold で 譲る (animate 側)。紫の 輪も 1 回。
function minusShrinkEffect(v, to) {
  const from = v.center.clone(); from.y += 0.1;
  const orbP = spawnOrb(from, to, 0xc07ae8, null);
  const spr = v.labelSprite;
  v.spikeHold = true;
  arrivalPop(from, 0xc07ae8);
  if (!spr) { v.spikeHold = false; return orbP; }
  const baseX = spr.scale.x, baseY = spr.scale.y, baseYPos = spr.position.y;
  const shrinkP = new Promise((res) => tween(0.6, (k) => {
    // とげが ちょろっと 持ち上がって 挟む (しゅんと 同時に)
    if (v.spikes) v.spikes.position.y = Math.sin(Math.min(1, k * 1.1) * Math.PI) * 0.16;
    // しゅん: まず ひと bulge (横に 広がって 凹む) → 縮んで しなる
    const bulge = k < 0.22 ? 1 + 0.3 * Math.sin((k / 0.22) * Math.PI) : 1;
    const shrink = k < 0.22 ? 1 : Math.max(0.001, 1 - easeIO((k - 0.22) / 0.78));
    spr.scale.set(baseX * bulge * shrink, baseY * (2 - bulge) * shrink, 1);
    spr.position.y = baseYPos - 0.12 * k;
    spr.material.rotation = Math.sin(k * Math.PI * 3) * 0.12 * (1 - k);
  }, () => {
    v.spikeHold = false;
    if (v.spikes) v.spikes.position.y = 0;
    res();
  }));
  return Promise.all([orbP, shrinkP]);
}

// 割り算の動き (ART「ぱかっと半分になる」)。I17 3周目: 数字が ぱかっと
// 2 つに割れて (ひねりながら) 左右に 分かれ、それぞれ 半分になって しずかに
// 消える。うずまきは 速く 回り出し (swirlBoost)、青の 輪も 1 回。
function divSplitEffect(v, to, text) {
  const from = new THREE.Vector3();
  if (v.labelSprite) {
    v.labelSprite.getWorldPosition(from);
    v.labelSprite.visible = false;
  } else {
    from.copy(v.center); from.y += 0.1;
  }
  v.swirlBoost = 4.5;   // うずまきが ぱかっと と 回り出す (animate で 減衰)
  arrivalPop(from, 0x5aa8e8);
  const halves = [];
  for (let i = 0; i < 2; i++) {
    const spr = makeTextSprite(text, '#5aa8e8', 0.4);
    spr.position.copy(from);
    stageGroup.add(spr);
    halves.push(spr);
  }
  const baseW = halves[0].scale.x, baseH = halves[0].scale.y;
  return new Promise((res) => tween(0.58, (k) => {
    const e = easeIO(k);
    for (let i = 0; i < 2; i++) {
      const spr = halves[i];
      spr.position.set(
        from.x + (i === 0 ? -1 : 1) * e * 0.55,
        from.y + Math.sin(k * Math.PI) * 0.22 - e * 0.12,
        from.z);
      // ぱかっと: 割れる 时候に ひねる (ひじ ではなく おどけ)
      spr.material.rotation = (i === 0 ? -1 : 1) * e * 0.7;
      const s = 1 - 0.5 * e;   // それぞれ 半分になる
      spr.scale.set(baseW * s, baseH * s, 1);
      spr.material.opacity = k > 0.55 ? Math.max(0, 1 - (k - 0.55) / 0.45) : 1;
    }
  }, () => {
    for (const spr of halves) {
      stageGroup.remove(spr);
      if (spr.material.map) spr.material.map.dispose();
      spr.material.dispose();
    }
    res();
  }));
}

// ---------- 塔の主の 出てくる動きと 倒された時の 大きな動き (I29) ----------
// 主は 最後の塔の 一番上。最後の塔に 進んだ時 (または 塔 1 本の 面では 面の
// 始め) に 空から ぽとん と 出てくる (fire-and-forget)。動きの 間は busy ではないが、
// 主の部屋を クリックしたら finishBossEntrance が その場で 締めるので 競合しない。
let bossEntrance = null;   // { id, tw, extras } 動きの 最中だけ (I29 3周目: 影と 輪)
let bossEntered = false;   // この面で 出てくる動きを やったか (startStage で リセット)

function bossRoomId(stage) {
  const last = stage.towers[stage.towers.length - 1];
  const r = last.rooms.find((r) => r.kind === 'boss');
  return r ? r.id : null;
}

// 動きを 打ち切って 主を いちばんの 位置に 戻す (クリックで 入る時や 面の 作り直しに 使う)。
// I29 3周目: 影と 衝撃の輪 (extras) も 取り除く。
function finishBossEntrance() {
  if (!bossEntrance) return;
  const { id, tw, extras } = bossEntrance;
  tw.dead = true;
  const v = roomViews.get(id);
  if (v) {
    v.content.position.set(0, 0, 0);
    v.content.scale.set(1, 1, 1);
    v.content.rotation.set(0, 0, 0);
    if (v.crown) { v.crown.rotation.set(0, 0, 0); v.crown.position.set(0, 0, 0); }
    if (v.setEyeOpen) v.setEyeOpen(1);
    if (extras) for (const m of extras) v.group.remove(m);
  }
  bossEntrance = null;
}

// 空から ぽとん と 出てくる: 伸びながら 落ちて → 着地で ぺしゃんこ → ぷるん と 戻る。
// 冠は 着地の 瞬間に ぐわん と 揺れて ぽとり と ずれて 戻る。白く 光らせない (色は そのまま)。
// I29 3周目: 落ちる 間に「着地する 所の 影が 大きくなる」(着地の 予告)・
// 着地で ほこりの 輪と 衝撃の輪・より 大きな つぶれ・落ちている 間の 縦伸び。
// 1.4 秒の fire-and-forget (enterRoom の 直列な 待ちに 足さない)。
function playBossEntrance(id) {
  const v = roomViews.get(id);
  if (!v || !v.crown) return;
  finishBossEntrance();
  const content = v.content;
  const crown = v.crown;
  const gen = runGen;
  let landed = false;
  if (v.setEyeOpen) v.setEyeOpen(0.12);   // 落ちている 間 つぶっている 目 (寝起的き。I29 2周目)

  // 近づくほど 大きくなる やわらかい 影 (I29 3周目)。部屋の 床 (rg の 中) に
  // 置いて 体と 一緒に 落ちない。体の 足もとの 影 (content の 中)は 体と 一緒に
  // 落ちるので、これは「着地する 所の 予告」として 床に 残る。温かい 深色
  // (白く 飛ばない)。光の pool (-0.585) より した (-0.58)。
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0, depthWrite: false });
  const shadow = new THREE.Mesh(sharedGeo('bossFallShadow', () => new THREE.CircleGeometry(0.55, 20)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -0.58, 0.05);
  shadow.scale.set(0.2, 0.14, 1);
  v.group.add(shadow);
  const extras = [shadow];

  const tw = tween(1.4, (k) => {
    if (gen !== runGen) { tw.dead = true; return; }
    let y = 0, sx = 1, sy = 1;
    if (k < 0.30) {
      // 落ちる (ease-in)。上から ぽとん。縦に 伸びながら (I29 3周目)。
      const p = k / 0.30;
      y = 2.3 * (1 - p * p);
      const s = 0.55 + 0.45 * p;
      sx = s * (1 - 0.12 * p); sy = s * (1 + 0.22 * p);
      content.rotation.z = Math.sin(k * 34) * 0.06 * (1 - p);   // 落ちながら のろのろ 傾く
      // 影は 近づくほど 大きく 濃く (I29 3周目)
      shadow.scale.set(0.2 + 0.95 * p * p, 0.14 + 0.62 * p * p, 1);
      shadowMat.opacity = 0.34 * p * p;
    } else if (k < 0.44) {
      // 着地: つぶれて (I29 3周目: 2周目より 大きな つぶれ)
      const p = (k - 0.30) / 0.14;
      const s = Math.sin(p * Math.PI);
      sx = 1 + 0.34 * s; sy = 1 - 0.34 * s;
      shadow.scale.set(1.15 - 0.1 * p, 0.76 - 0.08 * p, 1);
      shadowMat.opacity = 0.34 * (1 - p * 0.5);
      if (!landed) {
        landed = true;
        sfx.jump(panFor(v.center));   // ぽよん (おどけて。こわくしない)
        // 足もとに ほこりの ふさ (I29 3周目: 6 → 9。輪の ように 散る)
        const wp = new THREE.Vector3();
        content.getWorldPosition(wp);
        wp.y -= 0.45;
        spawnDustPuff(wp, 9, 0xd9cfc2);
        // 衝撃の輪 (I29 3周目): 床に 広がって しずかに きえる。温かい 灰茶
        // (白く 飛ばない)。fire-and-forget なので 直列の 時間に 足さない。
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xb9a98e, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(sharedGeo('bossFallRing', () => new THREE.RingGeometry(0.42, 0.52, 24)), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, -0.578, 0.05);
        v.group.add(ring);
        extras.push(ring);
        tween(0.5, (rk) => {
          if (gen !== runGen) { ring.visible = false; return; }
          const e = easeIO(rk);
          ring.scale.set(0.4 + 2.2 * e, 0.4 + 2.2 * e, 1);
          ringMat.opacity = 0.5 * (1 - rk) * (1 - rk);
        }, () => { v.group.remove(ring); ringMat.dispose(); });
      }
    } else {
      // ぷるん と 戻る (少し 超過して おさまる)
      const p = (k - 0.44) / 0.56;
      const s = Math.sin(p * Math.PI * 2) * 0.13 * (1 - p);
      sx = 1 - s; sy = 1 + s;
      // 冠は ぽとり と 一度 はねて (I29 2周目)、横に ずれて 戻る (I29 3周目)
      crown.position.y = 0.16 * Math.max(0, Math.sin(p * Math.PI * 2)) * (1 - p);
      crown.position.x = 0.14 * Math.sin(p * Math.PI * 3) * (1 - p);
      crown.rotation.z = 0.3 * Math.sin(p * Math.PI * 2) * (1 - p);
      // 影は しずかに 消える (I29 3周目)
      shadowMat.opacity = Math.max(0, 0.17 * (1 - p));
    }
    // 目は 着地で ぱちっと あく (少し 超過して おさまる。I29 2周目)
    if (v.setEyeOpen) {
      if (k < 0.30) {
        v.setEyeOpen(0.12);
      } else {
        const p = Math.min(1, (k - 0.30) / 0.42);
        let o = 0.12 + 0.88 * easeIO(Math.min(1, p * 1.5));
        if (p > 0.72) o = 1 + 0.14 * Math.sin(((p - 0.72) / 0.28) * Math.PI);
        v.setEyeOpen(o);
      }
    }
    content.position.set(0, y, 0);
    content.scale.set(sx, sy, 1);
    // 冠は ぐわん、ぐわん (しだいに おさまる。落ちている 間だけ)
    if (k < 0.44) crown.rotation.z = Math.sin(k * Math.PI * 7) * 0.22 * Math.max(0, 1 - k * 1.6);
  }, () => {
    content.position.set(0, 0, 0);
    content.scale.set(1, 1, 1);
    content.rotation.set(0, 0, 0);
    crown.rotation.set(0, 0, 0);
    crown.position.set(0, 0, 0);
    if (v.setEyeOpen) v.setEyeOpen(1);
    for (const m of extras) v.group.remove(m);
    if (bossEntrance && bossEntrance.id === id) bossEntrance = null;
  });
  bossEntrance = { id, tw, extras };
}

// 主を 倒した時: 冠が ぽろっと 外れて 弧を描いて 飛び、塔の そばの 地面に
// ぽとり と 着地して 2どん 2どん はねて、そのまま 残る (次の 面まで。
// clearStage が 捨てる)。色は 金そのまま (白く 光らせない。ART)。
// stageGroup は origin にあるので world 座標はそのまま 使える。
function popCrownOff(crown) {
  const wp = new THREE.Vector3();
  crown.getWorldPosition(wp);
  stageGroup.attach(crown);   // world の 位置・向き・大きさを そのまま 引き継ぐ
  const cs = crown.scale.x;   // attach 後の scale (= world)
  const gen = runGen;
  const restY = -0.47 * cs;   // 冠の ふちの 下端を 地面 (y 0) に のせる
  const landX = wp.x + 1.7, landZ = wp.z + 1.1;   // 塔の そばの 地面
  const spin0 = crown.rotation.z;
  let landed = false;
  const tw = tween(1.5, (k) => {
    if (gen !== runGen) { tw.dead = true; return; }
    let x, y, z, rz;
    if (k < 0.5) {
      // 弧を描いて 飛ぶ (くるくると)
      const p = k / 0.5;
      x = wp.x + (landX - wp.x) * p;
      z = wp.z + (landZ - wp.z) * p;
      y = wp.y + (restY - wp.y) * easeIO(p) + Math.sin(p * Math.PI) * 1.2;
      rz = spin0 + p * 6.5;
      crown.rotation.y = p * 5;
    } else if (k < 0.72) {
      // 1どんの 跳ね
      const p = (k - 0.5) / 0.22;
      x = landX; z = landZ;
      y = restY + 0.32 * cs * Math.sin(p * Math.PI);
      rz = spin0 + 6.5 + 0.5 * p;
      if (!landed) {
        landed = true;
        // 冠が 着地する 所へ 小さな ほこり (I29 3周目。ぬるい 灰。白く 飛ばない)
        const lp = new THREE.Vector3(landX, restY + 0.12 * cs, landZ);
        spawnDustPuff(lp, 4, 0xd9cfc2);
      }
    } else if (k < 0.87) {
      // 2どんの 小さい 跳ね
      const p = (k - 0.72) / 0.15;
      x = landX; z = landZ;
      y = restY + 0.11 * cs * Math.sin(p * Math.PI);
      rz = spin0 + 7.0 + 0.2 * p;
    } else {
      // おさまる (そのまま 残る)
      x = landX; z = landZ; y = restY;
      rz = spin0 + 7.2;
    }
    crown.position.set(x, y, z);
    crown.rotation.z = rz;
  }, () => { /* 冠は 地面に 残す (次の 面の clearStage まで) */ });
}

async function roomEffect(room, ok, powerBefore, reason) {
  const v = roomViews.get(room.id);
  const heroHead = new THREE.Vector3();
  hero.faceAnchor.getWorldPosition(heroHead);
  const from = v.center.clone(); from.y += 0.1;
  const growTo = heroScaleFor(run.power, run.stage.start);

  if (ok && (room.kind === 'enemy' || room.kind === 'boss')) {
    // 相手の数字が玉になって飛ぶ + 敵はぽーんと飛んでいく
    await spawnOrb(from, heroHead, room.kind === 'boss' ? 0xffd23a : 0xff8a6a, String(room.value));
    sfx.numberUp(run.power, panFor(from));   // 数字が増える (数が大きいほど高い・部屋の 方で)
    onNumberChanged(powerBefore, room.kind === 'boss' ? 0xffd23a : 0xff8a6a);
    // 体も増えた数に合わせて少しずつ大きくなる (雲が飛ぶ間にかさなる)
    growHero(growTo);
    // 負けた敵は ぽーんと画面の外へ回りながら飛んでいく (看得見できるよう最後まで待つ)。
    // 回る動きは おどけ (こわくしない)。居場所には 星がきらっと残る。
    sfx.enemyFly(panFor(from)); // 敵が ぽーんと飛ぶ (部屋の 方で)
    const cloud = v.content;
    const isBoss = room.kind === 'boss';
    if (v.setEyeOpen) v.setEyeOpen(0.32);   // 溜めの しかめつら (I14 3周目: おどけ。こわくしない)
    spawnStarSparkle(from, isBoss ? 12 : 4);   // 主は もっとたくさんの 星 (I29 3周目: 9→12)
    if (isBoss) {
      if (v.crown) popCrownOff(v.crown);   // 冠が ぽろっと 外れて 地面に 残る (金のまま)
      spawnDustPuff(from, 10, 0xe6ddf0);   // 主の からだも ふさにはねる (I29 3周目: 6→10)
    }
    // 綿の しっぽ (I14 3周目): 飛び道に ちいさな 綿雲の ふさが 残る。
    // 状態なし (経路の 過去点を t だけで 計算。回 73 の 玉の しっぽの 決まり)
    // なので cancelTweens の 途中でも 残骸が 無い。飛びの 同じ tween なので
    // 直列の 時間に 足さない (2.5 秒の 計算は 無変更)。cloud の したの ふさの
    // 色 (白く 飛ばない)・opacity は 0.5 以下。
    const pathAt = isBoss
      ? (tt) => [tt * 8.5, tt * 5.6 + Math.sin(tt * Math.PI) * 3.0, -tt * 3.2]
      : (tt) => [tt * 5.5, tt * 3.4 + Math.sin(tt * Math.PI) * 1.5, -tt * 2.2];
    const trailGeo = sharedGeo('trailPuff', () => new THREE.SphereGeometry(0.09, 10, 8));
    const trail = [];
    for (let i = 0; i < 7; i++) {
      const tm = new THREE.Mesh(trailGeo, new THREE.MeshStandardMaterial({
        color: 0xdfe4ee, roughness: 1, transparent: true, depthWrite: false, opacity: 0,
      }));
      cloud.parent.add(tm);   // cloud と 同じ 親 (部屋の group)。cloud の 動きを 継承しない
      trail.push(tm);
    }
    // 主は 敵より 大きな動き ( bigger arc・more spin)。白く 光らせない (ART)。
    // いちばん 最初の一部 (16%)は ぷるん と「ふくらんで」溜めて (I29 3周目:
    // つぶれ ではなく 膨らみ)、それから ぽん と 飛び出す (同じ tweenの 中なので
    // 直列の 時間に 足さない。2.5 秒の 計算は 無変更)。
    await new Promise((res) => tween(isBoss ? 0.7 : 0.55, (k) => {
      const wind = k < 0.16 ? Math.sin((k / 0.16) * Math.PI) : 0;   // ぷるん ( つぶれて 溜まる)
      const t = Math.max(0, (k - 0.16) / 0.84);                     // 飛びの 進み (0〜1)
      const wob = Math.sin(t * Math.PI * 2) * 0.4;                  // 回りながら くるくると 傾く (おどけ)
      if (isBoss) {
        cloud.position.set(t * 8.5, t * 5.6 + Math.sin(t * Math.PI) * 3.0, -t * 3.2);
        cloud.rotation.set(wob, t * 10, -t * 16);
        // 回りながら ぎゅーんとの び、しなる (おどけた つぶれ)。ぷるんは その上に 重ねる
        const base = Math.max(0.01, (1 - t) * (1 + 0.3 * Math.sin(t * Math.PI * 3)));
        // I29 3周目: 溜めは つぶれ ではなく「ふくらむ」(もくもく が 膨らんで
        // 飛び出す)。小さな びくびく (Position の 揺れ)を 重ねる。白く 光らせない。
        const puff = wind * 0.4;
        cloud.scale.set(base * (1 + puff), base * (1 + puff), base);
        if (wind > 0) {
          cloud.position.x += Math.sin(k * 80) * 0.03 * wind;
          cloud.position.y += Math.sin(k * 70) * 0.02 * wind;
        }
      } else {
        cloud.position.set(t * 5.5, t * 3.4 + Math.sin(t * Math.PI) * 1.5, -t * 2.2);
        cloud.rotation.set(wob, t * 5, -t * 9);
        const base = Math.max(0.01, (1 - t) * (1 + 0.22 * Math.sin(t * Math.PI * 3)));
        cloud.scale.set(base * (1 + 0.3 * wind), base * (1 - 0.25 * wind), base);
      }
      // 綿の しっぽ: 経路の 過去点 (stateless)。溜めの うしろから 現れ
      // (gate)、遠ざかるほど 薄く なる。t=1 で opacity 0 なので 画面に 残らない。
      const gate = Math.min(1, t * 6);
      for (let i = 0; i < trail.length; i++) {
        const kk = Math.max(0, t - (i + 1) * 0.07);
        const p = pathAt(kk);
        const m = trail[i];
        m.position.set(p[0], p[1], p[2]);
        const ps = Math.max(0.01, (1 - i * 0.14) * (0.5 + 0.5 * (1 - t)));
        m.scale.setScalar(ps);
        m.material.opacity = 0.5 * gate * (1 - t) * (1 - i / 7.5);
      }
    }, () => { cloud.visible = false; trail.forEach((m) => { m.visible = false; }); res(); }));
  } else if (ok) {
    const [text] = KIND_LABEL[room.kind](room.value);
    let popColor = null;   // 増える 種類だけ 玉の 色を 渡す (回 73)
    if (room.kind === 'mul') {
      // かけ算: 数字が 2 つに分かれて重なり、大きな 1 つになる (ART)
      if (v.labelSprite) v.labelSprite.visible = false;
      sfx.mul(panFor(from));
      await mulMergeEffect(v, from, heroHead, text);
      sfx.numberUp(run.power, panFor(from));
      popColor = 0x5ad06a;
    } else if (room.kind === 'minus') {
      // 引き算: しゅんと縮む (ART)
      sfx.minus(panFor(from));
      await minusShrinkEffect(v, heroHead);
    } else if (room.kind === 'div') {
      // 割り算: ぱかっと半分になる (ART)
      sfx.div(panFor(from));
      await divSplitEffect(v, heroHead, text);
    } else {
      // 宝: 金色の玉が飛ぶ (ちんころ)
      await spawnOrb(from, heroHead, 0xffcf3a, text);
      sfx.gold(panFor(from));
      sfx.numberUp(run.power, panFor(from));
      popColor = 0xffcf3a;
    }
    onNumberChanged(powerBefore, popColor === null ? undefined : popColor);
    growHero(growTo);
  } else {
    // 負けた: 目を回す + 理由ごとに 変える おどけた 動き (こわくしない)。
    // ここでは 待機場へは 戻らない (失敗の 場所を 見せてから 戻す。enterRoom 側)。
    setHeroMood('dizzy');
    if (reason === 'trap') {
      // わなで 0: ずぶっと 沈んで ぷくっと 戻る
      tween(0.55, (k) => {
        const s = Math.sin(Math.min(1, k * 1.25) * Math.PI);
        hero.rig.position.y = -0.26 * s;
        hero.rig.scale.set(1 + 0.24 * s, 1 - 0.34 * s, 1);
      }, () => { hero.rig.position.y = 0; hero.rig.scale.set(1, 1, 1); });
    } else if (reason === 'boss') {
      // 主に 負けた: いっそうの ぺちゃんこ (大きく つぶれて ぷるぷる)
      tween(0.55, (k) => {
        const s = Math.sin(k * Math.PI);
        hero.rig.scale.set(1 + 0.42 * s, 1 - 0.58 * s, 1);
      }, () => { hero.rig.scale.set(1, 1, 1); });
    } else {
      // 敵に 負けた: はねはね されて ぺちゃんこ (従来どおりの 弾み)
      tween(0.5, (k) => {
        const s = Math.sin(k * Math.PI);
        hero.rig.scale.set(1 + 0.3 * s, 1 - 0.45 * s, 1);
      }, () => { hero.rig.scale.set(1, 1, 1); });
    }
    await wait(0.55);
    hero.rig.scale.set(1, 1, 1);
    hero.rig.position.y = 0;
  }
}

// どの部屋で・何対何で 負けたか (失敗の画面と 場所見せの 字幕で 共用)。
function loseDetailText(stage, id, room, reason, powerBefore) {
  const fr = findRoom(stage, id);
  const loc = fr ? `とう ${fr.tower + 1}・したから ${fr.floor + 1} かいめ` : '';
  if (reason === 'enemy') return `${loc}:きみ ${powerBefore}・てき ${room.value}`;
  if (reason === 'boss') return `${loc}:きみ ${powerBefore}・とうしゅ ${room.value}`;
  if (room.kind === 'minus') return `${loc}:きみ ${powerBefore}・わな −${room.value}`;
  return `${loc}:きみ ${powerBefore}・わな ÷${room.value}`;
}

// 失敗の画面の 詳細の一行 (I20 3周目): 相手の 数字に 色を 付ける
// (一言と同じ 系統の ld-enemy/ld-boss/ld-trap)。中身は 数と 決まりの
// 文字だけなので innerHTML で 安全。場所見せの 字幕は loseDetailText。
function loseDetailHTML(stage, id, room, reason, powerBefore) {
  const fr = findRoom(stage, id);
  const loc = fr ? `とう ${fr.tower + 1}・したから ${fr.floor + 1} かいめ` : '';
  const cls = reason === 'enemy' ? 'ld-enemy' : reason === 'boss' ? 'ld-boss' : 'ld-trap';
  let foe;
  if (reason === 'enemy') foe = `てき ${room.value}`;
  else if (reason === 'boss') foe = `とうしゅ ${room.value}`;
  else if (room.kind === 'minus') foe = `わな −${room.value}`;
  else foe = `わな ÷${room.value}`;
  return `${loc}:きみ ${powerBefore}・<span class="ld-foe ${cls}">${foe}</span>`;
}

// 失敗の 場所見せ: 負けた部屋へ camera を 寄せて・床を ゆっくり 光らせて・
// 字幕に 「どの部屋で・何対何で」 を 出す。失敗の画面 (overlay) の 前に
// 少しの間 その場所を 見せる (I20)。
// 2周目 (I20b): camera が 落ち着いてから 字幕が 出る (先に 出ると
// どこを 見ていれば よいのか 分からない)。光っている 間に camera が
// のんびり 寄って (押し込み)、相手の 数字が 2回 ぽんとはねる
// (「何が 勝ったのか」が 一目で分かる)。床の 光は 約 1回/秒 のまま。
async function showLoseSpot(id, room, reason, powerBefore, gen) {
  const hint = document.getElementById('lose-hint');
  hint.textContent = loseDetailText(run.stage, id, room, reason, powerBefore);
  const v = roomViews.get(id);
  if (v) {
    // まず 負けた部屋へ 寄ってから 字幕を 出す (表示のたびに pop が 最初から)
    await focusCameraOn(v.center);
    if (gen !== runGen) return;
    hint.classList.remove('hidden');
    // 床を ゆっくり 光らせる + のんびり 押し込み + 相手の 数字の はね
    v.floorMat.emissive.setHex(0xb8742a);
    const fromZ = camera.position.z;
    const label = v.labelSprite;
    const labelBase = label ? label.scale.clone() : null;
    await new Promise((res) => tween(1.15, (k) => {
      v.floorMat.emissiveIntensity = 0.5 + Math.sin(k * Math.PI * 2) * 0.18;
      // のんびり 押し込み (4.8 → 4.35。camLook は そのまま)
      camera.position.z = fromZ - 0.45 * easeIO(k);
      camera.lookAt(camLook);
      // 相手の 数字が 2回 ぽんとはねる (床の 光と 同じ 1回/秒)
      if (label && labelBase) {
        const s = 1 + 0.22 * Math.abs(Math.sin(k * Math.PI * 2));
        label.scale.set(labelBase.x * s, labelBase.y * s, labelBase.z);
      }
    }, res));
    if (gen !== runGen) return;
    v.floorMat.emissive.setHex(0x000000);
    v.floorMat.emissiveIntensity = 0;
    if (label && labelBase) label.scale.copy(labelBase);
  } else {
    hint.classList.remove('hidden');
    await wait(1.15);
    if (gen !== runGen) return;
  }
  hint.classList.add('hidden');
}

// ---------- 遊ぶ ----------
async function enterRoom(id) {
  if (busy || phase !== 'play' || !run) return;
  if (!canEnter(run, id)) return;
  const gen = runGen;   // この動きの世代 (間に やり直し/open が来たらここで止まる)
  busy = true;
  refreshGlow();
  updateHUD();

  const v = roomViews.get(id);
  const to = new THREE.Vector3(v.center.x, v.center.y - 0.25, 0.35);
  finishBossEntrance();   // 主の 出てくる 動きの 途中なら その場で 締める (競合しない)
  sfx.jump(panFor(to));    // 飛び移る (入る部屋の 方で)
  await jumpHero(to);
  if (gen !== runGen) return;

  // 計算は rules.js の step だけ (simulate と同じ関数を同じ順で呼ぶ)
  const powerBefore = run.power;
  const res = step(run, id);
  refreshGlow();        // 入った部屋をすぐ暗く (busy の間も光るのは今の塔の残りだけ)
  const room = findRoom(run.stage, id).room;   // 絵の動き用 (canEnter ですでに在る)
  // 最後の塔に 進んだら 塔の主が 空から ぽとん と 出てくる (fire-and-forget。
  // 帰還の動きと 並列なので 1 部屋の 2.5 秒に 足さない)。1 回だけ。
  if (!bossEntered && !run.result && run.towerIndex === run.stage.towers.length - 1) {
    const bid = bossRoomId(run.stage);
    if (bid) { bossEntered = true; playBossEntrance(bid); }
  }
  await roomEffect(room, res.ok, powerBefore, res.reason);
  if (gen !== runGen) return;

  if (run.result) {
    last = { result: run.result, reason: run.reason, steps: run.steps, power: run.power, trace: run.trace.slice() };
    if (run.result === 'win') {
      await wait(0.5);
      if (gen !== runGen) return;
      // 入った部屋は暗くして中身をお片付け (暗くするのは refreshGlow が済んだ部屋として)
      const vv = roomViews.get(id);
      vv.content.visible = false;
      heroWinAnim();   // 大喜び (overlay のうしろでも見える)
      // 星: 1 回目 3・2 回目 2・それより後 1 (計算は rules.js)
      const s = starsForAttempt(attempts[run.stage.id] || 1);
      stars[run.stage.id - 1] = Math.max(stars[run.stage.id - 1], s);
      saveRecord(stars, attempts);   // 星を 記録に 残す (書けなくても ゲームは 動く)
      // 星が 順にはねて 出る (DOM の CSS アニメ。毎回 作り直するので 毎回
      // アニメが 最初から 始まる)。
      // 稼いだ星は 金色で 大きく、取れなかった星は 灰色で 小さく。
      const starsEl = document.getElementById('win-stars');
      starsEl.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const sp = document.createElement('span');
        sp.className = 'wstar ' + (i < s ? 'got' : 'miss');
        sp.textContent = '★';
        // I19 2周目: 星は まわり (かぞえ丸の 方) から 順に はねて 出る。
        // --sx は 最終位置から まわりへの ずれ (はね出しの 出発点)。
        // I19 3周目: 56 → 48 (flex の gap と 星の 幅に 合わせて ちょうどよく)。
        sp.style.setProperty('--sx', ((1 - i) * 48) + 'px');
        // animationDelay は 2つ (はねる 動きと、しぜんに 揺れる 動き)。
        sp.style.animationDelay = (0.15 + i * 0.24) + 's, ' + (0.95 + i * 0.24) + 's';
        starsEl.appendChild(sp);
      }
      // 最後の数を 大きく 見せる (星のはねた うしろで ぽんと 出る)
      const wp = document.getElementById('win-power');
      wp.textContent = String(run.power);
      wp.classList.remove('pop');
      void wp.offsetWidth;   // アニメの 作り直し (同じクラスでも 最初から 始まる)
      // animationDelay は 2つ (はねる 動き と、うしろの やわらかい 光の 脈)。1つだけ
      // 書くと 全部の animation に 掛けてしまうので 順に 書く。
      // I19 3周目: 三个 (はね / 光の 脈 / 上下の 揺れ) の delay を 順に 書く。
      wp.style.animationDelay = '0.95s, 1.6s, 1.9s';
      wp.classList.add('pop');
      // I19 3周目: はこの うしろから ちいさな 星の 輪が 一回だけ はね出て
      // 四方へ 散る (おめかし。毎回 作り直するので 毎回 最初から 始まる)。
      const burstEl = document.getElementById('win-burst');
      burstEl.innerHTML = '';
      for (let i = 0; i < 12; i++) {
        const b = document.createElement('span');
        b.className = 'wburst';
        b.textContent = i % 3 === 2 ? '✦' : '★';
        const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const dist = 150 + (i % 3) * 40;
        b.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
        b.style.setProperty('--dy', Math.round(Math.sin(ang) * dist * 0.82 - 24) + 'px');
        b.style.setProperty('--rot', ((i % 2 ? 1 : -1) * (140 + i * 18)) + 'deg');
        b.style.animationDelay = (0.2 + i * 0.05) + 's';
        burstEl.appendChild(b);
      }
      // I19 2周目: 「主は N だった！」の 一行 (数は 主より 大きかった、と
      // 一目で わかる)。勝った部屋が 主のときだけ 出す ( defensiv に)。
      const subEl = document.getElementById('win-sub');
      subEl.textContent = room.kind === 'boss' ? `主は ${room.value} だった！` : '';
      // 最後の面の後は allClear へ行くので、ボタンの文を変える
      const isLast = stageIdx === STAGES.length - 1;
      document.querySelector('[data-btn="next"]').textContent =
        isLast ? 'おわりの がめんへ (Enter)' : 'つぎの めんへ (Enter)';
      // I04 4周目: 勝ちの画面に次の面の名前を出す (最後の面の時は空)。
      // 「次へ」の行き先が 一目で分かる (選び方は rules.js の nextStageIndex)。
      const nextEl = document.getElementById('win-next');
      if (nextEl) {
        const ni = nextStageIndex(STAGES, stageIdx);
        nextEl.textContent = ni >= 0 ? `つぎは めん ${STAGES[ni].id}「${STAGES[ni].name}」` : '';
      }
      phase = 'win';
      sfx.win();            // 成功
      music.duck();         // I26: 音楽を 下げて 成功の 音を 立てる
      showOverlay('winmsg');   // すぐ 次へ 進める (ボタンと Enter は 今すぐ 効く)
    } else {
      // 失敗: どの部屋で・何対何で 負けたか、少しの間 その場所を 見せてから
      // 失敗の画面を 出す (camera が 負けた部屋へ 寄り・床が 光る・字幕が 出る)。
      await showLoseSpot(id, room, run.reason, powerBefore, gen);
      if (gen !== runGen) return;
      // 待機場へ 戻る (camera も 同時に いちばんの 位置へ)
      await Promise.all([jumpHero(standbyPos), restoreCamera(0.45)]);
      if (gen !== runGen) return;
      // 失敗の画面: 理由ごとに 変える おどけた 一言 + どの部屋で・何対何で
      const words = {
        enemy: 'もくもくに はねはねされた！',
        boss: 'とうしゅに ぺちゃんこ！',
        trap: 'わなに びくっと おちちゃった！',
      };
      // I20b: 理由ごとに 色と 一言の 付け足し (おどけて・こわくしない)
      const subs = {
        enemy: 'もくもくは 数を ふやすと つよくなる。',
        boss: 'とうしゅの 数は 大きかった。数を 大きくして 再挑戦！',
        trap: 'わなは 数字が へる 床。よく 数えて 再挑戦！',
      };
      const wordEl = document.getElementById('loss-word');
      wordEl.textContent = words[run.reason] || 'まけちゃった…';
      // 理由ごとに 色 (r-enemy/r-boss/r-trap) + はねの 作り直し
      wordEl.className = 'big ' +
        (run.reason === 'enemy' ? 'r-enemy' : run.reason === 'boss' ? 'r-boss' : 'r-trap');
      wordEl.classList.remove('pop');
      void wordEl.offsetWidth;   // アニメの 作り直し (win の 星と 同じ 形)
      wordEl.classList.add('pop');
      document.getElementById('loss-sub').textContent = subs[run.reason] || '';
      // I04 4周目: 負けの画面に面の名前を出す (どの面で まけて、どこを
      // もう一度やるのかが 一目で分かる。HUDは 負けの画面では 隠れている)。
      const stageEl = document.getElementById('loss-stage');
      if (stageEl) stageEl.textContent = `めん ${run.stage.id}「${run.stage.name}」`;
      // はこの ふわっと 入 also 毎回 最初から
      const msgEl = document.querySelector('#lossmsg #msg');
      msgEl.classList.remove('pop');
      void msgEl.offsetWidth;
      msgEl.classList.add('pop');
      // I20 3周目: 詳細の 一行は 相手の 数字に 色を 付けて innerHTML で
      // (「きみ 6・てき 7」の 7 が 理由ごとの 色で 目立つ)。
      const detailEl = document.getElementById('loss-detail');
      detailEl.innerHTML = loseDetailHTML(run.stage, id, room, run.reason, powerBefore);
      // I20 3周目: はこの うしろから ちいさな 星の 輪が 一回だけ はね出て
      // 四方へ 散る (色は 理由ごとに)。毎回 作り直するので 毎回 最初から。
      const burstEl = document.getElementById('loss-burst');
      burstEl.innerHTML = '';
      const lc = run.reason === 'enemy' ? '#ff9a7a' : run.reason === 'boss' ? '#ffd23a' : '#7ab8f0';
      for (let i = 0; i < 8; i++) {
        const b = document.createElement('span');
        b.className = 'lburst';
        b.textContent = i % 2 ? '✦' : '✧';
        const ang = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const dist = 130 + (i % 3) * 36;
        b.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
        b.style.setProperty('--dy', Math.round(Math.sin(ang) * dist * 0.82 - 20) + 'px');
        b.style.setProperty('--rot', ((i % 2 ? 1 : -1) * (120 + i * 20)) + 'deg');
        b.style.setProperty('--lc', lc);
        b.style.animationDelay = (0.15 + i * 0.05) + 's';
        burstEl.appendChild(b);
      }
      phase = 'lose';
      sfx.lose();           // 失敗
      music.duck();         // I26: 音楽を 下げて 失敗の 音を 立てる
      showOverlay('lossmsg');
    }
    busy = false;
  } else {
    await jumpHero(standbyPos);
    if (gen !== runGen) return;
    busy = false;
  }
  refreshGlow();
  updateHUD();
}

function startStage(id) {
  const idx = STAGES.findIndex((s) => s.id === id);
  if (idx < 0) return;
  runGen++;            // 前の面の動き (enterRoom の待ち) を無効にする
  cancelTweens();      // 動きを全部終わらせる (open()/もう一度 を動きの間に呼んでも安全に)
  bossEntered = false; // 主の 出てくる 動きは 面ごとに 1 回
  stageIdx = idx;
  const stage = curStage();
  run = createRun(stage);
  last = null;
  busy = false;
  attempts[stage.id] = (attempts[stage.id] || 0) + 1;
  saveRecord(stars, attempts);   // 挑戦回数も 記録に 残す (書けなくても 動く)
  buildStage(stage);
  phase = 'play';
  music.start(stage.place);   // I26: 土地ごとの 曲を 流す (開始は この 後なので gesture 内)
  refreshGlow();        // phase が play になってから光る部屋を決める
  showOverlay(null);
  document.getElementById('hud').classList.remove('hidden');
  updateHUD();
  // 塔 1 本の面では 面の 始めから 主が 最後の塔に いるので、始めに 出てくる動きを 鳴らす。
  if (stage.towers.length === 1) {
    const bid = bossRoomId(stage);
    if (bid) { bossEntered = true; playBossEntrance(bid); }
  }
}

function updateHUD() {
  const stage = curStage();
  if (!stage || !run) return;
  document.getElementById('hud-name').textContent = `面 ${stage.id} ${stage.name}`;
  document.getElementById('hud-power').textContent = `数 ${run.power}`;
  document.getElementById('hud-tower').textContent = `とう ${run.towerIndex + 1}/${stage.towers.length}`;
  updateSoundHUD();
}

// 音の付け外し (M) の表示。音ボタンは HUD・タイトル・一時停止に あるので
// 全部の [data-btn="sound"] を 書き換える (I28 2周目)。
function updateSoundHUD() {
  const txt = sfx.isMuted() ? '音：きえてる (M)' : '音：でる (M)';
  document.querySelectorAll('[data-btn="sound"]').forEach((el) => { el.textContent = txt; });
}

function toggleSound() {
  sfx.toggleMute();
  updateSoundHUD();
}

function showOverlay(which) {
  for (const id of ['title', 'select', 'winmsg', 'lossmsg', 'allclear', 'pausemsg']) {
    document.getElementById(id).classList.toggle('hidden', id !== which);
  }
  document.getElementById('hud').classList.toggle('hidden', which !== null);
  // 場所見せの字幕は 画面の 切り替わりで 必ず 隠す (動きの 途中でも)
  document.getElementById('lose-hint').classList.add('hidden');
}

// ---------- 面の一覧 (select) ----------
// 土地ごとの色と名前 (ART「土地ごとの色」)。一覧は STAGES から作るから、
// 面が増えたら (20 面になったら) そのまま 20 面が並ぶ。
const PLACE_INFO = {
  1: { name: '草原のみはりとう', color: '#5aa860' },
  2: { name: '砂の市場の塔', color: '#c8a860' },
  3: { name: 'きのこの森の塔', color: '#3f7a4f' },
  4: { name: '雪山の時計塔', color: '#7a9cc0' },
  5: { name: '雲の上の城', color: '#d89878' },
};

function buildSelect() {
  const grid = document.getElementById('select-grid');
  grid.innerHTML = '';
  // I12 2周目: 一覧の 上に 合計の星 (progress が 一目で分かる)
  // I04 4周目: 合計の星は rules.js の allClearTotal (表示と同じ数)。
  const total = allClearTotal(stars).total;
  document.getElementById('select-stars').textContent =
    `★ ${total}こ / ${STAGES.length * 3}こ`;
  // I12 2周目: 土地ごとの 星と 済んだ面の数 (見出しに 出す)
  const landStats = {};
  for (const s of STAGES) {
    const st = stars[s.id - 1] || 0;
    const o = landStats[s.place] || (landStats[s.place] = { stars: 0, cleared: 0, count: 0 });
    o.stars += st; o.count += 1;
    if (st > 0) o.cleared += 1;
  }
  const nextId = firstUnplayedStage().id;   // 「はじめる」が選ぶ面 (「いま」の しるし)
  let place = 0;
  let row = null;
  for (const s of STAGES) {
    if (s.place !== place) {
      place = s.place;
      const info = PLACE_INFO[place] || PLACE_INFO[1];
      const head = document.createElement('div');
      head.className = 'land-head';
      const dot = document.createElement('span');
      dot.className = 'land-dot';
      dot.style.background = info.color;
      head.appendChild(dot);
      head.appendChild(document.createTextNode(info.name));
      const ls = landStats[place];
      if (ls) {
        const stat = document.createElement('span');
        stat.className = 'land-stat';
        stat.textContent = `★ ${ls.stars}/${ls.count * 3}こ・${ls.cleared}/${ls.count}めん`;
        head.appendChild(stat);
      }
      grid.appendChild(head);
      row = document.createElement('div');
      row.className = 'stage-row';
      grid.appendChild(row);
    }
    const st = stars[s.id - 1] || 0;
    const b = document.createElement('button');
    b.className = 'stage-card';
    b.setAttribute('data-btn', 'stage-' + s.id);   // 点検の buttons に 'stage-1'〜 として出る
    b.style.borderLeftColor = (PLACE_INFO[s.place] || PLACE_INFO[1]).color;
    const no = document.createElement('span');
    no.className = 'no';
    no.textContent = `面 ${s.id}`;
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = s.name;
    const stEl = document.createElement('span');
    stEl.className = 'st';
    stEl.textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
    b.appendChild(no); b.appendChild(nm); b.appendChild(stEl);
    if (st === 0) {
      const nw = document.createElement('span');
      nw.className = 'new';
      nw.textContent = 'まだ';
      b.appendChild(nw);
    }
    if (s.id === nextId) {
      // I12 2周目: 「はじめる」と同じ面を 金色の しるしで 示す
      b.classList.add('next');
      const nw = document.createElement('span');
      nw.className = 'now';
      nw.textContent = 'いま';
      b.appendChild(nw);
    }
    b.addEventListener('click', () => startStage(s.id));
    row.appendChild(b);
  }
  setSelectFocus(nextId, false);   // カーソルは「いま」の面から (スクロールは openSelect で)
}

// I12 2周目: キーボードの カーソル (向き keys で動く。Enter で 始める)
function setSelectFocus(id, scroll) {
  selectFocus = id;
  for (const b of document.querySelectorAll('#select-grid .stage-card')) {
    const bid = Number((b.getAttribute('data-btn') || '').slice(6));
    b.classList.toggle('kfocus', bid === id);
  }
  if (scroll) scrollSelectFocus();
}

function scrollSelectFocus() {
  const el = document.querySelector('#select-grid [data-btn="stage-' + selectFocus + '"]');
  if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
}

// ---------- I28: 一時停止 (Esc) ----------
// 動きの途中でも 止められる (tween は animate で 凍結し、つづけるで 続きから)。
function pausePlay() {
  if (phase !== 'play' || !run || run.result) return;
  phase = 'paused';
  showOverlay('pausemsg');
  refreshGlow();          // 手と旗は 隠す (phase が play でない)
}

function resumePlay() {
  if (phase !== 'paused') return;
  phase = 'play';
  showOverlay(null);
  refreshGlow();
}

function openSelect(from) {
  selectFrom = from === 'play' ? 'play' : 'title';
  buildSelect();          // 星と「まだ」は開くたびに作り直す
  phase = 'select';
  showOverlay('select');
  refreshGlow();          // 一覧のうしろの 手と旗は 隠す (I24)
  scrollSelectFocus();    // I12 2周目: 一覧が 見えてから「いま」の面まで スクロール
}

function closeSelect() {
  if (selectFrom === 'play' && run && !run.result) {
    phase = 'play';
    showOverlay(null);
  } else {
    phase = 'title';
    showOverlay('title');
  }
  refreshGlow();          // もどった先の phase で 手と旗を 出し入れ (I24)
}

// 「はじめる」: まだ勝っていない一番前の面 (RULES)。全部勝っていたら面 1 から。
// I04 4周目: 選び方は rules.js の firstUnplayedIndex (検査も同じ関数を使う)。
function firstUnplayedStage() {
  const i = firstUnplayedIndex(STAGES, stars);
  return STAGES[Math.max(0, i)];
}

function goNext() {
  // I04 3周目: 勝ちの画面からだけで 呼ぶ (二重に進む のを 止める)。
  // 勝ちの画面で ボタンに フォーカスのある 状態で Enter を 押すと、
  // keydown の handler と フォーカス中ボタン の デフォルトの クリックの
  // 両方が 発火する。goNext に 検査が 無いと 2回め の goNext が
  // 次の次の面へ 進めて 1面を 飛ばしていた。
  if (phase !== 'win') return;
  // I04 4周目: 次の面の選び方は rules.js の nextStageIndex (-1 なら最後の面)。
  const ni = nextStageIndex(STAGES, stageIdx);
  if (ni >= 0) startStage(STAGES[ni].id);
  else {
    // 最後の面の後: 全部おわりの画面 (I32: かぞえ丸と 五つの塔・合計の星・
    // 土地ごとの星・もう一度)。記録は localStorage に 残って いる (startStage/
    // 勝ちの たびに saveRecord 済み)。
    phase = 'allClear';
    music.stop();         // I26: 全部おわりは 静かに (歓声の 画面)
    buildAllClearScene();
    // I32 2周目: 全部おわりの 日時を 記録に 残す (最初の 1回だけ。書けなくても 動く)
    if (!finishedAt) finishedAt = Date.now();
    saveRecord(stars, attempts, undefined, finishedAt);
    // I32 2周目: 合計の星は 0 から 数え上げて 出る (1.2 秒。cancelTweens で
    // 「もう一度」を 動きの間に 押しても 止まる)。終わったら 小さな ひとおと と
    // 星の ひと波 (欢声は 続きません。しずかな 画面なので)。
    // I04 4周目: 合計の星は rules.js の allClearTotal (検査も同じ関数を使う)。
    const total = allClearTotal(stars).total;
    const starsEl = document.getElementById('allclear-stars');
    // restartAll は runGen を 上げないので phase でも 守る (数え上げの 間に
    // 「もう一度」を 押しても タイトルに 星や 音が 出ない)。
    const gen = runGen;
    tween(1.2, (k) => {
      if (phase !== 'allClear') return;
      const n = Math.round(total * easeIO(k));
      starsEl.textContent = `★ ${n}こ / ${STAGES.length * 3}こ`;
    }, () => {
      if (gen !== runGen || phase !== 'allClear') return;
      sfx.gold();
      if (hero) spawnStarSparkle(hero.group.position, 5);
    });
    const parts = [];
    for (let p = 1; p <= 5; p++) {
      const t = STAGES.filter((s) => s.place === p).reduce((a, s) => a + (stars[s.id - 1] || 0), 0);
      parts.push(`土地${p} ${t}`);
    }
    document.getElementById('allclear-places').textContent = parts.join('・');
    // I32 2周目: 記録に 残った くりあし た日 (無い時は 何も 出さない)
    const dateEl = document.getElementById('allclear-date');
    if (dateEl) {
      if (finishedAt) {
        const d = new Date(finishedAt);
        dateEl.textContent = `くりあした日: ${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
      } else {
        dateEl.textContent = '';
      }
    }
    showOverlay('allclear');
  }
}

function restartAll() {
  // 星と挑戦回数はそのまま (進み方)。タイトルへ戻って、面 1 から。
  music.stop();           // I26: タイトルでは 止める (次の 面の 始めに 流れ直す)
  phase = 'title';
  stageIdx = 0;
  run = createRun(STAGES[0]);
  last = null;
  busy = false;
  buildTitleScene();
  showOverlay('title');
}

// ---------- 入力 ----------
// I28 3周目: たたく 場所に やわらかい 輪が 出る (指での 操作の 返事)。
// ok = 入れた (金の 輪) / !ok = 無視 (薄い 白の 輪)。動きの 途中や
// 済んだ部屋を たたくと 「今ではいられない」が画面で 分かる。
// DOM の 小さな div だけ (three の 外。点検の canvas の 数には 影響しない)。
function spawnTapRipple(x, y, ok) {
  const el = document.createElement('div');
  el.className = 'tap-ripple' + (ok ? '' : ' miss');
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  document.body.appendChild(el);
  setTimeout(() => { el.remove(); }, 520);
}

renderer.domElement.addEventListener('pointerdown', (ev) => {
  if (phase === 'title') { startStage(firstUnplayedStage().id); return; }
  if (phase !== 'play') return;
  const rect = renderer.domElement.getBoundingClientRect();
  const px = ev.clientX - rect.left, py = ev.clientY - rect.top;
  if (busy) { spawnTapRipple(ev.clientX, ev.clientY, false); return; }
  const ndc = new THREE.Vector2(
    ((ev.clientX - rect.left) / rect.width) * 2 - 1,
    -((ev.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(stageGroup.children, true);
  for (const h of hits) {
    let o = h.object;
    while (o && !o.userData.roomId) o = o.parent;
    if (o) {
      // I28 3周目: 直接 あたった 部屋を 尊重する (入れなければ 無視)。
      // 近くの 別の 部屋に 付け替えない (たたく 部屋の 意味を 変えない)。
      const rid = o.userData.roomId;
      const ok = canEnter(run, rid);
      spawnTapRipple(ev.clientX, ev.clientY, ok);
      if (ok) enterRoom(rid);
      return;
    }
  }
  // I28 2周目: 指で たたくと 部屋の まわりでも 拾う (tolerance)。
  // I28 3周目: 許容の 下限を 16 画素に (縦長の 小さな画面では 部屋の
  // 高さの 0.55 ぶんが 10 画素を 切ることが ある)。入れる部屋
  // (canEnter) を 優先して 近い方を 選ぶ (済んだ部屋が 手前に あっても
  // うしろの 入れる部屋に 届く)。入れない部屋だけを たたくと 何もしない。
  let bestId = null, bestD = Infinity;
  for (const [rid, v] of roomViews) {
    const p = projectToScreen(v.center);
    const scale = renderer.domElement.clientHeight /
      (2 * p.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    const hw = ROOM_W * scale / 2, hh = ROOM_H * scale / 2;
    const dx = Math.max(0, Math.abs(px - p.x) - hw);
    const dy = Math.max(0, Math.abs(py - p.y) - hh);
    const d = Math.hypot(dx, dy);
    const tol = Math.max(hh * 0.55, 16);
    if (d <= tol && d < bestD && canEnter(run, rid)) { bestD = d; bestId = rid; }
  }
  if (bestId) { spawnTapRipple(ev.clientX, ev.clientY, true); enterRoom(bestId); }
  else spawnTapRipple(ev.clientX, ev.clientY, false);
});

// I28 3周目: 指を 長く 置くと 出やすい メニューを 出さない (縦長の
// 端末での 操作)。iOS の ピンチの ジェスチャも 止めない (画面が 拡大され
// 塔の 配置が 崩れるため)。どちらも 計算には 関与しない。
renderer.domElement.addEventListener('contextmenu', (ev) => ev.preventDefault());
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(t, (ev) => ev.preventDefault());
}

document.querySelectorAll('[data-btn]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-btn');
    if (id === 'start') {
      if (phase === 'allClear') restartAll();
      else startStage(firstUnplayedStage().id);
    } else if (id === 'next') goNext();
    else if (id === 'retry') startStage(curStage().id);
    else if (id === 'select') openSelect((phase === 'play' || phase === 'paused') ? 'play' : 'title');
    else if (id === 'back') closeSelect();
    else if (id === 'resume') resumePlay();
    else if (id === 'pause') pausePlay();
    else if (id === 'sound') toggleSound();
  });
});

window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter') {
    // I04 3周目: 動く画面では Enter の デフォルト (フォーカス中の
    // ボタンの クリック) を 止める。勝ち/負けの 画面で Enter を 押すと
    // keydown の handler と ボタンの クリックの 二重に 発火して、
    // 1面を 飛ばしたり (goNext) 挑戦回数を 二重に 数えたり (startStage)
    // していた。遊ぶ画面 (play) では デフォルトを 残す (フォーカス中の
    // HUD ボタンは Enter で 押せる)。select の preventDefault も ここに
    // 統一した (従来どおり 二重に 発火しない)。
    if (phase === 'title' || phase === 'win' || phase === 'lose' ||
        phase === 'allClear' || phase === 'paused' || phase === 'select') {
      ev.preventDefault();
    }
    if (phase === 'title') startStage(firstUnplayedStage().id);
    else if (phase === 'win') goNext();
    else if (phase === 'lose') startStage(curStage().id);
    else if (phase === 'allClear') restartAll();
    else if (phase === 'paused') resumePlay();
    // I12 2周目: 一覧では Enter で カーソルの面の 始める (初期は「いま」の面)。
    else if (phase === 'select') { startStage(selectFocus); }
  } else if (phase === 'select' &&
             (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' ||
              ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
    // I12 2周目: 一覧の カーソルを 動かす (左右は 1面ずつ上下は 1土地ぶん = 4面)
    ev.preventDefault();
    const step = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 :
                 ev.key === 'ArrowUp' ? -4 : 4;
    const ids = STAGES.map((s) => s.id);
    let i = ids.indexOf(selectFocus);
    if (i < 0) i = 0;
    i = Math.max(0, Math.min(ids.length - 1, i + step));
    setSelectFocus(ids[i], true);
  } else if (ev.key === 'Escape') {
    // 一時停止と 解除 (RULES: Esc で一時停止)
    if (phase === 'play') pausePlay();
    else if (phase === 'paused') resumePlay();
  } else if (ev.key === 'r' || ev.key === 'R') {
    if (phase === 'play' || phase === 'lose' || phase === 'paused') startStage(curStage().id);
  } else if (ev.key === 'm' || ev.key === 'M') {
    toggleSound();   // M で音を消せる (RULES の操作)
  }
});

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (viewIsTitle) fitTitleCamera();
  else if (curStage()) {
    const fitDist = fitCamera(curStage());
    // I28 2周目: 向きや 大きさの 変更の 後、主の 待ち場所が 画面に
    // 収まるよう 移動する (動きの 間は 触らない。着地後の 帰還が
    // 新しい standbyPos を 使うので ずれない)。
    if (hero && !busy && !viewIsTitle) {
      const sb = heroStandby(curStage().towers.length, fitDist);
      standbyPos.x = sb.x;
      standbyPos.z = sb.z;
      heroBase.copy(standbyPos);
      hero.group.position.copy(standbyPos);
    }
  }
  // I31 2周目: 画面の 大きさに 合わせて 数字の 下限を 掛け直す。
  refreshLabelScales();
}
window.addEventListener('resize', onResize);
// I28 3周目: 端末の 向きを 替えた時、resize が 遅れて 発火する 端末が
// あるので 少し 待って もう一度 測り直す (二重に 呼んでも 同じ 結果)。
window.addEventListener('orientationchange', () => setTimeout(onResize, 250));

// I28 2周目: 画面が 隠れたら (タブの 切り替え・端末の ロック) 一時停止。
// 指で 遊ぶ時に 戻ったとき 動きの 途中に ならないための もの。
document.addEventListener('visibilitychange', () => {
  if (document.hidden && phase === 'play') pausePlay();
});

// ---------- 点検用の口 ----------
function projectToScreen(worldPos) {
  const v = worldPos.clone().project(camera);
  return {
    x: (v.x + 1) / 2 * renderer.domElement.clientWidth,
    y: (1 - v.y) / 2 * renderer.domElement.clientHeight,
    dist: worldPos.distanceTo(camera.position),
  };
}

// 音を 左右に 回す pan (I11 2周目)。部屋の 画面の 位置から -1(左)〜1(右)。
// しつわらせないよう ±0.65 に おさえます。worldPos が 無ければ 真ん中。
function panFor(worldPos) {
  if (!worldPos) return 0;
  const p = projectToScreen(worldPos);
  const w = renderer.domElement.clientWidth || 1;
  return Math.max(-0.65, Math.min(0.65, (p.x / w) * 2 - 1));
}

function rectOf(obj, wWorld, hWorld) {
  if (!obj) return null;
  const wp = new THREE.Vector3();
  obj.getWorldPosition(wp);
  const p = projectToScreen(wp);
  // 親 (かぞえ丸の体など) が大きさが変わっても 四角が絵とずれないよう、world scale を掛ける
  const ws = new THREE.Vector3();
  obj.getWorldScale(ws);
  const scale = renderer.domElement.clientHeight / (2 * p.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const w = wWorld * Math.abs(ws.x) * scale, h = hWorld * Math.abs(ws.y) * scale;
  return { x: p.x - w / 2, y: p.y - h / 2, w, h };
}

function spriteRect(spr) {
  if (!spr) return null;
  // sprite の 自身の scale が 四角の 大きさ。rectOf は world scale を 掛けるので
  // 1, 1 を 渡す (scale を 二度 掛けすると 四角が 絵より  小さくなる。I34 の 直し)。
  return rectOf(spr, 1, 1);
}

function getState() {
  const stage = curStage();
  const rooms = [];
  // タイトルの景色は 面の部屋ではないので、rooms は 空 (RULES: まだ無い物は 空の配列)。
  if (stage && !viewIsTitle) {
    stage.towers.forEach((t, ti) => {
      t.rooms.forEach((r, fi) => {
        const v = roomViews.get(r.id);
        const done = run ? run.done.has(r.id) : false;
        const open = phase === 'play' && !busy && !done && !!run && run.towerIndex === ti && !run.result;
        const c = v ? projectToScreen(v.center) : { x: 0, y: 0 };
        rooms.push({
          id: r.id, tower: ti + 1, floor: fi + 1, kind: r.kind, value: r.value,
          done, open, sx: c.x, sy: c.y,
          face: v && v.faceAnchor ? rectOf(v.faceAnchor, 0.55 * v.faceScale, 0.4 * v.faceScale) : null,
          label: v && v.labelSprite ? spriteRect(v.labelSprite) : null,
        });
      });
    });
  }
  let heroState = null;
  if (hero) {
    const p = projectToScreen(hero.group.position);
    heroState = {
      sx: p.x, sy: p.y,
      face: rectOf(hero.faceAnchor, 0.6, 0.4),
      label: spriteRect(hero.numSprite),
    };
  }
  // I04 4周目: 表示されているボタンだけ 入れる。offsetParent は
  // position:fixed の要素で null になる (タイトルの音ボタンが 抜けていた)。
  // getClientRects と computed style で 見る (display:none の親も 抜ける)。
  const isVisible = (el) => {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  };
  const buttons = [...document.querySelectorAll('[data-btn]')]
    .filter(isVisible)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.getAttribute('data-btn'), sx: r.x + r.width / 2, sy: r.y + r.height / 2 };
    });
  return {
    phase,
    stage: stage ? stage.id : 0,
    power: run ? run.power : 0,
    tower: run ? run.towerIndex + 1 : 0,
    busy,
    stars: stars.slice(),
    rooms,
    hero: heroState,
    buttons,
    last,
  };
}

window.__game = {
  renderer,
  scene,
  camera,
  getState,
  stages: () => STAGES.map((s) => ({
    id: s.id, place: s.place, name: s.name, start: s.start,
    towers: s.towers.map((t) => ({ id: t.id, rooms: t.rooms.map((r) => ({ id: r.id, kind: r.kind, value: r.value })) })),
    solution: s.solution.slice(),
    fail: s.fail.slice(),
  })),
  open: (id) => startStage(id),
  simulate: (id, order) => {
    const s = STAGES.find((x) => x.id === id);
    if (!s) return { result: 'error', reason: 'bad-move', steps: 0, power: 0, trace: [] };
    return simRules(s, order);
  },
};

// ---------- ループ ----------
const clock = new THREE.Clock();
let elapsed = 0;
let blinkTimer = 2.5;   // 次のまばたきまで
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  // 一時停止中は 動きと 時間を 凍結する (つづけたら 続きから)。描画は 続ける。
  if (phase === 'paused') { renderer.render(scene, camera); return; }
  elapsed += dt;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    if (tw.dead) { tweens.splice(i, 1); continue; }   // 動きの 作り直し (dead は done を呼ばない)
    tw.t += dt;
    const k = Math.min(tw.t / tw.dur, 1);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
  }
  // 今入れる部屋の床の やわらかい光 (ゆっくり 0.5 回/秒 ほどのゆらぎ。明滅ではない)
  // 床に ぬれる 琥珀の ため (glowPool) も 同じ位相で ゆらぐ (I09 2周目)。
  if (glowPoolMat) glowPoolMat.opacity = 0.85 + Math.sin(elapsed * 2.2) * 0.15;
  for (const [, v] of roomViews) {
    if (v.glow) {
      v.floorMat.emissiveIntensity = 0.5 + Math.sin(elapsed * 2.2) * 0.12;
      // 壁に ぬめる 光も 同じ位相で ゆらぐ (I09 3周目。明滅ではない)
      v.wallMat.emissiveIntensity = 0.27 + Math.sin(elapsed * 2.2) * 0.06;
    }
  }
  // もくもくの 待つ (I14 2周目): やわらかく ゆらゆらと 呼吸 (明滅ではない)。
  // 内の group だけ触るので 飛びの 動き (content)と 競合しない。
  // 済んだ部屋 (contentが 隠れている)は 飛ばない。位相は 1 体ずつ ずらす。
  for (const c of cloudIdles) {
    if (!c.view.content.visible) continue;
    const b = Math.sin(elapsed * 1.6 + c.ph);
    c.g.position.y = b * 0.03;
    c.g.scale.setScalar(c.s * (1 + b * 0.015));
    c.g.rotation.z = Math.sin(elapsed * 1.1 + c.ph) * 0.03;
    // 瞳の 見やる (I14 3周目): かぞえ丸の いる 左 (-x) に 寄せて のろのろ
    // 見回し、時々上を 見る (位相は 1 体ずつ ずらす。明滅ではない)。
    if (c.view.setPupilLook) {
      const lx = -0.006 + Math.sin(elapsed * 0.55 + c.ph * 2.3) * 0.018;
      const ly = Math.max(0, Math.sin(elapsed * 0.4 + c.ph * 1.7)) * 0.012;
      c.view.setPupilLook(lx, ly);
    }
  }
  // 指さしの手は ゆっくり たてすそ (I24。明滅ではない)。
  // 指す部屋が 変わった直後は 一回だけ ぽんと 跳ねる (I24 3周目)
  if (hintHand && hintHand.visible) {
    hintHand.position.y = hintHand.userData.baseY + Math.sin(elapsed * 2.6) * 0.09;
    const pt = elapsed - (hintHand.userData.popAt != null ? hintHand.userData.popAt : -9);
    const pk = pt >= 0 && pt < 0.4 ? 1 + 0.3 * Math.sin((pt / 0.4) * Math.PI) : 1;
    hintHand.scale.set(0.85 * pk, 0.85 * pk, 1);
  }
  // 種類の 置き物の 待つ 動き (I17 3周目): うずまきは のろのろ 回り、びんは
  // ぷかぷか (液の 光も ゆっくり)、とげは 呼吸する (明滅ではない。ゆっくりした
  // サイン波)。内の mesh/group だけ触るので 部屋を 入る 動きと 競合しない。
  // とげは しゅんの 動きの間 (spikeHold) 譲る。うずまきの 速い 回転
  // (swirlBoost)は 割り算の 動きが 掛けて、ここで ゆっくり 減衰させる。
  for (const t of typeIdles) {
    if (!t.view.content.visible) continue;
    if (t.kind === 'div' && t.swirl) {
      t.swirl.rotation.z += dt * (0.55 + (t.view.swirlBoost || 0));
      if (t.view.swirlBoost) t.view.swirlBoost = Math.max(0, t.view.swirlBoost - dt * 2.5);
    } else if (t.kind === 'mul' && t.prop) {
      const b = Math.sin(elapsed * 1.3 + t.ph);
      t.prop.position.y = b * 0.015;
      t.prop.rotation.z = Math.sin(elapsed * 0.9 + t.ph) * 0.03;
      if (t.liquidMat) t.liquidMat.emissiveIntensity = 0.3 + Math.sin(elapsed * 1.6 + t.ph) * 0.1;
    } else if (t.kind === 'minus' && t.spikes && !t.view.spikeHold) {
      t.spikes.position.y = Math.sin(elapsed * 1.1 + t.ph) * 0.012;
    }
  }
  // 今の塔の旗は 風で ぷらぷら (I24)
  if (towerFlag && towerFlag.visible) {
    towerFlag.rotation.z = Math.sin(elapsed * 1.7) * 0.045;
    towerFlag.userData.pennant.rotation.y = Math.sin(elapsed * 2.3) * 0.4;
  }
  // 待っているかぞえ丸のゆらゆら (今の待机场所で)
  if (hero && !busy) {
    const br = Math.sin(elapsed * 2.2);
    hero.group.position.y = heroBase.y + br * 0.05;
    hero.group.rotation.y = Math.sin(elapsed * 0.9) * 0.15;
    // 呼吸: 体が ゆっくり  expands (ゆらゆらと 同じ 位相。rig.scale は つぶれ/のびの
    // 物なので 体メッシュの scale だけ触る。busy や mood の間だけ 止める)
    hero.body.scale.set(1 - br * 0.012, 1 + br * 0.02, 1);
    // マントが 風に ぷらぷら (小さな 揺れ。明滅ではない)
    hero.cape.rotation.z = Math.sin(elapsed * 1.6) * 0.05;
  } else if (hero) {
    if (hero.body.scale.y !== 1) hero.body.scale.set(1, 1, 1);
    if (hero.cape.rotation.z !== 0) hero.cape.rotation.z = 0;
  }
  // タイトルの 動き (回 52): 雲は ゆっくり 流れて、かぞえ丸は てを 振る。
  // viewIsTitle の時だけ (遊ぶ画面の 動きには 影響しない)。明滅ではない。
  if (viewIsTitle) {
    for (const c of titleClouds) {
      c.position.x += dt * c.userData.spd;
      if (c.position.x > 10.5) c.position.x = -10.5;
      if (c.position.x < -10.5) c.position.x = 10.5;
    }
    // I18 3周目: きらっとは のろのろ 呼吸 (サイズと 透明度。明滅ではない)。
    for (let i = 0; i < titleSparks.length; i++) {
      const sp = titleSparks[i];
      const tw = Math.sin(elapsed * 1.05 + sp.userData.ph);
      const s = Math.max(0.001, sp.userData.size * (0.7 + 0.3 * tw));
      sp.scale.set(s, s, 1);
      sp.material.opacity = 0.5 + 0.4 * (0.5 + 0.5 * tw);
      sp.material.rotation += dt * 0.5 * sp.userData.dir;
    }
    // I32 3周目: 全部おわりのはな火 (五つの塔の 上しるし)。phase が
    // 'allClear' の時だけ (タイトルでは 出ない)。約 2.4 秒に 1 回、
    // 塔を ひとつ 選んで その屋根の 上へ 小さな星の ひと波。
    // fire-and-forget なので 2.5 秒の 制約には 足らない。
    if (phase === 'allClear' && titleTowers.length && elapsed - allClearSparkAt > 2.4) {
      allClearSparkAt = elapsed;
      const t = titleTowers[Math.floor(Math.random() * titleTowers.length)];
      const p = t.localToWorld(new THREE.Vector3(t.userData.tx, t.userData.crownY + 0.9, 0));
      spawnStarSparkle(p, 4);
    }
    // I18 3周目: 視点が ごく ゆっくり 寄る (奥行きと 生きた 感じ)。
    // camHome (fitTitleCamera が 書く) を 基準に する ので リサイズや
    // 面の 切り替わりと 競合しない。遊ぶ画面では viewIsTitle が false なので 無影響。
    const sway = Math.sin(elapsed * 0.10) * 0.5;
    camera.position.x = camHome.pos.x + sway;
    camera.position.y = camHome.pos.y + Math.sin(elapsed * 0.073) * 0.1;
    camera.lookAt(camHome.target.x + sway * 0.4, camHome.target.y, camHome.target.z);
    if (hero && !busy && !hero.mood) {
      const h = hero.hands[1];
      const wv = Math.sin(elapsed * 3.2);
      h.position.set(h.userData.base.x + 0.12, h.userData.base.y + 0.40 + wv * 0.05,
        h.userData.base.z + 0.06);
      hero.rig.rotation.z = Math.sin(elapsed * 1.6) * 0.025;
    }
  }
  // I32 3周目: 全部おわりの かぞえ丸は 続ける 小さな 祝いの はね (明滅ではない)。
  // phase === 'allClear' の時だけ (winCheer の 塊は 勝ちの画面用)。
  // にっこり (mood 'happy') の 間だけ。restartAll で buildTitleScene が
  // 新しい かぞえ丸を 作り直すので 残らない。
  if (phase === 'allClear' && hero && !busy && hero.mood === 'happy') {
    const hop = Math.abs(Math.sin(elapsed * 2.8));
    hero.rig.position.y = hop * 0.07;
    hero.rig.rotation.z = Math.sin(elapsed * 2.1) * 0.04;
    for (const h of hero.hands) {
      h.position.y = h.userData.base.y + 0.30 + Math.sin(elapsed * 2.8 + 0.7) * 0.06;
      h.position.x = h.userData.base.x * 0.9;
    }
  }
  // 勝ちの画面の 続ける 大喜び (I19 2周目): 小さな はねて 手振り。明滅ではない。
  // heroWinAnim の tween が 終わった あとだけ (winCheer) 動くので 競合しない。
  if (winCheer && phase === 'win' && hero && !busy && hero.mood === 'happy') {
    const hop = Math.abs(Math.sin(elapsed * 3.4));
    hero.rig.position.y = hop * 0.08;
    hero.rig.rotation.z = Math.sin(elapsed * 2.6) * 0.05;
    hero.rig.rotation.y = Math.sin(elapsed * 1.7) * 0.12;
    for (const h of hero.hands) {
      h.position.y = h.userData.base.y + 0.34 + Math.sin(elapsed * 3.4 + 0.7) * 0.07;
      h.position.x = h.userData.base.x * 0.82;
    }
    // I19 3周目: 歓声の あいだ、ちいさな 星が ときどき はねる
    // (約 1.7 秒に 1 回・2 つ。明滅ではない。fire-and-forget なので
    // 2.5 秒の 制約には 足らない。次へ 行ったら cancelTweens が 消す)。
    if (elapsed - winSparkAt > 1.7) {
      winSparkAt = elapsed;
      const hp3 = new THREE.Vector3();
      hero.group.getWorldPosition(hp3);
      hp3.y += 0.4;
      spawnStarSparkle(hp3, 2);
    }
  }
  // かぞえ丸の 足もとの影は 地面に つく (飛び上がると ちいさくなる。I25)
  if (heroBlob && hero) {
    const hp = hero.group.position;
    heroBlob.position.set(hp.x, 0.02, hp.z);
    const lift = Math.max(0, hp.y - 0.55);
    const s = 1 / (1 + lift * 0.8);
    heroBlob.scale.set(1.15 * s, 0.9 * s, 1);
  }
  // 待つ顔: まばたきと きょろきょろ
  if (hero && !busy && !hero.mood) {
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      heroBlink();
      // 回 74: 時々 2どうん まばたき (おどけ)。いつもは 2〜5 秒おき。
      blinkTimer = Math.random() < 0.3 ? 0.28 : 2 + Math.random() * 3;
    }
    const look = Math.sin(elapsed * 0.7) * 0.035 + Math.sin(elapsed * 0.23) * 0.02;
    // 回 74: 時々頭上 の 数字を 見る (瞳が ゆっくり 上へ。左右と 別の 位相)
    const lookY = Math.max(0, Math.sin(elapsed * 0.31 + 1.2)) * 0.022;
    for (const p of hero.pupils) {
      p.position.x = p.userData.baseX + look;
      p.position.y = p.userData.baseY + lookY;
    }
  }
  // あほげの きもち (回 74・3周目): ahoge.rotation だけ触る (他の動きと 競合しない)。
  // 空中の たなびき (rotation.x) は jumpHero が書くので、ここでは busy 中も
  // rotation.z だけ 触る (着地の 後で 0 へ 戻る)。
  if (hero && hero.ahoge) {
    const a = hero.ahoge;
    if (hero.mood === 'happy') {
      a.rotation.x = -0.18;                      // ぴんと 上を向く
      a.rotation.z = Math.sin(elapsed * 9) * 0.24;   // 速く くるくると 揺れる
    } else if (hero.mood === 'dizzy') {
      a.rotation.x = 0.55;                       // ぱたっと 垂れる
      a.rotation.z = Math.sin(elapsed * 1.8) * 0.3; // のろのろ 揺れる
    } else if (busy) {
      a.rotation.z = Math.sin(elapsed * 5) * 0.1; // 動きの 間も ぷらぷら
    } else {
      a.rotation.x = 0;
      a.rotation.z = Math.sin(elapsed * 2.4) * 0.12; // 待つ 時の やさしい 揺れ
    }
  }
  // 目を回している間: うずまきを **逆向きに** 回して ぷらぷらゆらす (回 74) +
  // 頭の上を 星が ぐるっと 回る (回 41)
  if (hero && hero.mood === 'dizzy') {
    hero.swirls[0].material.rotation += dt * 6;
    hero.swirls[1].material.rotation -= dt * 6;   // 左右が 逆向き (ふらふらさが 上がる)
    hero.rig.rotation.z = Math.sin(elapsed * 4) * 0.08;
    for (let i = 0; i < hero.dizzyStars.length; i++) {
      const s = hero.dizzyStars[i];
      const a = elapsed * 3.2 + i * (Math.PI * 2 / 3);
      s.position.set(Math.cos(a) * 0.5, 0.62 + Math.sin(elapsed * 5 + i * 2.1) * 0.06, Math.sin(a) * 0.3 + 0.1);
      s.material.rotation = a * 0.8;
    }
  }
  // 土地の 景色の ゆるい 動き (I22 3周目で 埋めた): 胞子・ふりゆき・針・雲・旗・金の光。
  // 一時停止中は 上の return で 凍る (動きも 時間もしない)。
  for (const fn of ambientUpdaters) fn(elapsed, dt);
  renderer.render(scene, camera);
}

// 最初の準備: タイトルの logo を描いて、五つの塔の景色を後ろに置いてタイトルへ
// (makeHero が かぞえ丸の数字を run から決めるので、run を先に作る)
drawTitleLogo(document.getElementById('logo'));
// 進み方の 記録 (I32): localStorage に 記録が あれば 星と 挑戦回数を 引き継ぐ。
// 読めない・壊れている 時は loadRecord が null を 返すので 最初から (動く)。
const savedRecord = loadRecord();
if (savedRecord) {
  for (let i = 0; i < stars.length; i++) stars[i] = savedRecord.stars[i];
  Object.assign(attempts, savedRecord.attempts);
  // I32 2周目: 全部おわりの 日時 (無い/壊れている 時は null。記録は 残る)
  finishedAt = savedRecord.finishedAt || null;
}
run = createRun(STAGES[0]);
buildTitleScene();
phase = 'title';
showOverlay('title');
animate();