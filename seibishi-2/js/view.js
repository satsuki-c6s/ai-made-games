// three.js の描き物だけ。遊びの計算は js/sim.js。毎コマ新しい物を作らない。
// 010: ねじ・カメラ・光と影を js/view/ へ分けた (見た目は 1 字も変えない)。
// ここには createView だけが残る: 作る・順に呼ぶ・描く。
import * as THREE from 'three';
import { buildStages } from './view/stages/index.js';
import { buildPlayer, syncPlayer } from './view/player.js';
import { addGhost, addFlash } from './view/playerghost.js';   // 066b: 隠れた時の白い写し (stencil)・074a: 当たった後の白いうわぬり
import { buildFanHop, syncFanHop } from './view/fanhop.js';   // 069: 送風口ではねる主人公
import { buildTools, syncTools } from './view/tools.js';
import { buildTools2, syncTools2 } from './view/tools2.js';
import { buildKinds, syncKinds } from './view/kinds/index.js';
import { buildFixed, syncFixed } from './view/fixed.js';
import { buildMarks, syncMarks } from './view/marks.js';
import { buildRivets, syncRivets } from './view/rivets.js';   // 057: びょうの絵
import { buildMarchMark, syncMarchMark } from './view/marchmark.js';   // 041: 大行進の床の印
import { buildHorde, syncHorde } from './view/horde.js';
import { buildBosses, syncBosses } from './view/bosses/index.js';
import { buildBossFx, syncBossFx } from './view/bossfx.js';
import { buildFx, syncFx } from './view/fx.js';
import { buildBlast, syncBlast } from './view/blast.js';
import { buildEventViews, syncEventViews } from './view/events/index.js';   // 084: 出来事の絵 (部品の雨)
import { buildFusionViews, syncFusionViews } from './view/fusions/index.js';   // 090: 合体工具の絵 (今は空の表)
import { buildTanks, syncTanks } from './view/tanks.js';   // 061: 空気ボンベの絵
import { buildBigBoxes, syncBigBoxes } from './view/stages/bigboxes.js';   // 066: 壁の箱の絵
import { buildLevelFx, syncLevelFx } from './view/level.js';
import { buildCrates, syncCrates } from './view/crates.js';
import { buildPump, syncPump } from './view/items/pump.js';
import { buildBattery, syncBattery } from './view/items/battery.js';   // 051e: 予備電池
import { buildMagcan, syncMagcan } from './view/items/magcan.js';       // 051f: 吸い寄せ缶
import { buildGoldscrew, syncGoldscrew } from './view/items/goldscrew.js';   // 051f: 金のねじ
import { buildBell, syncBell } from './view/items/bell.js';   // 051g: 非常ベルの音の輪と「!」
import { buildHelmet, syncHelmet } from './view/items/helmet.js';   // 051h: 銀のかぶとと回る盾
import { buildLift, syncLift } from './view/items/lift.js';   // 053a: フォークリフトの車体
import { buildLiftFly, syncLiftFly } from './view/items/liftfly.js';   // 053b: はね飛ばしの星と目
import { soundFrameTick } from './soundframe.js';   // 051e: 電池の音の目印 (音は audio-items.js)
import { buildScrewTrail, syncScrewTrail } from './view/screwtrail.js';
import { buildScrews, buildBoxes, syncScrewStuff } from './view/screws.js';
import { buildShots } from './view/shots.js';
import { createCameraRig } from './view/camera.js';
import { buildLights } from './view/lights.js';
import { isGoldSuit, applySuitTo, suitVersion } from './view/suit.js';   // 091b: 作業服の色 (093b: 選んだ色も見る)
import { lightOn, lightApply } from './lightmode.js';   // 094c: 軽い表示 (影と setPixelRatio)
import { tryToggleSuit } from './suitui.js';   // 091b: 始めの画面の主人公をおす
import { setBookRenderer } from './bookpics.js';   // 095a: ロボ帳の札の絵 (renderer を借りる)

// main.js と test がこの名前を使う (010 でも同じ名前で出し続ける)。
export { buildScrews, buildShots, buildBoxes, syncScrewStuff };

export function createView(canvas) {
  // 066b: stencil: true が無いと画面の印 (stencil buffer) が使えない。
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  // 095a: ロボ帳の札の絵 (js/bookpics.js) が、この renderer を 1 回だけ借りる。
  setBookRenderer(renderer);
  // 094c: 軽い表示 «入» の時は影を止める (色は変えない)。
  renderer.shadowMap.enabled = !lightOn();
  // A05 2 周目: PCFSoft は影のふちがやわらかくなりすぎて「短くくっきり」が読めない。
  // PCF + normalBias でふちのはっきりした影にする (draw call は変らない)。
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();

  // 094c: 軽い表示。«入» = 影を消す・setPixelRatio を 1 に (ロボや床の色は変えない)。
  //   設定の板 (js/settingsui.js) が切り替え、覚えた状態をその場で効かせる。
  const baseRatio = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
  lightApply((on) => {
    renderer.shadowMap.enabled = !on;
    if (renderer.setPixelRatio) renderer.setPixelRatio(on ? 1 : baseRatio);
    // 影の切り替えは材質の programs の作り直しがいる為、needsUpdate を 1 度だけ。
    scene.traverse((o) => {
      if (!o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const mm of ms) mm.needsUpdate = true;
    });
  });

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 300);
  // 始めの画面でも、主人公と後ろの工場が見える所から始める。
  camera.position.set(0, 17, 10);
  camera.lookAt(0, 0, -0.5);
  const rig = createCameraRig(camera);   // 置き場所 2 種とゆれ (js/view/camera.js)
  // 021b: 始めの画面かどうかを view が持って、player.js に渡す
  //   (始めの画面では外の白いふちと足もとの白い光・緑の輪を消す)。
  let camMode = 'play';
  function setCamMode(m) { camMode = m; rig.setMode(m); }

  const lights = buildLights(scene);     // 昼の光と影 (js/view/lights.js)

  const kinds = buildKinds(scene);     // 敵の絵の表 (006〜009: コロ・ハネ・ゴツ・ドンは js/view/kinds/)
  // 034: kinds を場所の build へ渡す (港の大波と落ちたロボ。portwave.js が使う)。
  const stages = buildStages(scene, lights, kinds);   // 場所ごとの景色と、空・霧・光の数 (030)
  const player = buildPlayer(scene);
  addGhost(player);   // 066b: 隠れた所だけ白く透ける (build の時 1 回だけ)
  addFlash(player);   // 074a: 当たった後 0.7 秒の白いうわぬり (build の時 1 回だけ)
  const fanHop = buildFanHop(scene);     // 069: はねている主人公の目と着地の土けむり
  const fixed = buildFixed(scene);     // 直ったロボの絵 (021a: にっこり・ねじ飛ばし・きらっ)
  fixed.cam = camera;                  // 「きらっ」の星はカメラの方へ向ける
  const marks = buildMarks(scene);     // 床の印 (009: 帯と円。tell のドンと S.marks が使う)
  const rivets = buildRivets(scene);   // 057: びょう (ビスが飛ばすリベット)
  rivets.cam = camera;                 //   当たった所の星はカメラの方へ向ける
  const marchMark = buildMarchMark(scene);   // 041: 大行進の通る道の印
  const horde = buildHorde(scene);       // 大群の土けむり (A13)
  const screws = buildScrews(scene);
  const shots = buildShots(scene);
  const boxes = buildBoxes(scene);
  const toolFx = buildTools(scene);
  const toolFx2 = buildTools2(scene);
  const bosses = buildBosses(scene);
  const bossFx = buildBossFx(scene);
  const fx = buildFx(scene);
  const blast = buildBlast(scene);     // はじける所の絵 (039: バクの safe / hot)
  const eventViews = buildEventViews(scene);   // 084: 出来事の絵 (部品の雨。js/view/events/)
  const fusionViews = buildFusionViews(scene);   // 090: 合体工具の絵 (js/view/fusions/。今は空)
  // 090b: 雷スパナは スパナ itself を黄に塗替える為、スパナの束を受け取る。
  if (fusionViews.kaminari) fusionViews.kaminari.spana = toolFx.spana.batch;
  const tanks = buildTanks(scene);     // 空気ボンベの絵 (061: 庭の赤いボンベ 6 本)
  const bigBoxes = buildBigBoxes(scene);   // 066: 壁の箱 (部品倉庫のコンテナ大将が落とす)
  const levelFx = buildLevelFx(scene);
  const screwTrail = buildScrewTrail(scene);   // 吸付きの弧のすそ (A08 6 周目)
  const crates = buildCrates(scene, typeof document !== 'undefined' ? document.body : null);   // 037: アイテムの箱
  const pump = buildPump(scene);               // 037: 押し出しポンプの水の輪
  const battery = buildBattery(scene);         // 051e: 予備電池の稲妻と輪
  const magcan = buildMagcan(scene);           // 051f: 吸い寄せ缶の輪と尾と光
  const goldscrew = buildGoldscrew(scene);     // 051f: 金のねじの飾り
  const bell = buildBell(scene);               // 051g: 非常ベルの音の輪と「!」
  bell.cam = camera;                           //   「!」はカメラの方を向く
  const helmet = buildHelmet(scene);           // 051h: 銀のかぶとと回る盾
  const lift = buildLift(scene);               // 053a: フォークリフトの車体
  lift.player = player;                        //   降りるときの主人公の高さを足す
  const liftfly = buildLiftFly(scene);         // 053b: はね飛ばしの星と目と土けむり
  liftfly.cam = camera;                        //   星と目はカメラの方を向く
  const G = { screws, shots, boxes };   // ねじ・飛ぶねじ・修理箱のまとめ (A14)

  // 091b: 作業服 (js/view/suit.js)。替わった時だけ頂点色を塗り替える。
  let suitApplied = null;
  // 091b: 始めの画面の主人公の画面の場所 (クリックで服の色を替える為)。
  let lastPS = null;
  canvas.addEventListener('pointerdown', (ev) => {
    if (camMode !== 'title' || !lastPS) return;
    const dx = ev.clientX - lastPS.x;
    const dy = ev.clientY - lastPS.y;
    if (dx * dx + dy * dy <= 90 * 90) tryToggleSuit();   // 主人公のまわり 90px
  });

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // sim の state を描くだけ。計算はしない。
  function sync(sim, now) {
    const px = sim.player.x, pz = sim.player.z;

    // 091b: 作業服の色 (js/view/suit.js)。選んでいる色が替わった時だけ塗り替える。
    //   093b: 金色だけでなく、勲章の板で選んだ色 (suitVersion) も見る。
    if (suitApplied !== suitVersion()) {
      suitApplied = suitVersion();
      applySuitTo(player, isGoldSuit());
    }
    // 091b: 始めの画面では主人公の画面の場所を覚えておく (クリックの判定用)。
    if (camMode === 'title') lastPS = toScreen(px, 1.0, pz);

    // 主人公 (js/view/player.js): 動く向きへ向き・歩行の弾みと手足・点滅。
    // 4 目目は「始めの画面か」 (021b: 白いふちと足もとの飾りの切り替え)。
    syncPlayer(player, sim, now, camMode === 'title');
    // 069: 送風口ではねられている時 (S.hop): 高さ 2.2 の山なり・1 回転・丸い目・
    //   着地の土けむり (js/view/fanhop.js)。ほかの場所では何もしない。
    syncFanHop(fanHop, player, sim, now);

    // 敵 (006〜009): コロ・ハネ・ゴツ・ドンの絵の表は syncKinds (js/view/kinds/) が描く。
    // 大物 2 種は view/bosses/index.js。突っこむ前の床の帯は syncMarks (js/view/marks.js)。
    syncKinds(kinds, sim, now);
    // 直ったロボ (021a): にっこりした体と飛ばすねじ。syncKinds の後に呼ぶ
    //   (ねじの束 kinds.bolt を受け取って、足した後に終め直す)。
    syncFixed(fixed, sim, now, kinds.bolt);
    syncMarks(marks, sim, now);
    // 057: びょう (js/view/rivets.js)。当たった所の星もここ。
    syncRivets(rivets, sim, now);
    // 041: 大行進の通る道 (予告の 2 秒と始めの 3 秒)。遊びの計算は変えない。
    syncMarchMark(marchMark, sim, now);

    // 大群の土けむり (js/view/horde.js) と 場所ごとの景色 (js/view/stages/)。
    syncHorde(horde, sim, now);
    stages.sync(sim, now);

    // ねじ・飛ぶねじ・修理箱 (A14: syncScrewStuff に分けた。毎コマの新品closure は作らない)。
    syncScrewStuff(G, sim, now);
    // 吸いついているねじの後ろの弧のすそ (A08 6 周目)。
    syncScrewTrail(screwTrail, sim);

    // カメラの置き場所とゆれ (js/view/camera.js)。
    rig.sync(sim, now);
    // 太陽と影の目標を主人公へ (js/view/lights.js)。
    lights.sync(px, pz);
    // 工具の絵(スパナ・電撃・ドローン・磁石・鉄骨)。
    syncTools(toolFx, sim, now);
    syncTools2(toolFx2, sim, now);
    // 大物の絵 (025: js/view/bosses/。つかみクレーンは mid.js・大かまどは last.js)。
    syncBosses(bosses, sim, now, bossFx);
    syncBossFx(bossFx, sim, now);
    // 倒した時の部品と火花と はじける光。
    syncFx(fx, sim, camera);
    // はじける所 (039: バクの safe / hot。hot が主人公に当たった時だけ小さくゆれる)。
    syncBlast(blast, sim, now, rig.kick);
    // 084: 出来事の絵 (js/view/events/)。部品の雨 (S.drops2) と、これから増える物。
    syncEventViews(eventViews, sim, now, rig.kick);
    // 090: 合体工具の絵 (js/view/fusions/)。S.fusions にある物だけ (今は表が空)。
    syncFusionViews(fusionViews, sim, now, rig.kick);
    // 061: 空気ボンベ (js/view/tanks.js)。はじける所は syncBlast の safe が描く。
    syncTanks(tanks, sim, now);
    // 066: 壁の箱 (js/view/stages/bigboxes.js)。S.bigBoxes の絵だけ。
    syncBigBoxes(bigBoxes, sim, now);
    // レベルが上がると足もとから光の輪が 5 まで広がる (RULES 10)。
    syncLevelFx(levelFx, sim, now);
    // 037: アイテムの箱 (js/view/crates.js) と 押し出しポンプの水 (js/view/items/pump.js)。
    syncPump(pump, sim, now);
    // 051e: 予備電池の絵 (js/view/items/battery.js) と 電池の音の目印 (js/soundframe.js)。
    syncBattery(battery, sim, now);
    // 051f: 吸い寄せ缶と金のねじの絵 (js/view/items/)。
    syncMagcan(magcan, sim, now);
    syncGoldscrew(goldscrew, sim, now);
    // 051g: 非常ベル — 音の輪と止まった敵の「!」 (js/view/items/bell.js)。
    //   体の止まり方 (動き止め・1.06 倍・ふるえ) は syncKinds が描く。
    syncBell(bell, sim, now);
    // 051h: 鉄かぶと — 銀のかぶとと回る盾 (js/view/items/helmet.js)。
    syncHelmet(helmet, sim, now);
    // 053a: フォークリフト — 車体と乗っている時の動き (js/view/items/lift.js)。
    //   syncPlayer の後に呼ぶ (落ちるときの主人公の高さを足す為)。
    syncLift(lift, sim, now);
    // 053b: はね飛ばし — 星と丸い目と着地の土けむり (js/view/items/liftfly.js)。
    syncLiftFly(liftfly, sim, now);
    soundFrameTick(sim);
    syncCrates(crates, sim, now, toScreen);
  }

  function render() {
    renderer.render(scene, camera);
  }

  // 022: 床の点 (x, y, z) を画面のピクセルに変える (js/startguide.js の矢印用)。
  // 毎コマ新品の Vector3 を作らない為、_sp を使い回す。
  const _sp = new THREE.Vector3();
  function toScreen(x, y, z) {
    _sp.set(x, y, z).project(camera);
    return {
      x: (_sp.x * 0.5 + 0.5) * window.innerWidth,
      y: (-_sp.y * 0.5 + 0.5) * window.innerHeight,
      ok: _sp.z < 1,
    };
  }

  return { renderer, scene, camera, sync, render, setCamMode, toScreen, kick: rig.kick };
}