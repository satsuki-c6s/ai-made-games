/* draw.js — ころころ鏡もち の絵担当
   色と形の決まりは /work/spec/ART.md。ここには絵の関数だけをおく。 */
'use strict';

const Draw = (() => {
  // ---- 画面と箱の決まり (RULES.md 1) ----
  const W = 1280, H = 720;
  const BOX = { left: 365, right: 915, floor: 640 };   // 箱の内側
  const WALL_T = 16;                                    // ふちの木の太さ
  const WALL_TOP = 264;                                // 見える壁の上の端
  const LINE0 = 280;                                   // 線の始めの y
  const DROP_Y = 210;                                  // 落とす場所 (もちの真ん中)

  // ---- もちの半径 (RULES.md 3) ----
  const RADII = { 1: 24, 2: 28, 3: 33, 4: 38, 5: 45, 6: 53, 7: 62, 8: 72, 9: 84, 10: 99 };

  // ---- 色 (ART.md) ----
  const C = {
    shoji:   '#CAC1AB',  // 障子 (晴れた昼の明るい紙。明るさ ~193・白 235 未満)
    lattice: '#B7A888',  // 障子の格子 (木の色。紙よりうすく暗くて、格子が見える)
    plank:   '#C8B590',  // 縁側の板 (あたたかい白木。明るさ ~182)
    plankLn: '#A9946F',
    sun:     'rgba(255,246,214,0.10)',   // 障子にさす日差し (うすい暖色。白 235 に届かない)
    sunFloor:'rgba(255,246,214,0.13)',  // 縁側にさす日差し
    bark:    '#6B4A2E',  // 松の枝
    wood:    '#C89B6A',  // 白木 (台・札)
    woodLn:  '#8A6238',
    woodPale:   '#E0CBA4',  // 箱の白木 (うすい。明るさ 235 未満)
    woodPaleLn: '#A07848',
    cloth:   '#7E9CBC',  // 箱の内の布 (明るさ 140〜165)
    clothLn: 'rgba(70,105,140,0.16)',  // 布の縫い目 (うすく。布の明るさを 140〜165 の内に保つ)
    edge:    '#5A3A22',  // もちのふち (こげ茶・明るさ 90 以下)
    ink:     '#4A2E18',  // 字
    paper:   '#FFF8EC',  // 紙の飾り
    pine:    '#5E7D4F',
    pineLit: '#7FA05F',  // 松の針の先 (晴れた昼の明るい緑)
  };

  const FONT = '"Hiragino Maru Gothic ProN", "Yu Gothic UI", "Meiryo", sans-serif';

  // 窓の大きさに合わせて、形を保って全体を拡大縮小する。
  // 端数は切らずにそのまま (960×540 や 1920×1080 でも比率がぴったり保たれる。第20回)
  function fit(canvas) {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = (W * s) + 'px';
    canvas.style.height = (H * s) + 'px';
  }

  // ---- 背景: 障子の格子・縁側の板・遠くに松の枝 1 本 (よく晴れた昼) ----
  function drawBackground(ctx) {
    // 障子 (上 2/3。晴れた昼の明るい紙)
    ctx.fillStyle = C.shoji;
    ctx.fillRect(0, 0, W, 500);
    // 格子 (紙よりうすく暗い木。よく見える)
    ctx.strokeStyle = C.lattice;
    ctx.lineWidth = 4;
    for (let x = 80; x < W; x += 160) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 500); ctx.stroke();
    }
    for (let y = 60; y < 500; y += 120) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    // 障子の幹 (縦の太い枠)
    ctx.strokeStyle = C.plankLn;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, 490);
    // 日差し (右から斜めにさす帯。うすい暖色。格子の上をわずかに照らす)
    ctx.fillStyle = C.sun;
    ctx.beginPath();
    ctx.moveTo(660, 0); ctx.lineTo(900, 0); ctx.lineTo(770, 500); ctx.lineTo(530, 500);
    ctx.closePath(); ctx.fill();
    // 縁側の板 (下 1/3。あたたかい白木)
    ctx.fillStyle = C.plank;
    ctx.fillRect(0, 500, W, H - 500);
    ctx.strokeStyle = C.plankLn;
    ctx.lineWidth = 3;
    for (let y = 560; y < H; y += 60) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, 500); ctx.lineTo(W, 500);
    ctx.lineWidth = 6; ctx.stroke();
    // 板の木目 (うすい短い線。決まった位置)
    ctx.strokeStyle = 'rgba(169,148,111,0.5)';
    ctx.lineWidth = 2;
    const grain = [
      [60, 530, 220], [420, 545, 180], [760, 528, 240], [1080, 548, 160],
      [180, 620, 200], [560, 668, 240], [900, 640, 180], [1140, 690, 120],
      [40, 690, 160], [700, 700, 140],
    ];
    for (const [gx, gy, gl] of grain) {
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + gl, gy); ctx.stroke();
    }
    // 縁側にさす日差し (2 かけら。うすい暖色。白 235 に届かない)
    ctx.fillStyle = C.sunFloor;
    ctx.beginPath();
    ctx.moveTo(90, 520); ctx.lineTo(350, 520); ctx.lineTo(300, 700); ctx.lineTo(40, 700);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(980, 520); ctx.lineTo(1230, 520); ctx.lineTo(1260, 700); ctx.lineTo(1000, 700);
    ctx.closePath(); ctx.fill();
    // 松の枝 1 本 (右の端から。箱の後ろでは動かない)
    drawPine(ctx);
  }

  // ---- 松の枝: 主枝と 5 房の針 (扇形。濃い緑の地・明るい緑の先) ----
  function drawPine(ctx) {
    const P0 = [1290, 20], P1 = [1050, 80], P2 = [800, 48];
    const at = (t) => {
      const q = 1 - t;
      return [q * q * P0[0] + 2 * q * t * P1[0] + t * t * P2[0],
              q * q * P0[1] + 2 * q * t * P1[1] + t * t * P2[1]];
    };
    // 主枝 (右の端から左へ)
    ctx.strokeStyle = C.bark;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(P0[0], P0[1]);
    ctx.quadraticCurveTo(P1[0], P1[1], P2[0], P2[1]);
    ctx.stroke();
    // 針の房 (根元ほど大きく。先は小さい)
    const ts = [0.15, 0.45, 0.7, 0.9, 1.0];
    const ss = [1.05, 1.0, 0.95, 0.9, 0.8];
    for (let i = 0; i < ts.length; i++) {
      const [cx, cy] = at(ts[i]);
      pineCluster(ctx, cx, cy, ss[i]);
    }
  }

  // 針の房 1 つ (上と外へ扇形に。うすい緑の先まで)
  function pineCluster(ctx, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    // 小枝 (主枝へつなぐ)
    ctx.strokeStyle = C.bark;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(0, 0); ctx.stroke();
    // 針: 濃い緑の地
    ctx.strokeStyle = C.pine;
    ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30);
      ctx.stroke();
    }
    // 針の先: 明るい緑 (晴れた昼)
    ctx.strokeStyle = C.pineLit;
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 17, Math.sin(a) * 17);
      ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- 箱と線 (RULES.md 1 の場所。ART.md: 浅くて横に広い白木の箱・組み木の角) ----
  function drawBox(ctx, lineY) {
    // 箱の内側 (うすい藍色の布。明るさ 140〜165)
    ctx.fillStyle = C.cloth;
    ctx.fillRect(BOX.left, WALL_TOP, BOX.right - BOX.left, BOX.floor - WALL_TOP);
    // 布のうすい縫い目 (うすく、布の明るさをこわさない)
    ctx.strokeStyle = C.clothLn;
    ctx.lineWidth = 2;
    for (let x = BOX.left + 55; x < BOX.right; x += 55) {
      ctx.beginPath(); ctx.moveTo(x, WALL_TOP); ctx.lineTo(x, BOX.floor); ctx.stroke();
    }
    // ふちの木 (左・右・底)。白木はうすい色
    ctx.fillStyle = C.woodPale;
    ctx.strokeStyle = C.woodPaleLn;
    ctx.lineWidth = 3;
    ctx.fillRect(BOX.left - WALL_T, WALL_TOP, WALL_T, BOX.floor + WALL_T - WALL_TOP);
    ctx.strokeRect(BOX.left - WALL_T, WALL_TOP, WALL_T, BOX.floor + WALL_T - WALL_TOP);
    ctx.fillRect(BOX.right, WALL_TOP, WALL_T, BOX.floor + WALL_T - WALL_TOP);
    ctx.strokeRect(BOX.right, WALL_TOP, WALL_T, BOX.floor + WALL_T - WALL_TOP);
    ctx.fillRect(BOX.left - WALL_T, BOX.floor, BOX.right - BOX.left + WALL_T * 2, WALL_T);
    ctx.strokeRect(BOX.left - WALL_T, BOX.floor, BOX.right - BOX.left + WALL_T * 2, WALL_T);
    // 壁の上の端: 板の切り口と面取りの線 (見えている壁の上の端は y=264 のまま)
    ctx.beginPath();
    ctx.moveTo(BOX.left - WALL_T, WALL_TOP + 8); ctx.lineTo(BOX.left, WALL_TOP + 8);
    ctx.moveTo(BOX.right, WALL_TOP + 8); ctx.lineTo(BOX.right + WALL_T, WALL_TOP + 8);
    ctx.stroke();
    // 角は組み木: 下の角は 45 度の合わせ目 + くぎ込みの短い線 3 本
    ctx.beginPath();
    ctx.moveTo(BOX.left - WALL_T, BOX.floor + WALL_T); ctx.lineTo(BOX.left, BOX.floor);          // 左下の合わせ目
    ctx.moveTo(BOX.right + WALL_T, BOX.floor + WALL_T); ctx.lineTo(BOX.right, BOX.floor);         // 右下の合わせ目
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = 1; i <= 3; i++) {
      const d = i * 4;
      ctx.beginPath();
      ctx.moveTo(BOX.left - WALL_T + d, BOX.floor + WALL_T - d); ctx.lineTo(BOX.left - WALL_T + d + 5, BOX.floor + WALL_T - d - 5);
      ctx.moveTo(BOX.right + WALL_T - d, BOX.floor + WALL_T - d); ctx.lineTo(BOX.right + WALL_T - d - 5, BOX.floor + WALL_T - d - 5);
      ctx.stroke();
    }
    // 線 (danger line)。両端に小さな止め
    ctx.strokeStyle = C.edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(BOX.left, lineY);
    ctx.lineTo(BOX.right, lineY);
    ctx.moveTo(BOX.left, lineY - 5); ctx.lineTo(BOX.left, lineY + 5);
    ctx.moveTo(BOX.right, lineY - 5); ctx.lineTo(BOX.right, lineY + 5);
    ctx.stroke();
  }

  // ---- 箱の床にもちの下の影 (ART.md)。もちの真下・床の上。高いと薄く広め ----
  function drawFloorShadow(ctx, x, y, r) {
    const gap = Math.max(0, BOX.floor - (y + r));
    const k = Math.min(1, gap / 300);
    const alpha = 0.30 * (1 - k) + 0.06;
    ctx.save();
    ctx.fillStyle = `rgba(30,50,72,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, BOX.floor - 5, r * (0.85 + 0.35 * k), 5 + 4 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- 落とすGuide: 手に持つもちの下から、うすい点線を床まで 1 本 ----
  function drawGuide(ctx, x, r) {
    ctx.save();
    ctx.strokeStyle = 'rgba(74, 46, 24, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.moveTo(x, DROP_Y + (r || 0) + 8);
    ctx.lineTo(x, BOX.floor);
    ctx.stroke();
    ctx.restore();
  }

  // ---- 木のしゃもじ (もちはその先に乗る。ART.md: 白木) ----
  // tilt: 落とす時 0.12 秒 15 度かたいて戻る (RULES.md 8。絵だけ)
  function drawSpatula(ctx, x, y, r, tilt) {
    ctx.save();
    ctx.translate(x, y);
    if (tilt) ctx.rotate(tilt);
    const rr = r || 28;
    ctx.fillStyle = C.woodPale;
    ctx.strokeStyle = C.woodPaleLn;
    ctx.lineWidth = 3;
    // 取り手 (下から。もちはこの先に乗る)
    const by = rr * 0.72 + 10;               // 刃の中心 (もちの下)
    const bx = rr * 0.85 + 12;               // 刃の幅
    // 柄 (したへ。とがった先は丸く)
    ctx.beginPath();
    ctx.moveTo(-6, by + 4);
    ctx.lineTo(-4, by + 52);
    ctx.quadraticCurveTo(0, by + 60, 4, by + 52);
    ctx.lineTo(6, by + 4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 刃 (うすいそら。ふちの盛り)
    ctx.beginPath();
    ctx.ellipse(0, by, bx, 11, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,236,0.55)'; // 刃のつや
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-bx * 0.25, by - 3, bx * 0.5, 4, -0.15, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ---- 10 種類のもちの絵 (ART.md の表) ----
  // どのもちにも: ふちの線 (太さ 3・こげ茶)・右下の内側に暗い影 (元の 85%)・左上に明るい所。
  // 影と光は画面に対して固定 (右下の影・左上の光のまま)。模様だけが angle のとおり回る。
  function drawMochi(ctx, stage, x, y, r, angle) {
    ctx.save();
    ctx.translate(x, y);
    const base = BASE_COLOR[stage];
    // 本体
    ctx.fillStyle = base;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    // 模様 (番号ごとの形。転がった分だけ回り、円の内に収める)
    ctx.save();
    ctx.rotate(angle || 0);
    ctx.beginPath(); ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2); ctx.clip();
    // 8 番の栗と 6 番の豆は光の下では描かない (次の「左上の光」の上に描く。
    // 光が栗に重なると半透明の白で栗の左半分が灰紫のあざに見えた (第57回)。
    // 6 番の黒い豆も同じ — 光が豆に重なると灰色のすみが付き、小石のようだった)
    if (stage !== 8 && stage !== 6) pattern(ctx, stage, r);
    ctx.restore();
    // 右下の内側の影 (元の 85%。光は回らない)。9 番は表の「大きな影」で深く広め
    const deep = stage === 9;
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = shade(base, deep ? 0.78 : 0.85);
    ctx.beginPath();
    ctx.arc(r * (deep ? 0.24 : 0.18), r * (deep ? 0.24 : 0.18), r, 0, Math.PI * 2);
    ctx.arc(-r * (deep ? 0.04 : 0.1), -r * (deep ? 0.04 : 0.1), r * (deep ? 0.84 : 0.92), 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    ctx.restore();
    // 左上の明るい所 (光は回らない)
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.3, r * 0.18, -0.7, 0, Math.PI * 2);
    ctx.fill();
    // 8 番の栗と 6 番の豆は光の上にのせる (自身がつやを持つ。上のコメントのとおり)
    if (stage === 8 || stage === 6) {
      ctx.save();
      ctx.rotate(angle || 0);
      ctx.beginPath(); ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2); ctx.clip();
      pattern(ctx, stage, r);   // 6 番は豆 (前の回は 8 を渡し続け、栗が乗った白い玉に見えた)
      ctx.restore();
    }
    // ふちの線 (太さ 3・こげ茶)
    ctx.strokeStyle = C.edge;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  const BASE_COLOR = {
    1: '#FFF0D8', 2: '#E3B04B', 3: '#F2A0B5', 4: '#5F8F3E', 5: '#FFE6EA',
    6: '#F4EFE3', 7: '#B8651B', 8: '#F2C84B', 9: '#FFFBF2', 10: '#FFFBF2',
  };

  function pattern(ctx, stage, r) {
    switch (stage) {
      case 1: { // あられ: 桃・黄緑・黄の小さい粒 3 つ
        const cols = ['#F2A0B5', '#C9D96B', '#F2D84B'];
        const pos = [[-r*0.3, -r*0.1], [r*0.25, -r*0.3], [0, r*0.3]];
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = cols[i];
          ctx.beginPath(); ctx.arc(pos[i][0], pos[i][1], r*0.16, 0, Math.PI*2); ctx.fill();
        }
        break;
      }
      case 2: { // きなこ玉: 細かい粉の点 12
        ctx.fillStyle = '#C08F2E';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + 0.4;
          const d = r * (0.25 + 0.5 * ((i * 37) % 10) / 10);
          ctx.beginPath(); ctx.arc(Math.cos(a)*d, Math.sin(a)*d, r*0.07, 0, Math.PI*2); ctx.fill();
        }
        break;
      }
      case 3: { // 桜もち: 下半分を巻く緑の葉 1 枚 (両端がとがった帯)
        ctx.fillStyle = '#5E7D4F';
        ctx.beginPath();
        // 外側: 円の下のふちをたどる
        ctx.arc(0, 0, r - 2, Math.PI * 0.95, Math.PI * 0.05, true);
        // 内側: 浅い弧で戻す (とがった両端)
        ctx.quadraticCurveTo(r * 0.5, r * 0.78, 0, r * 0.55);
        ctx.quadraticCurveTo(-r * 0.5, r * 0.78, -r * 0.97, r * 0.15);
        ctx.closePath();
        ctx.fill();
        // 葉の脈
        ctx.strokeStyle = '#4A6440'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, r * 0.62);
        ctx.quadraticCurveTo(0, r * 0.85, r * 0.55, r * 0.62);
        ctx.stroke();
        break;
      }
      case 4: { // 草もち: 真ん中にあんこの丸 1 つ (もちに押された つやのある あんこのドーム)
        // 座る影: 下へずれた濃い緑の楕円 — したの三日月が「押された」深さに見える
        // (前の回のfullの輪は写真でシミのようだった。第25回の教訓: 面に沿わせる)
        ctx.fillStyle = 'rgba(40,64,24,0.55)';
        ctx.beginPath(); ctx.ellipse(0, r*0.12, r*0.38, r*0.30, 0, 0, Math.PI*2); ctx.fill();
        // あんこのドーム: 暗い地 (右下へずらし) → 本体 → 左上の明るい面。
        // 暗い地が右下に三日月で見えて丸いドーム (うすい半透明はどろむ — 第17回)
        ctx.fillStyle = '#3A220E';
        ctx.beginPath(); ctx.arc(r*0.03, r*0.04, r*0.32, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#5C3517';
        ctx.beginPath(); ctx.arc(-r*0.01, -r*0.02, r*0.30, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#7C4B24';
        ctx.beginPath(); ctx.ellipse(-r*0.09, -r*0.10, r*0.16, r*0.11, -0.5, 0, Math.PI*2); ctx.fill();
        // ふちの線: 影のまわりの暗い線 (第25回の教訓: 輪郭の無い暗い色は塊になる)
        ctx.strokeStyle = '#241408';
        ctx.lineWidth = Math.max(1.2, r * 0.03);
        ctx.beginPath(); ctx.arc(r*0.03, r*0.04, r*0.32, 0, Math.PI*2); ctx.stroke();
        // つや: とがった小さいハイライトの楕円 + 小的な点 (うるつやのあんこ)
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.ellipse(-r*0.11, -r*0.13, r*0.075, r*0.045, -0.6, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(-r*0.03, -r*0.06, r*0.022, 0, Math.PI*2); ctx.fill();
        break;
      }
      case 5: { // いちご大福: 上から赤いいちごの先がのぞく (円の内に収める)
        // いちごの形: 先が上とがってのぞき・根元にへらの葉 (前の回は丸い帽子に見えた:
        // 先が丸く根が平らで・へらもつやも無く、種が帽子の飾りに見えた。第25回の
        // 「のせる物は座る影から・輪郭と明差とつやが揃って物として読める」どおり)
        // 座る影: いちごがもちに座る所のうすい桃の影
        ctx.fillStyle = 'rgba(190,110,120,0.35)';
        ctx.beginPath(); ctx.ellipse(0, -r*0.20, r*0.30, r*0.10, 0, 0, Math.PI*2); ctx.fill();
        // へら: 根元 (0,-0.26r) から下へはねる 5 枚のとがった葉 (先が上 -> へらは下・もちに座る)
        ctx.fillStyle = '#5E7D4F';
        for (const a of [Math.PI*0.06, Math.PI*0.25, Math.PI*0.5, Math.PI*0.75, Math.PI*0.94]) {
          ctx.save(); ctx.translate(0, -r*0.26); ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(r*0.075, -r*0.05, r*0.15, 0);
          ctx.quadraticCurveTo(r*0.075, r*0.05, 0, 0);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        // いちごの本体: 肩をやや張らせて上へしぼる、とがった先 (円の内に収める)
        ctx.fillStyle = '#D8434E';
        ctx.beginPath();
        ctx.moveTo(-r*0.20, -r*0.26);
        ctx.quadraticCurveTo(-r*0.26, -r*0.44, -r*0.19, -r*0.58); // 左のふくらみ
        ctx.quadraticCurveTo(-r*0.10, -r*0.72, 0, -r*0.84);       // 先へ (とがる)
        ctx.quadraticCurveTo(r*0.10, -r*0.72, r*0.19, -r*0.58);   // 先から右へ
        ctx.quadraticCurveTo(r*0.26, -r*0.44, r*0.20, -r*0.26);   // 右のふくらみ
        ctx.quadraticCurveTo(0, -r*0.14, -r*0.20, -r*0.26);       // 根をまるく
        ctx.closePath(); ctx.fill();
        // 右下の暗い面: 丸みの三日月 (左の固定の光と反対側)
        ctx.fillStyle = '#B03341';
        ctx.beginPath();
        ctx.moveTo(0, -r*0.84);
        ctx.quadraticCurveTo(r*0.10, -r*0.72, r*0.19, -r*0.58);
        ctx.quadraticCurveTo(r*0.26, -r*0.44, r*0.20, -r*0.26);
        ctx.quadraticCurveTo(r*0.12, -r*0.22, r*0.10, -r*0.30);
        ctx.quadraticCurveTo(r*0.16, -r*0.46, r*0.06, -r*0.66);
        ctx.quadraticCurveTo(r*0.06, -r*0.76, 0, -r*0.84);
        ctx.closePath(); ctx.fill();
        // つや: うるつやのハイライト (左上の固定の光とは別の所)
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.ellipse(-r*0.10, -r*0.54, r*0.05, r*0.095, 0.3, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(r*0.04, -r*0.72, r*0.026, 0, Math.PI*2); ctx.fill();
        // 種: 黄の小さい点 5 つ (つやと暗い面の外側)
        ctx.fillStyle = '#F6E27A';
        for (const [px, py] of [[0.08, -0.40], [-0.02, -0.32], [-0.12, -0.42], [0.00, -0.50], [0.11, -0.56]]) {
          ctx.beginPath(); ctx.arc(px*r, py*r, r*0.032, 0, Math.PI*2); ctx.fill();
        }
        break;
      }
      case 6: { // 豆大福: 黒い豆 7 つ (ふっくらした煮詰めた あずき + 上面 + ひわ + 座る影 + とがったつや) + 粉の点
        // 豆は 1 つずつ離して置く (前の回は 2 つが重なって虫のようだった)。
        // 大きさと向きに少しばらつき (工場の同じ型ではなく 煮含めた豆のよう)。
        const pos = [[-0.02,-0.52],[0.44,-0.30],[0.52,0.18],[0.10,0.50],[-0.38,0.36],[-0.50,-0.10],[0.02,0.02]];
        const ang = [0.3,-0.4,0.9,0.2,-0.7,0.5,1.2];
        const siz = [1.06,0.94,1.0,1.08,0.92,1.0,0.96];
        for (let i = 0; i < pos.length; i++) {
          const px = pos[i][0], py = pos[i][1], a = ang[i], s = siz[i];
          const bx = px*r, by = py*r;
          // 座る影: 豆がもちに座る (浮いたシミではなく埋まった豆)
          ctx.fillStyle = 'rgba(90,58,34,0.28)';
          ctx.beginPath(); ctx.ellipse(bx + r*0.02, by + r*0.055*s, r*0.175*s, r*0.115*s, a, 0, Math.PI*2); ctx.fill();
          // 豆の本体: ふっくらした黒い豆 (平たい小石ではなく)
          ctx.fillStyle = '#2F1D12';
          ctx.beginPath(); ctx.ellipse(bx, by, r*0.16*s, r*0.118*s, a, 0, Math.PI*2); ctx.fill();
          // 上面: 左上の暖かい茶の三日月 (丸み。黒一色のBUTTONではなく 煮含めた豆の面)
          ctx.fillStyle = 'rgba(122,74,40,0.5)';
          ctx.beginPath(); ctx.ellipse(bx - r*0.03*s, by - r*0.035*s, r*0.105*s, r*0.062*s, a, 0, Math.PI*2); ctx.fill();
          // ひわ: あずきの側面のうすい線 (豆として読める同定要素)
          ctx.fillStyle = 'rgba(235,220,200,0.55)';
          ctx.beginPath(); ctx.ellipse(bx + r*0.06*s*Math.cos(a), by + r*0.06*s*Math.sin(a), r*0.035*s, r*0.016*s, a, 0, Math.PI*2); ctx.fill();
          // つや: とがった小さいハイライト (前の回の灰色のすみのような的不是)
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.beginPath(); ctx.ellipse(bx - r*0.055*s, by - r*0.05*s, r*0.045*s, r*0.024*s, a - 0.5, 0, Math.PI*2); ctx.fill();
          ctx.beginPath(); ctx.arc(bx - r*0.105*s, by - r*0.01*s, r*0.014*s, 0, Math.PI*2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(216,204,182,0.5)'; // 粉の点 5 つ (温かい粉。灰色のそばの点ではない。
        // 混色後の各チャネル 230 以下 — 「白い所 235 以上」に掛けないように)
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.7, d = r * 0.74;
          ctx.beginPath(); ctx.arc(Math.cos(a)*d, Math.sin(a)*d, r*0.05, 0, Math.PI*2); ctx.fill();
        }
        break;
      }
      case 7: { // みたらし: たれ (濃い茶の光沢 coat + したたり) + 焼き目の線 2 本 + つや
        // 焼き目 2 本 (地のもちの上。うすく細く — 前面のたれの下にうっすら)
        ctx.strokeStyle = 'rgba(122,61,14,0.85)'; ctx.lineWidth = Math.max(2, r*0.06);
        ctx.beginPath();
        ctx.moveTo(-r*0.62, r*0.32); ctx.quadraticCurveTo(0, r*0.48, r*0.62, r*0.32);
        ctx.moveTo(-r*0.54, r*0.60); ctx.quadraticCurveTo(0, r*0.74, r*0.54, r*0.60);
        ctx.stroke();
        // たれ: 上半分を濃い茶でぬる (ふちは丸いたし下り 3 つ。光る coat のように)
        ctx.fillStyle = '#8F4410';
        ctx.beginPath();
        ctx.moveTo(-r, -r); ctx.lineTo(r, -r); ctx.lineTo(r, -r*0.10);
        ctx.quadraticCurveTo(r*0.72, r*0.32, r*0.52, -r*0.02);
        ctx.quadraticCurveTo(r*0.40, -r*0.22, r*0.22, r*0.18);
        ctx.quadraticCurveTo(r*0.04, r*0.44, -r*0.14, r*0.06);
        ctx.quadraticCurveTo(-r*0.32, -r*0.26, -r*0.50, r*0.16);
        ctx.quadraticCurveTo(-r*0.68, r*0.42, -r*0.82, 0);
        ctx.quadraticCurveTo(-r*0.92, -r*0.20, -r, -r*0.06);
        ctx.closePath(); ctx.fill();
        // たれの上の明るい縁 (つやのある coat の光)
        ctx.strokeStyle = 'rgba(226,152,72,0.9)'; ctx.lineWidth = Math.max(2, r*0.07);
        ctx.beginPath();
        ctx.moveTo(-r*0.84, -r*0.52); ctx.quadraticCurveTo(0, -r*0.76, r*0.84, -r*0.52);
        ctx.stroke();
        // たれのつや: 白いハイライト 2 と小的な点 (うるつやに見せる)
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.ellipse(-r*0.30, -r*0.56, r*0.22, r*0.09, -0.4, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(r*0.34, -r*0.32, r*0.09, r*0.045, -0.4, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(r*0.10, -r*0.68, r*0.04, 0, Math.PI*2); ctx.fill();
        break;
      }
      case 8: { // 栗もち: 上に栗 1 つ (みぎつの焼いた栗 — 深い茶・つるりしたつや・切り口のない底)
        // 座る影 (栗のもちに乗っている深さ)
        ctx.fillStyle = 'rgba(90,58,34,0.28)';
        ctx.beginPath(); ctx.ellipse(0, -r*0.20, r*0.32, r*0.07, 0, 0, Math.PI*2); ctx.fill();
        // 本体: 幅の広い平らな底・丸い肩・上にとがった先 (栗の定番の形)
        ctx.fillStyle = '#7C3F16';
        ctx.beginPath();
        ctx.moveTo(r*0.02, -r*0.88);                              // とがった先 (わずかに傾ける)
        ctx.quadraticCurveTo(r*0.30, -r*0.78, r*0.38, -r*0.52);   // 右の肩
        ctx.quadraticCurveTo(r*0.42, -r*0.32, r*0.28, -r*0.24);   // 右の底の角
        ctx.quadraticCurveTo(0, -r*0.16, -r*0.28, -r*0.24);       // 底 (少し弧)
        ctx.quadraticCurveTo(-r*0.42, -r*0.32, -r*0.38, -r*0.52); // 左の底の角
        ctx.quadraticCurveTo(-r*0.30, -r*0.78, r*0.02, -r*0.88);  // 左の肩
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#4A2A12'; ctx.lineWidth = Math.max(2, r*0.045);
        ctx.stroke();                                             // ふち (塊に見えないよう輪郭を付ける)
        // 底の内の影 (丸み。前の回はうすい三日月の「切り口」帯で
        // 割れたさつまいもの中身に見えたので、暗い影にした。第57回)
        ctx.fillStyle = 'rgba(52,26,8,0.42)';
        ctx.beginPath();
        ctx.moveTo(r*0.30, -r*0.26);
        ctx.quadraticCurveTo(0, -r*0.17, -r*0.30, -r*0.26);
        ctx.quadraticCurveTo(0, -r*0.36, r*0.30, -r*0.26);
        ctx.closePath(); ctx.fill();
        // ぎらつや (右の肩に沿ったうすい弧。焼いた栗のうるつや)
        ctx.strokeStyle = 'rgba(255,214,150,0.40)'; ctx.lineWidth = Math.max(1.5, r*0.035);
        ctx.beginPath();
        ctx.moveTo(r*0.14, -r*0.76);
        ctx.quadraticCurveTo(r*0.32, -r*0.62, r*0.33, -r*0.44);
        ctx.stroke();
        // つや (小さくとがった 2 つ。前の回の大きな半透明の楕円は
        // もちの左上の光と混ざって灰紫のあざに見えた。第57回)
        ctx.fillStyle = 'rgba(255,246,224,0.92)';
        ctx.beginPath(); ctx.ellipse(-r*0.13, -r*0.60, r*0.055, r*0.10, 0.45, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(r*0.03, -r*0.74, r*0.028, 0, Math.PI*2); ctx.fill();
        // 先のふさ (短い線 2 本)
        ctx.strokeStyle = 'rgba(74,42,18,0.55)'; ctx.lineWidth = Math.max(1.5, r*0.03);
        ctx.beginPath();
        ctx.moveTo(-r*0.04, -r*0.80); ctx.lineTo(-r*0.10, -r*0.72);
        ctx.moveTo(r*0.09, -r*0.78); ctx.lineTo(r*0.14, -r*0.70);
        ctx.stroke();
        break;
      }
      case 9: { // 丸もち: 模様なし。粉の点 (蓝色から浮くようはっきり) と大きな影 (drawMochi で深く描く)
        ctx.fillStyle = 'rgba(168,158,138,0.6)';
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + 1.1;
          const d = r * (0.42 + 0.3 * ((i * 53) % 10) / 10);
          ctx.beginPath(); ctx.arc(Math.cos(a)*d, Math.sin(a)*d, r*0.05, 0, Math.PI*2); ctx.fill();
        }
        break;
      }
      case 10: { // 鏡もち: 白の 2 だん重ね・上に橙と葉・下に紙の飾り (円の中に収める)
        // 2 だん重ね: 下段が横に広く、上段がその上に乗る小さいだん。
        // 上段の白い本体が下段のふちの上側弧を隠すので「重ね」に見える。
        // (前は輪っか 2 つが重なって渦のよう見えた。第20回で写真を見て直した)
        ctx.strokeStyle = 'rgba(90,58,34,0.9)';
        ctx.lineWidth = Math.max(2, r*0.055);
        // 下段 (横に広いだん)
        ctx.fillStyle = '#FFFBF2';
        ctx.beginPath(); ctx.ellipse(0, r*0.36, r*0.80, r*0.42, 0, 0, Math.PI*2);
        ctx.fill(); ctx.stroke();
        // 上段 (下段の上に乗る)
        ctx.beginPath(); ctx.ellipse(0, -r*0.26, r*0.56, r*0.42, 0, 0, Math.PI*2);
        ctx.fill(); ctx.stroke();
        // へらの影: 上段が下段に座るところ (重ねの深さ)
        ctx.strokeStyle = 'rgba(90,58,34,0.35)';
        ctx.lineWidth = Math.max(1.5, r*0.045);
        ctx.beginPath(); ctx.ellipse(0, r*0.16, r*0.50, r*0.14, 0, Math.PI*0.15, Math.PI*0.85); ctx.stroke();
        // 上段の上: 橙と葉
        ctx.fillStyle = '#E8862E';
        ctx.beginPath(); ctx.arc(0, -r*0.52, r*0.17, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#5E7D4F';
        ctx.beginPath(); ctx.ellipse(r*0.16, -r*0.60, r*0.13, r*0.055, -0.5, 0, Math.PI*2); ctx.fill();
        // 下段の前: 紙の飾り (赤い菱形とうすい折り目)
        ctx.fillStyle = '#D8434E';
        ctx.beginPath();
        ctx.moveTo(0, r*0.34); ctx.lineTo(r*0.17, r*0.52);
        ctx.lineTo(0, r*0.70); ctx.lineTo(-r*0.17, r*0.52);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,248,236,0.8)'; ctx.lineWidth = Math.max(1.5, r*0.04);
        ctx.beginPath(); ctx.moveTo(-r*0.08, r*0.52); ctx.lineTo(r*0.08, r*0.52); ctx.stroke();
        break;
      }
    }
  }

  // 色を暗くする (k=0.85 で元の 85%)
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.floor(((n >> 16) & 255) * k);
    const g = Math.floor(((n >> 8) & 255) * k);
    const b = Math.floor((n & 255) * k);
    return `rgb(${r},${g},${b})`;
  }

  // ---- もちの名前 (RULES.md 3 の表) ----
  const NAMES = {
    1: 'あられ', 2: 'きなこ玉', 3: '桜もち', 4: '草もち', 5: 'いちご大福',
    6: '豆大福', 7: 'みたらし', 8: '栗もち', 9: '丸もち', 10: '鏡もち',
  };

  // ---- 危ない線 (RULES.md 6)。線の右の端に残りの秒を出す ----
  // thick: 線の太さ (RULES.md 8「1 秒に 2 回だけ太さが変わる」は main が 0.5 秒ごとに切り替えて渡す)
  // urg: 危なさが 0〜1 (第26回)。線の下のうすい赤い帯が 危なさに強くなる (絵だけ。
  //      帯は線より下に置いて、線の後ろの明るさ差 60 以上 (ART.md) をこわさない)
  // 第34回 (2 周目): 線と残りの秒の字が 危なさとともに深くなる赤へ (#C0392B →
  //      rgb(122,21,13))。明るくすると線の後ろの明るさ差 (ART.md 60 以上) が
  //      減るので、深めるのが一方の方向。さらに線の下の右の端に残りの秒の
  //      ヒューズバー (長さ ∝ 残り/2.0・減るほど短くなる) を足した (絵だけ)。
  // 第42回 (4 周目): ヒューズバーに 0.5 秒ごとの 目盛りと、燃える端 (左端) の
  //      小さな火花を足した。残りの秒の 字は pop (0.5 秒ごとに稍 大きくはねる)。
  //      すべて絵だけで、線の色・太さ・残りの秒の 数値は変えない。
  // 第50回 (5 周目): 線が もちに 押されて たわむ (pressX の場所で sag = 12×危なさ、
  //      最大 12px 下へ。絵だけで 線の y・ getState は変えない)。危なさが中より
  //      上では たわんだ所に 小さなひびが 入って 増える (切れそうの絵)。
  //      落ち着いたら 赤が 0.25 秒で 茶 (#5A3A22) へ フェードアウト (fade 引数)。
  //      帯・ヒューズバー・目盛り・火花・残りの秒の 字は 危ない時だけ (fade 中は
  //      描かない)。線の色・太さの切り替え・残りの秒の 数値は 従来どおり。
  // 第7回 (7 周目): 3 つ — (a) 帯が「コッ」とともに 呼吸する (目盛り后 0.12 秒
  //     稍太くなる。加算だけで 薄くは ならない)。(b) 危なさが 大きい時 (u > 0.8)
  //      たわんだ 線が 稍震える (内側の点だけの 高い振動。両端は lineY のまま)。
  //      (c)  crack の 音 (「ぎ」) は main/sound 側 (第7回)。すべて絵だけで、
  //      線の色・太さ・残りの秒の 数値・ getState は変えない。
  // 第10回 (10 周目): 「切れ目の 瞬間」 — (a) u > 0.75 で ひびのしたに 暗い楔の
  //      裂け目 (rgb(70,14,8)・幅 5→14・深さ 4→11) が 開いて 増える。
  //      (b) u > 0.5 の間、「コッ」と同じ 0.5 秒ごとに ひびから ちいさな
  //      かけらが 3 つ ちる (重力・しぼみ・消え。時間だけで計算)。
  //      3 番目の「ぎ」(u > 0.8) は main/sound 側。すべて絵だけで、線の色・
  //      太さ・残りの秒の 数値・ getState は変えない。
  function dangerColor(u, fade) {
    const t = Math.max(0, Math.min(1, u || 0));
    let r = Math.round(192 + (122 - 192) * t);
    let g = Math.round(57 + (21 - 57) * t);
    let b = Math.round(43 + (13 - 43) * t);
    // 第50回: fade < 1 の時 茶 (#5A3A22 = 90,58,34) へ 混ぜて フェードアウト
    if (fade !== undefined && fade < 1) {
      const f = Math.max(0, Math.min(1, fade));
      r = Math.round(90 + (r - 90) * f);
      g = Math.round(58 + (g - 58) * f);
      b = Math.round(34 + (b - 34) * f);
    }
    return `rgb(${r},${g},${b})`;
  }
  function drawDangerLine(ctx, lineY, remain, thick, urg, pop, pressX, fade, tick, now) {
    ctx.save();
    const u = Math.max(0, Math.min(1, urg || 0));
    const p = pop || 1;
    const fd = fade === undefined ? 1 : Math.max(0, Math.min(1, fade));
    // 第6回: 直近の 「コッ」目盛りからの 経過 ms (無ければ -1 = ねり・火花は 出さない)
    const tk = tick === undefined || tick === null ? -1 : tick;
    const full = fd >= 1; // 帯・ヒューズバー・残りの秒の 字は 危ない時だけ
    // 第50回: fade の最初のコマは fd=1 でも remain=0 を渡す — 帯と 字は
    // remain > 0 の時だけ 描いて、落ち着いたら 即座に 無くなるようにする
    if (full && remain > 0 && u > 0 && ctx.createLinearGradient) {
      // 第7回 (7 周目): 帯は「コッ」とともに 呼吸する — 目盛り (tk) の后 0.12 秒
      // 稍太くなる (加算だけ。危なさが 低い間の 帯の濃さの試験を こわさない)
      const bp = tk >= 0 && tk < 120 ? 1 - tk / 120 : 0;
      const a = 0.05 + 0.17 * u + 0.025 * bp;
      const grad = ctx.createLinearGradient(0, lineY + 3, 0, lineY + 37);
      if (grad && grad.addColorStop) {
        grad.addColorStop(0, `rgba(192,57,43,${a.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(192,57,43,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(BOX.left + 2, lineY + 3, BOX.right - BOX.left - 4, 34);
      }
    }
    // 第34回: 残りの秒のヒューズバー (線の下・右の端。残りが減ると左から短くなる)
    const frac = Math.max(0, Math.min(1, (remain || 0) / 2));
    const bw = Math.round(140 * frac);
    if (frac > 0.005) {
      ctx.fillStyle = dangerColor(u);
      ctx.fillRect(BOX.right - 8 - bw, lineY + 6, bw, 4);
    }
    // 第42回: 0.5 秒ごとの 目盛り (残り 0.5/1.0/1.5 秒の所。暗い茶なので 赤判定の
    //      点検にも 干渉しない)。バーが 燃えて短くなると 残った 目盛りだけ見える
    for (let k = 1; k <= 3; k++) {
      if (k * 0.5 <= remain) {
        ctx.fillStyle = 'rgba(74,46,24,0.55)';
        ctx.fillRect(BOX.right - 8 - 35 * k - 1, lineY + 5, 2, 6);
      }
    }
    // 第42回: 燃える端の小さな火花 (暖色。白 235 には届かない)。pop と同じ
    //      0.5 秒で半径が稍 大きくなる — 「コッ」と 一緒に ちかづく 絵
    if (frac > 0.005) {
      const sr = 2.4 + 1.6 * (p - 1) / 0.22;
      ctx.save();
      ctx.translate(BOX.right - 8 - bw, lineY + 8);
      ctx.fillStyle = 'rgba(255,150,60,0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, sr * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(255,170,80)';
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 第6回 (6 周目): 燃える端から ちる 火花 (暖色・r < 2 で 火花の試験に 干渉しない)。
    //      時間だけから計算する (新しい状態は 無い)。上へ ちって 重力で 落ちる。
    //      落ち着いたら (frac = 0・fade 中) 無くなる
    if (full && frac > 0.005 && tk >= 0) {
      const endX = BOX.right - 8 - bw;
      for (let k = 0; k < 3; k++) {
        const ph = ((tk / 500) + k * 0.37) % 1;
        const ex = endX - 16 * ph;
        const ey = lineY + 8 - 10 * Math.sin(Math.PI * ph) + 18 * ph * ph;
        const er = Math.max(0.3, 1.5 * (1 - 0.8 * ph));
        const ea = 0.40 * (1 - ph);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.fillStyle = `rgba(255,140,50,${ea.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, er, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    // 第6回: 最後だけ (u > 0.62) は 火花のまわりに うすい暖の轮 — 「切れそう」。
    //      r 7〜10 で 火花の試験 (r 2〜4.2) に 干渉しない。画面全体は 光らせない
    if (full && u > 0.62 && frac > 0.005) {
      const hr = 7 + 3 * (p - 1) / 0.22;
      ctx.save();
      ctx.translate(BOX.right - 8 - bw, lineY + 8);
      ctx.fillStyle = 'rgba(255,120,50,0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 第50回: 線が もちに 押されて たわむ (sag ∝ 危なさ×fade。両端は lineY のまま)
    // 第6回 (6 周目): 「コッ」の目盛り (tk < 0.16 秒) の間、たわんだ所が稍 ねれる —
    //      線が「押されて いる物」になる (振幅 22%・sin で 0 から 静まる。絵だけ)
    let sag = pressX === undefined ? 0 : 12 * u * fd;
    if (sag > 0.3 && tk >= 0 && tk < 160) {
      sag *= 1 + 0.22 * (1 - tk / 160) * Math.sin(tk / 11);
    }
    // 第7回 (7 周目): 終わりの直前 (u > 0.8) は 線が 震える — たわんだ所の
    // 内側の点だけの 高い振動 (振幅は u とともに 0 → 1.3px。両端と はちがく
    // edge で 0 になり、両端は lineY のまま)。now は rAF の時刻 (ms)
    const shiver = u > 0.8 ? 1.3 * (u - 0.8) / 0.2 : 0;
    ctx.strokeStyle = dangerColor(u, fd);
    ctx.lineWidth = thick || 4;
    ctx.beginPath();
    ctx.moveTo(BOX.left, lineY);
    let px = 0;
    if (sag > 0.3) {
      px = Math.max(BOX.left + 50, Math.min(BOX.right - 50, pressX));
      for (let x = BOX.left + 6; x < BOX.right; x += 6) {
        const d = (x - px) / 90;
        let y = lineY + sag * Math.exp(-d * d);
        if (shiver > 0 && now !== undefined) {
          const edge = Math.min(1, (x - BOX.left) / 48) * Math.min(1, (BOX.right - x) / 48);
          y += shiver * edge * Math.sin(x * 0.55 + now * 0.09);
        }
        ctx.lineTo(x, y);
      }
    }
    ctx.lineTo(BOX.right, lineY);
    ctx.stroke();
    // 第10回 (10 周目): 裂け目の とが — 危なさが 大きい時 (u > 0.75) は ひびのしたの
    //      暗い楔 (rgb(70,14,8)) が 開いて 危なさとともに 増える — 「切れそう」が
    //      「切れかかっている」絵になる。暗い色なので 赤判定の点検にも 干渉しない
    if (full && u > 0.75 && sag > 0.3) {
      const cy0 = lineY + sag;
      const k0 = (u - 0.75) / 0.25;
      const w0 = 5 + 9 * k0; // 幅 5 → 14
      const d0 = 4 + 7 * k0; // 深さ 4 → 11
      ctx.fillStyle = 'rgb(70,14,8)';
      ctx.beginPath();
      ctx.moveTo(px - w0 / 2, cy0 - 1);
      ctx.lineTo(px + w0 / 2, cy0 - 1);
      ctx.lineTo(px, cy0 + d0);
      ctx.fill();
    }
    // 第50回: 危なさが中より上 (u > 0.5) では たわんだ所に 小さなひびが 入って
    //      増える — 「切れそう」の絵。暗い茶なので 赤判定の点検にも 干渉しない
    if (full && u > 0.5 && sag > 0.3) {
      const cy = lineY + sag;
      let s = 3 + 5 * (u - 0.5) / 0.5;
      // 第6回: 最後だけ (u > 0.62) は ひびが稍広がる — 線が「切れそう」になる
      if (u > 0.62) s *= 1 + 0.4 * (u - 0.62) / 0.38;
      ctx.strokeStyle = 'rgb(90,20,12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - s, cy - s * 0.8);
      ctx.lineTo(px - s * 0.3, cy + s * 0.5);
      ctx.lineTo(px + s * 0.35, cy - s * 0.7);
      ctx.lineTo(px + s, cy + s * 0.4);
      ctx.stroke();
    }
    // 第10回 (10 周目): ひびからの かけら — 危なさが 中より上の間 (u > 0.5) は
    //      「コッ」と同じ 0.5 秒ごとの目盛り (tk) で、ひびのしたから ちいさな
    //      暗い かけらが 3 つ ちる (重力で 落ちながら しぼんで 消える)。時間だけ
    //      から計算する (新しい状態は 無い)。落ち着いたら (fade 中) 無くなる
    if (full && u > 0.5 && sag > 0.3 && tk >= 0) {
      const cy2 = lineY + sag;
      for (let k = 0; k < 3; k++) {
        const ph = ((tk / 500) + k * 0.31) % 1;
        const fx = px + (k - 1) * 4 - 6 * ph;
        const fy = cy2 + 1 + 30 * ph * ph;
        const fr = Math.max(0.4, 1.3 - 0.8 * ph);
        const fa = 0.45 * (1 - ph);
        ctx.save();
        ctx.translate(fx, fy);
        ctx.fillStyle = `rgba(90,20,12,${fa.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, fr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    // 残りの秒 (第42回: 0.5 秒ごとに稍 はねる。場所は 線の右の端のまま。
    //      第50回: fade 中は 描かない — 落ち着いたら 字は 即座に 無くなる)
    if (full && remain > 0) text(ctx, remain.toFixed(1), BOX.right - 8, lineY - 18, 24, 'right', dangerColor(u), p);
  }

  // ---- 終わりの画面 (RULES.md 6。幕は黒の 20% まで。ART.md) ----
  // 第31回 (2 周目): 札を少し大きくして (y110〜610)、「この回の記録」を
  // 独立のくくりにした — 区切り線・行ごとの記録・作った種類の小さい絵。
  // 第39回 (3 周目): 記録を「記録カード」にした — うすく暗い inset の panel の内に
  // 左に名前・右に数 (数は 28px で右詰め)。点 が さいこう を超えた回には
  // 「しんきろく!」の札を点のわきに加える。幕と札の木は従来色
  // (白 ≤30% をこわさない)。字は全部 22px 以上 (ART.md)。
  // 第79回 (8 周目): 記録の数を うす木の小さい札 (116×30) に載せて 墨の字に
  // した — 第76回の教訓 (受けの付いた札は 浮いた字より 読める)。
  // 第95回 (10 周目): 「作ったもち」の 数を 「N / 8 種類」に (集まりの 目標)。
  // 数は 長いので 札を 116→150 に (3 行とも 同じ幅)。
  function drawGameOver(ctx, info) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(0, 0, W, H);
    // 木の札 (白ではない。白 ≤30% をこわさない)
    const x = 390, y = 110, w = 500, h = 500;
    ctx.fillStyle = C.wood;
    ctx.strokeStyle = C.woodLn;
    ctx.lineWidth = 6;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    const cx = x + w / 2;
    text(ctx, '終わり', cx, y + 50, 52, 'center');
    text(ctx, `点 ${info.score}`, cx, y + 114, 36, 'center');
    // しんきろく札 (第39回: この回の点が 前の さいこう より高かった時だけ)
    // 第76回 (8 周目): 写真で 一番 見づらい 字だった — 札の木の上で 24px の
    //      茶字・受けなし・浮き。 pale な 吊り札 (木札) を 傾けて 「終わり」の
    //      左に 掛ける — 右上の 赤い 丸判と 吊り合せる。字は 墨 26px で
    //      札との 明るさ差 154 (ART.md の 60 以上を ゆとり付きで 満たす)。
    if (info.newBest) {
      ctx.save();
      ctx.translate(472, y + 52);
      ctx.rotate(-5 * Math.PI / 180);
      ctx.fillStyle = C.woodPale;
      ctx.strokeStyle = C.woodLn;
      ctx.lineWidth = 3;
      ctx.fillRect(-70, -24, 140, 48);
      ctx.strokeRect(-70, -24, 140, 48);
      text(ctx, 'しんきろく!', 0, 0, 26, 'center', C.ink);
      ctx.restore();
    }
    text(ctx, `さいこう ${info.best}`, cx, y + 150, 26, 'center');
    text(ctx, `供えた数 ${info.kagami}`, cx, y + 182, 26, 'center');
    const name = NAMES[info.maxStage] || '';
    text(ctx, `一番大きい: ${name}`, cx, y + 214, 26, 'center');
    // 第47回: 札の右上に 赤い判 (丸印) — 記録の証の絵。赤は暗め (布との差は大きい)
    ctx.fillStyle = '#B03A2E';
    ctx.beginPath(); ctx.arc(x + w - 44, y + 44, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F1E6CE';
    ctx.beginPath(); ctx.arc(x + w - 44, y + 44, 5, 0, Math.PI * 2); ctx.fill();
    // この回の記録 (第23回。第31回: 区切り線で独立のくくり。
    // 第39回: 記録カード — panel の内に 名前 (左・22px) と 数 (右・28px))
    ctx.strokeStyle = C.woodLn;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 40, y + 234);
    ctx.lineTo(x + w - 40, y + 234);
    ctx.stroke();
    text(ctx, 'この回の記録', cx, y + 258, 26, 'center');
    // 第47回: 題の両はしに しで (ジグザグの紙。台の飾りと同じ紙色。白 235 未満)
    ctx.fillStyle = '#F1E6CE';
    for (const s of [-1, 1]) {
      const sx = s < 0 ? cx - 120 : cx + 102;
      ctx.fillRect(sx + (s < 0 ? 0 : 6), y + 242, 12, 6);
      ctx.fillRect(sx + (s < 0 ? 6 : 0), y + 248, 12, 6);
      ctx.fillRect(sx + (s < 0 ? 0 : 6), y + 254, 12, 6);
    }
    const px = x + 44, py = y + 274, pw = w - 88, ph = 106;
    ctx.fillStyle = 'rgba(74,46,24,0.10)'; // 札の木よりうすく暗い (白ではない)
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeRect(px, py, pw, ph);
    // 第47回: panel の内のうすい二重ふちと 行の区切り (記録カードらしく)
    ctx.strokeStyle = 'rgba(74,46,24,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 4, py + 4, pw - 8, ph - 8);
    ctx.strokeStyle = 'rgba(74,46,24,0.18)';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 38); ctx.lineTo(px + pw - 10, py + 38);
    ctx.moveTo(px + 10, py + 70); ctx.lineTo(px + pw - 10, py + 70);
    ctx.stroke();
    // 第95回 (10 周目): 「作ったもち」の 数を 「N / 8 種類」に — 集まりの 目標
    // (作れる 8 種類: 3〜10 番) が 分かる。数は 長いので 札を 116→150 に
    // (3 行とも 同じ幅に して 揃える)。
    const rows = [
      ['一番長い連続', `${info.maxChain || 0} ばい`],
      ['落とした数', `${info.drops || 0}`],
      ['作ったもち', `${info.madeTypes || 0} / 8 種類`],
    ];
    for (let i = 0; i < rows.length; i++) {
      const ry = py + 22 + i * 32;
      text(ctx, rows[i][0], px + 18, ry, 22, 'left');
      // 第79回 (8 周目): 数を小さい木の札に載せる — 第76回の教訓
      // (受けの付いた札は 浮いた字より 読める)。うす木 (#E0CBA4) +
      // 墨 (#4A2E18) で 明るさ差 154 (ART.md の 60 以上を ゆとり付きで)。
      // 札は 116×30 (行あけ 32 の内なので 札どうしは 2px 離れる)。
      const tw2 = 150, th2 = 30; // 第95回: 「N / 8 種類」が 収まる 幅 (3 行とも 揃える)
      const tx2 = px + pw - 12 - tw2, ty2 = ry - th2 / 2;
      ctx.fillStyle = C.woodPale;
      ctx.fillRect(tx2, ty2, tw2, th2);
      ctx.strokeStyle = C.woodPaleLn;
      ctx.lineWidth = 2;
      ctx.strokeRect(tx2, ty2, tw2, th2);
      text(ctx, rows[i][1], px + pw - 22, ry, 28, 'right', C.ink);
    }
    // 第55回 (5 周目): panel の右上の角落ち (証の絵。丸判と違い角判に)
    ctx.fillStyle = '#B03A2E';
    ctx.fillRect(px + pw - 11, py - 11, 22, 22);
    ctx.fillStyle = '#F1E6CE';
    ctx.fillRect(px + pw - 5, py - 5, 10, 10);
    // 作った種類の小さい絵 (番号の順。札の内に収まる。字と重ならない)
    // 第55回 (5 周目): 絵を少し上げて、うしろに木の盆を敷く — 浮いて見えない
    // 第84回 (9 周目): 写真で 一番見づらい 並びだった — 絵が「名のつかない 二つの
    //      球が くっついた」ようだった (あき 30 は ふち inclusion で 0px に見え、
    //      盆は 6px で ほぼ見えず、名前が 無い)。直し: あき 30→40 (7 枚以上の
    //      とき 36 で 角落ちを 避ける)、盆 6→8px、絵の左に 22px の札名
    //      「作ったもち」 — 盆のうへの 「名前 + 絵」 の 一行にする。
    //      縦は そのまま (札のした y+380 / 盆 y+408〜416 / 字 y+432 と 離れる)。
    const list = (info.madeList || []).slice(0, 8);
    const gap = list.length >= 7 ? 36 : 40, ir = 13;
    const capW = 88; // 「作ったもち」 4 字 × 22px
    const iconW = (list.length - 1) * gap + ir * 2;
    const tw = capW + 26 + iconW + 24; // 札名 + あき + 絵 + 両はし
    const tx = cx - tw / 2;
    if (list.length) {
      ctx.fillStyle = C.woodPale;
      ctx.strokeStyle = C.woodPaleLn;
      ctx.lineWidth = 2;
      ctx.fillRect(tx, y + 408, tw, 8);
      ctx.strokeRect(tx, y + 408, tw, 8);
      text(ctx, '作ったもち', tx + 12, y + 394, 22, 'left');
    }
    const x0 = tx + 12 + capW + 14 + ir;
    for (let i = 0; i < list.length; i++) {
      drawMochi(ctx, list[i], x0 + i * gap, y + 394, ir, 0);
    }
    if (info.kagami >= 1) {
      text(ctx, '鏡もち、供えました', cx, y + 432, 26, 'center', '#8A4A22');
      text(ctx, 'Enter でもう一度', cx, y + 474, 30, 'center', '#8A4A22');
    } else {
      const left = Math.max(0, 10 - (info.maxStage || 0));
      text(ctx, 'あと少し', cx, y + 428, 26, 'center', '#8A4A22');
      text(ctx, `${name}から鏡もちまであと ${left} 段`, cx, y + 454, 22, 'center');
      text(ctx, 'Enter でもう一度', cx, y + 482, 30, 'center', '#8A4A22');
    }
    ctx.restore();
  }

  // ---- お供えの台 (三方。右 x940〜1256・y300〜700。RULES.md 1) ----
  // 供えた鏡もちは 6 個まで並べる (台の上では半径 34。RULES.md 3)。
  // 下の段 3・中の段 2・上の段 1 の順に埋まる。
  const STAND_SLOTS = [];
  for (const tier of [
    { y: 578, xs: [1000, 1098, 1196] },  // 下の段
    { y: 462, xs: [1049, 1147] },        // 中の段
    { y: 346, xs: [1098] },              // 上の段
  ]) for (const x of tier.xs) STAND_SLOTS.push({ x, y: tier.y });

  function standSlot(i) {
    return STAND_SLOTS[Math.min(Math.max(i | 0, 0), STAND_SLOTS.length - 1)];
  }

  function drawStand(ctx, shown, count) {
    ctx.save();
    // 数 (RULES.md 1: 数も書く)
    text(ctx, `供えた ${count}`, 1098, 324, 24, 'center');
    const boards = [
      { x0: 956, x1: 1240, y: 612 },  // 下
      { x0: 996, x1: 1200, y: 496 },  // 中
      { x0: 1036, x1: 1160, y: 380 }, // 上
    ];
    // 白木 (ひのきの色。箱のふちと同じ。ART.md「台: 白木の三方」)
    ctx.fillStyle = C.woodPale;
    ctx.strokeStyle = C.woodPaleLn;
    ctx.lineWidth = 3;
    // 足 (上の段からしたの段へ。札より先に描いてうしろに)
    for (let j = 1; j < boards.length; j++) {
      const up = boards[j], lo = boards[j - 1];
      for (const x of [up.x0 + 14, up.x1 - 24]) {
        ctx.fillRect(x, up.y + 14, 10, lo.y - up.y - 14);
        ctx.strokeRect(x, up.y + 14, 10, lo.y - up.y - 14);
      }
    }
    // 板 (白木。白 ≤30% をこわさない)
    for (const b of boards) {
      ctx.fillRect(b.x0, b.y, b.x1 - b.x0, 14);
      ctx.strokeRect(b.x0, b.y, b.x1 - b.x0, 14);
    }
    // 赤いふくさ (第54回・5 周目): 供えた鏡もちは 赤い布の上に —
    // 供え物が「置かれた」見える (本物の鏡もちは 赤いふくさ の上)。
    // もちより先に描くので もちが 上に乗る。暗い赤 (布との差は大きい・白ではない)
    for (let i = 0; i < Math.min(shown, STAND_SLOTS.length); i++) {
      const s = STAND_SLOTS[i];
      ctx.fillStyle = '#8A2E36';
      ctx.strokeStyle = 'rgba(74,24,30,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 31, 40, 5, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    // 供えた鏡もち (着いた順に、したの段から)
    for (let i = 0; i < Math.min(shown, STAND_SLOTS.length); i++) {
      drawMochi(ctx, 10, STAND_SLOTS[i].x, STAND_SLOTS[i].y, 34, 0);
    }
    ctx.restore();
  }

  // ---- 台の飾り (第22回・第30回 2 周目・第38回 3 周目): 1 つ供えるたびに台のまわりが
  //      少しずつお正月らしくなる (6 まで)。すべて台の場所 (x940〜1256・y300〜700) の内。
  //      供えた鏡もちと「供えた N」の字を隠さない。色は中〜暗め中心。
  //      白は紙の饰り (しで) の小さい所だけで 白 ≤30% をこわさない。
  //      画面全体は光らせない・点滅させない (RULES.md 8)。遊びと数値には関らない (絵だけ)。
  //      第30回: 一番新しい饰りは 0.5 秒でうすく現れる (供えた瞬间に手ごたえが上がる)。
  //      ageMs を渡さない時は常にFully 描く (点検の unit 試験はそのまま)。
  //      第38回 (3 周目): 各饰りを「読める形」に磨いた — しで は 连续のジグザグの折り紙
  //      (面ごとに明暗・第20回/第25回の教訓: 形は輪郭と明暗で読める)、扇は 座る影と金の点、
  //      梅は 花 7 つ、提灯は うすい暖の光と縦骨、注連縄は たわんだ縄と房、門松は だいだい
  //      (橙。RULES.md 10 は「橙はよい」と言っている)。明るさの决まりは変えない。
  //      第46回 (4 周目): 飾りの光を もちと同じ向きに揃えた (左上の光・右下の影) —
  //      しでに落影・扇の上左のつや・梅の つぼの座る影と散った花びら・提灯の右の暗い面・
  //      注連縄の上つのつや・門松の うろこ (金の紙の巻) と台の影。さらに 1 つ供えると
  //      台のうしろに 暖色の 霞幕 (drawStandBack) が現れて、台のまわり全体が お正月らしくなる。
  //      明るさの决まりは 色計算で 守っている ( wash は alpha ≤0.10 の暖色・白 235 に届かない)。
  //      第54回 (5 周目): 「供えるほど 台が 育つ」 — 霞幕の したの帯は 3 供えから・
  //      真ん中の帯と 金の点は 5 供えから (増えるほど 台のうしろの霞が 厚くなる)。
  //      供えた鏡もちは 赤いふくさの上 (供え物が「置かれた」見える)・しで は 5 折りの
  //      ジグザグと金の先・扇は 金の錦文・梅は しべと散った花びら 1 枚・提灯は 中の光・
  //      注連縄は 太い縄の端・門松は だいだい 3 つめ。明るさの决まりは 色計算で 守る。
  //      すべて絵だけで、遊び・数値・点検の口 (getState/debug) は変えない。

  // ---- 霞幕 (第46回・4 周目): 1 つ供えると 台のうしろに 暖色の霞が現れる。
  //      台より先に描く (main の render が drawStand の前に呼ぶ)。台の場所
  //      (x940〜1256・y300〜700) の内すべて。色は暖かく中〜暗め (alpha ≤0.12) で
  //      白 235 に届かない・画面全体は光らせない (RULES.md 8)。静止した饰りだけ。
  //      ageMs: いちばん新しい饰りと同じ 0.5 秒でうすく現れる (drawStandDecor と同じ式)。
  function drawStandBack(ctx, count, ageMs) {
    const n = Math.min(Math.max(count | 0, 0), 6);
    if (n === 0) return;
    ctx.save();
    if (typeof ageMs === 'number' && ageMs < DECOR_FADE_MS) {
      const k = Math.max(0, Math.min(1, ageMs / DECOR_FADE_MS));
      ctx.globalAlpha = k * k * (3 - 2 * k); // smoothstep (drawStandDecor と同じ)
    }
    // 暖い wash (上の金・したの暖赤。とてもうすい。台のうしろが 仅かに 暖かる)
    if (ctx.createLinearGradient) {
      const grad = ctx.createLinearGradient(0, 300, 0, 700);
      if (grad && grad.addColorStop) {
        grad.addColorStop(0, 'rgba(232,184,75,0.10)');
        grad.addColorStop(0.5, 'rgba(255,240,210,0.05)');
        grad.addColorStop(1, 'rgba(200,120,60,0.07)');
        ctx.fillStyle = grad;
        ctx.fillRect(944, 302, 308, 394);
      }
    }
    // 霞の帯 (丸い端の S 字。第54回: 上の帯は 1 供えから・したの帯は 3 供えから・
    // 真ん中の帯は 5 供えから — 増えるほど 台のうしろの霞が 厚くなる)
    ctx.fillStyle = 'rgba(232,184,75,0.10)';
    ctx.beginPath();
    ctx.moveTo(956, 358);
    ctx.quadraticCurveTo(1020, 338, 1098, 348);
    ctx.quadraticCurveTo(1176, 358, 1240, 342);
    ctx.quadraticCurveTo(1254, 352, 1240, 360);
    ctx.quadraticCurveTo(1170, 376, 1094, 366);
    ctx.quadraticCurveTo(1016, 356, 956, 374);
    ctx.quadraticCurveTo(942, 366, 956, 358);
    ctx.closePath();
    ctx.fill();
    if (n >= 3) {
      ctx.fillStyle = 'rgba(255,240,210,0.09)';
      ctx.beginPath();
      ctx.moveTo(968, 640);
      ctx.quadraticCurveTo(1040, 622, 1120, 634);
      ctx.quadraticCurveTo(1190, 644, 1246, 630);
      ctx.quadraticCurveTo(1258, 640, 1246, 648);
      ctx.quadraticCurveTo(1180, 662, 1108, 652);
      ctx.quadraticCurveTo(1030, 642, 968, 656);
      ctx.quadraticCurveTo(956, 648, 968, 640);
      ctx.closePath();
      ctx.fill();
    }
    if (n >= 5) {
      // 真ん中の帯 (中の板 y496〜510 と 下段の鏡もちのてっぺん y544 の間に見える)
      ctx.fillStyle = 'rgba(232,184,75,0.08)';
      ctx.beginPath();
      ctx.moveTo(962, 528);
      ctx.quadraticCurveTo(1040, 512, 1116, 522);
      ctx.quadraticCurveTo(1188, 532, 1244, 518);
      ctx.quadraticCurveTo(1256, 528, 1244, 536);
      ctx.quadraticCurveTo(1184, 548, 1112, 538);
      ctx.quadraticCurveTo(1038, 528, 962, 542);
      ctx.quadraticCurveTo(950, 534, 962, 528);
      ctx.closePath();
      ctx.fill();
    }
    // 金の小さい点 (霞の中 の きらめき。白 235 には届かない #E8B84B。
    // 第54回: 上 2 つは常・下 2 つは 3 供えから・真ん中 2 つは 5 供えから)
    ctx.fillStyle = '#E8B84B';
    const dots = [[986, 340, 1.8], [1212, 334, 2.2]];
    if (n >= 3) dots.push([1002, 622, 1.8], [1222, 618, 2.0]);
    if (n >= 5) dots.push([968, 524, 1.6], [1230, 520, 1.8]);
    for (const [gx, gy, gr] of dots) {
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const DECOR_FADE_MS = 500;
  const DECOR_STAGES = [decorShide, decorFan, decorPlum, decorLanterns, decorRope, decorKadomatsu];
  function drawStandDecor(ctx, count, ageMs) {
    const n = Math.min(Math.max(count | 0, 0), 6);
    if (n === 0) return;
    for (let i = 0; i < n; i++) {
      ctx.save();
      if (typeof ageMs === 'number' && ageMs < DECOR_FADE_MS && i === n - 1) {
        const k = Math.max(0, Math.min(1, ageMs / DECOR_FADE_MS));
        ctx.globalAlpha = k * k * (3 - 2 * k); // smoothstep でやわらげる
      } else {
        ctx.globalAlpha = 1;
      }
      DECOR_STAGES[i](ctx);
      ctx.restore();
    }
  }

  // しで (紙の zigzag 飾り): x は真ん中・y は上端。
  // 第38回: 段積み長方形をやめて 连续のジグザグ (稲妻形) の折り紙にした。
  // 面ごとに 明暗を交互に変えて「折った紙」が読める (第20回/第25回の教訓:
  // 暗い模様は 輪郭と明差とつや が揃って初めて物として読める)。
  // shadowOnly: 第46回 — うすく暗い影だけを描く (しでの落影用。纸が浮く)
  function shideStream(ctx, x, y, w, h, shadowOnly) {
    ctx.save();
    const seg = h / 5; // 第54回: 4 面 → 5 面 (稍長い しで。折りが 増える)
    const d = w * 0.55;
    const off = (k) => (k % 2 === 0 ? -d : d);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(160,120,72,0.75)';
    for (let k = 0; k < 5; k++) {
      const x0 = x - w / 2 + off(k), x1 = x - w / 2 + off(k + 1);
      const y0 = y + k * seg, y1 = y0 + seg;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + w, y0);
      ctx.lineTo(x1 + w, y1);
      ctx.lineTo(x1, y1);
      ctx.closePath();
      ctx.fillStyle = shadowOnly ? 'rgba(90,58,34,0.15)'
        : (k % 2 === 0 ? C.paper : '#F1E6CE'); // 折の影 (面ごとに明暗)
      ctx.fill();
      if (!shadowOnly) ctx.stroke();
    }
    // 第54回: 下端の先드에 金の小さい点 (紙の重さの目印。光は左上の决まり)
    if (!shadowOnly) {
      ctx.fillStyle = '#E8B84B';
      ctx.beginPath();
      ctx.arc(x, y + h + 2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 1: しで 2 本 (台の場所の上の両角。上の段の鏡もち x1064〜1132 と重ならない)
  // 第38回: 上に木製のクリップと赤いねじりを足した — しでが「何かに吊るされている」絵
  // 第46回: 右下に落影を足した — 纸が 台のまわりから 浮いて見える (光は左上の决まり)
  function decorShide(ctx) {
    for (const sx of [952, 1244]) {
      shideStream(ctx, sx + 2.5, 312, 15, 72, true); // 落影 (稍右下へずらす)
      ctx.fillStyle = C.wood;
      ctx.strokeStyle = C.woodLn;
      ctx.lineWidth = 1.5;
      ctx.fillRect(sx - 9, 296, 18, 8);
      ctx.strokeRect(sx - 9, 296, 18, 8);
      ctx.fillStyle = '#D8434E'; // 赤いねじり (小さい)
      ctx.fillRect(sx - 3, 304, 6, 5);
      shideStream(ctx, sx, 309, 15, 72);
    }
  }

  // 2: 扇 (床の右。赤い面・金のふち・骨 5 本)
  function decorFan(ctx) {
    const px = 1218, py = 692, r = 36;
    ctx.save();
    // 第38回: 座る影 (扇が床に「座る」深さ。第25回の教訓: のせる物は座る影から)
    ctx.fillStyle = 'rgba(90,58,34,0.16)';
    ctx.beginPath(); ctx.ellipse(px, py + 3, 22, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#D8434E';
    ctx.strokeStyle = '#8A2E36';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, r, -Math.PI * 5 / 6, -Math.PI / 6);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#E8B84B'; // 金のふち
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, r - 3, -Math.PI * 5 / 6, -Math.PI / 6);
    ctx.stroke();
    // 第46回: 上左のつや (光は左上。金のふちの上を 仅かに 照らす)
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, r - 1.5, -Math.PI * 5 / 6, -Math.PI * 2 / 3);
    ctx.stroke();
    ctx.strokeStyle = '#8A2E36'; // 骨
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 4; i++) {
      const a = -Math.PI * 5 / 6 + (i / 4) * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(a) * (r - 2), py + Math.sin(a) * (r - 2));
      ctx.stroke();
    }
    ctx.fillStyle = '#4A2E18'; // 軸
    ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
    // 第38回: ふちぞいの金の点 3 つ ( gleaming) と、面のうすい弧 (厚み)
    ctx.fillStyle = '#E8B84B';
    for (const a of [-Math.PI * 2 / 3, -Math.PI / 2, -Math.PI / 3]) {
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * (r - 8), py + Math.sin(a) * (r - 8), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(138,46,54,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(px, py, r - 6, -Math.PI * 5 / 6, -Math.PI / 6); ctx.stroke();
    // 第54回: 金の錦文 (うすい弧 2 本。扇面が「金の押しの施された扇」になる)
    ctx.strokeStyle = 'rgba(232,184,75,0.7)';
    ctx.lineWidth = 1;
    for (const rr of [r - 12, r - 17]) {
      ctx.beginPath();
      ctx.arc(px, py, rr, -Math.PI * 5 / 6 + 0.15, -Math.PI / 6 - 0.15);
      ctx.stroke();
    }
    // 第30回: 扇面の上に梅の花 (桃の花びら 3・金の中心)
    const mx = px, my = py - r * 0.55;
    ctx.fillStyle = '#F2A0B5';
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(mx + Math.cos(a) * 3, my + Math.sin(a) * 3, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#E8B84B';
    ctx.beginPath(); ctx.arc(mx, my, 1.6, 0, Math.PI * 2); ctx.fill();
    // 第30回: 軸のしたに金の房 (台の場所 y700 の内に収める)
    ctx.strokeStyle = '#E8B84B';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, py + 1); ctx.lineTo(px, py + 4); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py + 5.5, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 3: 梅の花 (床の左。つぼと枝・桃の花。下段の鏡もち y544〜612 の下にある)
  // 第38回: 花 5 → 7 つと枝 1 本増やして 一面に咲いた梅 にした
  function decorPlum(ctx) {
    ctx.save();
    ctx.strokeStyle = '#5A3A22'; // 枝
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(968, 664);
    ctx.quadraticCurveTo(958, 646, 952, 630);
    ctx.moveTo(968, 664);
    ctx.quadraticCurveTo(976, 648, 984, 634);
    ctx.moveTo(962, 652); ctx.lineTo(955, 645);
    // 第38回: 枝 2 本増し (左したと 右の上へ。新しい花の根)
    ctx.moveTo(966, 658); ctx.quadraticCurveTo(952, 650, 946, 640);
    ctx.moveTo(978, 642); ctx.lineTo(990, 622);
    ctx.stroke();
    const flowers = [[952, 628], [984, 632], [960, 646], [977, 651], [968, 619],
      [946, 638], [990, 620]]; // 第38回: +2
    for (const [fx, fy] of flowers) {
      // 第30回: うすい桃の下地 5 枚 (花が立体になる)
      ctx.fillStyle = '#F8C8D4';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * 3.8, fy + Math.sin(a) * 3.8, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
      // 花びら 5 枚 (下地のすき間に半歩ずらして重ねる)
      ctx.fillStyle = '#F2A0B5';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + Math.PI / 5;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * 2.6, fy + Math.sin(a) * 2.6, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#E8B84B'; // 中心
      ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
      // 第54回: しべ (中心のまわりの金の小さい点 5 つ。梅が「咲いた花」になる)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * 3.6, fy + Math.sin(a) * 3.6, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 第30回: つぼみ 2 つ (枝の先)
    ctx.fillStyle = '#F2A0B5';
    ctx.beginPath(); ctx.arc(955, 640, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(981, 642, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4A5A78'; // つぼ (藍色。枝より先に描いて根を隠す)
    ctx.strokeStyle = '#33405A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(960, 662); ctx.lineTo(976, 662);
    ctx.lineTo(980, 694); ctx.lineTo(956, 694);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 第38回: つぼのふちの帯と光の線 (つぼが「物」として読める)
    ctx.strokeStyle = '#5A6A88';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(958, 670); ctx.lineTo(978, 670); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,214,236,0.35)';
    ctx.beginPath(); ctx.moveTo(962, 676); ctx.lineTo(960, 690); ctx.stroke();
    // 第46回: つぼの座る影 (のせる物は座る影から — 第25回の教訓)
    ctx.fillStyle = 'rgba(90,58,34,0.16)';
    ctx.beginPath(); ctx.ellipse(968, 695.5, 13, 3, 0, 0, Math.PI * 2); ctx.fill();
    // 第46回: 床に散った花びら 3 枚 (咲いた梅の あと。静かな 饰り)
    ctx.fillStyle = '#F2A0B5';
    ctx.beginPath(); ctx.ellipse(946, 697, 3, 1.8, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(990, 696, 2.6, 1.6, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(966, 699, 2.4, 1.5, 0.1, 0, Math.PI * 2); ctx.fill();
    // 第54回: 散った花びら 1 枚増し (咲いた梅の あと。静かな 饰り)
    ctx.beginPath(); ctx.ellipse(978, 698, 2.2, 1.4, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 4: 提灯 2 つ (上の段の鏡もちの後ろを通す紐は 2 本に分けて、字「供えた N」の下 y=350)
  function decorLanterns(ctx) {
    ctx.save();
    ctx.strokeStyle = '#8A6238';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(962, 350); ctx.lineTo(1056, 350);
    ctx.moveTo(1140, 350); ctx.lineTo(1234, 350);
    ctx.stroke();
    for (const lx of [988, 1208]) {
      ctx.strokeStyle = '#8A6238';
      ctx.beginPath(); ctx.moveTo(lx, 350); ctx.lineTo(lx, 357); ctx.stroke();
      ctx.fillStyle = '#E8B84B'; // 金具 (上下のふた)
      ctx.fillRect(lx - 6, 356, 12, 4);
      ctx.fillRect(lx - 6, 388, 12, 4);
      // 第38回: 暖かい光 (うすい。画面全体は光らせない — 提灯のまわりの小さな光)
      ctx.fillStyle = 'rgba(255,196,120,0.10)';
      ctx.beginPath(); ctx.ellipse(lx, 374, 22, 26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#D8434E'; // 本体
      ctx.beginPath(); ctx.ellipse(lx, 374, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
      // 第54回: 中の光 (本体の内のうすい暖の楕円。光は左上の决まり —
      // 提灯が「中で光っている」絵。うすいので 画面全体は光らない)
      ctx.fillStyle = 'rgba(255,214,150,0.28)';
      ctx.beginPath(); ctx.ellipse(lx - 2, 372, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
      // 第46回: 右の暗い面 (光は左上。右下の影 — もちと同じ光の决まりで丸み)
      ctx.strokeStyle = 'rgba(122,32,42,0.40)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(lx, 374, 11, -Math.PI / 3, Math.PI / 3); ctx.stroke();
      ctx.strokeStyle = 'rgba(138,46,54,0.8)'; // 骨の線
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx - 12, 368); ctx.lineTo(lx + 12, 368);
      ctx.moveTo(lx - 12, 380); ctx.lineTo(lx + 12, 380);
      ctx.stroke();
      // 第38回: 縦の曲骨 2 本 (提灯の丸み。横骨と交差して 丸い提灯 に見える)
      ctx.beginPath();
      ctx.moveTo(lx - 6, 360);
      ctx.quadraticCurveTo(lx - 10, 374, lx - 6, 388);
      ctx.moveTo(lx + 6, 360);
      ctx.quadraticCurveTo(lx + 10, 374, lx + 6, 388);
      ctx.stroke();
      // 第30回: 本体の左のうしろがたに縦のつや (丸みが出る)
      ctx.strokeStyle = 'rgba(255,220,180,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx - 6, 364);
      ctx.quadraticCurveTo(lx - 9, 374, lx - 6, 384);
      ctx.stroke();
      // 第30回: 金のひし形の目印 (本体の真ん中。顔は付けない)
      ctx.fillStyle = '#E8B84B';
      ctx.beginPath();
      ctx.moveTo(lx, 368); ctx.lineTo(lx + 4, 374);
      ctx.lineTo(lx, 380); ctx.lineTo(lx - 4, 374);
      ctx.closePath(); ctx.fill();
      // 房 (第30回: 1 本から 3 本に)
      ctx.strokeStyle = '#D8434E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 392); ctx.lineTo(lx - 3, 399);
      ctx.moveTo(lx, 392); ctx.lineTo(lx, 400);
      ctx.moveTo(lx, 392); ctx.lineTo(lx + 3, 399);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5: 注連縄 (台の場所の上。よりみ・しで・鈴。字「供えた N」x1048〜1148 を避ける)
  // 第38回: 縄を稍たわませ (弧。真ん中 y≈307 で 字の上 y≈312 を隠さない)・
  //          房とより目を 縄の弧に沿って・しでを長くした
  function decorRope(ctx) {
    ctx.save();
    const P0 = [948, 302], P1 = [1098, 312], P2 = [1248, 302];
    const at = (t) => {
      const q = 1 - t;
      return [q * q * P0[0] + 2 * q * t * P1[0] + t * t * P2[0],
              q * q * P0[1] + 2 * q * t * P1[1] + t * t * P2[1]];
    };
    ctx.strokeStyle = '#C9A24B'; // 縄 (わらの金)
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(P0[0], P0[1]);
    ctx.quadraticCurveTo(P1[0], P1[1], P2[0], P2[1]);
    ctx.stroke();
    // 第46回: 縄の上つのつや (光は左上。縄が 丸く 光る)
    ctx.strokeStyle = 'rgba(255,236,170,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(P0[0], P0[1] - 2);
    ctx.quadraticCurveTo(P1[0], P1[1] - 2.5, P2[0], P2[1] - 2);
    ctx.stroke();
    // 第54回: 太い縄の端 (本物の注連縄の端は太い。両はしに丸い結び)
    ctx.fillStyle = '#C9A24B';
    ctx.strokeStyle = '#8A6A2E';
    ctx.lineWidth = 1.5;
    for (const [ex, ey] of [P0, P2]) {
      ctx.beginPath(); ctx.arc(ex, ey + 2, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // 第38回: 房 (縄のしたにさがる短い毛。真ん中の 字の所は避ける)
    ctx.strokeStyle = '#B08D3E';
    ctx.lineWidth = 1.5;
    for (let t = 0.06; t < 0.95; t += 0.055) {
      if (t > 0.40 && t < 0.60) continue;
      const [fx, fy] = at(t);
      ctx.beginPath(); ctx.moveTo(fx, fy + 3); ctx.lineTo(fx + 1.5, fy + 8); ctx.stroke();
    }
    // より目 (縄に沿った斜線。逆向きの 2 本でよったわら。第30回 の続き)
    ctx.strokeStyle = '#8A6A2E';
    ctx.lineWidth = 2;
    for (let t = 0.02; t < 0.99; t += 0.035) {
      const [mx, my] = at(t);
      ctx.beginPath(); ctx.moveTo(mx - 3, my - 4); ctx.lineTo(mx + 3, my + 4); ctx.stroke();
    }
    ctx.strokeStyle = '#A8843A';
    ctx.lineWidth = 1.5;
    for (let t = 0.03; t < 0.99; t += 0.035) {
      const [mx, my] = at(t);
      ctx.beginPath(); ctx.moveTo(mx + 3, my - 4); ctx.lineTo(mx - 3, my + 4); ctx.stroke();
    }
    // しで (第38回: 長いジグザグ。縄に吊るされている)
    shideStream(ctx, 1005, 308, 13, 52);
    shideStream(ctx, 1191, 308, 13, 52);
    for (const bx of [972, 1224]) {
      ctx.strokeStyle = '#8A6238'; // 紐
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx, 307); ctx.lineTo(bx, 313); ctx.stroke();
      ctx.fillStyle = '#E8B84B'; // 鈴
      ctx.strokeStyle = '#8A6A2E';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, 319, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 3, 321); ctx.lineTo(bx + 3, 321); ctx.stroke(); // 切り込み
    }
    ctx.restore();
  }

  // 6:門松 (台の真前の床。松と竹。足 x1010/x1176・板 y612〜626 の下にある)
  function decorKadomatsu(ctx) {
    ctx.save();
    ctx.fillStyle = '#B08D57'; // 藁の台
    ctx.strokeStyle = '#8A6A3E';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(1090, 692, 46, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 第30回: 小さい松を 1 本増やす (主松の左した。先に描いてうしろに)
    ctx.strokeStyle = '#6B4A2E';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(1052, 692); ctx.lineTo(1052, 672); ctx.stroke();
    pineCluster(ctx, 1052, 670, 0.5);
    ctx.strokeStyle = '#6B4A2E'; // 松の幹
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(1070, 692); ctx.lineTo(1070, 660); ctx.stroke();
    // 第30回: 幹の根にも赤い紙の帯 (門松の飾り)
    ctx.fillStyle = '#D8434E';
    ctx.fillRect(1064, 676, 12, 6);
    pineCluster(ctx, 1070, 658, 0.75);
    for (const [bx, top] of [[1108, 640], [1122, 648]]) {
      ctx.fillStyle = '#6E8B4E'; // 竹の筒
      ctx.strokeStyle = '#4E6B3E';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx - 3.5, top, 7, 692 - top);
      ctx.strokeRect(bx - 3.5, top, 7, 692 - top);
      for (let y = top + 12; y < 688; y += 16) { // 節
        ctx.beginPath(); ctx.moveTo(bx - 3.5, y); ctx.lineTo(bx + 3.5, y); ctx.stroke();
      }
    }
    // 第38回: 台のまわりの藁の縄 (門松の土台が「固く結ばれた」絵)
    ctx.strokeStyle = '#C9A24B';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(1090, 690, 40, 4, 0, 0, Math.PI); ctx.stroke();
    // 第38回: だいだい (橙 2 と葉。松と竹の間に 実を付ける。RULES.md 10「橙はよい」)
    ctx.fillStyle = '#4E6B3E'; // 葉
    ctx.beginPath(); ctx.ellipse(1080, 678, 4.5, 2.2, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1097, 680, 4.5, 2.2, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4E6B3E';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = '#E8963C'; // 橙
    ctx.beginPath(); ctx.arc(1084, 683, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(1093, 686, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5E7D4F'; // へた (小さい)
    ctx.beginPath(); ctx.arc(1084, 679.5, 1.2, 0, Math.PI * 2); ctx.fill();
    // 第54回: だいだい 3 つめ (門松の 実が 1 つ増える。竹 x1104.5 の手前)
    ctx.fillStyle = '#E8963C';
    ctx.strokeStyle = '#4E6B3E';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(1100, 675, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5E7D4F'; // へた
    ctx.beginPath(); ctx.arc(1100, 672.5, 1.1, 0, Math.PI * 2); ctx.fill();
    // 第46回: うろこ (金の紙の巻。門松の 古典の饰り。台の影も 足して 座る)
    ctx.fillStyle = 'rgba(90,58,34,0.14)';
    ctx.beginPath(); ctx.ellipse(1090, 696.5, 44, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#E8B84B';
    ctx.lineWidth = 2;
    for (const [ux, uy, ur] of [[1058, 693, 3.6], [1130, 694, 3.2]]) {
      ctx.beginPath(); ctx.arc(ux, uy, ur, 0.3, Math.PI * 1.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(ux + 0.5, uy, ur * 0.45, Math.PI, Math.PI * 2.4); ctx.stroke();
    }
    ctx.restore();
  }

  // ---- くっつく時の粉 8 粒 (RULES.md 8。粒の場所は main が持つ) ----
  function drawPowder(ctx, parts) {
    for (const p of parts) {
      // 第21回: うしろでしぼみながら消える (life0 があれば進物で半径を減らす)
      const k = p.life0 ? Math.max(0, Math.min(1, p.life / p.life0)) : 1;
      const a = Math.max(0, Math.min(1, p.life / 200));
      const r = p.r * (0.45 + 0.55 * k);
      ctx.save();
      ctx.fillStyle = p.color;
      // 第29回: 速い粒のうしろに短い尾を引く (速さの見える動き。うしろは薄く)
      // 第45回: 尾を 2 段にする — うしろほど細く薄くとがるしっぽ (滑らかな軌跡)
      const sp = Math.hypot(p.vx || 0, p.vy || 0);
      if (sp > 60) {
        const tx = -p.vx / sp, ty = -p.vy / sp;
        ctx.globalAlpha = a * 0.35;
        ctx.beginPath();
        ctx.arc(p.x + tx * r * 2.2, p.y + ty * r * 2.2, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = a * 0.18;
        ctx.beginPath();
        ctx.arc(p.x + tx * r * 3.6, p.y + ty * r * 3.6, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // ---- 粉の雲の輪 (第21回)。くっついた場所で拡大してうしろで消える (絵だけ) ----
  function drawPuff(ctx, x, y, r, a) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.fillStyle = '#FFF8EC';
    ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---- 終わりのはずみ: 着地の インパクトの 輪 (第95回・10 周目) ----
  // もちが 着く と 床 (接触点) を うすい 茶の 輪が 広がる (粉 drawPuff より
  // 稍 広め・うすく・横に 平たい 楕円)。着地の「重さ」を 粉と一緒に 伝える。
  // 絵だけで、getState と 物理は 変えない。scale(1, 0.32) で 床に 沿った 形に
  // (点検の stub は scale と arc を 記録するので 測れる)。
  function drawRipple(ctx, x, y, r, a) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.strokeStyle = '#5A3A22';
    ctx.lineWidth = 2.5;
    ctx.translate(x, y);
    ctx.scale(1, 0.32);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // ---- 粉の雲 (第61回・6 周目): 粉の雲の輪は 丸い輪 1 つではなく,
  // 本体 + 小さい房 3 つ (左・右・上) の やわらかな 粉の雲。房は 本体の半径の
  // 割合で 置くので, 拡大すると 一緒に 広がる (空気が 抜ける 絵)。
  // うしろの 房ほど うすく (混色で 奥行き)。白は alpha ≤0.20 の うち —
  // 重なり所でも 布 (152) と 混ざって 235 に 届かない (白 ≤30% の 内)。
  // 描画だけで, 物理と getState は 変えない
  function drawPuffCloud(ctx, x, y, r, a) {
    ctx.save();
    ctx.fillStyle = '#FFF8EC';
    ctx.translate(x, y);
    const lobes = [
      [0, 0, 1, 1],          // 本体 (輪の 半径と 濃さは そのまま)
      [-0.66, 0.14, 0.60, 0.8], // 左の房 (稍下)
      [0.62, 0.05, 0.55, 0.7],  // 右の房
      [0.08, -0.58, 0.48, 0.6], // 上の房 (上へ 抜ける 方向)
    ];
    for (const [ox, oy, rr, aa] of lobes) {
      ctx.globalAlpha = Math.max(0, Math.min(1, a * aa));
      ctx.beginPath();
      ctx.arc(ox * r, oy * r, rr * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- くっついた粉が新しいもちにまとう (第69回・7 周目。絵だけ) ----
  // 散る粉 8 粒 (RULES.md 8) と 雲の輪 は そのままで、新しくできたもちの
  // 表面に 粉の点 6 つが稍ついて、稍沈んで (settle)、うしろで消える —
  // 「ぷにん、と 粉被り」の絵。点は id から 決定的に 置くので、同じもちでは
  // 同じ形 (点検でも 測れる)。転がると 模様と 一緒に 回る (angle で 回す)。
  // 白は alpha ≤0.55 の うち・点は 円の 内側 (0.70r + 点の半径 < r) に 収まる。
  // 描画だけで、物理と getState は 変えない
  function dustRand(id, i) {
    let h = (Math.imul(id + 1, 2654435761) ^ Math.imul(i + 1, 40503)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function drawMochiDust(ctx, x, y, r, angle, id, k) {
    const kk = Math.max(0, Math.min(1, k));
    const settle = 5 * (1 - kk); // 粉が稍 沈む (うしろほど下へ)
    for (let i = 0; i < 6; i++) {
      const h1 = dustRand(id, i * 2);
      const h2 = dustRand(id, i * 2 + 1);
      const a0 = (i / 6) * Math.PI * 2 + (h1 - 0.5) * 0.9 + (angle || 0);
      const dist = (0.30 + 0.40 * h2) * r;
      const pr = 1.5 + 1.7 * h1; // 1.5〜3.2 px
      ctx.save();
      ctx.globalAlpha = 0.55 * kk;
      ctx.fillStyle = i % 2 ? '#FFF8EC' : '#F4EFE3';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a0) * dist, y + Math.sin(a0) * dist + settle, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---- 紙ふぶき (RULES.md 8 の鏡もち。40 粒を main が持つ) ----
  function drawConfetti(ctx, parts) {
    for (const c of parts) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot || 0);
      ctx.globalAlpha = Math.max(0, Math.min(1, c.life / 400));
      ctx.fillStyle = c.color;
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
  }

  // ---- おしながき (RULES.md 1: 左 x24〜340・y150〜700) ----
  // 縦 5 × 横 2 の四角い札。札ごとに名前と小さい絵。丸く並べない・矢印でつなげない。
  const MENU = { x: 24, y: 150, w: 316, h: 550 };

  function drawMenu(ctx) {
    const cw = (MENU.w - 8) / 2;        // 札の幅 154 (はこま 8)
    const ch = (MENU.h - 4 * 10) / 5;   // 札の高さ 102 (たてま 10)
    for (let stage = 1; stage <= 10; stage++) {
      const i = stage - 1;
      const col = i % 2, row = (i / 2) | 0;
      const x = MENU.x + col * (cw + 8);
      const y = MENU.y + row * (ch + 10);
      ctx.save();
      // 札 (木の色。白ではない — 白 ≤30% をこわさない)
      ctx.fillStyle = C.wood;
      ctx.strokeStyle = C.woodLn;
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeRect(x, y, cw, ch);
      // 小さい絵 (半径 20。模様は円の内に収まる)
      drawMochi(ctx, stage, x + cw / 2, y + 38, 20, 0);
      // 名前 (22px 以上。札の内に収める)
      text(ctx, NAMES[stage], x + cw / 2, y + 80, 22, 'center');
      ctx.restore();
    }
  }

  // ---- 次のもち (右上 x940〜1256・y20〜230。RULES.md 1) ----
  function drawNext(ctx, stage) {
    const x = 940, y = 20, w = 316, h = 210;
    ctx.save();
    // 木の札
    ctx.fillStyle = C.wood;
    ctx.strokeStyle = C.woodLn;
    ctx.lineWidth = 3;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    // 中の紙
    ctx.fillStyle = C.paper;
    ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
    text(ctx, '次のもち', x + w / 2, y + 34, 24, 'center');
    // 見せるもち (落ちてくる種類は最大 5 番・半径 45)
    drawMochi(ctx, stage, x + w / 2, y + 128, RADII[stage], 0);
    ctx.restore();
  }

  // ---- 字 (丸みのある太い字・ふちの線) ----
  // scale: 省略可。(x,y) を中心に稍 大きくはねる時の倍率 (第42回: 残りの秒の 字用)。
  // 移動は fillText の引数のままなので、点検の stub (x を記録する) でも測れる
  function text(ctx, str, x, y, size, align, color, scale) {
    ctx.save();
    if (scale && scale !== 1) {
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.translate(-x, -y);
    }
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 8);
    ctx.strokeStyle = 'rgba(255,248,236,0.9)'; // うすいふち
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color || C.ink;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  // ---- 「N れんぞく」の小さい札 (第68回) ----
  // 2-play20.png で「2 れんぞく」が 濃い茶のみたらしもちの上にのって 読みにくかった。
  // 字 #8A4A22 (明るさ ~85) と もち (~113)・たれ (~60) の差は 60 未満で ART.md の
  // 「字と、その後ろの明るさの差 60 以上」を満たさない。札 (木 #C89B6A・明るさ ~161)
  // を字の下に引いて、字は札の上に — おしながきの札と同じ絵の言葉で 読めるようにする。
  function tagWidth(str, size) {
    let w = 0;
    for (const ch of str) {
      const c = ch.codePointAt(0);
      if (c === 32) w += 0.4;        // 空白
      else if (c < 0x2e00) w += 0.62; // 数字・らてん
      else w += 1.0;                  // 漢字・かな
    }
    return w * size;
  }
  function drawChainTag(ctx, str, x, y, size) {
    const w = tagWidth(str, size) + 20;
    const h = size + 14;
    ctx.save();
    ctx.fillStyle = C.wood;
    ctx.strokeStyle = C.woodLn;
    ctx.lineWidth = 2;
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }

  // ---- 始めの画面 (title)。遊びの画面と同じ明るい縁側の上に、
  //      名前と 遊び方 2 行と 始める合図 (第15回) ----
  function drawTitle(ctx) {
    drawBackground(ctx);
    // 名前
    text(ctx, 'ころころ鏡もち', W / 2, 230, 84, 'center');
    // 遊び方 2 行 (22px 以上。ART.md)
    text(ctx, '上からもちをおとそう', W / 2, 330, 28, 'center');
    text(ctx, 'おなじばんごうがくっついて、鏡もちになろう', W / 2, 378, 28, 'center');
    // 始める合図 (Enter かクリック。RULES.md 2)
    text(ctx, 'Enter で始まる', W / 2, 470, 40, 'center', '#8A4A22');
    text(ctx, 'クリックでもはじめるよ', W / 2, 530, 24, 'center');
  }

  return {
    W, H, BOX, WALL_T, WALL_TOP, LINE0, DROP_Y, RADII, NAMES, C, FONT,
    fit, drawBackground, drawBox, drawFloorShadow, drawGuide, drawSpatula, drawMochi, text, drawTitle, drawNext, drawMenu, drawChainTag,
    drawDangerLine, drawGameOver, STAND_SLOTS, standSlot, drawStand, drawStandBack, drawStandDecor, drawConfetti, drawPowder, drawPuff, drawPuffCloud, drawMochiDust, drawRipple,
  };
})();