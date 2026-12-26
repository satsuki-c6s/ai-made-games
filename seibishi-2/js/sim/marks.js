// 床の予告 (005): S.marks = [{ shape: 'circle' | 'band', x, z, r, x2, z2, w, t, dur }]。
// 毎刻み t を進め、dur を過ぎたら消す。描くのは view 側 (次の回)。
// 乱数は使わない。
export function markTick(S, dt) {
  for (let i = S.marks.length - 1; i >= 0; i--) {
    const m = S.marks[i];
    m.t += dt;
    if (m.t >= m.dur) S.marks.splice(i, 1);
  }
}
