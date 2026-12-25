// hud.js — HUD の更新と小さな地図
// 回 13: HUD を作り直した。深い紺の半透明の地 (style.css の .hud-panel) に橙の文字。
// 地図は "見えている敵" だけを出す: 視野角 + 視線 (レイキャスト) で視認した敵だけ表示し、
// 見失っても 1.8 秒だけ残像として薄く残す (ちらつき防止 + "直前に見えた" の読み)。
// 回 54 (I12 2 周目): 照準は spread で開く / 体力は "失った分が赤橙で残る" 幽霊帯 /
// 弾は 30 本の刻み / タイマーは進みの帯 / 地図は格子 + 高さによる陰影 + 枠と角マーク + N +
// 敵の向き。遊び (hit スキャン・視認の判定) は変えない。
import * as THREE from 'three';
import { MAP_HALF } from './world.js';
import { toneHex } from './textures.js';

const $ = (id) => document.getElementById(id);

// 地図の "見えている" の判定 (回 13)
const MM_FOV_COS = Math.cos(60 * Math.PI / 180); // 視野 ±60° (水平)
const MM_MEMORY = 1.8;   // 秒: 見失ってから残像が消える時間
const MM_CONE = 0.9;     // rad: 地図に描く見晴らしの扇形 (±51.6°)

// ---- 撃たれた方角の表示 (回 32 / I30 → 回 72 の 2 周目) ----
// 弧は "今向いている方" (画面の上) を 0 とする相対角で回す。右が正 (時計回り)。
// forward = (-sin yaw, -cos yaw) / right = (cos yaw, -sin yaw) は player.js の
// camera.rotation (YXZ, y = yaw) と移動計算 (applyAxisAngle) と同じ向き。
// 2 周目: 4 本のスロットを重ねる (同時に撃たれた方角を複数読める)。
// s.yaw / s.px / s.pz が渡されている間は、弧が毎フレーム "撃った方" へ追従する
// (視点回しや移動でも指し続ける)。追従できない時は被弾時の角度で固定 (従来どおり)。
export function relAngleRad(yaw, fx, fz, px, pz){
  const dx = fx - px, dz = fz - pz;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const fwd = dx * -s + dz * -c;   // forward との内積
  const rgt = dx * c + dz * -s;    // right との内積
  return Math.atan2(rgt, fwd);
}
const DIR_TIME = 1.2;    // 秒: 方角の弧が消える時間 (被弾ビネット 0.35s より長く "方角を読める" 間)
const DIR_SLOTS = 4;     // 同時表示する弧の本数 (回 72)
const DIR_HOLD = 0.2;    // フェードの "全輝度保持" 部分 (進行の 20%。当たり印と同じ読み)
const GO_TIME = 0.7;     // 秒: "開始!" の表示時間 (回 55)。CSS の goPop (.7s forwards) と同じ長さにする

export class Hud {
  constructor(){
    this.root = $('hud');
    this.hpBar = $('hp-bar');
    this.hpText = $('hp-text');
    this.ammoMag = $('ammo-mag');
    this.ammoReserve = $('ammo-reserve');
    this.ammoEmpty = $('ammo-empty');
    this.reloadWrap = $('reload-bar-wrap');
    this.reloadBar = $('reload-bar');
    this.timerText = $('timer-text');
    this.pipsPlayer = $('score-pips-player');
    this.pipsBots = $('score-pips-bots');
    this.hitmarker = $('hitmarker');
    this.vignette = $('damage-vignette');
    this.abilityRow = $('ability-row');
    this.abilityCd = $('ability-cd');
    this.abilityCdText = $('ability-cd-text');
    this.dashLines = $('dash-lines');
    this.botsAliveEl = $('bots-alive');
    this.botsAliveCount = $('bots-alive-count');
    this.countdownEl = $('countdown');
    this.countdownLabel = $('countdown-label'); // ラウンドラベル (回 55)
    this.healFlash = $('heal-flash');
    this.minimap = $('minimap');
    this.mmCtx = this.minimap.getContext('2d');
    // 回 54 の新しい表示要素
    this.chTop = $('ch-top');
    this.chBottom = $('ch-bottom');
    this.chLeft = $('ch-left');
    this.chRight = $('ch-right');
    this.hpGhost = $('hp-ghost');
    this.ammoTicks = $('ammo-ticks');
    this.timerBarWrap = $('timer-bar-wrap');
    this.timerBar = $('timer-bar');
    this._ticks = [];
    this._buildTicks();
    // 幽霊帯 / 照準の広がり / 刻み / 進み帯の状態 (回 54)
    this._ghost = 100;
    this._ghostHold = 0;
    this._lastHp = 100;
    this._lastGhostW = -1;
    this._lastAmmo = -1;
    this._lastSpreadPx = -1;
    this._lastTimerPct = -1;
    this.hitmarkerT = 0;
    this.hitmarkerMax = 0.12;
    this.hitmarkerKill = false;
    this.goT = 0;         // "開始!" の残り時間 (回 55)。0 のあいだは非表示
    this.vignetteT = 0;
    // 方角の弧 (回 32 → 72 の 2 周目): 4 スロット重ね。各スロットは
    // { el, t (残り秒), a (相対角 rad), fx/fz (撃った方の世界座標・追従用) }。
    // 角度は追従できる時は毎フレーム書き直し、できない時は被弾時のまま。
    // opacity は "20% 保持 → smoothstep で溶ける" (回 52 の当たり印と同じ読み)。
    this._dirs = [];
    for (let i = 0; i < DIR_SLOTS; i++){
      this._dirs.push({ el: $('damage-dir-' + i), t: 0, a: 0, fx: null, fz: null });
    }
    this._lastTimerStr = '';
    this._lastEmptyTxt = '';
    this._lastCdTxt = '';
    this._lastDashFx = -1;
    // 回 62 (I20 2 周目): "クールダウン中だったか" の記憶。ends で ready パルスに使う
    this._wasCooling = false;
    // 地図の視認用 (回 13)
    this._ray = new THREE.Raycaster();
    this._eye = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._dirH = new THREE.Vector3();
    this._to = new THREE.Vector3();
    this._seen = [];   // ボットごとの視認残像 0..1
    this._buildPips();
  }

  // 弾倉の刻み 30 本 (回 54)。className だけ毎発書くので、弾が変わった時だけ呼ぶ。
  _buildTicks(){
    for (let i = 0; i < 30; i++){
      const t = document.createElement('div');
      t.className = 'tick';
      this.ammoTicks.appendChild(t);
      this._ticks.push(t);
    }
  }

  _buildPips(){
    for (let i = 0; i < 5; i++){
      const a = document.createElement('div'); a.className = 'pip';
      const b = document.createElement('div'); b.className = 'pip';
      this.pipsPlayer.appendChild(a);
      this.pipsBots.appendChild(b);
    }
  }

  show(){ this.root.classList.remove('hidden'); }
  hide(){ this.root.classList.add('hidden'); }

  // 数え (回 14): 画面中央に 3・2・1 を出す。n>0 で数字、n<=0 で隠す。
  // 数字が変わるたびに pop アニメをやり直す (main.js/flow.js は数字ごとに 1 回だけ呼ぶ)。
  // 回 55 (I13 2 周目): 数字の上に "ラウンド N" のラベルも出す (round 省略時は従来どおり)。
  // n<=0 では "開始!" (showGo) もまとめて消す (ラウンド終了時の安全装置と同じ写法)。
  setCountdown(n, round){
    if (n > 0){
      this.countdownEl.textContent = n;
      this.countdownEl.classList.remove('hidden');
      this.countdownEl.classList.remove('pop');
      void this.countdownEl.offsetWidth; // リフローを強制してアニメを再開させる
      this.countdownEl.classList.add('pop');
      if (round){
        this.countdownLabel.textContent = 'ラウンド ' + round;
        this.countdownLabel.classList.remove('hidden');
        this.countdownLabel.classList.remove('pop');
        void this.countdownLabel.offsetWidth;
        this.countdownLabel.classList.add('pop');
      }
    } else {
      this.countdownEl.classList.add('hidden');
      this.countdownEl.classList.remove('pop');
      this.countdownEl.classList.remove('go');
      this.goT = 0;
      this.countdownLabel.classList.add('hidden');
      this.countdownLabel.classList.remove('pop');
    }
  }

  // "開始!" の表示 (回 55 / I13 2 周目): 数えの終わり (flow.js の stepCountdown) で 1 回呼ぶ。
  // 従来は数字が "消える" だけだったが、はじけて現れて溶ける表示で "開始" を読ませる。
  // 消える時間は update() の goT が数える (CSS の goPop .7s forwards と同じ長さ)。
  showGo(){
    this.countdownEl.textContent = '開始!';
    this.countdownEl.classList.remove('hidden');
    this.countdownEl.classList.remove('pop');
    this.countdownEl.classList.remove('go');
    void this.countdownEl.offsetWidth; // リフローを強制してアニメを再開させる
    this.countdownEl.classList.add('go');
    this.goT = GO_TIME;
  }

  // 当たり印 (回 52 / I10 2 周目): 4 本の斜めの刻みが "はじけて消える"。
  // 当たった = 短い (0.16s)。倒した = 長い (0.34s) + 大きく広がる + 中心の点。
  // 拡大は ease-out、opacity は最初の 15% は全輝度で保持してからフェード (update 参照)。
  flashHit(kill = false){
    this.hitmarkerT = kill ? 0.34 : 0.16;
    this.hitmarkerMax = this.hitmarkerT;
    this.hitmarkerKill = kill;
    this.hitmarker.classList.toggle('kill', kill);
  }
  // 被弾 (回 32 で初めて配線 → 回 72 の 2 周目): 画面端の赤橙のビネット + 撃たれた方角の弧。
  // angleRad: 攻撃者の相対角 (relAngleRad。右が正 → 弧は時計回りに回る)。
  // src: { fx, fz } = 撃った方の世界座標 (ある間は弧が毎フレーム追従する)。
  // 引数なしでも従来どおり (真上の弧・固定角度)。スロットは "残り時間が最も少ない物"
  // を再利用する (新しい弧が必ず一番新しい状態で読める。ラウンドロビンだと
  // 古い弧を上書きして "最新の被弾" が見えなくなる時がある)。
  flashDamage(angleRad = 0, src = null){
    this.vignetteT = 0.35;
    let slot = this._dirs[0];
    for (const d of this._dirs) if (d.t < slot.t) slot = d;
    slot.t = DIR_TIME;
    slot.a = angleRad || 0;
    slot.fx = src ? src.fx : null;
    slot.fz = src ? src.fz : null;
    slot.el.classList.remove('hidden');
    slot.el.style.transform = 'rotate(' + slot.a.toFixed(4) + 'rad)';
    slot.el.style.opacity = '1';
    // 現れる "はじみ" (回 72): CSS アニメをやり直す (setCountdown と同じ写法)。
    slot.el.classList.remove('pop');
    void slot.el.offsetWidth;
    slot.el.classList.add('pop');
  }

  // 被弾の表示を即消す (回 32): ラウンド終了 (flow.endRound) で呼ぶ。
  // roundEnd のあいだ hud.update が回らないため、残したままだと重ねの後ろに
  // 弧とビネット取り残る。死亡時の表示は roundEnd 画面の文言が担う。
  clearDamage(){
    this.vignetteT = 0;
    for (const d of this._dirs){
      d.t = 0;
      d.el.classList.add('hidden');
      d.el.classList.remove('pop');
    }
    this.vignette.classList.add('hidden');
  }

  // 回復の表示 (回 29 / I27): 体力バーの上に "+40" を浮かせて消す。
  // 数え (setCountdown) と同じ "リフローを強制してアニメを再開" の写法。
  flashHeal(amount){
    this.healFlash.textContent = '+' + amount;
    this.healFlash.classList.remove('pop');
    void this.healFlash.offsetWidth;
    this.healFlash.classList.add('pop');
  }

  update(dt, s){
    // 照準の広がり (回 54): s.spread (反動 + 移動 + ダッシュ) で 4 本の線を開く。
    // 表示だけ: hit スキャンには影響しない。止まって撃たない時は元の隙間 (6px) に戻る。
    const sp = Math.max(0, Math.min(1, s.spread || 0));
    const offPx = Math.round((6 + sp * 7) * 2) / 2;
    if (offPx !== this._lastSpreadPx){
      this._lastSpreadPx = offPx;
      this.chTop.style.top = (-(offPx + 8)) + 'px';
      this.chBottom.style.top = offPx + 'px';
      this.chLeft.style.left = (-(offPx + 8)) + 'px';
      this.chRight.style.left = offPx + 'px';
    }

    // 体力
    const hp = Math.max(0, Math.round(s.hp));
    this.hpBar.style.width = hp + '%';
    this.hpText.textContent = hp;
    // 幽霊帯 (回 54): 失った体力が赤橙で少し残ってから追いつく。
    // 被弾で 0.35s 保持 → 42%/s で追いつく。回復は即座に新しい値へ。
    // 本体の帯 (不透明な橙のグラデ) が其上を覆うので、見えるのは "失った分" だけ。
    if (hp < this._lastHp) this._ghostHold = 0.35;
    this._lastHp = hp;
    if (hp > this._ghost){
      this._ghost = hp;
      this._ghostHold = 0;
    } else if (hp < this._ghost){
      this._ghostHold -= dt;
      if (this._ghostHold <= 0) this._ghost = Math.max(hp, this._ghost - dt * 42);
    }
    const gw = Math.round(this._ghost);
    if (gw !== this._lastGhostW){
      this.hpGhost.style.width = gw + '%';
      this._lastGhostW = gw;
    }
    this.hpBar.style.background = hp <= 30
      ? `linear-gradient(90deg,#E4572E,${toneHex('redorange', 1.19, 1.08)})`
      : `linear-gradient(90deg,#F2A541,${toneHex('orange', 1.2, 1.02)})`;

    // 弾
    this.ammoMag.textContent = s.ammo;
    this.ammoReserve.textContent = s.reserve;
    this.ammoMag.classList.toggle('low', s.ammo <= 5);
    // 弾倉の刻み (回 54): 30 本 = 弾倉容量。点灯 = 残り弾。弾 5 以下で赤橙 (low と同期)。
    // 30 本の className を毎発書くのは無駄なので、弾が変わった時だけ書く。
    if (s.ammo !== this._lastAmmo){
      this._lastAmmo = s.ammo;
      for (let i = 0; i < this._ticks.length; i++){
        this._ticks[i].className = 'tick' + (i < s.ammo ? ' on' : '');
      }
      this.ammoTicks.classList.toggle('low', s.ammo <= 5);
    }
    // 空の表示 (回 9): 弾 0 の間だけ出す。状態によって文言を変える。
    //   リロード中 "リロード中" / 予備あり "空" / 予備なし "弾なし"
    if (s.ammo <= 0){
      this.ammoEmpty.classList.remove('hidden');
      const txt = s.reloading ? 'リロード中' : (s.reserve > 0 ? '空' : '弾なし');
      if (this._lastEmptyTxt !== txt){
        this.ammoEmpty.textContent = txt;
        this._lastEmptyTxt = txt;
      }
    } else {
      this.ammoEmpty.classList.add('hidden');
      this._lastEmptyTxt = '';
    }
    if (s.reloading){
      this.reloadWrap.classList.remove('hidden');
      this.reloadBar.style.width = Math.round(s.reloadProgress * 100) + '%';
    } else {
      this.reloadWrap.classList.add('hidden');
    }

    // 特技 (回 22 → 62: 2 周目)。帯と数字は従来どおりで、足す物は 2 つ:
    //   ① 最後の 5 秒は数字を小数 1 位で出す ("4.7") — ダッシュのタイミングを測れる
    //   ② クールダウンが終わった瞬間にアイコンをパルス ("次から使える" の読み、
    //      CSS の abilityReady。数えの pop と同じ "リフローを強制して再開始" の写法)
    if (s.dashCd > 0){
      this._wasCooling = true;
      this.abilityRow.classList.remove('ready'); // パルスは "終わり" の 1 回だけ (再発動は remove→reflow→add)
      this.abilityRow.classList.add('cooling');
      this.abilityCd.style.width = Math.round((1 - s.dashCd / 20) * 100) + '%';
      const txt = s.dashCd < 5 ? s.dashCd.toFixed(1) : String(Math.ceil(s.dashCd));
      if (this._lastCdTxt !== txt){
        this.abilityCdText.textContent = txt;
        this._lastCdTxt = txt;
      }
      this.abilityCdText.classList.remove('hidden');
    } else {
      if (this._wasCooling){
        // クールダウン終わり: アイコンをパルスさせて "特技が戻った" を 1 回伝える
        this.abilityRow.classList.remove('ready');
        void this.abilityRow.offsetWidth;
        this.abilityRow.classList.add('ready');
      }
      this._wasCooling = false;
      this.abilityRow.classList.remove('cooling');
      this.abilityCd.style.width = '100%';
      this.abilityCdText.classList.add('hidden');
      this._lastCdTxt = '';
    }

    // ダッシュ演出の速度線 (回 22 → 62: 2 周目)。量は player.dashFx (0..1)。
    // 回 62: scale を fx の減衰に合わせて外へ広げる (1.000 → 1.220)。
    // opacity が下がるのと同時に "外へ流れる" ので、線が "通り抜ける" 読みになる。
    // 0.004 未満の変化では書かない (毎フレームの style 書き込みを減らす、従来どおり)。
    const fx = Math.max(0, Math.min(1, s.dashFx || 0));
    if (fx !== this._lastDashFx && (Math.abs(fx - this._lastDashFx) >= 0.004 || fx === 0)){
      this.dashLines.style.opacity = (fx * 0.5).toFixed(3);
      this.dashLines.style.transform = 'scale(' + (1 + (1 - fx) * 0.22).toFixed(3) + ')';
      this._lastDashFx = fx;
    }

    // タイマー
    const t = Math.max(0, s.timeLeft);
    const str = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    if (str !== this._lastTimerStr){
      this.timerText.textContent = str;
      this._lastTimerStr = str;
    }
    this.timerText.classList.toggle('urgent', t <= 15);
    // ラウンドの進み (回 54): timeLeft/100 の帯。橙、残り 15 秒以下で赤橙 (数字と同期)。
    // 幅は 0.1% 単位で変わるときだけ書く。urgent は毎フレーム toggle (idempotent で安い)。
    const pct = Math.round(t / 100 * 1000) / 10;
    if (pct !== this._lastTimerPct){
      this._lastTimerPct = pct;
      this.timerBar.style.width = pct + '%';
    }
    this.timerBarWrap.classList.toggle('urgent', t <= 15);

    // 勝ち数
    const pipsP = this.pipsPlayer.children, pipsB = this.pipsBots.children;
    for (let i = 0; i < 5; i++){
      pipsP[i].className = 'pip' + (i < s.playerWins ? ' won-player' : '');
      pipsB[i].className = 'pip' + (i < s.botWins ? ' won-bots' : '');
    }

    // 生存数 (回 13: 上部パネルの中の 1 行)
    this.botsAliveEl.classList.remove('hidden');
    this.botsAliveCount.textContent = s.botsAlive;

    // "開始!" の消滅 (回 55): goT が尽きたら隠す。CSS のアニメ (forwards) は
    // opacity 0 で終わるが、要素自体は hidden にして次の数え (setCountdown) に
    // 取り残さない。一時停止中は update が回らないので、表示は止まったままになる
    // (一時停止の重ねが覆うので見えない)。roundEnd では setCountdown(0) が消す。
    if (this.goT > 0){
      this.goT -= dt;
      if (this.goT <= 0){
        this.countdownEl.classList.add('hidden');
        this.countdownEl.classList.remove('go');
      }
    }

    // ヒットマーカー / 被弾ビネット
    if (this.hitmarkerT > 0){
      this.hitmarkerT -= dt;
      const p = Math.max(0, this.hitmarkerT / this.hitmarkerMax); // 1 → 0
      const e = 1 - p; // 0 → 1 (進行)
      this.hitmarker.classList.remove('hidden');
      // はじけて消える (回 52 の 2 周目): 拡大は ease-out (初速速・後半緩)。
      // opacity は最初の 15% は全輝度で保持してから smoothstep で消す。
      // 従来は線形の "移動しながら薄まる" だけだったが、ease-out で
      // "はじけて" 消える読みになり、刻みの隙間が外へ広がるのが見える。
      const grow = 1 - Math.pow(1 - e, 3);
      const sc = 1 + grow * (this.hitmarkerKill ? 1.1 : 0.55);
      const f = Math.min(1, Math.max(0, (e - 0.15) / 0.85));
      const op = 1 - f * f * (3 - 2 * f);
      this.hitmarker.style.transform = 'scale(' + sc.toFixed(3) + ')';
      this.hitmarker.style.opacity = op.toFixed(3);
    } else this.hitmarker.classList.add('hidden');
    if (this.vignetteT > 0){
      this.vignetteT -= dt;
      this.vignette.classList.remove('hidden');
      this.vignette.style.opacity = Math.max(0, this.vignetteT / 0.35);
      // 尽きたフレームにすぐ隠す (弧と同じ写法)。旧版は "opacity 0 だが
      // hidden は次のフレーム" で、表示の終わりが 1 フレームずれていた。
      if (this.vignetteT <= 0) this.vignette.classList.add('hidden');
    } else this.vignette.classList.add('hidden');
    // 方角の弧 (回 32 → 72 の 2 周目): 4 スロット重ね。s.yaw / s.px / s.pz がある
    // 間は毎フレーム "撃った方" の相対角を計算し直す (視点回し・移動でも指し続ける)。
    // 追従できない (座標なし・状態に yaw なし)時は被弾時の角度で固定 (従来どおり)。
    // フェードは "20% 全輝度保持 → smoothstep" (回 52 の当たり印と同じ読み)。
    // 尽きたフレームにすぐ隠す (ビネットと同じ写法)。
    const yaw = s.yaw, px = s.px, pz = s.pz;
    const canTrack = yaw !== undefined && px !== undefined && pz !== undefined;
    for (const d of this._dirs){
      if (d.t <= 0) continue;
      d.t -= dt;
      if (canTrack && d.fx !== null){
        d.a = relAngleRad(yaw, d.fx, d.fz, px, pz);
      }
      d.el.style.transform = 'rotate(' + d.a.toFixed(4) + 'rad)';
      const p = Math.max(0, d.t / DIR_TIME); // 1 → 0
      const e = 1 - p; // 0 → 1 (進行)
      const f = Math.min(1, Math.max(0, (e - DIR_HOLD) / (1 - DIR_HOLD)));
      const op = 1 - f * f * (3 - 2 * f);
      d.el.style.opacity = op.toFixed(3);
      if (d.t <= 0){
        d.el.classList.add('hidden');
        d.el.classList.remove('pop');
      }
    }
  }

  // ---- 小さな地図 (回 13: 見えている敵だけ。回 54: 2 周目) ----
  // 上から見た地図。自分の位置と向き (三角 + 見晴らしの扇形 + 薄い輪)、
  // 視野角 (±60°) 内で遮蔽物に遮られていない敵だけを出す (向きの刻み付き)。
  // 見失った敵は MM_MEMORY 秒だけ薄く残像として残す (丸ごと消えると "居場所が読めない")。
  // 回 54: 格子 (10m ごと) / 障害物は "上面の高さ" (world.minimapRects の h) で陰影 /
  // 地図の枠 + 橙の角マーク / 北の目印 N。視認の判定と遊びは従来どおり。
  // 体力の箱 (回 29 / I27): 出ている物だけ橙の四角 (+ 紺の十字) で常に表示。
  //   敵と違い "資源の居場所" は常読でよい (マップは固定なので暗記も遊びの一部)。
  drawMinimap(world, player, bots, pickups, dt = 1 / 60){
    const ctx = this.mmCtx;
    const W = this.minimap.width, H = this.minimap.height;
    const scale = W / (MAP_HALF * 2 + 4);
    const tx = (x) => (x + MAP_HALF + 2) * scale;
    const tz = (z) => (z + MAP_HALF + 2) * scale;

    ctx.clearRect(0, 0, W, H);
    // 格子 (回 54): 10m ごとに 1 本。青灰の very low alpha — "地図" の読み。
    ctx.strokeStyle = 'rgba(62,92,118,0.16)';
    ctx.lineWidth = 1;
    for (let g = -MAP_HALF + 10; g < MAP_HALF; g += 10){
      ctx.beginPath(); ctx.moveTo(tx(g), tz(-MAP_HALF)); ctx.lineTo(tx(g), tz(MAP_HALF)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx(-MAP_HALF), tz(g)); ctx.lineTo(tx(MAP_HALF), tz(g)); ctx.stroke();
    }
    // 障害物: 上面の高さで陰影 (回 54)。低い壁は薄く、コンテナは中、2 階通路と外壁は明るい。
    // h は world.js が持つ上面の高さ (回 54 で追加)。無い物は 1m 扱い (従来より少し薄く)。
    for (const r of world.minimapRects){
      const t = Math.min(1, (r.h || 1) / 5);
      ctx.fillStyle = 'rgba(62,92,118,' + (0.42 + 0.5 * t).toFixed(2) + ')';
      ctx.fillRect(tx(r.x - r.w/2), tz(r.z - r.d/2), Math.max(2, r.w * scale), Math.max(2, r.d * scale));
    }
    // 地図の枠 + 橙の角マーク (回 54): マップの輪郭と "北が上" が読める。
    const x0 = tx(-MAP_HALF), y0 = tz(-MAP_HALF), x1 = tx(MAP_HALF), y1 = tz(MAP_HALF);
    ctx.strokeStyle = 'rgba(62,92,118,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = 'rgba(242,165,65,0.85)';
    ctx.lineWidth = 2;
    const c = 7; // 角マークの辺の長さ
    ctx.beginPath();
    ctx.moveTo(x0, y0 + c); ctx.lineTo(x0, y0); ctx.lineTo(x0 + c, y0);
    ctx.moveTo(x1 - c, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + c);
    ctx.moveTo(x1, y1 - c); ctx.lineTo(x1, y1); ctx.lineTo(x1 - c, y1);
    ctx.moveTo(x0 + c, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - c);
    ctx.stroke();
    // 北の目印 (回 54): 地図上 = 世界の -z (yaw 0 の向き)。橙 (ART)。
    ctx.fillStyle = 'rgba(242,165,65,0.9)';
    ctx.font = '700 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', W / 2, 11);
    ctx.textAlign = 'left'; // 状態を残さない (clearRect は text 設定を戻さない)

    // 体力の箱 (回 29): 出ている物だけ。橙の四角 + 紺の十字 (実物の "紺の箱 + 橙の十字" の反転)
    if (pickups){
      for (const it of pickups.items){
        if (!it.available) continue;
        const mx = tx(it.x), mz = tz(it.z);
        ctx.fillStyle = '#F2A541';
        ctx.fillRect(mx - 3, mz - 3, 6, 6);
        ctx.fillStyle = 'rgba(27,36,48,0.9)';
        ctx.fillRect(mx - 0.75, mz - 2.25, 1.5, 4.5);
        ctx.fillRect(mx - 2.25, mz - 0.75, 4.5, 1.5);
      }
    }

    // 視認の基準: カメラの位置と向き (水平成分)
    const cam = player.camera;
    this._eye.copy(cam.position);
    cam.getWorldDirection(this._dir);
    this._dirH.set(this._dir.x, 0, this._dir.z);
    if (this._dirH.lengthSq() < 1e-6) this._dirH.set(0, 0, -1);
    else this._dirH.normalize();

    // ボット (生存中 + 見えている + 残像)
    for (let i = 0; i < bots.length; i++){
      const b = bots[i];
      const e = b.entity.pos;
      this._to.set(e.x - this._eye.x, (e.y + 1.2) - this._eye.y, e.z - this._eye.z);
      const dist = this._to.length();
      let visible = false;
      if (b.alive && dist > 0.001){
        this._dir.copy(this._to).divideScalar(dist);
        // 視野角 (水平): 背後は "見えていない"
        const hd = Math.hypot(this._dir.x, this._dir.z);
        if (hd > 1e-6){
          const fh = (this._dir.x * this._dirH.x + this._dir.z * this._dirH.z) / hd;
          if (fh >= MM_FOV_COS){
            // 視線: 遮蔽物 (rayTargets) に遮られていないか
            this._ray.set(this._eye, this._dir);
            this._ray.far = dist - 0.4;
            visible = this._ray.intersectObjects(world.rayTargets, false).length === 0;
          }
        }
      }
      let a = this._seen[i] || 0;
      a = visible ? 1 : Math.max(0, a - dt / MM_MEMORY);
      this._seen[i] = a;
      if (!b.alive || a <= 0) continue;

      const bx = tx(e.x), bz = tz(e.z);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#E4572E';
      ctx.beginPath();
      ctx.arc(bx, bz, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // 向きの刻み (回 54): ボットが向いている方の短い線。点だけだと "どちらを見ているか" が読めない。
      // bots.js の forward は (sin yaw, cos yaw)。地図は x→右 / z→下 なのでそのまま使える。
      const fx = Math.sin(b.yaw || 0), fz = Math.cos(b.yaw || 0);
      ctx.strokeStyle = '#E4572E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx + fx * 4.2, bz + fz * 4.2);
      ctx.lineTo(bx + fx * 7.5, bz + fz * 7.5);
      ctx.stroke();
      if (a < 1){
        // 残像: 点のまわりに抜けた輪郭 ("直前にここに見えた")
        ctx.globalAlpha = a * 0.8;
        ctx.strokeStyle = '#E4572E';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, bz, 4.6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // プレイヤー (向きの三角 + 見晴らしの扇形)
    const px = tx(player.entity.pos.x), pz = tz(player.entity.pos.z);
    const yaw = player.yaw;
    // yaw 0 = -z → 地図上方
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-yaw);
    // 見晴らしの扇形 (橙・薄) — "今見ている範囲" が地図から読める
    ctx.fillStyle = 'rgba(242,165,65,0.15)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 30, -Math.PI / 2 - MM_CONE, -Math.PI / 2 + MM_CONE);
    ctx.closePath();
    ctx.fill();
    // 薄い輪 (回 54): 自分の位置を敵の点から離して読ませる (円なので回転しても形は変わらない)
    ctx.strokeStyle = 'rgba(242,165,65,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F2A541';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.2, 5);
    ctx.lineTo(-4.2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}