// Level definitions for "さめるな、焼きいも"
// Stage 1 (商店街) – 4400px long, goal at x=4300
export const stages = [
  {
    stageW: 4400,
    goalX: 4300,
    solids: [
      { x: 0, y: 440, w: 1200, h: 100, vx: 0 },
      { x: 1296, y: 440, w: 1204, h: 100, vx: 0 },
      { x: 2620, y: 440, w: 880, h: 100, vx: 0 },
      { x: 3620, y: 440, w: 680, h: 100, vx: 0 },
      { x: 4300, y: 440, w: 100, h: 100, vx: 0 },
      { x: 760, y: 392, w: 144, h: 48, vx: 0 },
      { x: 3230, y: 392, w: 270, h: 48, vx: 0 },
      { x: 1960, y: 344, w: 144, h: 24, vx: 0 },
      { x: 2160, y: 344, w: 144, h: 24, vx: 0 }
    ],
    platforms: [],
    boxes: [],
    foes: [
      { x: 1500, y: 400, w: 40, h: 40, vx: 60, left: 1420, right: 1720, alive: true },
      { x: 2800, y: 400, w: 40, h: 40, vx: 60, left: 2700, right: 3120, alive: true },
      { x: 3000, y: 400, w: 40, h: 40, vx: 60, left: 2700, right: 3120, alive: true },
      { x: 3900, y: 400, w: 40, h: 40, vx: 60, left: 3760, right: 4100, alive: true }
    ],
    sparks: [
      { x: 400, y: 400, w:40,h:40,taken: false },
      { x: 460, y: 400, w:40,h:40,taken: false },
      { x: 520, y: 400, w:40,h:40,taken: false },
      { x: 832, y: 400, w:40,h:40,taken: false },
      { x: 1990, y: 400, w:40,h:40,taken: false },
      { x: 2032, y: 400, w:40,h:40,taken: false },
      { x: 2074, y: 400, w:40,h:40,taken: false },
      { x: 2190, y: 400, w:40,h:40,taken: false },
      { x: 2232, y: 400, w:40,h:40,taken: false },
      { x: 2274, y: 400, w:40,h:40,taken: false },
      { x: 3300, y: 400, w:40,h:40,taken: false },
      { x: 3400, y: 400, w:40,h:40,taken: false }
    ],
    holes: [
      { x: 1200, w: 96 },
      { x: 2500, w: 120 },
      { x: 3500, w: 120 }
    ],
    icicles: []
  },
  // Stage 2
  {
    stageW: 4800,
    goalX: 4600,
    solids: [
      { x: 0, y: 440, w: 1200, h: 100, vx: 0 },
      { x: 1300, y: 440, w: 1200, h: 100, vx: 0 },
      { x: 2600, y: 440, w: 1200, h: 100, vx: 0 }
    ],
    platforms: [],
    boxes: [],
    foes: [
      { x: 1400, y: 400, w: 40, h: 40, vx: 60, left: 1200, right: 1800, alive: true },
      { x: 3000, y: 400, w: 40, h: 40, vx: 60, left: 2600, right: 3400, alive: true }
    ],
    sparks: [
      { x: 200, y: 400, w:40,h:40,taken: false },
      { x: 400, y: 400, w:40,h:40,taken: false },
      { x: 600, y: 400, w:40,h:40,taken: false },
      { x: 800, y: 400, w:40,h:40,taken: false },
      { x: 1000, y: 400, w:40,h:40,taken: false },
      { x: 1200, y: 400, w:40,h:40,taken: false }
    ],
    holes: [
      { x: 1100, w: 120 },
      { x: 2500, w: 120 }
    ],
    icicles: [
      { x: 1500, y: 400, w:40,h:40,state:'hang',alive:true },
      { x: 1700, y: 400, w:40,h:40,state:'hang',alive:true },
      { x: 3100, y: 400, w:40,h:40,state:'hang',alive:true },
      { x: 3300, y: 400, w:40,h:40,state:'hang',alive:true }
    ]
  },
  // Stage 3
  {
    stageW: 5200,
    goalX: 5100,
    solids: [
      { x: 0, y: 440, w: 1200, h: 100, vx: 0 },
      { x: 1300, y: 440, w: 1200, h: 100, vx: 0 },
      { x: 2600, y: 440, w: 1200, h: 100, vx: 0 },
      // moving plates
      { x: 1500, y: 300, w: 144, h: 24, vx: 60 },
      { x: 2500, y: 300, w: 144, h: 24, vx: -60 }
    ],
    platforms: [],
    boxes: [],
    foes: [
      { x: 1400, y: 400, w: 40, h: 40, vx: 60, left: 1200, right: 1800, alive: true },
      { x: 3000, y: 400, w: 40, h: 40, vx: 60, left: 2600, right: 3400, alive: true }
    ],
    sparks: [
      { x: 200, y: 400, w:40,h:40,taken: false },
      { x: 400, y: 400, w:40,h:40,taken: false },
      { x: 600, y: 400, w:40,h:40,taken: false },
      { x: 800, y: 400, w:40,h:40,taken: false },
      { x: 1000, y: 400, w:40,h:40,taken: false },
      { x: 1200, y: 400, w:40,h:40,taken: false }
    ],
    holes: [
      { x: 1100, w: 120 },
      { x: 2500, w: 120 }
    ],
    icicles: [
      { x: 1500, y: 400, w:40,h:40,state:'hang',alive:true },
      { x: 1700, y: 400, w:40,h:40,state:'hang',alive:true },
      { x: 3100, y: 400, w:40,h:40,state:'hang',alive:true },
      { x: 3300, y: 400, w:40,h:40,state:'hang',alive:true }
    ]
  }
];
