// HUD と群れの頭の上の人数表示。
import * as THREE from 'three';
import { drawTitleLogo } from './logo.js';
import { startSoldiers } from './shop.js';

function drawCount(canvas, n, mood) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);
  // 字の背后的にやわらかい白い光 (3 周目): 空でも綿毛の上でも木陰でも読める。
  // 中心も白くしない (ART の白飛び防止・alpha は 0.55 まで)。
  const glow = g.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, W * 0.48);
  glow.addColorStop(0, 'rgba(255,255,255,0.55)');
  glow.addColorStop(0.65, 'rgba(255,255,255,0.28)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  // 丸みのある太い字・濃い 2 重ふち (ART)。どの明るさの背景でも読める。
  g.font = 'bold 210px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 54;
  g.strokeStyle = '#0b1526';
  g.strokeText(String(n), W / 2, H / 2 + 10);
  g.lineWidth = 24;
  g.strokeStyle = mood === 'down' ? '#7a1622' : '#274a6d';
  g.strokeText(String(n), W / 2, H / 2 + 10);
  // 減った時は赤い字 (ART「減る時は赤い字」)
  g.fillStyle = mood === 'down' ? '#ff6f6f' : '#ffffff';
  g.fillText(String(n), W / 2, H / 2 + 10);
}

export function createUI(scene) {
  const $ = (id) => document.getElementById(id);
  const overlays = { title: $('title'), intro: $('intro'), over: $('over'), clear: $('clear'), paused: $('paused'), victory: $('victory') };
  const introStage = $('introStage');
  const introName = $('introName');
  const clearTitle = $('clearTitle');
  const clearKills = $('clearKills');
  const clearSoldiers = $('clearSoldiers');
  const clearCoins = $('clearCoins');
  const overStage = $('overStage');
  const overKills = $('overKills');
  const overCoins = $('overCoins');
  const vicStage = $('vicStage');
  const vicKills = $('vicKills');
  const vicSoldiers = $('vicSoldiers');
  const vicCoins = $('vicCoins');
  const victoryFluff = $('victoryFluff');
  const introShop = $('introShop');
  const shopCoins = $('shopCoins');
  const shopPriceStart = $('priceStart');
  const shopPricePower = $('pricePower');
  const shopBuyStart = $('buyStart');
  const shopBuyPower = $('buyPower');
  const shopBuyStartName = $('buyStartName');
  const shopBuyPowerName = $('buyPowerName');
  const hud = $('hud');
  const hudStage = $('hudStage');
  const hudStageName = $('hudStageName');
  const hudCoins = $('hudCoins');
  const hudRight = $('hudRight');
  const progressFill = $('progressFill');
  const progressMark = $('progressMark');
  const bossBar = $('bossBar');
  const bossName = $('bossName');
  const bossFill = $('bossFill');

  // タイトルの題字の飾り (js/logo.js・1 回だけ描く)
  const logoCanvas = $('titleLogo');
  if (logoCanvas) drawTitleLogo(logoCanvas);

  function showOverlay(name) {
    for (const key of Object.keys(overlays)) {
      overlays[key].classList.toggle('hidden', key !== name);
    }
    if (name !== 'victory') stopFluff();   // 勝ちの綿毛は勝ちの画面だけで回す
  }

  // 動きのある表示 (I24): アニメーションを最初からやり直してはねて現れる
  function replay(el, cls) {
    if (!el || !el.classList) return;
    el.classList.remove(cls);
    void el.offsetWidth;   // リフローを挟んでアニメーションをやり直させる
    el.classList.add(cls);
  }

  // 数字を 0 から数え上げる (動きのある大きな表示)。rAF が無い環境では即座に。
  // 2 周目 (I24): 札のはねる順 (delay) に揃えて数え上げ、終わった時に 1 回 はねる。
  const counters = new Map();
  function popNum(el) {
    if (!el || !el.classList) return;
    replay(el, 'numPop');
    if (typeof setTimeout === 'function') {
      setTimeout(() => { if (el.classList) el.classList.remove('numPop'); }, 600);
    }
  }
  function countTo(el, target, delay) {
    if (!el) return;
    const to = Number.isFinite(target) ? target : 0;
    const prev = counters.get(el);
    if (prev !== undefined) cancelAnimationFrame(prev);
    counters.delete(el);
    if (typeof requestAnimationFrame !== 'function') {
      el.textContent = String(to);
      popNum(el);
      return;
    }
    const t0 = performance.now() + (delay || 0);
    const step = (now) => {
      if (now < t0) { counters.set(el, requestAnimationFrame(step)); return; }
      const k = Math.min(1, (now - t0) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(to * e));
      if (k < 1) counters.set(el, requestAnimationFrame(step));
      else { counters.delete(el); popNum(el); }
    };
    counters.set(el, requestAnimationFrame(step));
  }

  function setHudVisible(v) { hud.classList.toggle('hidden', !v); }

  // 面の始め: 面の番号と面の名前を大きくはねて出す (I24)
  // 3 周目: 面の名前は 1 文字ずつ遅らしてはねる (js/ui.js が span に分ける)。
  // span を作れない環境 (node の古い stub) は従来どおり 1 回ではねる。
  function setIntroStage(n, name) {
    introStage.textContent = n + 'め';
    replay(introStage, 'bigPop');
    setIntroName(name || '');
  }
  function setIntroName(s) {
    if (!introName) return;
    let probe = null;
    try { probe = document.createElement('span'); } catch { probe = null; }
    if (!probe || !probe.style || typeof introName.appendChild !== 'function') {
      introName.textContent = s;
      replay(introName, 'bigPop');
      return;
    }
    introName.textContent = '';
    for (let i = 0; i < s.length; i++) {
      const sp = document.createElement('span');
      sp.className = 'ltr';
      sp.textContent = s[i];
      sp.style.animationDelay = (i * 0.06).toFixed(2) + 's';
      introName.appendChild(sp);
    }
  }

  function setClearStage(n) { clearTitle.textContent = n + '面 おわり!'; }

  // 面の終わり: 面の名前・倒した数・残りの人数・もらったコインを
  // 大きな札ではねて出し、数字は数え上げる (I24)
  function setClearStats(s) {
    clearTitle.textContent = s.stage + '面 ' + s.name + ' おわり!';
    replay(clearTitle, 'bigPop');
    replayChips(clearTitle.nextElementSibling);
    // 札が順にはねる (0 / 0.12 / 0.24 秒) のに揃えて数え上げる (2 周目)
    countTo(clearKills, s.kills, 0);
    countTo(clearSoldiers, s.soldiers, 120);
    countTo(clearCoins, s.coins, 240);
  }

  // 負けの画面: 面の名前と 倒した数・もらったコインを大きくはねて出す (I24)
  function setOverStats(s) {
    if (overStage && s.name) {
      overStage.textContent = (s.stage || '') + '面 ' + s.name;
      replay(overStage, 'bigPop');
    }
    replayChips(overKills.parentElement && overKills.parentElement.parentElement);
    countTo(overKills, s.kills, 0);
    countTo(overCoins, s.coins, 120);
  }

  // 勝ちの画面: 面の名前・倒した数 (通算)・残りの人数・コイン + 綿毛が舞う (I24)
  function setVictoryStats(s) {
    if (vicStage && s.name) {
      vicStage.textContent = (s.stage || 5) + '面 ' + s.name + ' すべて クリア';
      replay(vicStage, 'bigPop');
    }
    replayChips(vicKills.parentElement && vicKills.parentElement.parentElement);
    countTo(vicKills, s.kills, 0);
    countTo(vicSoldiers, s.soldiers, 120);
    countTo(vicCoins, s.coins, 240);
    startFluff();
  }

  function replayChips(row) {
    if (!row || !row.children) return;
    for (const chip of row.children) replay(chip, 'statChip');
  }

  // 面の始め: 店で買った強さ (始めの人数と弾の強さ) を出す (I11 2 周目)
  function setIntroShop(soldiers, power) {
    if (introShop) introShop.textContent = '始めの人数 ' + soldiers + ' 人 ・ 弾の強さ Lv.' + power;
  }

  // 店の表示 (コイン・2 つのボタンの「今の値 → 買後の値」と値段と効き目・買えるか)。
  // bought: 'start' / 'power' の時、買ったボタンとコイン札がはねる (I11 2 周目)。
  // 4 周目: 買えない時は値段の後に「M コイン足りない」を足す (灰色のボタンだけでは
  // 「なぜ買えないか」が伝わらない)。足りない数は CSS で赤くする。
  function priceText(price, coins) {
    return coins < price ? price + 'コイン · ' + (price - coins) + ' コイン足りない'
      : price + 'コイン';
  }
  function setShop(state, bought) {
    shopCoins.textContent = 'コイン ' + state.coins;
    shopBuyStartName.textContent = '1 始めの人数 ' + startSoldiers(state.startLevel) +
      ' → ' + startSoldiers(state.startLevel + 1) + ' 人';
    shopBuyPowerName.textContent = '2 弾の強さ ' + state.powerLevel + ' → ' + (state.powerLevel + 1);
    shopPriceStart.textContent = priceText(state.priceStart, state.coins);
    shopPricePower.textContent = priceText(state.pricePower, state.coins);
    shopBuyStart.classList.toggle('cant', state.coins < state.priceStart);
    shopBuyPower.classList.toggle('cant', state.coins < state.pricePower);
    if (bought === 'start') { replay(shopBuyStart, 'buyPop'); replay(shopCoins, 'buyPop'); }
    if (bought === 'power') { replay(shopBuyPower, 'buyPop'); replay(shopCoins, 'buyPop'); }
  }

  // 大ボスの体力の帯 (画面上部)
  function setBossVisible(v) {
    bossBar.classList.toggle('hidden', !v);
    // 回 136: ボス戦の帯と同じ切り替えで数字も脇に寄せる (setBossFocus と同じ口)
    bossFocusTarget = v ? 1 : 0;
  }
  function setBossName(name) { bossName.textContent = name; }
  let lastDanger = null;
  function setBossHp(frac) {
    const f = Math.max(0, Math.min(1, frac));
    bossFill.style.width = (f * 100).toFixed(1) + '%';
    // 半分以下で帯が脈打つ (5 めの enrage と同じ閾値・3 周目)。
    // 変わった時だけクラスを差し替える (毎コマの classList 書きを無くす・I15)。
    const danger = f <= 0.5;
    if (danger !== lastDanger) {
      lastDanger = danger;
      bossFill.classList.toggle('danger', danger);
    }
  }

  // 面の札の其中的な面の名前 (3 周目): 変わった時だけ書く
  let lastStageName = '';
  function setStageName(name) {
    const s = name || '';
    if (s === lastStageName) return;
    lastStageName = s;
    if (hudStageName) hudStageName.textContent = s;
  }

  // 毎コマの新しい物の確保を無くす (I15): 值が変わった時だけ DOM を書く
  let lastStage = -1, lastCoins = -1, lastProg = -1, lastCoinPop = -1e9;
  function updateHUD(state) {
    if (state.stage !== lastStage) {
      lastStage = state.stage;
      hudStage.textContent = String(state.stage);
    }
    if (state.coins !== lastCoins) {
      // 敵を倒してコインが入った時、コイン札が小さくはねる (I11 2 周目)。
      // 連打しないよう 0.4 秒に 1 回まで (毎コマのリフローを無くす・I15 の発想)。
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      if (lastCoins >= 0 && state.coins > lastCoins && now - lastCoinPop > 400) {
        lastCoinPop = now;
        replay(hudRight, 'coinPop');
      }
      lastCoins = state.coins;
      hudCoins.textContent = String(state.coins);
    }
    const prog = Math.min(100, (state.distance / state.stageLength) * 100);
    const pr = Math.round(prog * 10) / 10;
    if (pr !== lastProg) {
      lastProg = pr;
      progressFill.style.width = pr.toFixed(1) + '%';
      // 帯の先の綿毛の目印も同じ値で動かす (3 周目)
      if (progressMark) progressMark.style.left = pr.toFixed(1) + '%';
    }
  }

  // 群れの頭の上の人数 (大きな数字・はねる)
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 320;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.scale.set(4.6, 2.3, 1);
  sprite.renderOrder = 10;
  scene.add(sprite);

  let pulse = 0;
  let lastN = -1;
  // ボス戦の数字 (回 136): 群れの真ん前の大きな数字は、うしろの大王の
  // 体をおおって「頭だけが見える」原因だった (点検の見えている割合 2〜5 面
  // 16〜28%)。ボス戦では数字を縮めて低く下げて、大王の領域を空ける。
  let bossFocus = 0, bossFocusTarget = 0;

  // 増える瞬間の 2 周目 (I05): 数字その物が古い値から新しい値へ数え上がる。
  // はねるだけでなく「40 が 1200 まで駆け上がる」を見せる (0.6 秒の easeOut)。
  let animFrom = -1, animTo = -1, animT = 0, animMood = '';
  let animShown = -1;   // 今 canvas に描いている数 (テストの口にもする)
  const ANIM_DUR = 0.6;

  // mood: 'up' (門で増えた) / 'down' (減った・赤字) / な し (ふつう)
  function set(n, mood) {
    if (n === lastN && !mood) return;
    if (mood === 'up' || mood === 'down') {
      // 途中から又呼ばれたら (例: 巨人で削られながら門) 描いている数から数え直す
      animFrom = animShown >= 0 ? animShown : (lastN < 0 ? n : lastN);
      animTo = n;
      animT = 0;
      animMood = mood;
      animShown = animFrom;
      drawCount(canvas, animShown, mood);
    } else {
      // ふつうの増減は読み上げを打ち切って即反映 (animation を残さない)
      animFrom = animTo = animShown = n;
      animT = ANIM_DUR;
      drawCount(canvas, n, mood);
    }
    lastN = n;
    tex.needsUpdate = true;
    // 門の時は大きくはねる (ART「人数の数字が大きくはねる」・2 周目は一段大きく)
    pulse = Math.min(2.0, pulse + (mood === 'up' ? 1.6 : mood === 'down' ? 1.7 : 1));
  }

  function update(dt, squadX, squadZ) {
    pulse = Math.max(0, pulse - dt * 2.6);
    // 数字の読み上げ: 古い値から新しい値へ easeOut で数え上がる
    if (animShown !== animTo && animT < ANIM_DUR) {
      animT = Math.min(ANIM_DUR, animT + dt);
      const k = animT / ANIM_DUR;
      const e = 1 - Math.pow(1 - k, 3);
      const shown = Math.round(animFrom + (animTo - animFrom) * e);
      if (shown !== animShown) {
        animShown = shown;
        drawCount(canvas, shown, animMood);
        tex.needsUpdate = true;
      }
    }
    // ボス戦の寄りは滑らかに (面の切り替えで数字がパッタリ変らない)
    bossFocus += (bossFocusTarget - bossFocus) * Math.min(1, dt * 5);
    const k = 1 + pulse * 0.55;
    const fs = 1 - 0.42 * bossFocus;   // 縮む量 (1 → 0.58)
    sprite.scale.set(4.6 * k * fs, 2.3 * k * fs, 1);
    sprite.position.set(squadX, 2.7 - 1.0 * bossFocus + pulse * 0.5, squadZ);
  }

  // タイトル画面では数字を隠す (4 周目: 題字の垂れ幕と重ならないように)。
  // 面の始め (intro) と遊ぶ画面では出す。
  function setVisible(on) { sprite.visible = on; }

  // ボス戦の目込み (回 136): true で数字は縮んで低く、false で usual。
  function setBossFocus(on) { bossFocusTarget = on ? 1 : 0; }

  // 勝ちの画面の綿毛 (2D canvas・ART「勝ちの画面は綿毛が舞う」)。
  // 粒は数を決めて使い回し (I15)。rAF が無い環境 (node の試し) では何もしない。
  // 2 周目 (I24): 粒を 3 段の奥行き (遠=小さく遅く薄い / 手前=大きく速く濃い) に分け、
  // のろのろする風 (全体 drift) を足して「舞う」を深くする。粒は使い回し (I15)。
  // 3 周目: 粒を 64 → 84 に増やし、にこにこする突風 (gust) を足す。
  const FLUFF_N = 84;
  const fluff = [];
  let fluffRAF = 0;
  let fluffLast = 0;
  function fluffSeed(f, anywhere) {
    const L = f.layer;   // 0 遠 / 1 中 / 2 手前
    f.x = Math.random() * 1280;
    f.y = anywhere ? Math.random() * 760 - 20 : 760 + Math.random() * 60;
    f.r = L === 0 ? 5 + Math.random() * 4 : L === 1 ? 9 + Math.random() * 6 : 15 + Math.random() * 8;
    f.sp = L === 0 ? 16 + Math.random() * 10 : L === 1 ? 26 + Math.random() * 16 : 42 + Math.random() * 20;
    f.sw = L === 0 ? 8 + Math.random() * 8 : L === 1 ? 14 + Math.random() * 12 : 20 + Math.random() * 16;
    f.a = L === 0 ? 0.45 : L === 1 ? 0.7 : 0.9;
    f.lw = L === 0 ? 1 : L === 1 ? 1.6 : 2.2;
    f.ph = Math.random() * 6.28;
    f.rot = Math.random() * 6.28;
    f.spin = (Math.random() - 0.5) * 1.2;
  }
  for (let i = 0; i < FLUFF_N; i++) {
    const f = { layer: i % 3 };
    fluffSeed(f, true);
    fluff.push(f);
  }
  function drawFluff(g, t) {
    g.clearRect(0, 0, 1280, 720);
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.fillStyle = '#f7f4ea';
    for (const f of fluff) {
      g.save();
      g.globalAlpha = f.a;
      g.lineWidth = f.lw;
      g.translate(f.x, f.y);
      g.rotate(f.rot + Math.sin(t * 0.7 + f.ph) * 0.3);
      g.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.283;
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * f.r, Math.sin(a) * f.r);
      }
      g.stroke();
      g.beginPath();
      g.arc(0, 0, f.r * 0.22, 0, 6.283);
      g.fill();
      g.restore();
    }
  }
  function fluffFrame(now) {
    const t = now / 1000;
    const dt = fluffLast ? Math.min(0.05, t - fluffLast) : 0.016;
    fluffLast = t;
    // のろのろする風: 右へ流れ、ゆっくり強さが変わる (舞い続ける)。
    // 3 周目: 時折 stronger な突風が吹いて、一斉に右へ流れる (舞いの深さ)。
    const gust = Math.pow(Math.max(0, Math.sin(t * 0.21 + 1.7)), 3) * 30;
    const wind = 6 + Math.sin(t * 0.17) * 6 + gust;
    for (const f of fluff) {
      f.y -= f.sp * dt;
      f.x += (Math.sin(t * 0.8 + f.ph) * f.sw + wind) * dt;
      f.rot += f.spin * dt;
      if (f.y < -30 || f.x < -40 || f.x > 1320) fluffSeed(f, false);
    }
    const g = victoryFluff && victoryFluff.getContext ? victoryFluff.getContext('2d') : null;
    if (g) drawFluff(g, t);
    fluffRAF = requestAnimationFrame(fluffFrame);
  }
  function startFluff() {
    if (!victoryFluff || typeof requestAnimationFrame !== 'function') return;
    stopFluff();
    fluffLast = 0;
    fluffRAF = requestAnimationFrame(fluffFrame);
  }
  function stopFluff() {
    if (fluffRAF && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(fluffRAF);
    fluffRAF = 0;
  }

  return { showOverlay, setHudVisible, setIntroStage, setIntroShop, setClearStage, setClearStats,
    setOverStats, setVictoryStats, setShop, setBossVisible, setBossName, setBossHp, setStageName,
    updateHUD,
    countSprite: {
      set, update, setVisible, setBossFocus,
      getShown: () => animShown,
      getBossFocus: () => bossFocus,
      getSprite: () => sprite,
    } };
}