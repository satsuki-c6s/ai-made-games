// 工具みんなで使う小さな道具 (004 で tools.js から分けた)。計算は 1 字も変えない。
// 005: ctx を受け、場の外へ出ない計算は ctx.stage.edge がする。
import { sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';

// 主人公から押し離す(大物 2 種は押されない)。
export function pushFrom(ctx, e, px, pz, amount) {
  if (amount <= 0) return;
  if (KINDS[e.kind].boss) return;
  const d = Math.hypot(e.x - px, e.z - pz) || 1;
  e.x += ((e.x - px) / d) * amount;
  e.z += ((e.z - pz) / d) * amount;
  ctx.stage.edge(ctx, e, e.r, true);
}

// 当たる: 体力をへらし、どの工具で倒したかを覚えさせ、0.08 秒白っぽく光る目印 (e.hitT。描画用) を置く。
// 小さい「カン」の音の目印も置く(RULES 10。同時に 6 つまでの制限は鳴らす側の audio.js)。
// 075: 敵に盾があれば (KINDS[e.kind].guard)、guard が返す数を使う。
//   盾で受けた時 (返す数が dmg より小さい時) は、白っぽく光る目印 (hitT) と
//   「カン」の音は付けない (音は guard の側が 'guard' として出す)。
//   盾の無い敵は、今と 1 つも変わらない。
// 081: guard が dmg より大きい数を返す時 (でかモグの dizzy は 1.5 倍) は、
//   その数で体力をへらし、目印と音はいつもどおり付ける。
export function hit(S, e, dmg, src) {
  const K = KINDS[e.kind];
  let d = dmg;
  if (K.guard) {
    const got = K.guard(S, e, dmg, src);
    if (got !== dmg) {
      d = got;
      if (got <= dmg) { e.hp -= got; e.lastHit = src; return; }   // 盾で受けた時: 光らない・鳴らさない
    }
  }
  e.hp -= d; e.lastHit = src; e.hitT = 0.08; sfx(S, 'hit', 0, e.x, e.z);
}

// 帯の中に入っているか(長さ len・幅 width の帯。敵の端が届けば入る)。
export function inBand(e, px, pz, cosA, sinA, len, width) {
  const dx = e.x - px, dz = e.z - pz;
  const t = dx * cosA + dz * sinA;          // 帯の向きへの進み
  if (t < -e.r || t > len + e.r) return false;
  const perp = Math.abs(dx * -sinA + dz * cosA);   // 帯の中心からの横の距離
  return perp <= width / 2 + e.r;
}