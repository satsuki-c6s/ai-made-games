// タイル職人 — 形の表 (RULES §4) と 色と模様の表 (ART)。データだけ。
// id は表の上からの順: dot=1, bar2=2, bar3=3, bar4=4, bar5=5, sq2=6, sq3=7,
// el3=8, el5=9, tee=10, rect23=11。
// cells は「左上を (0,0) にした」向きのマス一覧 [[x,y],...]。
(function () {
  'use strict';

  // 正規化: 最小の x,y を 0 にずらし、y→x の順に整列。
  function norm(cells) {
    var mx = Math.min.apply(null, cells.map(function (c) { return c[0]; }));
    var my = Math.min.apply(null, cells.map(function (c) { return c[1]; }));
    return cells
      .map(function (c) { return [c[0] - mx, c[1] - my]; })
      .sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  }
  // 90 度回転 (右回り) + 正規化。
  function rot(cells) {
    return norm(cells.map(function (c) { return [c[1], -c[0]]; }));
  }
  // n 向きのリストを作る (対称で重複しなくても、そのまま n 個)。
  function rots(cells, n) {
    var out = [norm(cells)];
    for (var i = 1; i < n; i++) out.push(rot(out[i - 1]));
    return out;
  }

  var DEFS = [
    { name: 'dot',    cells: [[[0, 0]]] },
    { name: 'bar2',   cells: rots([[0, 0], [1, 0]], 2) },
    { name: 'bar3',   cells: rots([[0, 0], [1, 0], [2, 0]], 2) },
    { name: 'bar4',   cells: rots([[0, 0], [1, 0], [2, 0], [3, 0]], 2) },
    { name: 'bar5',   cells: rots([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], 2) },
    { name: 'sq2',    cells: [norm([[0, 0], [1, 0], [0, 1], [1, 1]])] },
    { name: 'sq3',    cells: [norm([[0, 0], [1, 0], [2, 0],
                                    [0, 1], [1, 1], [2, 1],
                                    [0, 2], [1, 2], [2, 2]])] },
    // 2×2 の 1 マス欠け (4 向き)。
    { name: 'el3',    cells: rots([[0, 0], [1, 0], [0, 1]], 4) },
    // 3×3 の角に沿う折れ線 (縦 3・横 3) (4 向き)。
    { name: 'el5',    cells: rots([[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], 4) },
    // ■■■ の真ん中の下に 1 マス (4 向き)。
    { name: 'tee',    cells: rots([[0, 0], [1, 0], [2, 0], [1, 1]], 4) },
    // 3×2 と 2×3 (2 向き)。
    { name: 'rect23', cells: [norm([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]]),
                              norm([[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]])] },
  ];

  var PIECES = DEFS.map(function (d, i) {
    return { id: i + 1, name: d.name, cells: d.cells };
  });

  // ART: 形はつや消しの焼き物。6 色 × 5 模様 (無地・十字・点 4 つ・斜め線・丸)。
  // 表は RULES の形の番号順 (1 れんが無地 … 11 若草無地)。
  var COLORS = {
    brick: '#B5654A', mustard: '#BF9632', celadon: '#6FA89A',
    indigo: '#4A6C9C', younggrass: '#7FA34A', cherry: '#C9848F',
  };
  var SKINS = [
    { color: COLORS.brick,      pattern: 'plain'  }, // 1  れんが無地
    { color: COLORS.mustard,    pattern: 'cross'  }, // 2  からし十字
    { color: COLORS.celadon,    pattern: 'dots'   }, // 3  青磁点
    { color: COLORS.indigo,     pattern: 'diag'   }, // 4  藍斜め
    { color: COLORS.younggrass, pattern: 'circle' }, // 5  若草丸
    { color: COLORS.cherry,     pattern: 'plain'  }, // 6  桜無地
    { color: COLORS.brick,      pattern: 'dots'   }, // 7  れんが点
    { color: COLORS.mustard,    pattern: 'diag'   }, // 8  からし斜め
    { color: COLORS.celadon,    pattern: 'circle' }, // 9  青磁丸
    { color: COLORS.indigo,     pattern: 'cross'  }, // 10 藍十字
    { color: COLORS.younggrass, pattern: 'plain'  }, // 11 若草無地
  ];

  // ART・RULES §6c: 4 つの部屋 (壁の色・目地の色)。飾り (窓・たな・戸・
  // 植木など) は main.js が線と面だけで描く。壁の右下は ART の通り
  // この色の 0.86 倍 (main.js が計算)。room = floor(列 ÷ 10) + 1 は core.js。
  var ROOMS = [
    { name: '台所', wall: '#A3BFCC', grout: '#7D8A93' },
    { name: '玄関', wall: '#C2B49A', grout: '#8A8170' },
    { name: '居間', wall: '#A9C2A4', grout: '#7A8A78' },
    { name: '庭',   wall: '#9EC1DB', grout: '#7D8FA0' },
  ];

  window.PIECES = PIECES;
  window.SKINS = SKINS;
  window.ROOMS = ROOMS;
})();