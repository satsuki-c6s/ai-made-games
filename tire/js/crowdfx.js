// 大勢の走りの手ごたえ (ART A03): 走る人の足もとの土ぼこり・転ぶと草が舞う。
// 粒子は全部プール (毎コマ新しい物を作らない。RULES 11)。計算 (sim) には触らない。
// draw call は +2 (土ぼこりの面 1 つ・草の束 1 つの InstancedMesh)。
import * as THREE from 'three';
import { createScuffs } from './scuff.js';

// 二周目 (A03): 土ぼこり・草の舞いを「なだれの勢い」まで強くした。間隔を詰め・粒を
// 大きくしたので、プールも追いつく数へ (draw call は +2 のまま)
const DUST_MAX = 170;  // 30 人 × 約 6 発/秒 × 0.6 秒の寿命でも追いつく数
const GRASS_MAX = 110; // 転ぶと 1 回に 9 枚。同時に転ぶ人は多くない

// 土ぼこりのやわらかい玉 (canvas。tirefx ののと同じ作り方)
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCrowdFx(scene) {
  // 走る足もとの土ぼこり (ART: 走る人の足もとに小さな土ぼこり)。
  // ビルボードの面のプール。タイヤの土ぼこりより小さい。
  // 六周目 (A03): 土ぼこりは粒ごとに土の色を分ける (instanceColor)。
  // material は白のまま掛けて、粒の色で草にも土の道にも乗せる
  const DUST_COLS = [0xe2cba6, 0xd8bd92, 0xe9d6b2, 0xcfae7a].map(h => new THREE.Color(h));
  const dust = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: puffTexture(), color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false,
    }),
    DUST_MAX
  );
  dust.name = 'crowdDust';
  dust.frustumCulled = false;
  dust.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DUST_MAX * 3).fill(1), 3);
  scene.add(dust);

  // 転ぶと舞う草 (ART: 転ぶと草が少し舞う)。小さな緑の束。転がって消える。
  // 草の舞いも粒ごとに緑を分ける (ART: 草は明るい黄緑 のあいだ)
  const GRASS_COLS = [0x7fb54a, 0x6aa03e, 0x8cc152].map(h => new THREE.Color(h));
  const grass = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.042, 0.2, 4),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    GRASS_MAX
  );
  grass.name = 'crowdGrass';
  grass.frustumCulled = false;
  grass.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(GRASS_MAX * 3).fill(1), 3);
  scene.add(grass);

  // 地面の筋 (A08 十二周目): 押す・よろける・つかまれる・転がる・起き上がるの
  // 迹。追っかけカメラ (上から後ろ) では体が小さく、地面の筋がいちばん読める
  const scuffs = createScuffs(scene);

  const dp = [];
  for (let i = 0; i < DUST_MAX; i++) dp.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, t: 9, max: 1, size: 0 });
  const gp = [];
  for (let i = 0; i < GRASS_MAX; i++) gp.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, t: 9, max: 1, rx: 0, ry: 0, rz: 0, s: 1 });

  // 毎コマ使う scratch (新しい object を作らない)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  let dustI = 0, grassI = 0;

  function hideAll() {
    s3.set(0, 0, 0);
    for (let i = 0; i < DUST_MAX; i++) dust.setMatrixAt(i, m4.compose(v3.set(0, -99, 0), q.identity(), s3));
    for (let i = 0; i < GRASS_MAX; i++) grass.setMatrixAt(i, m4.compose(v3.set(0, -99, 0), q.identity(), s3));
    dust.instanceMatrix.needsUpdate = true;
    grass.instanceMatrix.needsUpdate = true;
  }
  hideAll();

  // 走る足もとの土ぼこり 1 発 (x, y, z = 人の足もと。vx/vz = 人の速さの後ろ向き成分。
  // side = 靴が地面を蹴った側 (-1 左 / 1 右。六周目: 左右交互にずらして
  // 足の rhythm と土ぼこりの rhythm を揃える))
  // boost: 十三周目 (A03)。なだれの波のてっぺんで土を多く蹴り上げる倍率
  // (1 = 従来どおり。粒の大きさと上向きのみ。間隔は変えないので密度の点検そのまま)
  // haze: 十四周目 (A03)。なだれの波のてっぺんを出す「もうり」の目印。土ぼこ
  // より大きく・ゆっくり・長生き (群れを渡る土の雲が波として読める)
  function footDust(x, y, z, vx, vz, side, boost, haze) {
    const b = boost || 1;
    const i = dustI;
    const p = dp[dustI];
    dustI = (dustI + 1) % DUST_MAX;
    p.x = x + (side || 0) * 0.16 + (Math.random() - 0.5) * 0.12;
    p.z = z + (Math.random() - 0.5) * 0.2;
    if (haze) {
      // もうり: 足もとの上にもって・ゆっくり上へ・長く残る (size は boost に
      // 依らない — てっぺんで粒まで大きくすると波の読み方が変わるため)
      p.y = y + 0.14;
      p.vx = -vx * 0.10 + (Math.random() - 0.5) * 0.9;
      p.vy = 0.30 + Math.random() * 0.25;
      p.vz = -vz * 0.10 + (Math.random() - 0.5) * 0.9;
      p.t = 0;
      p.max = 0.95 + Math.random() * 0.45;
      p.size = 0.9 + Math.random() * 0.5;
    } else {
      p.y = y + 0.06;
      // 人の速さの少し後ろへ + 横に少し (靴が地面を蹴った向き)
      p.vx = -vx * 0.12 + (Math.random() - 0.5) * 0.6;
      p.vy = (0.5 + Math.random() * 0.45) * (0.75 + 0.25 * b);
      p.vz = -vz * 0.12 + (Math.random() - 0.5) * 0.6;
      p.t = 0;
      p.max = 0.5 + Math.random() * 0.2;
      p.size = (0.34 + Math.random() * 0.22) * b;
    }
    dust.setColorAt(i, DUST_COLS[(Math.random() * DUST_COLS.length) | 0]);
    dust.instanceColor.needsUpdate = true;
  }

  // 足もとの土ぼこりの puff (じゃまの接触・起き上がりなど。草ほど飛ばない)
  function puff(x, y, z, n) {
    for (let k = 0; k < n; k++) {
      const i = dustI;
      const p = dp[dustI];
      dustI = (dustI + 1) % DUST_MAX;
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.5 + Math.random() * 0.7;
      p.x = x + (Math.random() - 0.5) * 0.3;
      p.y = y + 0.06;
      p.z = z + (Math.random() - 0.5) * 0.3;
      p.vx = Math.sin(ang) * sp;
      p.vy = 0.7 + Math.random() * 0.5;
      p.vz = Math.cos(ang) * sp;
      p.t = 0;
      p.max = 0.45 + Math.random() * 0.2;
      p.size = 0.34 + Math.random() * 0.2;
      dust.setColorAt(i, DUST_COLS[(Math.random() * DUST_COLS.length) | 0]);
      dust.instanceColor.needsUpdate = true;
    }
  }

  // じゃまの接触の瞬間 (A08 二周目): 草 5 枚と土ぼこり 4 個。押す・よろける・
  // つかまれるの瞬間に足もとが舞い、離れて見ても「ここで何かが起きた」が読める
  function jamBurst(x, y, z) {
    for (let n = 0; n < 5; n++) {
      const i = grassI;
      const p = gp[grassI];
      grassI = (grassI + 1) % GRASS_MAX;
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * 1.0;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + 0.08 + Math.random() * 0.15;
      p.z = z + (Math.random() - 0.5) * 0.4;
      p.vx = Math.sin(ang) * sp;
      p.vy = 1.5 + Math.random() * 1.2;
      p.vz = Math.cos(ang) * sp;
      p.t = 0;
      p.max = 0.7 + Math.random() * 0.3;
      p.s = 0.8 + Math.random() * 0.5;
      p.rx = Math.random() * 3; p.ry = Math.random() * 3; p.rz = Math.random() * 3;
      grass.setColorAt(i, GRASS_COLS[(Math.random() * GRASS_COLS.length) | 0]);
      grass.instanceColor.needsUpdate = true;
    }
    puff(x, y, z, 4);
  }

  // 転んだ時の草の舞い (1 回に 9 枚。上へ飛び、地面へ落ちて消える)
  function grassBurst(x, y, z) {
    for (let n = 0; n < 9; n++) {
      const i = grassI;
      const p = gp[grassI];
      grassI = (grassI + 1) % GRASS_MAX;
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 1.6;
      p.x = x + (Math.random() - 0.5) * 0.5;
      p.y = y + 0.1 + Math.random() * 0.2;
      p.z = z + (Math.random() - 0.5) * 0.5;
      p.vx = Math.sin(ang) * sp;
      p.vy = 2.2 + Math.random() * 1.8;
      p.vz = Math.cos(ang) * sp;
      p.t = 0;
      p.max = 0.8 + Math.random() * 0.3;
      p.s = 0.9 + Math.random() * 0.6; // 束の大きさも人ごとに少し
      p.rx = Math.random() * 3; p.ry = Math.random() * 3; p.rz = Math.random() * 3;
      grass.setColorAt(i, GRASS_COLS[(Math.random() * GRASS_COLS.length) | 0]);
      grass.instanceColor.needsUpdate = true;
    }
  }

  // gy: 地面の高さ (草の束が地面まで落ちるのに使う)
  function update(dt, camera, gy) {
    scuffs.update(dt);
    // 土ぼこり: 上がってゆるみ・広がり・最後は消える (tirefx と同じ形、小さい)
    for (let i = 0; i < DUST_MAX; i++) {
      const p = dp[i];
      if (p.t >= p.max) {
        dust.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), camera.quaternion, s3.set(0, 0, 0)));
        continue;
      }
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 0.5 * dt;
      const drag = 1 - 1.6 * dt;
      p.vx *= drag; p.vz *= drag;
      const k = Math.min(1, p.t / p.max);
      const fade = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
      const sc = p.size * (0.5 + 0.9 * k) * fade;
      dust.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), camera.quaternion, s3.set(sc, sc, sc)));
    }
    dust.instanceMatrix.needsUpdate = true;

    // 草の束: 重力で舞い、地面に着いたら止まって消える
    for (let i = 0; i < GRASS_MAX; i++) {
      const p = gp[i];
      if (p.t >= p.max) {
        grass.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q.identity(), s3.set(0, 0, 0)));
        continue;
      }
      p.t += dt;
      p.vy -= 7.5 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const g = gy(-p.z) + 0.04;
      if (p.y < g && p.vy < 0) {
        p.y = g; p.vy = 0; p.vx *= 0.4; p.vz *= 0.4;
        p.rx = Math.PI / 2; // 地面に寝る
      }
      const fade = (p.t > p.max - 0.25 ? (p.max - p.t) / 0.25 : 1) * p.s;
      e.set(p.rx, p.ry, p.rz);
      q.setFromEuler(e);
      grass.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q, s3.set(fade, fade, fade)));
    }
    grass.instanceMatrix.needsUpdate = true;
  }

  // 人の足あと (A08): 転ぶと草が舞い・転がっている間も足もとの土ぼこり・
  // 走る足もとの土ぼこり。game.js が人ごとに 1 回呼ぶ。c = env.crowd のその人の記録
  // (dustT・prevSt を持つ)。世界の向き: d が増える = -z へ。横は vx。
  // wave: なだれの波の値 (-1..1。game.js が crowdSurge を渡す。十三周目)。
  // てっぺんの人の足もとだけ土を多く蹴り上げ、土ぼこりの雲が波として渡る絵に
  function personTrail(p, gy, dt, c, wave) {
    const y = gy(p.d);
    if (p.st === 'fall' || p.st === 'roll') {
      if (c.prevSt !== 'fall' && c.prevSt !== 'roll') {
        api.grassBurst(p.x, y, -p.d);
        api.puff(p.x, y, -p.d, 4); // つまずいた瞬間の土 (A08 二周目)
        // 十三周目 (A08): つまずいた点に一番濃い impact の点。草が舞って消えた
        // あとも「ここで転んだ」が地面に残る (転がりの筋の始まり)
        scuffs.mark(p.x, p.d, gy, 0, 1, 0.8, 0.8, 'impact');
      }
      c.dustT -= dt;
      if (c.dustT <= 0 && p.vd > 1) { // 転がり中も足もとから土ぼこり (遠くから読めるように)
        c.dustT = 0.13;
        api.footDust(p.x, y, -p.d + 0.12, p.vx, -p.vd);
        // 転がりの筋 (A08 十二周目): 地面に残る迹。「転がって」が遠くから読める
        // 十三周目: 転がりごとの形 (濃く)。impact の点から並んで「転んだ道」になる
        scuffs.mark(p.x, p.d, gy, 0, 1, 1.0, 0.55, 'roll');
      }
    } else if (p.st === 'pushed' || p.st === 'stagger') {
      if (c.prevSt !== p.st) {
        api.jamBurst(p.x, y, -p.d); // 押された・よろけた瞬間 (A08 二周目)
        // 地面の筋 (A08 十二周目): 押された向きへの滑り・よろけたその場からの
        // 後ろへのつっかえ。迹が 1 秒ほど残るので 0.3 秒の押しでも遠くから読める
        // 十三周目 (A08): 出来事ごとの形。押す = 広い横滑り + 押し込まれた点に
        // 垂直の tick (十字)。よろける = 後ろへの扇 3 本 (どっちによろけたか)
        if (p.st === 'pushed') {
          scuffs.mark(p.x, p.d, gy, p.vx >= 0 ? 1 : -1, 0, 1.15, 0.5, 'skid');
          scuffs.mark(p.x, p.d, gy, 0, 1, 0.45, 0.3, 'impact');
        } else {
          scuffs.mark(p.x, p.d, gy, 0, -1, 0.9, 0.45, 'stumble');
          scuffs.mark(p.x - 0.16, p.d, gy, -0.45, -1, 0.7, 0.32, 'stumble');
          scuffs.mark(p.x + 0.16, p.d, gy, 0.45, -1, 0.7, 0.32, 'stumble');
        }
      }
      if (p.st === 'pushed') {
        c.dustT -= dt;
        if (c.dustT <= 0) {
          c.dustT = 0.06; // 押し (0.3 秒) の間に 5 発。間隔を詰めると滑りが読める
          api.footDust(p.x, y, -p.d, p.vx, 0); // 横へ滑る足もとの土 (押しが読める)
        }
      }
    } else if ((p.st === 'run' || p.st === 'jump') && p.vd > 3) {
      // 五周目 (A08): 手を伸ばす (tell) の瞬間に足もとが舞う。遠くからでも
      // 「じゃましようとしている」が読める (接触の jamBurst とは別の目印)
      if (p.tell > 0 && !(c.tellPrev > 0)) api.puff(p.x, y, -p.d, 2);
      c.tellPrev = p.tell;
      // 六周目 (A03): 土ぼこりを「靴が地面を蹴った瞬間」に出す。gamemotion の
      // stepSide (走りの位相の 1/2 刻みの境界を越えたコマ = 接地、左 1 右 2) を
      // 読んで左右交互の足もとから蹴り上げる。足の rhythm と土の rhythm が
      // 揃って「なだれが足もとの土を蹴る」絵になる。motion が無い時 (点検など)
      // は従来どおりの時間まきの間隔 (4 周目から) に戻る
      const wb = 1 + 0.45 * Math.max(0, wave || 0); // てっぺんほど多く (引きは従来どおり)
      const ss = c.motion ? c.motion.stepSide : 0;
      if (ss !== 0 && ss !== c.stepPrev) {
        api.footDust(p.x, y, -p.d + 0.12, p.vx, -p.vd, ss === 1 ? -1 : 1, wb);
        // 十四周目 (A03): 波のてっぺんの人はもうりも一発。土ぼこりは粒、
        // もうりは雲 — 群れを渡る土の帯が「なだれの勢い」を体以外でも読ませる
        if (wave > 0.55) api.footDust(p.x, y, -p.d + 0.1, p.vx, -p.vd, ss === 1 ? -1 : 1, 1, 1);
        c.dustT = 0.13 + (p.id % 5) * 0.02; // 時間まきの拍と重ねない
      } else {
        c.dustT -= dt;
        if (c.dustT <= 0) {
          c.dustT = 0.13 + (p.id % 5) * 0.02; // 人ごとに間隔を少しずらす (なだれの勢い)
          api.footDust(p.x, y, -p.d + 0.12, p.vx, -p.vd, 0, wb);
        }
      }
      c.stepPrev = ss;
      // 横へ切り替える時の滑り (A03 四周目): |vx| が大きい間、曲がりの外側の
      // 足もとから土を蹴り上げる。よけや詰めが「滑って曲がる」絵になる
      if (Math.abs(p.vx) > 2.0) {
        c.skidT = (c.skidT || 0) - dt;
        if (c.skidT <= 0) {
          c.skidT = 0.09;
          const s = p.vx > 0 ? 1 : -1;
          api.footDust(p.x - s * 0.24, y, -p.d + 0.1, p.vx * 0.6, -p.vd * 0.5);
        }
      }
      if (c.prevSt === 'up') api.puff(p.x, y, -p.d, 2); // 起き上がって立ち上がる土 (A08 二周目)
      if (c.prevSt === 'jump') api.puff(p.x, y, -p.d, 3); // 跳びの着地の土 (六周目)
      // 十三周目 (A08): じゃました側の踏み込みの迹。つかまれた (grabT)・
      // 押した・押し返した (followT) 瞬間に、じゃました人の足もとの前へ 1 本。
      // 相手側の迹 (引きずり・横滑り) と向かい合って「二人で起きた」が読める
      if (p.grabT > 0 && !c.grabPrev) scuffs.mark(p.x, p.d + 0.25, gy, 0, 1, 0.6, 0.4, 'lunge');
      c.grabPrev = p.grabT;
      if (p.followT > 0 && !c.followPrev) {
        if (p.followS) scuffs.mark(p.x, p.d, gy, p.followS, 0, 0.6, 0.4, 'lunge');
        else scuffs.mark(p.x, p.d + 0.25, gy, 0, 1, 0.6, 0.4, 'lunge');
      }
      c.followPrev = p.followT;
    } else if (p.st === 'up') {
      // 三周目 (A08): 起き上がりの始めに手をつく。手の土ぼこりで「手をついて
      // いる」が遠くから読める (起き上がりの形の一部)
      if (c.prevSt !== 'up') { api.puff(p.x, y, -p.d + 0.15, 3); c.upMid = false; scuffs.mark(p.x, p.d, gy, 0, 1, 0.55, 0.4); }
      // 五周目 (A08): 手が地面を離れる (t が 0.32 を越える) 瞬間にもう一度。
      // 「押し返って立ち上がる」が足もとの土で読める
      else if (!c.upMid && p.t !== undefined && p.t <= 0.32) {
        c.upMid = true;
        api.puff(p.x, y, -p.d + 0.2, 3);
      }
    }
    if (p.pulled > 0) {
      // 服をつかまれた (A08)。瞬間に草と土 (二周目) のあと、引かれている間
      // (0.6 秒) は足もとの後ろから土を引く (六周目)。遅れて引かれるのが
      // 足もとの土の筋で読める。つかまり終わると消える
      if (!c.pulledPrev) {
        api.jamBurst(p.x, y, -p.d);
        c.dragT = 0;
        // 十三周目 (A08): つかまれた瞬間に手場ので pair。服を二か所で作る形
        // (平行な細い 2 本)。引かれている帯の始まりとして読める
        scuffs.mark(p.x - 0.15, p.d, gy, 0, -1, 0.7, 0.24, 'drag');
        scuffs.mark(p.x + 0.15, p.d, gy, 0, -1, 0.7, 0.24, 'drag');
        c.dragT = 0.075; // pair が最初の 1 本なので、次は 0.075 秒後
      }
      c.dragT -= dt;
      if (c.dragT <= 0) {
        c.dragT = 0.075; // 十三周目: 間隔を詰め (0.1 → 0.075)。帯が濃く連続する
        api.footDust(p.x, y, -p.d + 0.18, p.vx, -p.vd * 0.55);
        // 引かれている間の引きずり迹 (A08 十二周目): 後ろへの筋が並んで
        // 「引かれて遅れる」が地面でも読める。十三周目: drag の形 (濃く・長生き)
        scuffs.mark(p.x, p.d, gy, 0, -1, 0.85, 0.36, 'drag');
      }
    }
    c.pulledPrev = p.pulled;
    c.prevSt = p.st;
  }

  function reset() {
    for (const p of dp) { p.t = p.max; }
    for (const p of gp) { p.t = p.max; }
    scuffs.reset();
    hideAll();
  }

  // personTrail は api.footDust などを呼ぶ (点検が包んで数えられるように)
  const api = { footDust, grassBurst, puff, jamBurst, personTrail, update, reset, scuffs };
  return api;
}