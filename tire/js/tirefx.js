// タイヤの絵と手ごたえ (ART タイヤ・RULES 4): 回る向きと速さが分かる印・
// 土ぼこり・跳ねた時の小石・転がる先のすじ・跳ね返りの動き。
// 粒子は全部プール (毎コマ新しい物を作らない。RULES 11)。計算 (sim) には触らない。
// 四周目 (round 46): texture は tiretex.js・すじは streak.js へ分けた。跳ね返りの傾きは前後 (rotation.z)。
// 五周目 (round 56): 跳んだ時の横のゆれ・着地の衝撃の輪・土ぼこりの色のばらつき・土ぼこりは前へ・すじの広がり。
// 六周目 (round 66): 白い目印の踏み板 2 枚・空中で回りが速くなる・小石の色・土ぼこりの目線まわりの回り。
// 七周目 (round 76): turn spray (向きが横に弾かれた時 土ぼこりと小石を転の外へ蹴り出す)・着地の
// 土ぼこりと衝撃の輪が速さに従って増える・すじに踏み板の筋・空中では地面の土ぼこりを蹴らない。
// 九周目 (round 96): タイヤの体は tirebody.js へ分けた (RULES 11)。足した物:
// 疲れた时的なゆれ (遅い時だけ)・着地の前への沈み込み・小石はね時の土ぼこりの舞い。
// 十周目 (round 106): 土ぼこりの地べたすそ衣 (接地の蹴りが読める)・跳ね立ちにも衝撃の輪・
// 空中の伸びを深く・速さのぼかしを少し濃く・すじに流れるリズム (streak.js)。
// 十三周目 (round 136): 転がりの轍 (tiretrail.js) — 通過した道が地面に残る。
// 十五周目 (round 156): 接地の蹴り (回りが 1 周するたびに踏み面の接地点から
// 小石と暗い土ぼこり。粒子が回りと同期して速さと向きが読める) と、村の旗の
// たなびき (速さに従って杖が後ろへ傾き・はためきの速さも上がる)。
import * as THREE from 'three';
import { puffTexture, streakTexture } from './tiretex.js';
import { createStreak } from './streak.js';
import { createTireBody } from './tirebody.js';
import { createTireTrail } from './tiretrail.js';

const DUST_MAX = 48;
const PEB_MAX = 24;
const TAU = Math.PI * 2;
const HOP = 0.35; // RULES 4: 当たった後 0.35 秒は小さく跳ねる

export function createTireFx(scene, gy) {
  // タイヤの体 (tirebody.js・九周目): 回る部品・つぶれ部品・ぼかし・旗
  const { tire, wheel, body, blur, flag, pole } = createTireBody(scene);

  // 転がる先のすじ (RULES 4: 0.8 秒先まで)。四周目: a の戻りに従って曲がる帯
  const streakFx = createStreak(scene, gy);
  // 転がりの轍 (十三周目): 通過した道。間隔 = 速さ × 固定時間 (tiretrail.js)
  const trailFx = createTireTrail(scene, gy);

  // 土ぼこり (ART: 転がると土ぼこり)。ビルボードの面 48 枚のプール
  const dust = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: puffTexture(), color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false,
    }),
    DUST_MAX
  );
  dust.name = 'tireDust';
  dust.frustumCulled = false;
  scene.add(dust);
  // 粒ごとの土の色 (五周目): 灰・茶の 4 種を slot ごとに回す (slot の式で乱数ではない)
  // 十二周目: 5 番目に暗い土 (接地で噛み起こした土の斑)。すそ衣と着地の蹴りに使う
  const DUST_COLS = [0xd9c19a, 0xc9ae86, 0xe2cba6, 0xb9a17c, 0x7a6248];
  const dustCol = new THREE.Color();
  const dp = [];
  for (let i = 0; i < DUST_MAX; i++) dp.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, t: 9, max: 1, size: 0, roll: 0, rs: 0 });
  // 着地の衝撃の輪 (五周目): 接地から外へ広がって消える土の輪。1 枚 (tire 1 個)
  const impactGeo = new THREE.RingGeometry(0.5, 0.68, 28);
  impactGeo.rotateX(-Math.PI / 2);
  const impact = new THREE.Mesh(impactGeo, new THREE.MeshBasicMaterial({
    color: 0xd9c19a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  }));
  impact.name = 'tireImpact';
  impact.frustumCulled = false;
  impact.visible = false;
  scene.add(impact);
  let impactT = 99, impactD = 0, impactS = 1; // impactS: 十周目。跳ね立ちは着地より小さい輪
  // 小石 (ART: 跳ねると小石が飛ぶ)。転がって止まる 24 個のプール
  const peb = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.085, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
    PEB_MAX
  );
  // 小石の色 (六周目): 岩の青みの灰 3 種と土の茶 1 種を slot ごとに回す
  const PEB_COLS = [0x7d8794, 0x939dab, 0x6b7583, 0x8f8272];
  const pebCol = new THREE.Color();
  peb.name = 'tirePebbles';
  peb.frustumCulled = false;
  scene.add(peb);
  const pp = [];
  for (let i = 0; i < PEB_MAX; i++) {
    pp.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, t: 9, max: 1, rx: 0, ry: 0, size: 1 });
  }

  // 毎コマ使う scratch (新しい object を作らない)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const qd = new THREE.Quaternion(), q2 = new THREE.Quaternion(); // 土ぼこりの回り用 (六周目)
  const AXZ = new THREE.Vector3(0, 0, 1);
  let dustI = 0, pebI = 0;
  let spin = 0, dustAcc = 0, prevHop = 0, wave = 0, landT = 99, prevA = 0, spraySkip = false;
  // 十五周目: 旗のはためきの時 (速さに従って上がる)・杖の傾き・接地の蹴りの位相
  let flagWave = 0, tilt = 0, prevPhase = 0;
  const blurMat = blur.material;

  function puff(x, y, z, vx, vy, vz, size, life, col) {
    const i = dustI;
    const p = dp[i];
    dustI = (dustI + 1) % DUST_MAX;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.t = 0; p.max = life; p.size = size;
    p.roll = (i * 2.39996) % 6.28318; p.rs = 0.6 + (i % 5) * 0.35; // 回りの速さ (六周目)
    // col があればその色 (十二周目: 暗い土の斑)。無ければ slot の式 (五周目)
    dust.setColorAt(i, dustCol.setHex(col === undefined ? DUST_COLS[(i * 5 + 2) % 4] : col));
  }
  function stone(x, y, z, vx, vy, vz) {
    const i = pebI;
    const p = pp[i];
    pebI = (pebI + 1) % PEB_MAX;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.t = 0; p.max = 1.1;
    peb.setColorAt(i, pebCol.setHex(PEB_COLS[i % 4])); // 色は粒ごとに違う (六周目)
    p.rx = (pebI * 1.7) % 3; p.ry = (pebI * 0.9) % 3;
    p.sr = 3 + Math.random() * 5; // 蹴り上げると転がって見える回転速さ
    p.size = 0.7 + Math.random() * 0.6; // 粒ごとの大きさ (四周目: 揃って見えない)
  }

  function reset() {
    spin = 0; dustAcc = 0; prevHop = 0; wave = 0; landT = 99; impactT = 99;
    prevA = 0; spraySkip = true; impactS = 1;
    flagWave = 0; tilt = 0; prevPhase = 0;
    pole.rotation.z = 0;
    impact.visible = false;
    wheel.rotation.z = 0;
    body.scale.set(1, 1, 1);
    blurMat.opacity = 0;
    blur.rotation.z = 0;
    streakFx.reset();
    trailFx.reset();
    tire.rotation.set(0, Math.PI / 2, 0);
    flag.rotation.set(0, 0, 0);
    for (const p of dp) { p.t = p.max; }
    for (const p of pp) { p.t = p.max; }
    hideAll();
  }
  function hideAll() {
    s3.set(0, 0, 0);
    for (let i = 0; i < DUST_MAX; i++) { dust.setMatrixAt(i, m4.compose(v3.set(0, -99, 0), q.identity(), s3)); }
    for (let i = 0; i < PEB_MAX; i++) { peb.setMatrixAt(i, m4.compose(v3.set(0, -99, 0), q.identity(), s3)); }
    dust.instanceMatrix.needsUpdate = true;
    peb.instanceMatrix.needsUpdate = true;
  }
  hideAll();

  // t = S.tire。1 回に 1 度呼ぶ (game.js の draw)
  function update(t, dt, camera) {
    // 回り: 速さ ÷ 半径 (ART: 印と踏み板で向きと速さが分かる)。
    // 六周目: 跳んでいる間だけ てっぺんで 1.3 倍 (跳ね返りが回りまで kicking)
    const airK = t.hop > 0 ? 1 + 0.3 * Math.sin(Math.PI * (1 - t.hop / HOP)) : 1;
    spin -= t.v / 0.6 * airK * dt;
    wheel.rotation.z = spin;
    wave += dt;
    // 跳んでいる間、旗は強くはためる (五周目: 跳ねた時の動き)
    // 十五周目: はためきの速さも tire の速さに従う (風が走りに従って強くなる)
    flagWave += dt * (1.0 + t.v * 0.18);
    flag.rotation.y = Math.sin(flagWave * 7) * 0.25 * (t.hop > 0 ? 2.2 : 1);
    // 十五周目: 杖は速さに従って後ろへたなびく (windsock。後ろからのカメラでも
    // 速さが読める)。0.5 秒かけて追いつく (跳ね返りの飛び出しを作らない)
    const tiltT = Math.min(1, t.v / 8) * 0.45;
    tilt += (tiltT - tilt) * Math.min(1, dt * 5);
    pole.rotation.z = tilt;

    // 速さのぼかし: 4 を超えて現れ 7 で一番濃い (三周目)。帯は回りの 0.45 倍 (四周目)
    blurMat.opacity = Math.max(0, Math.min(1, (t.v - 4) / 3)) * 0.44; // 十周目: 少し濃く
    blur.rotation.z = spin * 0.45;

    // 跳ね返り (RULES 4): 小さい放物線 + 前後への傾き。跳んだ時と着いた時に粒子
    let lift = 0, pitch = 0, wobY = 0;
    if (t.hop > 0) {
      const ph = 1 - t.hop / HOP; // 0 → 1
      lift = 0.13 * Math.sin(Math.PI * ph);
      pitch = 0.16 * Math.sin(Math.PI * ph);
      // 横のゆれ (五周目): 空中で左右にふらつき「跳ね返り」が読める
      wobY = 0.09 * Math.sin(Math.PI * ph) * Math.sin(ph * 22);
      landT = 99;
      if (prevHop <= 0) {
        // 跳ねた瞬間: 小石が飛ぶ + 土ぼこりが進む向きへ spray (ART・五周目)
        // 十周目: 跳ね立ちにも衝撃の輪 (着地より小さい)。地面を踏みはなしたのが読める
        impactT = 0; impactD = t.d; impactS = 0.55;
        impact.position.set(t.x, gy(t.d) + 0.03, -t.d);
        // 十二周目: 跳ね立ちの spray を少し増やす (8 → 10 個・土 5 → 6)。跳ねた
        // 瞬間の賑わいが読める (プール 24 のままで追いつく)
        for (let i = 0; i < 10; i++) {
          const ang = t.a + (Math.random() - 0.5) * 2.0;
          const sp = 1.6 + Math.random() * 1.8;
          stone(t.x + Math.sin(ang) * 0.3, gy(t.d) + 0.15, -(t.d + Math.cos(ang) * 0.3),
            Math.sin(ang) * sp, 2.2 + Math.random() * 1.6, -Math.cos(ang) * sp);
        }
        for (let i = 0; i < 6; i++) {
          const side = (Math.random() - 0.5) * 1.0;
          const sp = 1.1 + Math.random() * 1.3;
          puff(t.x + Math.sin(t.a) * 0.3 + side * 0.25, gy(t.d) + 0.1,
            -(t.d + Math.cos(t.a) * 0.3) + side * 0.25,
            Math.sin(t.a) * sp + side * 0.8, 1.3 + Math.random() * 0.9,
            -Math.cos(t.a) * sp + side * 0.8,
            0.5 + Math.random() * 0.4, 0.6 + Math.random() * 0.3);
        }
      }
    } else if (prevHop > 0) {
      // 着いた瞬間: 土ぼこりが輪のように外へ飛び、後ろへ小石が蹴り上がる。
      // 着地のゆれはこのコマ 0 から減衰する (跳ね返りの重み)
      // 着地の土ぼこりと小石は速さに従って増える (七周目): 重い着地ほど土を多く
      const extra = Math.floor(t.v / 4);
      for (let i = 0; i < extra; i++) {
        const ang = t.a + i * 2.1 + 0.7;
        puff(t.x + Math.sin(ang) * 0.3, gy(t.d) + 0.08, -(t.d + Math.cos(ang) * 0.3),
          Math.sin(ang) * 2.0, 0.6 + Math.random() * 0.5, -Math.cos(ang) * 2.0,
          0.45 + Math.random() * 0.3, 0.5 + Math.random() * 0.3);
      }
      if (t.v > 6) {
        const ang = t.a + Math.PI + 0.4;
        stone(t.x + Math.sin(ang) * 0.3, gy(t.d) + 0.12, -(t.d + Math.cos(ang) * 0.3),
          Math.sin(ang) * 1.8, 2.0 + Math.random(), -Math.cos(ang) * 1.8);
      }
      landT = 0;
      // 十二周目: 着地の土の輪も暗い土 (接地で噛み起こした土)
      for (let i = 0; i < 6; i++) {
        const ang = t.a + i * Math.PI / 3;
        puff(t.x + Math.sin(ang) * 0.3, gy(t.d) + 0.08, -(t.d + Math.cos(ang) * 0.3),
          Math.sin(ang) * 1.6, 0.5 + Math.random() * 0.5, -Math.cos(ang) * 1.6,
          0.4 + Math.random() * 0.3, 0.5 + Math.random() * 0.3, DUST_COLS[4]);
      }
      // 十二周目: 着地の蹴り上げも 3 → 4 個 (重い着地ほど土と石が多い)
      for (let i = 0; i < 4; i++) {
        const ang = t.a + Math.PI + (Math.random() - 0.5) * 1.2;
        const sp = 1.2 + Math.random() * 1.4;
        stone(t.x + Math.sin(ang) * 0.3, gy(t.d) + 0.12, -(t.d + Math.cos(ang) * 0.3),
          Math.sin(ang) * sp, 1.6 + Math.random() * 1.2, -Math.cos(ang) * sp);
      }
      // 着地の衝撃の輪 (五周目): 接地から土の輪が外へ広がる (十周目: 着地は強い)
      impactT = 0; impactD = t.d; impactS = 1;
      impact.position.set(t.x, gy(t.d) + 0.03, -t.d);
    }
    prevHop = t.hop;
    // 十五周目: 接地の蹴り。回りが 1 周するたびに (phase の wrap)、踏み面が地面を
    // 通した瞬間に小石と暗い土ぼこりを後ろへ蹴り上げる。粒子が回りと同期して
    // 打つので、速さと向きが粒子からも読める。遅い転がりでは蹴らない
    const phase = ((-spin) % TAU + TAU) % TAU;
    if (phase < prevPhase && t.v > 5.5 && t.hop <= 0) {
      const back = t.a + Math.PI;
      const bx = t.x + Math.sin(back) * 0.35, bz = -(t.d + Math.cos(back) * 0.35);
      const sp = 1.0 + Math.random() * 0.9;
      stone(bx, gy(t.d) + 0.1, bz,
        Math.sin(back) * sp, 1.3 + Math.random() * 0.9, -Math.cos(back) * sp);
      puff(bx, gy(t.d) + 0.07, bz,
        Math.sin(back) * t.v * 0.12, 0.5 + Math.random() * 0.4,
        -Math.cos(back) * t.v * 0.12,
        0.4 + Math.random() * 0.3, 0.45 + Math.random() * 0.25, DUST_COLS[4]);
    }
    prevPhase = phase;
    // turn spray (七周目): 岩や柵で向きが横に弾かれた時、土ぼこりと小石を転の外へ蹴り出す
    let da = t.a - prevA;
    if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
    prevA = t.a;
    if (spraySkip) spraySkip = false;
    else if (Math.abs(da) > 0.12 && t.v > 2) {
      const s = da > 0 ? -1 : 1, px = Math.cos(t.a) * s, pd = -Math.sin(t.a) * s;
      for (let i = 0; i < 6; i++) {
        const sp = 1.2 + Math.random() * 1.4;
        puff(t.x + px * 0.4, gy(t.d) + 0.08, -(t.d + pd * 0.4),
          px * sp + (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.8,
          -pd * sp + (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.35, 0.5 + Math.random() * 0.3);
      }
      for (let i = 0; i < 3; i++) {
        const sp = 1.4 + Math.random() * 1.6;
        stone(t.x + px * 0.3, gy(t.d) + 0.12, -(t.d + pd * 0.3),
          px * sp, 1.6 + Math.random() * 1.2, -pd * sp);
      }
    }
    const wob = landT < 0.7 ? 0.07 * Math.exp(-7 * landT) * Math.sin(20 * landT) : 0;
    flag.rotation.z = landT < 0.9 ? -0.45 * Math.exp(-5 * landT) * Math.sin(16 * landT) : 0;
    // 着地の重さ (三周目): つぶれ → 伸び → 収まる。位相 0 (着いたコマは飛び出し無し)
    let sq = 0;
    if (t.hop > 0) sq = -0.07 * Math.sin(Math.PI * (1 - t.hop / HOP));
    else if (landT < 0.6) sq = 0.16 * Math.exp(-8 * landT) * Math.sin(15 * landT);
    body.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);
    // 着地の前への沈み込み (九周目): 着いた後、体が前へ沈んで戻る (重さ)
    const lurch = landT < 1 ? 0.09 * Math.exp(-7 * landT) * Math.sin(9 * landT) : 0;
    tire.position.set(t.x, gy(t.d) + 0.6 + lift, -(t.d + lurch));
    // 前後への傾きとゆれは転がる軸 (local z) のまわり。横のゆれ wobY は向きのまわり。
    // tired のゆれ (九周目): 遅い時だけ横向きにふらふら (疲れてきたのが読める)。
    // 止まった時と速い時はゆれ無い (点検: v=8 と v=0 で向きは正確)
    const tired = t.v > 0.5 && t.v < 4.5 ? (4.5 - t.v) / 4 : 0;
    tire.rotation.set(0, Math.PI / 2 - t.a + wobY + Math.sin(wave * 5.3) * 0.06 * tired,
      -(pitch + wob + Math.sin(wave * 4.1) * 0.05 * tired));
    if (t.hop <= 0) landT += dt;
    // 衝撃の輪: 0.55 秒で外へ広がって消える (五周目)
    if (impactT < 0.55) {
      const k = impactT / 0.55;
      impact.visible = true;
      impact.scale.set(0.9 + 2.4 * k, 1, 0.9 + 2.4 * k);
      impact.material.opacity =
        (0.42 + Math.min(0.25, t.v * 0.02)) * (1 - k) * impactS; // 速さに従って強い (七周目)
      impactT += dt;
    } else impact.visible = false;

    // 転がると土ぼこり (ART): タイヤの後ろの接地面から。空中では蹴らない (七周目)
    if (t.v > 1.5 && t.hop <= 0) {
      dustAcc += dt * (1.8 + t.v * 0.9);
      let skirt = 0;
      while (dustAcc >= 1) {
        dustAcc -= 1;
        const back = t.a + Math.PI + (Math.random() - 0.5) * 0.8;
        puff(t.x + Math.sin(back) * 0.45, gy(t.d) + 0.08, -(t.d + Math.cos(back) * 0.45),
          Math.sin(back) * t.v * 0.10 + (Math.random() - 0.5) * 0.5,
          0.5 + Math.random() * 0.6,
          -Math.cos(back) * t.v * 0.10 + (Math.random() - 0.5) * 0.5,
          0.35 + Math.random() * 0.35, 0.55 + Math.random() * 0.35);
        // 十周目: 地べたのすそ衣。低く横へ広がる土ぼこりが接地の蹴りを読ませる
        // 十二周目: すそ衣は暗い土 (5 番目) — 地面から噛み起こした土の斑として読める
        const s2 = (skirt++ % 2) ? 1 : -1;
        const px = Math.cos(back), pd = -Math.sin(back);
        puff(t.x + px * s2 * 0.35, gy(t.d) + 0.06, -(t.d + pd * s2 * 0.35),
          px * s2 * (0.7 + Math.random() * 0.5), 0.12 + Math.random() * 0.18,
          -pd * s2 * (0.7 + Math.random() * 0.5),
          0.45 + Math.random() * 0.3, 0.4 + Math.random() * 0.25, DUST_COLS[4]);
      }
    } else dustAcc = 0;

    // 土ぼこりの計算: 上がってゆるみ・広がり・最後は消える
    for (let i = 0; i < DUST_MAX; i++) {
      const p = dp[i];
      if (p.t >= p.max) {
        dust.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), camera.quaternion, s3.set(0, 0, 0)));
        continue;
      }
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 0.6 * dt;
      const drag = 1 - 1.5 * dt;
      p.vx *= drag; p.vz *= drag;
      const k = Math.min(1, p.t / p.max);
      const fade = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
      const sc = p.size * (0.4 + 0.8 * k) * fade * 1.15;
      // 六周目: 目線のまわりに回る (ビルボード + local z。粒が揃って見えない)
      qd.setFromAxisAngle(AXZ, p.roll + p.t * p.rs);
      q2.copy(camera.quaternion).multiply(qd);
      dust.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q2, s3.set(sc, sc, sc)));
    }
    dust.instanceMatrix.needsUpdate = true;

    // 小石の計算: 重力・地面ではねて止まる・最後は消える
    for (let i = 0; i < PEB_MAX; i++) {
      const p = pp[i];
      if (p.t >= p.max) {
        peb.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q.identity(), s3.set(0, 0, 0)));
        continue;
      }
      p.t += dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const g = gy(-p.z) + 0.05;
      if (p.y < g && p.vy < 0) {
        // 小石がはねると小さい土ぼこりが舞う (九周目: 粒子がつながって見える)
        if (p.vy < -1.6) puff(p.x, g + 0.05, p.z, 0, 0.5, 0, 0.22 + Math.random() * 0.15, 0.35);
        p.y = g; p.vy = -p.vy * 0.35; p.vx *= 0.55; p.vz *= 0.55;
      }
      const fade = (p.t > p.max - 0.25 ? (p.max - p.t) / 0.25 : 1) * p.size;
      e.set(p.rx + p.t * p.sr, p.ry + p.t * p.sr * 0.7, 0);
      q.setFromEuler(e);
      peb.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q, s3.set(fade, fade, fade)));
    }
    peb.instanceMatrix.needsUpdate = true;

    // 転がる先のすじ (RULES 4: 0.8 秒先まで)。a の戻りに従って曲がる (四周目)。
    // 着地のすぐ後は太い (五周目)
    const imp = landT < 0.5 ? Math.exp(-6 * landT) : 0;
    streakFx.update(t, imp, dt); // 十周目: 流れるリズムの進みも渡す
    trailFx.update(t, dt); // 十三周目: 転がりの轍 (地面に残る迹)
    // すじは速さに従って濃く (三周目): ゆっくりな tire のすじはうすい
    streakFx.mesh.material.opacity =
      Math.min(1, Math.max(0, Math.min(1, (t.v - 2) / 5)) * (1 + 0.3 * imp));
    if (dust.instanceColor) dust.instanceColor.needsUpdate = true;
    if (peb.instanceColor) peb.instanceColor.needsUpdate = true;
  }

  return {
    tire, wheel, body, pole, flag, streak: streakFx.mesh, trail: trailFx.mesh, update, reset,
    get streakLen() { return streakFx.len; },
  };
}