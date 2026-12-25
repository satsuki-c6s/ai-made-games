// 工具の計算 (RULES 6)。ねじ飛ばし・回るスパナ・電撃・手伝いドローン・大きな磁石・落ちる鉄骨。
// 「当たる」「以内」は敵の半径の分も入れて決める。鉄骨の狙いだけは敵のまん中で決める。
import { TOOLS, FIELD, clamp, sfx } from './data.js';

const DEG = Math.PI / 180;

// A14 3 周目: 工具を出す時 (1 秒に 1 回程度) に新品だった配列と Set を使い回す。
// 順は従来と同じ (es の順に見る)。den の pts は S.denFx に残るので新品のまま。
const counts16 = new Array(16).fill(0);
const aliveArr = [];
const anglesArr = [];
const candArr = [];
const usedDen = new Set();
const usedDrone = new Set();

// 主人公から押し離す(大物 2 種は押されない)。
function pushFrom(e, px, pz, amount) {
  if (amount <= 0) return;
  if (e.kind === 'mid' || e.kind === 'last') return;
  const d = Math.hypot(e.x - px, e.z - pz) || 1;
  e.x += ((e.x - px) / d) * amount;
  e.z += ((e.z - pz) / d) * amount;
  e.x = clamp(e.x, -(FIELD - e.r), FIELD - e.r);
  e.z = clamp(e.z, -(FIELD - e.r), FIELD - e.r);
}

// 当たる: 体力をへらし、どの工具で倒したかを覚えさせ、0.08 秒白っぽく光る目印 (e.hitT。描画用) を置く。
// 小さい「カン」の音の目印も置く(RULES 10。同時に 6 つまでの制限は鳴らす側の audio.js)。
function hit(S, e, dmg, src) { e.hp -= dmg; e.lastHit = src; e.hitT = 0.08; sfx(S, 'hit', 0, e.x, e.z); }

// 帯の中に入っているか(長さ len・幅 width の帯。敵の端が届けば入る)。
function inBand(e, px, pz, cosA, sinA, len, width) {
  const dx = e.x - px, dz = e.z - pz;
  const t = dx * cosA + dz * sinA;          // 帯の向きへの進み
  if (t < -e.r || t > len + e.r) return false;
  const perp = Math.abs(dx * -sinA + dz * cosA);   // 帯の中心からの横の距離
  return perp <= width / 2 + e.r;
}

export function toolTick(S, cds, dt, rng) {
  const px = S.player.x, pz = S.player.z;
  const es = S.enemies;

  // --- ねじ飛ばし: 11 以内の一番近い敵へ投げる。2 本目からは 8 度ずつ開く。 ---
  const lv = S.tools.neji;
  if (lv > 0) {
    cds.neji -= dt;
    if (cds.neji <= 0) {
      let best = null, bd = Infinity;
      // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        const d = Math.hypot(e.x - px, e.z - pz) - e.r;
        if (d <= TOOLS.neji.range && d < bd) { bd = d; best = e; }
      }
      if (best) {
        // 届く所に敵がいない時は待ち、来たらすぐ出す。
        cds.neji = TOOLS.neji.gap[lv - 1];
        const n = TOOLS.neji.count[lv - 1];
        const base = Math.atan2(best.z - pz, best.x - px);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * (8 * DEG);
          S.shots.push({
            x: px, z: pz,
            vx: Math.cos(a) * TOOLS.neji.speed, vz: Math.sin(a) * TOOLS.neji.speed,
            r: TOOLS.neji.r, dmg: TOOLS.neji.dmg[lv - 1],
            life: TOOLS.neji.life, left: TOOLS.neji.hits[lv - 1], src: 'neji',
          });
        }
      }
    }
  }
  // 飛ぶねじの動きと当たり。
  for (let i = S.shots.length - 1; i >= 0; i--) {
    const s = S.shots[i];
    s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
    let dead = s.life <= 0 || Math.abs(s.x) > FIELD || Math.abs(s.z) > FIELD;
    if (!dead) {
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - s.x, e.z - s.z) <= s.r + e.r) {
          hit(S, e, s.dmg, 'neji');
          pushFrom(e, px, pz, TOOLS.neji.push);
          if (--s.left <= 0) { dead = true; break; }
        }
      }
    }
    if (dead) S.shots.splice(i, 1);
  }

  // --- 回るスパナ: 1 秒に 200 度で回る。当たる半径 0.6。同じ敵には 0.4 秒に 1 度。 ---
  const slv = S.tools.spana;
  if (slv > 0) {
    S.spanaAngle = (S.spanaAngle + TOOLS.spana.spin * DEG * dt) % (Math.PI * 2);
    const n = TOOLS.spana.count[slv - 1];
    const ring = TOOLS.spana.ring[slv - 1];
    const dmg = TOOLS.spana.dmg[slv - 1];
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) continue;
      if (e.spCd > 0) { e.spCd -= dt; continue; }
      for (let i = 0; i < n; i++) {
        const a = S.spanaAngle + (i * Math.PI * 2) / n;
        const hx = px + Math.cos(a) * ring, hz = pz + Math.sin(a) * ring;
        if (Math.hypot(e.x - hx, e.z - hz) <= TOOLS.spana.r + e.r) {
          hit(S, e, dmg, 'spana');
          e.spCd = 0.4;
          pushFrom(e, px, pz, TOOLS.spana.push);
          break;
        }
      }
    }
  }

  // --- 電撃: 9 以内の一番近い敵から、4 以内のまだ当たっていない敵へ次々に移る。 ---
  const dlv = S.tools.den;
  if (dlv > 0) {
    cds.den -= dt;
    if (cds.den <= 0) {
      let first = null, bd = Infinity;
      // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - px, e.z - pz) - e.r;
        if (d <= TOOLS.den.range && d < bd) { bd = d; first = e; }
      }
      if (first) {
        cds.den = TOOLS.den.gap[dlv - 1];
        const hits = TOOLS.den.hits[dlv - 1];
        const dmg = TOOLS.den.dmg[dlv - 1];
        // A14 3 周目: used は使い回しの Set (clear してまた使う)。pts は denFx に
        // 残って view が読むので、ここだけ従来どおり新品の配列。
        usedDen.clear();
        usedDen.add(first.id);
        const pts = [[px, pz], [first.x, first.z]];
        hit(S, first, dmg, 'den');
        let cur = first;
        for (let h = 1; h < hits; h++) {
          let next = null, nd = Infinity;
          for (let i = 0; i < es.length; i++) {
            const e = es[i];
            if (e.hp <= 0 || usedDen.has(e.id)) continue;
            const d = Math.hypot(e.x - cur.x, e.z - cur.z) - e.r;
            if (d <= TOOLS.den.jump && d < nd) { nd = d; next = e; }
          }
          if (!next) break;
          usedDen.add(next.id);
          hit(S, next, dmg, 'den');
          pts.push([next.x, next.z]);
          cur = next;
        }
        S.denFx = { pts, t: 0.12, seed: ++S.fxSeed };   // 光は 0.12 秒(絵用)
      }
    }
  }
  if (S.denFx && (S.denFx.t -= dt) <= 0) S.denFx = null;

  // --- 手伝いドローン: 16 の向きのうち、帯の中の敵が一番多い向きから出す。 ---
  const drv = S.tools.drone;
  if (drv > 0) {
    cds.drone -= dt;
    if (cds.drone <= 0) {
      const beams = TOOLS.drone.beams[drv - 1];
      const len = TOOLS.drone.len[drv - 1];
      const width = TOOLS.drone.width[drv - 1];
      const dmg = TOOLS.drone.dmg[drv - 1];
      const STEP = Math.PI / 8;   // 22.5 度
      // 16 の向きそれぞれで帯の中の敵を数える。
      // A14 3 周目: counts/alive は使い回し (毎コマ新品だった物をモジュール定数に)。
      counts16.fill(0);
      aliveArr.length = 0;
      const counts = counts16;
      const alive = aliveArr;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.hp <= 0) continue;
        alive.push(e);
        const ang = Math.atan2(e.z - pz, e.x - px);
        const dist = Math.hypot(e.x - px, e.z - pz);
        for (let k = 0; k < 16; k++) {
          const rel = ang - k * STEP;
          const t = dist * Math.cos(rel);
          if (t < -e.r || t > len + e.r) continue;
          if (Math.abs(dist * Math.sin(rel)) <= width / 2 + e.r) counts[k]++;
        }
      }
      let best = 0;
      for (let k = 1; k < 16; k++) if (counts[k] > counts[best]) best = k;
      // 届く所に敵がいない時は待ち、来たらすぐ出す。
      if (counts[best] > 0) {
        // 光が 2 本・3 本の時は、一番多い向きから等しい角度(22.5 度)に分ける。
        // A14 3 周目: angles/used も使い回し (droneFx.angles は view が同じコマに読むので
        // 中身は従来と同じ。次の fired で作り直される)。
        anglesArr.length = 0;
        const angles = anglesArr;
        for (let i = 0; i < beams; i++) angles.push(best * STEP + (i - (beams - 1) / 2) * STEP);
        // 帯の敵全部に当たる(1 体に 1 度だけ)。
        usedDrone.clear();
        for (let bi = 0; bi < angles.length; bi++) {
          const a = angles[bi];
          const cosA = Math.cos(a), sinA = Math.sin(a);
          for (let i = 0; i < alive.length; i++) {
            const e = alive[i];
            if (usedDrone.has(e.id) || !inBand(e, px, pz, cosA, sinA, len, width)) continue;
            usedDrone.add(e.id);
            hit(S, e, dmg, 'drone');
            pushFrom(e, px, pz, TOOLS.drone.push);
          }
        }
        S.droneFx = { angles, len, width, t: 0.15 };   // 帯は 0.15 秒(絵用)
        cds.drone = TOOLS.drone.gap[drv - 1];
      }
    }
  }
  if (S.droneFx && (S.droneFx.t -= dt) <= 0) S.droneFx = null;

  // --- 大きな磁石: 輪の中の敵を遅くし、1 秒ごとに輪の中の敵全部に当たる。 ---
  const jlv = S.tools.jisyaku;
  if (jlv > 0) {
    const ring = TOOLS.jisyaku.ring[jlv - 1];
    const slow = TOOLS.jisyaku.slow[jlv - 1];
    const dmg = TOOLS.jisyaku.dmg[jlv - 1];
    // 遅くする(大物 2 種は磁石で遅くならない)。e.slowFrac は敵の動きの計算が使う。
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) { e.slowFrac = 0; continue; }
      const inRing = Math.hypot(e.x - px, e.z - pz) <= ring + e.r;
      e.slowFrac = inRing && e.kind !== 'mid' && e.kind !== 'last' ? slow : 0;
    }
    cds.jisyaku -= dt;
    if (cds.jisyaku <= 0) {
      let any = false;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - px, e.z - pz) <= ring + e.r) {
          hit(S, e, dmg, 'jisyaku');
          any = true;
        }
      }
      if (any) {
        cds.jisyaku = 1;             // 1 秒ごとに当たる
        S.magFx = { t: 1 };          // 輪が広がる目印(絵用)
      } else {
        cds.jisyaku = 0;             // 敵がいない時は待ち、来たらすぐ出す
      }
    }
  }
  if (S.magFx && (S.magFx.t -= dt) <= 0) S.magFx = null;

  // --- 落ちる鉄骨: 10 以内の敵をでたらめに選び(狙いは敵のまん中)、
  //     影を出して 0.5 秒後に落とす。円の中の敵全部に当たる。 ---
  const tlv = S.tools.tekkotsu;
  if (tlv > 0) {
    cds.tekkotsu -= dt;
    if (cds.tekkotsu <= 0) {
      // A14 3 周目: cand は使い回し (選ぶ時の新品の配列だった物をモジュール定数に)。
      candArr.length = 0;
      const cand = candArr;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - px, e.z - pz) <= TOOLS.tekkotsu.range) cand.push(e);
      }
      if (cand.length > 0) {
        cds.tekkotsu = TOOLS.tekkotsu.gap[tlv - 1];
        const n = Math.min(TOOLS.tekkotsu.count[tlv - 1], cand.length);
        // でたらめに n 体選ぶ(種つきの乱数。部分 shuffle)。
        for (let i = cand.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [cand[i], cand[j]] = [cand[j], cand[i]];
        }
        const cr = TOOLS.tekkotsu.cr[tlv - 1];
        for (let i = 0; i < n; i++) {
          S.drops.push({ x: cand[i].x, z: cand[i].z, t: 0.5, r: cr, dmg: TOOLS.tekkotsu.dmg[tlv - 1] });
        }
      }
    }
  } else if (S.drops.length > 0) {
    S.drops.length = 0;   // 工具が無いら残った狙いは消す
  }
  // 落ちた鉄骨の当たりと土けむり。
  for (let i = S.drops.length - 1; i >= 0; i--) {
    const d = S.drops[i];
    d.t -= dt;
    if (d.t > 0) continue;
    S.drops.splice(i, 1);
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) continue;
      const dist = Math.hypot(e.x - d.x, e.z - d.z);
      if (dist > d.r + e.r) continue;   // 「当たる」は敵の半径の分も入れる
      hit(S, e, d.dmg, 'tekkotsu');
      if (e.kind === 'mid' || e.kind === 'last') continue;   // 大物 2 種は押されない
      // 押し 0.6: 落ちた所から遠ざかる。
      const ux = dist > 1e-4 ? (e.x - d.x) / dist : 1;
      const uz = dist > 1e-4 ? (e.z - d.z) / dist : 0;
      e.x = clamp(e.x + ux * TOOLS.tekkotsu.push, -(FIELD - e.r), FIELD - e.r);
      e.z = clamp(e.z + uz * TOOLS.tekkotsu.push, -(FIELD - e.r), FIELD - e.r);
    }
    S.dust.push({ x: d.x, z: d.z, r: d.r, t: 0.35 });   // 土けむり(絵用)
    S.shakeT = 0.1;                                      // 画面が 0.1 秒ゆれる(絵用)
    sfx(S, 'zun', 0, d.x, d.z);                     // 重い「ズン」(落ちた所の位置)
  }
  if (S.dust.length > 8) S.dust.splice(0, S.dust.length - 8);
  for (let i = S.dust.length - 1; i >= 0; i--) {
    if ((S.dust[i].t -= dt) <= 0) S.dust.splice(i, 1);
  }
}