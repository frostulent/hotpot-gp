// 8 Hotpot Tracks × 2 Directions (16 Circuit Variants) · 48 Named Corners (6/track) · 16 Real Shortcuts (2/track)
// Bright, saturated Chongqing hotpot palettes — even Jinyun Night GP stays luminous & festive!

export const TRACKS = [
  {
    id: 'yinyang-pot',
    index: 0,
    nameZh: '鸳鸯锅',
    nameEn: 'Yin-Yang Pot',
    subtitle: 'Classic dual-broth championship cauldron',
    difficulty: 1,
    parLap: 24.0,
    potType: 'yinyang',
    potRadius: 1120,
    trackWidth: 225,
    theme: {
      tableBg: '#f6dfc0',
      tableAccent: '#e8c494',
      rimOuter: '#b8741e',
      rimInner: '#f4c55a',
      redDeep: '#d62318',
      redBright: '#ff6e26',
      clearDeep: '#f7e7bf',
      clearBright: '#fffcf2',
      divider: '#e0a93e',
      skyTop: '#24a0ed',
      skyMid: '#7dd3fc',
      skyHorizon: '#fff1c9',
      mountainFar: '#6fa8dc',
      mountainNear: '#d97757',
      cityTint: '#e85d4a',
      lanternGlow: false,
    },
    waypoints: [
      [0, -780], [480, -700], [780, -340], [690, 120], [340, 290], [610, 620],
      [210, 820], [-320, 740], [-740, 420], [-760, -80], [-380, -260], [-560, -640],
    ],
    corners: [
      { u: 0.08, nameEn: 'Chili Launch', nameZh: '红汤起步弯' },
      { u: 0.24, nameEn: 'Ladle Sweeper', nameZh: '大勺高速弯' },
      { u: 0.42, nameEn: 'Dragon S-Bend', nameZh: '鸳鸯S弯' },
      { u: 0.58, nameEn: 'Tallow Hairpin', nameZh: '牛油发卡弯' },
      { u: 0.76, nameEn: 'Bone-Broth Arc', nameZh: '清汤长弧' },
      { u: 0.91, nameEn: 'Rim Chicane', nameZh: '锅沿组合弯' },
    ],
    shortcuts: [
      { id: 'yy-east-plank', nameEn: 'Red-Eye Plank', nameZh: '红眼木桥', uStart: 0.30, uEnd: 0.45, width: 78, kind: 'bamboo' },
      { id: 'yy-west-bridge', nameEn: 'Clear-Eye Bridge', nameZh: '清眼竹栈', uStart: 0.78, uEnd: 0.92, width: 78, kind: 'brass' },
    ],
    soupAt(x, y) {
      const r = 1040;
      if (Math.hypot(x, y + r * 0.48) < 220) return 'clear';
      if (Math.hypot(x, y - r * 0.48) < 220) return 'red';
      const sCurveX = Math.sin((y / r) * Math.PI) * 340;
      return x >= sCurveX ? 'red' : 'clear';
    },
    boostIndices: [0.06, 0.34, 0.62, 0.86],
    itemIndices: [0.16, 0.42, 0.68, 0.92],
  },
  {
    id: 'nine-grid',
    index: 1,
    nameZh: '九宫格',
    nameEn: 'Nine-Grid',
    subtitle: 'Iconic Chongqing 9-compartment brass grid',
    difficulty: 2,
    parLap: 27.5,
    potType: 'ninegrid',
    potRadius: 1160,
    trackWidth: 215,
    theme: {
      tableBg: '#f3d5b5',
      tableAccent: '#e2b88b',
      rimOuter: '#a66214',
      rimInner: '#f7c95c',
      redDeep: '#cf1b1b',
      redBright: '#ff5d1f',
      clearDeep: '#f8e6bd',
      clearBright: '#fffaf0',
      divider: '#d89b2d',
      skyTop: '#ff7e36',
      skyMid: '#ffb84d',
      skyHorizon: '#fff3c4',
      mountainFar: '#c26a5a',
      mountainNear: '#9e3e2f',
      cityTint: '#f59e0b',
      lanternGlow: false,
    },
    waypoints: [
      [-680, -700], [0, -760], [680, -700], [740, -140], [260, -80], [220, 260], [720, 320],
      [660, 740], [0, 760], [-680, 700], [-740, 140], [-260, 80], [-260, -280], [-740, -320],
    ],
    corners: [
      { u: 0.09, nameEn: 'North Brass Turn', nameZh: '北格铜角' },
      { u: 0.25, nameEn: 'East Divider Dip', nameZh: '东格急弯' },
      { u: 0.40, nameEn: 'Center Vat Hook', nameZh: '中格回钩' },
      { u: 0.56, nameEn: 'South-East Square', nameZh: '东南方阵' },
      { u: 0.72, nameEn: 'Spice-Corner Pinch', nameZh: '麻辣夹角' },
      { u: 0.89, nameEn: 'West Grid Return', nameZh: '西格折返' },
    ],
    shortcuts: [
      { id: 'ng-center-leap', nameEn: 'Center Lattice Cut', nameZh: '九格跳板', uStart: 0.22, uEnd: 0.38, width: 76, kind: 'brass' },
      { id: 'ng-west-cut', nameEn: 'West Beam Cut', nameZh: '西梁捷径', uStart: 0.74, uEnd: 0.88, width: 76, kind: 'bamboo' },
    ],
    soupAt(x, y) {
      const col = x < -340 ? 0 : x > 340 ? 2 : 1;
      const row = y < -340 ? 0 : y > 340 ? 2 : 1;
      return (row + col) % 2 === 0 ? 'red' : 'clear';
    },
    boostIndices: [0.11, 0.37, 0.63, 0.88],
    itemIndices: [0.18, 0.45, 0.72, 0.94],
  },
  {
    id: 'skewer-alley',
    index: 2,
    nameZh: '串串香',
    nameEn: 'Skewer Alley',
    subtitle: 'Bamboo-bridged street-food broth trough',
    difficulty: 2,
    parLap: 26.0,
    potType: 'skewer',
    potRadius: 1220,
    trackWidth: 215,
    theme: {
      tableBg: '#fae0b8',
      tableAccent: '#ecc285',
      rimOuter: '#b85c24',
      rimInner: '#f5b041',
      redDeep: '#df2917',
      redBright: '#ff7729',
      clearDeep: '#f5e8c8',
      clearBright: '#fffdf5',
      divider: '#c98838',
      skyTop: '#0ea5e9',
      skyMid: '#7dd3fc',
      skyHorizon: '#fef08a',
      mountainFar: '#5b8fb9',
      mountainNear: '#b96747',
      cityTint: '#d97706',
      lanternGlow: false,
    },
    waypoints: [
      [-780, -520], [-200, -640], [420, -600], [880, -360], [860, 140], [400, 160], [80, -140],
      [-260, 180], [260, 560], [780, 620], [220, 760], [-520, 660], [-920, 320], [-900, -180],
    ],
    corners: [
      { u: 0.10, nameEn: 'Stall Awning Bend', nameZh: '摊位弯道' },
      { u: 0.26, nameEn: 'Bamboo Hairpin', nameZh: '竹签发卡' },
      { u: 0.43, nameEn: 'Skewer Zigzag', nameZh: '串串Z弯' },
      { u: 0.60, nameEn: 'Sesame Dip', nameZh: '油碟下坡' },
      { u: 0.77, nameEn: 'Night-Market Sweep', nameZh: '夜市横扫' },
      { u: 0.91, nameEn: 'Alley Exit', nameZh: '巷口冲刺' },
    ],
    shortcuts: [
      { id: 'sa-mid-skewer', nameEn: 'Skewer Span', nameZh: '竹签飞桥', uStart: 0.34, uEnd: 0.49, width: 80, kind: 'bamboo' },
      { id: 'sa-south-deck', nameEn: 'Market Deck', nameZh: '夜市木栈', uStart: 0.66, uEnd: 0.79, width: 78, kind: 'bamboo' },
    ],
    soupAt(x, y) {
      const band = Math.floor((y + 1200) / 360);
      if (Math.abs(x) < 160 && Math.abs(y) < 160) return 'clear';
      return band % 2 === 0 ? 'red' : 'clear';
    },
    boostIndices: [0.08, 0.31, 0.56, 0.82],
    itemIndices: [0.15, 0.40, 0.66, 0.90],
  },
  {
    id: 'ice-jelly-stand',
    index: 3,
    nameZh: '冰粉摊',
    nameEn: 'Ice-Jelly Stand',
    subtitle: 'Sweet cool ice-jelly ribbons & chili snack straights',
    difficulty: 3,
    parLap: 25.0,
    potType: 'icejelly',
    potRadius: 1140,
    trackWidth: 220,
    theme: {
      tableBg: '#dff5f2',
      tableAccent: '#bce8e2',
      rimOuter: '#0e8a8a',
      rimInner: '#5ce1d6',
      redDeep: '#e63946',
      redBright: '#ff7b54',
      clearDeep: '#d4f6f9',
      clearBright: '#f4ffff',
      divider: '#38bdf8',
      skyTop: '#0284c7',
      skyMid: '#38bdf8',
      skyHorizon: '#e0f2fe',
      mountainFar: '#0d9488',
      mountainNear: '#2dd4bf',
      cityTint: '#06b6d4',
      lanternGlow: false,
    },
    waypoints: [
      [-100, -780], [540, -680], [840, -240], [560, 220], [780, 600], [300, 820],
      [-200, 540], [-640, 740], [-860, 300], [-540, -60], [-820, -480],
    ],
    corners: [
      { u: 0.09, nameEn: 'Syrup Drop', nameZh: '红糖顺弯' },
      { u: 0.27, nameEn: 'Crystal Swirl', nameZh: '冰晶回旋' },
      { u: 0.44, nameEn: 'Mint Chicane', nameZh: '薄荷S弯' },
      { u: 0.61, nameEn: 'Hawthorn Hook', nameZh: '山楂勾弯' },
      { u: 0.78, nameEn: 'Raisin Switch', nameZh: '葡萄折返' },
      { u: 0.92, nameEn: 'Jelly Dash', nameZh: '凉粉冲刺' },
    ],
    shortcuts: [
      { id: 'ij-crystal-cut', nameEn: 'Crystal Bridge', nameZh: '冰晶捷径', uStart: 0.25, uEnd: 0.40, width: 78, kind: 'brass' },
      { id: 'ij-mint-skip', nameEn: 'Mint Skip', nameZh: '薄荷跳桥', uStart: 0.68, uEnd: 0.82, width: 78, kind: 'bamboo' },
    ],
    soupAt(x, y) {
      const ang = Math.atan2(y, x);
      const dist = Math.hypot(x, y);
      return Math.sin(ang * 2 + dist * 0.0045) > 0.08 ? 'red' : 'clear';
    },
    boostIndices: [0.09, 0.36, 0.64, 0.89],
    itemIndices: [0.20, 0.48, 0.74, 0.94],
  },
  {
    id: 'broth-factory',
    index: 4,
    nameZh: '火锅底料厂',
    nameEn: 'Broth Factory',
    subtitle: 'High-speed spice-mill straights & cooling vats',
    difficulty: 4,
    parLap: 26.5,
    potType: 'factory',
    potRadius: 1200,
    trackWidth: 210,
    theme: {
      tableBg: '#f4d9b5',
      tableAccent: '#e4be8b',
      rimOuter: '#8d4c14',
      rimInner: '#f6b93b',
      redDeep: '#cc1f1a',
      redBright: '#ff6b1a',
      clearDeep: '#e8f4f2',
      clearBright: '#ffffff',
      divider: '#d97706',
      skyTop: '#ea580c',
      skyMid: '#fb923c',
      skyHorizon: '#ffedd5',
      mountainFar: '#9a3412',
      mountainNear: '#b45309',
      cityTint: '#d97706',
      lanternGlow: false,
    },
    waypoints: [
      [-620, -760], [120, -780], [760, -660], [900, -180], [520, 60], [860, 420],
      [620, 760], [-100, 780], [-720, 660], [-880, 200], [-480, -40], [-880, -380],
    ],
    corners: [
      { u: 0.08, nameEn: 'Millstone Entry', nameZh: '石磨入口' },
      { u: 0.26, nameEn: 'East Vat Plunge', nameZh: '东池急降' },
      { u: 0.42, nameEn: 'Cauldron Boiler', nameZh: '底料沸弯' },
      { u: 0.59, nameEn: 'Tallow Straight', nameZh: '炼油长弯' },
      { u: 0.77, nameEn: 'West Cooling Loop', nameZh: '西池冷却' },
      { u: 0.90, nameEn: 'Crusher Exit', nameZh: '研磨出弯' },
    ],
    shortcuts: [
      { id: 'bf-east-catwalk', nameEn: 'East Catwalk', nameZh: '东厂钢桥', uStart: 0.27, uEnd: 0.42, width: 76, kind: 'brass' },
      { id: 'bf-west-duct', nameEn: 'West Spice Duct', nameZh: '西厂滑道', uStart: 0.77, uEnd: 0.91, width: 76, kind: 'brass' },
    ],
    soupAt(x, y) {
      if (Math.abs(x) > 540 || Math.abs(y) < 170) return 'clear';
      return 'red';
    },
    boostIndices: [0.05, 0.27, 0.55, 0.79],
    itemIndices: [0.14, 0.41, 0.66, 0.91],
  },
  {
    id: 'jinyun-night',
    index: 5,
    nameZh: '缙云山夜赛',
    nameEn: 'Jinyun Night GP',
    subtitle: 'Lantern-lit Chongqing mountain hotpot finale',
    difficulty: 5,
    parLap: 29.0,
    potType: 'lantern',
    potRadius: 1200,
    trackWidth: 205,
    theme: {
      tableBg: '#4c2649',
      tableAccent: '#6b3260',
      rimOuter: '#d9480f',
      rimInner: '#ffd43b',
      redDeep: '#e02424',
      redBright: '#ff8a2b',
      clearDeep: '#c8f7ec',
      clearBright: '#f2fffc',
      divider: '#ffd43b',
      skyTop: '#312e81',
      skyMid: '#be185d',
      skyHorizon: '#fb923c',
      mountainFar: '#6d28d9',
      mountainNear: '#9f1239',
      cityTint: '#f59e0b',
      lanternGlow: true,
    },
    waypoints: [
      [0, -820], [560, -740], [880, -360], [520, -60], [840, 280], [560, 740],
      [40, 560], [-440, 800], [-860, 460], [-580, 40], [-880, -360], [-480, -720],
    ],
    corners: [
      { u: 0.08, nameEn: 'Lantern Ridge', nameZh: '灯笼山脊' },
      { u: 0.24, nameEn: 'Cloud Switchback', nameZh: '云海发卡' },
      { u: 0.43, nameEn: 'Bamboo Summit', nameZh: '翠竹弯顶' },
      { u: 0.59, nameEn: 'Temple Curve', nameZh: '古刹急弯' },
      { u: 0.76, nameEn: 'Mist Valley', nameZh: '雾谷回旋' },
      { u: 0.91, nameEn: 'Festival Final', nameZh: '灯会终点弯' },
    ],
    shortcuts: [
      { id: 'jn-lantern-arch', nameEn: 'Lantern Arch Cut', nameZh: '灯拱捷径', uStart: 0.18, uEnd: 0.34, width: 76, kind: 'brass' },
      { id: 'jn-cloud-span', nameEn: 'Cloud Ridge Span', nameZh: '云桥飞跃', uStart: 0.68, uEnd: 0.83, width: 76, kind: 'bamboo' },
    ],
    soupAt(x, y) {
      if (Math.hypot(x, y) < 420) return 'clear';
      const sector = Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 6);
      return sector % 2 === 0 ? 'red' : 'clear';
    },
    boostIndices: [0.07, 0.29, 0.53, 0.77, 0.93],
    itemIndices: [0.16, 0.39, 0.64, 0.85],
  },
  {
    id: 'hongyadong-cliff',
    index: 6,
    nameZh: '洪崖洞悬锅',
    nameEn: 'Hongyadong Cliff',
    subtitle: 'Tiered golden-stilt cliffside cauldron with lantern bridges',
    difficulty: 4,
    parLap: 27.0,
    potType: 'hongyadong',
    potRadius: 1210,
    trackWidth: 212,
    theme: {
      tableBg: '#f6d1b1',
      tableAccent: '#e7ae84',
      rimOuter: '#9a3412',
      rimInner: '#fbbf24',
      redDeep: '#dc2626',
      redBright: '#ff7828',
      clearDeep: '#fef3c7',
      clearBright: '#fffef5',
      divider: '#f59e0b',
      skyTop: '#0284c7',
      skyMid: '#fb7185',
      skyHorizon: '#fde047',
      mountainFar: '#7c2d12',
      mountainNear: '#c2410c',
      cityTint: '#fbbf24',
      lanternGlow: true,
    },
    waypoints: [
      [-580, -780], [220, -820], [860, -520], [740, -20], [320, 80], [880, 420],
      [420, 800], [-220, 740], [-780, 520], [-520, 120], [-920, -180], [-840, -580],
    ],
    corners: [
      { u: 0.08, nameEn: 'Stilt Balcony', nameZh: '吊脚楼台弯' },
      { u: 0.25, nameEn: 'Cliff Overhang', nameZh: '绝壁悬廊' },
      { u: 0.42, nameEn: 'Golden Eave', nameZh: '金檐回旋' },
      { u: 0.58, nameEn: 'River Terrace', nameZh: '江台急弯' },
      { u: 0.74, nameEn: 'Pagoda Twist', nameZh: '塔影盘旋' },
      { u: 0.90, nameEn: 'Red-Gate Surge', nameZh: '红门加速弯' },
    ],
    shortcuts: [
      { id: 'hy-balcony-hop', nameEn: 'Balcony Plank', nameZh: '悬廊跳板', uStart: 0.24, uEnd: 0.40, width: 78, kind: 'bamboo' },
      { id: 'hy-pagoda-cut', nameEn: 'Pagoda Bridge', nameZh: '塔影捷径', uStart: 0.72, uEnd: 0.87, width: 78, kind: 'brass' },
    ],
    soupAt(x, y) {
      // Layered cliff terraces: fiery outer band + cool clear upper river shelf
      const band = Math.sin(x * 0.0042) + Math.cos(y * 0.0038);
      return band > 0.15 ? 'red' : 'clear';
    },
    boostIndices: [0.06, 0.30, 0.52, 0.76, 0.92],
    itemIndices: [0.15, 0.38, 0.62, 0.86],
  },
  {
    id: 'yangtze-cable',
    index: 7,
    nameZh: '长江索道',
    nameEn: 'Yangtze Cableway',
    subtitle: 'High-speed jade river crossing under sky-cable arches',
    difficulty: 3,
    parLap: 25.5,
    potType: 'cableway',
    potRadius: 1220,
    trackWidth: 224,
    theme: {
      tableBg: '#d8f1f5',
      tableAccent: '#b0e0e8',
      rimOuter: '#0f766e',
      rimInner: '#fcd34d',
      redDeep: '#e11d48',
      redBright: '#ff6b35',
      clearDeep: '#ccfbf1',
      clearBright: '#f0fdfa',
      divider: '#14b8a6',
      skyTop: '#0369a1',
      skyMid: '#38bdf8',
      skyHorizon: '#fef9c3',
      mountainFar: '#0f766e',
      mountainNear: '#2563eb',
      cityTint: '#f97316',
      lanternGlow: false,
    },
    waypoints: [
      [-180, -820], [520, -780], [920, -340], [820, 220], [420, 520], [720, 820],
      [60, 840], [-480, 620], [-220, 220], [-820, 140], [-920, -360], [-560, -760],
    ],
    corners: [
      { u: 0.09, nameEn: 'North Pylon Launch', nameZh: '北塔飞跃' },
      { u: 0.24, nameEn: 'Cable Sweep', nameZh: '索道长弧' },
      { u: 0.42, nameEn: 'South Quay Dip', nameZh: '南岸急弯' },
      { u: 0.60, nameEn: 'Yangtze Crossing', nameZh: '江心横渡' },
      { u: 0.77, nameEn: 'Fog-Horn Hook', nameZh: '汽笛回钩' },
      { u: 0.91, nameEn: 'Riverfront Sprint', nameZh: '滨江冲刺' },
    ],
    shortcuts: [
      { id: 'yc-gondola-deck', nameEn: 'Gondola Deck', nameZh: '缆车木台', uStart: 0.36, uEnd: 0.51, width: 82, kind: 'brass' },
      { id: 'yc-jade-plank', nameEn: 'Jade Crossing', nameZh: '碧江浮桥', uStart: 0.65, uEnd: 0.81, width: 82, kind: 'bamboo' },
    ],
    soupAt(x, y) {
      // Diagonal jade river channel splits twin spicy bank cauldrons!
      const riverDist = Math.abs(x * 0.55 + y * 0.83);
      return riverDist < 290 ? 'clear' : 'red';
    },
    boostIndices: [0.05, 0.26, 0.49, 0.73, 0.91],
    itemIndices: [0.16, 0.40, 0.64, 0.88],
  },
];

/** Catmull-Rom closed spline evaluation. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build a dense, arc-length parameterized track runtime object (supports forward & reverse!). */
export function buildTrackRuntime(trackDef, rng, reverse = false) {
  const pts = reverse ? [...trackDef.waypoints].reverse() : trackDef.waypoints;
  const n = pts.length;
  const rawSamples = [];
  const subsPerSeg = 22;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < subsPerSeg; s++) {
      rawSamples.push(catmullRom(p0, p1, p2, p3, s / subsPerSeg));
    }
  }

  const samples = [];
  let totalLength = 0;
  for (let i = 0; i < rawSamples.length; i++) {
    const cur = rawSamples[i];
    const next = rawSamples[(i + 1) % rawSamples.length];
    const prev = rawSamples[(i - 1 + rawSamples.length) % rawSamples.length];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const segLen = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    samples.push({
      x: cur[0],
      y: cur[1],
      tx,
      ty,
      nx,
      ny,
      angle: Math.atan2(ty, tx),
      dist: totalLength,
      soup: trackDef.soupAt(cur[0], cur[1]),
    });
    totalLength += segLen;
  }

  for (let i = 0; i < samples.length; i++) {
    samples[i].u = samples[i].dist / totalLength;
  }

  function sampleAtU(u) {
    const wrapped = ((u % 1) + 1) % 1;
    const idx = Math.floor(wrapped * samples.length) % samples.length;
    const nextIdx = (idx + 1) % samples.length;
    const frac = wrapped * samples.length - Math.floor(wrapped * samples.length);
    const a = samples[idx];
    const b = samples[nextIdx];
    const x = a.x + (b.x - a.x) * frac;
    const y = a.y + (b.y - a.y) * frac;
    const tx = a.tx + (b.tx - a.tx) * frac;
    const ty = a.ty + (b.ty - a.ty) * frac;
    const tlen = Math.hypot(tx, ty) || 1;
    const ntx = tx / tlen;
    const nty = ty / tlen;
    return {
      x,
      y,
      tx: ntx,
      ty: nty,
      nx: -nty,
      ny: ntx,
      angle: Math.atan2(nty, ntx),
      u: wrapped,
      soup: trackDef.soupAt(x, y),
    };
  }

  // Named corners (6 per track, reversed u when reverse === true)
  const corners = (trackDef.corners || []).map((c, idx) => {
    const u = reverse ? ((1 - c.u) % 1 + 1) % 1 : c.u;
    const s = sampleAtU(u);
    return { index: idx, u, nameEn: c.nameEn, nameZh: c.nameZh, x: s.x, y: s.y };
  }).sort((a, b) => a.u - b.u);

  // Real playable plank/brass shortcut corridors cutting bends across the pot
  const shortcuts = (trackDef.shortcuts || []).map((sc, idx) => {
    const u0 = reverse ? ((1 - sc.uEnd) % 1 + 1) % 1 : sc.uStart;
    const u1 = reverse ? ((1 - sc.uStart) % 1 + 1) % 1 : sc.uEnd;
    const p0 = sampleAtU(u0);
    const p1 = sampleAtU(u1);
    const steps = 10;
    const ptsSC = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      ptsSC.push({
        x: p0.x + (p1.x - p0.x) * t,
        y: p0.y + (p1.y - p0.y) * t,
      });
    }
    return {
      id: sc.id,
      index: idx,
      nameEn: sc.nameEn,
      nameZh: sc.nameZh,
      uStart: u0,
      uEnd: u1,
      width: sc.width || 78,
      kind: sc.kind || 'bamboo',
      p0,
      p1,
      points: ptsSC,
    };
  });

  function testShortcut(x, y) {
    for (const sc of shortcuts) {
      const vx = sc.p1.x - sc.p0.x;
      const vy = sc.p1.y - sc.p0.y;
      const len2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - sc.p0.x) * vx + (y - sc.p0.y) * vy) / len2));
      const cx = sc.p0.x + vx * t;
      const cy = sc.p0.y + vy * t;
      if (Math.hypot(x - cx, y - cy) <= sc.width * 0.58) {
        return { shortcut: sc, t };
      }
    }
    return null;
  }

  function projectPoint(x, y, hintIdx = -1) {
    let bestIdx = 0;
    let bestD2 = Infinity;
    const count = samples.length;
    if (hintIdx >= 0) {
      const window = 28;
      for (let off = -window; off <= window; off++) {
        const i = (hintIdx + off + count) % count;
        const s = samples[i];
        const dx = x - s.x;
        const dy = y - s.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
      if (bestD2 > trackDef.trackWidth * trackDef.trackWidth * 4) {
        hintIdx = -1;
      }
    }
    if (hintIdx < 0) {
      for (let i = 0; i < count; i++) {
        const s = samples[i];
        const dx = x - s.x;
        const dy = y - s.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
    }
    const s = samples[bestIdx];
    const dx = x - s.x;
    const dy = y - s.y;
    const lateral = dx * s.nx + dy * s.ny;
    const onShortcutHit = testShortcut(x, y);
    return {
      index: bestIdx,
      sample: s,
      u: s.u,
      lateral,
      dist: Math.sqrt(bestD2),
      offTrack: !onShortcutHit && Math.abs(lateral) > trackDef.trackWidth * 0.5,
      onShortcut: onShortcutHit ? onShortcutHit.shortcut : null,
      shortcutT: onShortcutHit ? onShortcutHit.t : 0,
      soup: trackDef.soupAt(x, y),
    };
  }

  // Decorative floating garnishes + 3D trackside ingredient props (chilies, peppercorns, skewers, lanterns)
  const garnishes = [];
  const props3d = [];
  const redTypes = ['chili', 'peppercorn', 'anise', 'chili', 'meatball'];
  const clearTypes = ['mushroom', 'scallion', 'jujube', 'lotus', 'tofu', 'goji'];
  const rMax = trackDef.potRadius - 60;
  for (let i = 0; i < 120; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * rMax;
    const gx = Math.cos(a) * r;
    const gy = Math.sin(a) * r;
    const soup = trackDef.soupAt(gx, gy);
    const kind = soup === 'red' ? rng.pick(redTypes) : rng.pick(clearTypes);
    garnishes.push({
      x: gx,
      y: gy,
      soup,
      kind,
      angle: rng.range(0, Math.PI * 2),
      scale: rng.range(0.75, 1.35),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  // Place tall 3D props cleanly OUTSIDE the road ribbon along the track + around the pot rim!
  const halfRoad = trackDef.trackWidth * 0.5;
  const propKinds = ['chili3d', 'skewer3d', 'lantern3d', 'peppercorn3d', 'mushroom3d', 'lotus3d'];
  for (let i = 0; i < samples.length; i += 9) {
    const s = samples[i];
    const side = (i / 9) % 2 === 0 ? 1 : -1;
    const offset = halfRoad + rng.range(48, 125);
    const px = s.x + s.nx * side * offset;
    const py = s.y + s.ny * side * offset;
    if (Math.hypot(px, py) > trackDef.potRadius - 42) continue;
    // Skip if right inside another part of the road or a shortcut bridge
    const check = projectPoint(px, py, -1);
    if (Math.abs(check.lateral) < halfRoad + 30 || check.onShortcut) continue;
    const soup = trackDef.soupAt(px, py);
    const kind = (i % 27 === 0)
      ? 'lantern3d'
      : (i % 18 === 0)
        ? 'skewer3d'
        : soup === 'red'
          ? rng.pick(['chili3d', 'peppercorn3d', 'skewer3d', 'chili3d'])
          : rng.pick(['lotus3d', 'mushroom3d', 'lantern3d', 'skewer3d']);
    props3d.push({
      x: px,
      y: py,
      kind,
      soup,
      angle: rng.range(0, Math.PI * 2),
      scale: rng.range(0.85, 1.32),
      phase: rng.range(0, Math.PI * 2),
    });
  }
  // Ring of tall Chongqing red lanterns hanging around the outer cauldron rim!
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const pr = trackDef.potRadius + 4;
    props3d.push({
      x: Math.cos(a) * pr,
      y: Math.sin(a) * pr,
      kind: 'rimLantern',
      soup: 'neutral',
      angle: a + Math.PI * 0.5,
      scale: 1.15,
      phase: i * 0.7,
    });
  }

  // Item box stations (3 boxes across lane at each itemIndices station)
  const itemIndices = reverse ? trackDef.itemIndices.map((u) => ((1 - u) % 1 + 1) % 1) : trackDef.itemIndices;
  const itemBoxes = [];
  let boxId = 0;
  for (const u of itemIndices) {
    const s = sampleAtU(u);
    for (const latFrac of [-0.32, 0, 0.32]) {
      const lat = latFrac * trackDef.trackWidth;
      itemBoxes.push({
        id: boxId++,
        x: s.x + s.nx * lat,
        y: s.y + s.ny * lat,
        u,
        respawn: 0,
        bobPhase: boxId * 1.1,
      });
    }
  }

  // Boost pads
  const boostIndices = reverse ? trackDef.boostIndices.map((u) => ((1 - u) % 1 + 1) % 1) : trackDef.boostIndices;
  const boostPads = boostIndices.map((u, idx) => {
    const s = sampleAtU(u);
    return {
      id: idx,
      x: s.x,
      y: s.y,
      angle: s.angle,
      u,
    };
  });

  return {
    def: trackDef,
    reverse,
    samples,
    totalLength,
    sampleAtU,
    projectPoint,
    corners,
    shortcuts,
    garnishes,
    props3d,
    itemBoxes,
    boostPads,
  };
}

export function getTrackById(id) {
  return TRACKS.find((t) => t.id === id) || TRACKS[0];
}

export function getTotalNamedCorners() {
  return TRACKS.reduce((sum, t) => sum + (t.corners ? t.corners.length : 0), 0);
}

export function getTotalShortcuts() {
  return TRACKS.reduce((sum, t) => sum + (t.shortcuts ? t.shortcuts.length : 0), 0);
}
