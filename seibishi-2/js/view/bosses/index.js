// 大物の絵のまとめ (025): 1 種 1 file。js/view/bosses/mid.js (つかみクレーン) と
// js/view/bosses/last.js (大かまど) と js/view/bosses/ikari.js (大いかり。043)。
// 066: js/view/bosses/taisho.js (コンテナ大将。部品倉庫の last)。
// 071: js/view/bosses/taabin.js (大タービン。発電所の屋上の last)。
// 074: js/view/bosses/dekakoro.js (でかコロ。港の mid)。
// 080: js/view/bosses/dekatate.js (でかタテ。部品倉庫の mid。直った時の絵付き)。
// 082: js/view/bosses/dekamogu.js (でかモグ。発電所の屋上の mid。直った時の絵付き)。
// view.js は buildBosses/syncBosses を呼ぶ。
// 直った時の絵も各 file の collapse (つかみクレーン 3.85 秒・大かまど 4.85 秒・大いかり 4.85 秒)。
// 043c: 大いかりは海のそば (x > 19) で直した時、まず岸へ歩く時間 (healWalkT) が足わる。
// 大かまどの dash の土けむりだけ js/view/bossfx.js の puffAt を使う。毎コマ新しい物を作らない。
import { puffAt } from '../bossfx.js';
import { healWalkT } from './ikariheal.js';
import midMod from './mid.js';
import lastMod from './last.js';
import ikariMod from './ikari.js';
import taishoMod from './taisho.js';   // 066: コンテナ大将
import taabinMod from './taabin.js';   // 071: 大タービン (発電所の屋上の last)
import dekakoroMod from './dekakoro.js';   // 074: でかコロ (港の mid)
import dekatateMod from './dekatate.js';   // 079: でかタテ (部品倉庫の mid。080: 絵付き)
import dekamoguMod from './dekamogu.js';   // 081: でかモグ (発電所の屋上の mid。082: 絵付き)

export function buildBosses(scene) {
  const midB = midMod.build(scene);
  const lastB = lastMod.build(scene);
  const ikariB = ikariMod.build(scene);
  const taishoB = taishoMod.build(scene);   // 066
  const taabinB = taabinMod.build(scene);   // 071
  const dekakoroB = dekakoroMod.build(scene);   // 074
  const dekatateB = dekatateMod.build(scene);   // 079
  const dekamoguB = dekamoguMod.build(scene);   // 081
  return {
    midB, lastB, ikariB, taishoB, taabinB, dekakoroB, dekatateB, dekamoguB,
    // つかみクレーン: 直った時の絵の目印 (midB の seen とは別に持つ)。
    midSeen: false, midDie: null, midLast: { x: 0, z: 0, ry: 0, r: 1.6 },
    // 大かまど: 直った時の絵の目印 (lastB の seen とは別に持つ)。
    lastSeen: false, lastDie: null, lastLast: { x: 0, z: 0, ry: 0, r: 2.3 },
    // 大いかり: 直った時の絵の目印 (ikariB の seen とは別に持つ。043)。
    ikariSeen: false, ikariDie: null, ikariLast: { x: 0, z: 0, ry: 0, r: 2.2 },
    // コンテナ大将: 直った時の絵の目印 (taishoB の seen とは別に持つ。066)。
    taishoSeen: false, taishoDie: null, taishoLast: { x: 0, z: 0, ry: 0, r: 2.2 },
    // 大タービン: 直った時の絵の目印 (taabinB の seen とは別に持つ。071)。
    taabinSeen: false, taabinDie: null, taabinLast: { x: 0, z: 0, ry: 0, r: 2.3 },
    // でかコロ: 直った時の絵の目印 (dekakoroB の seen とは別に持つ。074)。
    dekakoroSeen: false, dekakoroDie: null, dekakoroLast: { x: 0, z: 0, ry: 0, r: 2.0 },
    // でかタテ: 直った時の絵の目印 (dekakoroB と同じ。079 → 080: 直った時の絵付き)。
    dekatateSeen: false, dekatateDie: null, dekatateLast: { x: 0, z: 0, ry: 0, r: 1.9 },
    // でかモグ: 直った時の絵の目印 (081 → 082: 直った時の絵付き)。
    dekamoguSeen: false, dekamoguDie: null, dekamoguLast: { x: 0, z: 0, ry: 0, r: 1.8 },
    // dash の土けむりの間隔 (0.09 秒ごと)。
    dashT: 0, dashN: 0, lastNow: -1,
    simRef: null,
  };
}

export function syncBosses(b, sim, now, fx) {
  const dt = b.lastNow < 0 ? 0 : Math.min(0.1, Math.max(0, now - b.lastNow));
  b.lastNow = now;
  // 新しい sim (もう一度) は目印を捨てる (前の sim の位置から描かないように)。
  if (b.simRef !== sim) {
    b.simRef = sim;
    b.midSeen = false;
    b.midDie = null;
    b.lastSeen = false;
    b.lastDie = null;
    b.ikariSeen = false;
    b.ikariDie = null;
    b.taishoSeen = false;
    b.taishoDie = null;
    b.taabinSeen = false;
    b.taabinDie = null;
    b.dekakoroSeen = false;
    b.dekakoroDie = null;
    b.dekatateSeen = false;
    b.dekatateDie = null;
    b.dekamoguSeen = false;
    b.dekamoguDie = null;
    midMod.hide(b.midB);
    lastMod.hide(b.lastB);
    ikariMod.hide(b.ikariB);
    taishoMod.hide(b.taishoB);
    taabinMod.hide(b.taabinB);
    dekakoroMod.hide(b.dekakoroB);
    dekatateMod.hide(b.dekatateB);
    dekamoguMod.hide(b.dekamoguB);
  }

  let mid = null, last = null, ikari = null, taisho = null, taabin = null, dekakoro = null, dekatate = null;
  let dekamogu = null;
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.kind === 'mid' && !mid) mid = e;
    if (e.kind === 'last' && !last) last = e;
    if (e.kind === 'ikari' && !ikari) ikari = e;
    if (e.kind === 'taisho' && !taisho) taisho = e;   // 066
    if (e.kind === 'taabin' && !taabin) taabin = e;   // 071
    if (e.kind === 'dekakoro' && !dekakoro) dekakoro = e;   // 074
    if (e.kind === 'dekatate' && !dekatate) dekatate = e;   // 079
    if (e.kind === 'dekamogu' && !dekamogu) dekamogu = e;   // 081
  }

  // --- つかみクレーン (024: js/view/bosses/mid.js) ---
  if (mid) {
    b.midSeen = true;
    b.midDie = null;
    b.midLast.x = mid.x; b.midLast.z = mid.z; b.midLast.r = mid.r;
    midMod.draw(b.midB, mid, now, sim);
  } else if (b.midSeen) {
    // 直った (S.enemies から消えた)。崩れて飛び散る絵は使わず、mid.js の直った時の絵。
    b.midSeen = false;
    b.midDie = { t0: now, x: b.midLast.x, z: b.midLast.z, ry: b.midB.root.rotation.y, r: b.midLast.r };
  }
  if (b.midDie) {
    const t = now - b.midDie.t0;
    if (t <= 3.85) {
      midMod.collapse(b.midB, b.midDie, t);
    } else {
      midMod.hide(b.midB);
      b.midDie = null;
    }
  } else if (!mid) {
    midMod.hide(b.midB);
  }

  // --- 大かまど (025: js/view/bosses/last.js) ---
  if (last) {
    b.lastSeen = true;
    b.lastDie = null;
    b.lastLast.x = last.x; b.lastLast.z = last.z; b.lastLast.r = last.r;
    lastMod.draw(b.lastB, last, now, sim);
    // dash の間、後ろに丸い土けむり (突っ込み方向の逆向き。0.09 秒ごと)。
    if (last.st === 'dash') {
      b.dashT -= dt;
      if (b.dashT <= 0) {
        b.dashT = 0.09;
        b.dashN = 1 - b.dashN;
        puffAt(fx, 2 + b.dashN, last.x - last.vx * 1.6, last.z - last.vz * 1.6);
      }
    } else {
      b.dashT = 0;
    }
  } else if (b.lastSeen) {
    // 直った (S.enemies から消えた)。last.js の直った時の絵 (2.45 秒 + きらっと紙ふぶき)。
    b.lastSeen = false;
    b.lastDie = { t0: now, x: b.lastLast.x, z: b.lastLast.z, ry: b.lastB.root.rotation.y, r: b.lastLast.r };
  }
  if (b.lastDie) {
    const t = now - b.lastDie.t0;
    if (t <= 4.85) {
      lastMod.collapse(b.lastB, b.lastDie, t, now);
    } else {
      lastMod.hide(b.lastB);
      b.lastDie = null;
    }
  } else if (!last) {
    lastMod.hide(b.lastB);
  }

  // --- 大いかり (043: js/view/bosses/ikari.js。港の last) ---
  if (ikari) {
    b.ikariSeen = true;
    b.ikariDie = null;
    b.ikariLast.x = ikari.x; b.ikariLast.z = ikari.z; b.ikariLast.r = ikari.r;
    ikariMod.draw(b.ikariB, ikari, now, sim);
  } else if (b.ikariSeen) {
    // 直った (S.enemies から消えた)。ikari.js の直った時の絵 (4.85 秒)。
    // 043c: 海のそばで直した時は岸へ歩く時間が足わる (tEnd まで)。
    b.ikariSeen = false;
    b.ikariDie = { t0: now, x: b.ikariLast.x, z: b.ikariLast.z, ry: b.ikariB.root.rotation.y,
      r: b.ikariLast.r, tEnd: 4.85 + healWalkT(b.ikariLast.x) };
  }
  if (b.ikariDie) {
    const t = now - b.ikariDie.t0;
    if (t <= b.ikariDie.tEnd) {
      ikariMod.collapse(b.ikariB, b.ikariDie, t, now);
    } else {
      ikariMod.hide(b.ikariB);
      b.ikariDie = null;
    }
  } else if (!ikari) {
    ikariMod.hide(b.ikariB);
  }

  // --- コンテナ大将 (066: js/view/bosses/taisho.js。部品倉庫の last) ---
  if (taisho) {
    b.taishoSeen = true;
    b.taishoDie = null;
    b.taishoLast.x = taisho.x; b.taishoLast.z = taisho.z; b.taishoLast.r = taisho.r;
    taishoMod.draw(b.taishoB, taisho, now, sim);
  } else if (b.taishoSeen) {
    // 直った (S.enemies から消えた)。taishoheal.js の直った時の絵 (4.85 秒)。
    b.taishoSeen = false;
    b.taishoDie = { t0: now, x: b.taishoLast.x, z: b.taishoLast.z, ry: b.taishoB.root.rotation.y,
      r: b.taishoLast.r };
  }
  if (b.taishoDie) {
    const t = now - b.taishoDie.t0;
    if (t <= 4.85) {
      taishoMod.collapse(b.taishoB, b.taishoDie, t, now);
    } else {
      taishoMod.hide(b.taishoB);
      b.taishoDie = null;
    }
  } else if (!taisho) {
    taishoMod.hide(b.taishoB);
  }

  // --- 大タービン (071: js/view/bosses/taabin.js。発電所の屋上の last) ---
  if (taabin) {
    b.taabinSeen = true;
    b.taabinDie = null;
    b.taabinLast.x = taabin.x; b.taabinLast.z = taabin.z; b.taabinLast.r = taabin.r;
    taabinMod.draw(b.taabinB, taabin, now, sim);
  } else if (b.taabinSeen) {
    // 直った (S.enemies から消えた)。taabinheal.js の直った時の絵 (4.85 秒)。
    b.taabinSeen = false;
    b.taabinDie = { t0: now, x: b.taabinLast.x, z: b.taabinLast.z, ry: b.taabinB.root.rotation.y,
      r: b.taabinLast.r };
  }
  if (b.taabinDie) {
    const t = now - b.taabinDie.t0;
    if (t <= 4.85) {
      taabinMod.collapse(b.taabinB, b.taabinDie, t, now);
    } else {
      taabinMod.hide(b.taabinB);
      b.taabinDie = null;
    }
  } else if (!taabin) {
    taabinMod.hide(b.taabinB);
  }

  // --- でかコロ (074: js/view/bosses/dekakoro.js。港の mid) ---
  if (dekakoro) {
    b.dekakoroSeen = true;
    b.dekakoroDie = null;
    b.dekakoroLast.x = dekakoro.x; b.dekakoroLast.z = dekakoro.z; b.dekakoroLast.r = dekakoro.r;
    dekakoroMod.draw(b.dekakoroB, dekakoro, now, sim);
  } else if (b.dekakoroSeen) {
    // 直った (S.enemies から消えた)。dekakoroheal.js の直った時の絵 (4.85 秒)。
    b.dekakoroSeen = false;
    b.dekakoroDie = { t0: now, x: b.dekakoroLast.x, z: b.dekakoroLast.z, ry: b.dekakoroB.root.rotation.y,
      r: b.dekakoroLast.r };
  }
  if (b.dekakoroDie) {
    const t = now - b.dekakoroDie.t0;
    if (t <= 4.85) {
      dekakoroMod.collapse(b.dekakoroB, b.dekakoroDie, t, now);
    } else {
      dekakoroMod.hide(b.dekakoroB);
      b.dekakoroDie = null;
    }
  } else if (!dekakoro) {
    dekakoroMod.hide(b.dekakoroB);
  }

  // --- でかタテ (079: js/view/bosses/dekatate.js。部品倉庫の mid) ---
  // 080: 直った時の絵は decatateheal.js (4.85 秒)。でかコロと同じ目印の作り。
  if (dekatate) {
    b.dekatateSeen = true;
    b.dekatateDie = null;
    b.dekatateLast.x = dekatate.x; b.dekatateLast.z = dekatate.z; b.dekatateLast.r = dekatate.r;
    dekatateMod.draw(b.dekatateB, dekatate, now, sim);
  } else if (b.dekatateSeen) {
    // 直った (S.enemies から消えた)。dekatateheal.js の直った時の絵 (4.85 秒)。
    b.dekatateSeen = false;
    b.dekatateDie = { t0: now, x: b.dekatateLast.x, z: b.dekatateLast.z,
      ry: b.dekatateB.root.rotation.y, r: b.dekatateLast.r };
  }
  if (b.dekatateDie) {
    const t = now - b.dekatateDie.t0;
    if (t <= 4.85) {
      dekatateMod.collapse(b.dekatateB, b.dekatateDie, t, now);
    } else {
      dekatateMod.hide(b.dekatateB);
      b.dekatateDie = null;
    }
  } else if (!dekatate) {
    dekatateMod.hide(b.dekatateB);
  }

  // --- でかモグ (081: js/view/bosses/dekamogu.js。発電所の屋上の mid) ---
  // 082: 直った時の絵は dekamoguheal.js (4.85 秒)。でかタテと同じ目印の作り。
  if (dekamogu) {
    b.dekamoguSeen = true;
    b.dekamoguDie = null;
    b.dekamoguLast.x = dekamogu.x; b.dekamoguLast.z = dekamogu.z; b.dekamoguLast.r = dekamogu.r;
    dekamoguMod.draw(b.dekamoguB, dekamogu, now, sim);
  } else if (b.dekamoguSeen) {
    // 直った (S.enemies から消えた)。dekamoguheal.js の直った時の絵 (4.85 秒)。
    b.dekamoguSeen = false;
    b.dekamoguDie = { t0: now, x: b.dekamoguLast.x, z: b.dekamoguLast.z,
      ry: b.dekamoguB.root.rotation.y, r: b.dekamoguLast.r };
  }
  if (b.dekamoguDie) {
    const t = now - b.dekamoguDie.t0;
    if (t <= 4.85) {
      dekamoguMod.collapse(b.dekamoguB, b.dekamoguDie, t, now);
    } else {
      dekamoguMod.hide(b.dekamoguB);
      b.dekamoguDie = null;
    }
  } else if (!dekamogu) {
    dekamoguMod.hide(b.dekamoguB);
  }
}