// 金のゴツ (083): 金色のゴツ 1 体が、主人公からいつも逃げる出来事。
// 数の表:
//   warn 2・dur 20 | 出す場所: 主人公から 5.5 メートル (ふちや海に近すぎる時は反対側)
//   体力 = 260 + S.time × 1.6 (四捨五入)・速さ 3.9・kind 'gotsu'・gold: true
//   出てから 1.2 秒は 'hello' でその場に立つ (工具は当たる)。その後、主人公から逃げる
//     (場のふち・海の 3 メートル手前では横へ曲がる)
//   触れても主人公は減らない・海へは落ちない・波には押されない
//   体力が 8% 減るごとに、ねじ 2 つをその場に落とす
//   直すと: ねじ 40 個がまわり 1〜4 メートルに噴水のように散る + 500 点
//     (ごほうびは kills.js の killSweep が付ける。S.event.perfect = true)
//   20 秒たったら手を振って消える (数に入れない)
// S.spawned.gotsu には足さない (行進のコロと同じ決まり)。
import { KINDS } from '../kinds/index.js';
import { dropScrew } from '../kills.js';

const V = 3.9;             // 速さ (メートル/秒。主人公 5 より遅く、追いつける)
const HP0 = 260, HPK = 1.6;   // 体力 = 260 + S.time × 1.6
const SPAWN_D = 5.5;       // 主人公からの距離 (メートル)
const HELLO = 1.2;         // 出てから立つ秒数 (この間は逃げない)
const DROP_PCT = 0.08;     // 体力が 8% 減るごと
const DROP_N = 2;          // ねじ 2 つ
const SEA_BACK = 3;        // 海の 3 メートル手前では横へ曲がる
const WARN = 2;            // 予告の秒数 (ev.t はここから数える)
const DUR = 20;            // 出来事の長さ (秒)

// 主人公から逃げる。場のふち・海の 3 メートル手前では横へ曲がる。
function kinMove(ctx, e, dt) {
  const { S, stage } = ctx;
  const p = S.player;
  let dx = e.x - p.x, dz = e.z - p.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  const sea = stage.sea != null ? stage.sea : stage.half.x;
  const left = stage.left != null ? stage.left : -stage.half.x;
  const r = e.r;
  const x0 = left + r, x1 = sea - SEA_BACK - r;
  const z0 = -(stage.half.z - r), z1 = stage.half.z - r;
  const inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  let nx = e.x + dx * V * dt;
  let nz = e.z + dz * V * dt;
  if (!inside(nx, nz)) {
    // 横へ曲がる (垂直の方向。中に入れる方を選ぶ)。
    const tx = -dz * V * dt, tz = dx * V * dt;
    if (inside(e.x + tx, e.z + tz)) { nx = e.x + tx; nz = e.z + tz; }
    else if (inside(e.x - tx, e.z - tz)) { nx = e.x - tx; nz = e.z - tz; }
    else { nx = e.x; nz = e.z; }
  }
  e.x = nx; e.z = nz;
  // 083a: 動いた後は stage.edge (部品倉庫の棚を通りぬけない)。
  stage.edge(ctx, e, e.r, false);
  // 海へは落ちない (どこにおされても岸の上)。
  if (e.x > sea - e.r) e.x = sea - e.r;
}

export default {
  id: 'kin', name: '金のゴツ', warn: WARN, dur: DUR,
  start(ctx, ev) {
    const { S, rng, stage } = ctx;
    const K = KINDS.gotsu;
    const hp = Math.round(HP0 + S.time * HPK);
    // 097a: 向きは同じ乱数 1 回で決める。画面の見える所 (上側・z の小さい方) だけ:
    //   まっすぐ上から左右 70 度まで。だめなら 左右の反対に折り返し → 0.5 ずつ回す → 反対側。
    const a0 = -Math.PI / 2 + (rng() * 2 - 1) * 1.22;
    const sea0 = stage.sea != null ? stage.sea : stage.half.x;
    const left0 = stage.left != null ? stage.left : -stage.half.x;
    const spot = (ang) => {
      const x = S.player.x + Math.cos(ang) * SPAWN_D;
      const z = S.player.z + Math.sin(ang) * SPAWN_D;
      return x >= left0 + K.r && x <= sea0 - SEA_BACK - K.r &&
        z >= -(stage.half.z - K.r) && z <= stage.half.z - K.r;
    };
    const a = (() => {
      if (spot(a0)) return a0;
      if (spot(Math.PI - a0)) return Math.PI - a0;   // 左右の反対に折り返した向き (x だけ反対)
      for (let k = 1; k * 0.5 <= 1.22 + 1e-9; k++) {
        for (const s of [1, -1]) {
          const t = a0 + s * k * 0.5;
          // 上側の中だけ (a0 と同じ範囲)。
          if (t >= -Math.PI / 2 - 1.22 && t <= -Math.PI / 2 + 1.22 && spot(t)) return t;
        }
      }
      return a0 + Math.PI;   // どれもだめなら、今と同じ反対側
    })();
    const e = {
      id: ctx.nextId++, kind: 'gotsu', gold: true,
      x: S.player.x + Math.cos(a) * SPAWN_D,
      z: S.player.z + Math.sin(a) * SPAWN_D,
      r: K.r, hp, max: hp,
      st: 'hello', vx: 0, vz: 0,
      kin: { dropN: 0 },   // 8%ごとのねじの数
    };
    // 海へ出さない (港では岸の上におさえてから、海の 3 メートル手前までに挟む)。
    stage.edge(ctx, e, e.r, false);
    const sea = stage.sea != null ? stage.sea : stage.half.x;
    if (e.x > sea - SEA_BACK - e.r) e.x = sea - SEA_BACK - e.r;
    S.enemies.push(e);
  },
  tick(ctx, ev, dt) {
    const { S } = ctx;
    let e = null;
    for (let i = 0; i < S.enemies.length; i++) {
      if (S.enemies[i].gold) { e = S.enemies[i]; break; }
    }
    if (!e) return;   // 直された (ごほうびは killSweep の e.gold が付ける)
    // 083a: 終わりの 1.2 秒は止まって 'bye' (手を振る絵)。工具は当たる。
    // 084b: 出てからの 1.2 秒は 'hello' でその場に立つ (工具は当たる)。
    if (ev.t >= WARN + ev.dur - 1.2) {
      e.st = 'bye';
    } else if (ev.t < WARN + HELLO) {
      e.st = 'hello';
    } else {
      kinMove(ctx, e, dt);
    }
    // 体力が 8% 減るごとに、ねじ 2 つをその場に落とす。
    const lost = e.max - e.hp;
    const n = Math.floor(lost / (e.max * DROP_PCT));
    while (e.kin.dropN < n) {
      e.kin.dropN++;
      dropScrew(ctx, e.x, e.z, DROP_N);
    }
  },
  end(ctx, ev) {
    // 20 秒たったら: 手を振って消える (数に入れない)。
    const { S } = ctx;
    for (let i = S.enemies.length - 1; i >= 0; i--) {
      if (S.enemies[i].gold) S.enemies.splice(i, 1);
    }
  },
};
