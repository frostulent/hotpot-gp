// 27 Live-Evaluated Achievement Medals — evaluated during racing & on finish, displayed on HUD & 3×9 Medal Wall.

export const MEDALS = [
  { id: 'first-simmer', nameZh: '初入汤锅', nameEn: 'First Simmer', icon: '🍲', desc: 'Finish your first Hotpot GP race' },
  { id: 'broth-champion', nameZh: '火锅桂冠', nameEn: 'Broth Champion', icon: '🥇', desc: 'Win 1st place in any race' },
  { id: 'grand-pot-master', nameZh: '麻辣总冠军', nameEn: 'Grand Pot Master', icon: '🏆', desc: 'Win an 8-track Grand Prix Championship' },
  { id: 'drift-cooler', nameZh: '飘移降温王', nameEn: 'Drift Cooler', icon: '💨', desc: 'Shed 120+ total heat by drifting in one race' },
  { id: 'red-daredevil', nameZh: '红汤战神', nameEn: 'Red-Soup Daredevil', icon: '🌶', desc: 'Stay in Red Soup 14s+ without boiling over' },
  { id: 'cool-customer', nameZh: '清汤大师', nameEn: 'Cool Customer', icon: '🧊', desc: 'Finish a race with zero Boil Overs' },
  { id: 'boil-survivor', nameZh: '爆缸逆袭', nameEn: 'Boil Survivor', icon: '🌋', desc: 'Boil over at least once and still finish Top 3' },
  { id: 'spice-sniper', nameZh: '花椒神射手', nameEn: 'Spice Sniper', icon: '🎯', desc: 'Land 3 item hits on rivals in a single race' },
  { id: 'item-collector', nameZh: '满汉全席', nameEn: 'Feast Collector', icon: '🎁', desc: 'Collect 6+ item boxes in a single race' },
  { id: 'yinyang-trickster', nameZh: '鸳鸯大师', nameEn: 'Yin-Yang Trickster', icon: '☯', desc: 'Use Yin-Yang Swap or Ice-Jelly Coolant' },
  { id: 'drift-chain', nameZh: '连续飘移', nameEn: 'Drift Chain', icon: '🌀', desc: 'Hold a single cooling drift for 2.2+ seconds' },
  { id: 'speed-demon', nameZh: '滚烫极速', nameEn: 'Scalding Speed', icon: '🔥', desc: 'Hit peak speed while Scalding or Boiling' },
  { id: 'clean-lap', nameZh: '零失误圈', nameEn: 'Clean Lap', icon: '✨', desc: 'Complete a clean lap with no off-track or boil' },
  { id: 'photo-finish', nameZh: '毫厘之间', nameEn: 'Photo Finish', icon: '📸', desc: 'Finish Top 3 within 1.8s of a rival' },
  { id: 'comeback-kid', nameZh: '绝地反击', nameEn: 'Comeback Kid', icon: '🚀', desc: 'Climb from 6th-12th place to finish Top 3' },
  { id: 'nine-grid-pro', nameZh: '九宫格车神', nameEn: 'Nine-Grid Ace', icon: '🔲', desc: 'Finish Top 3 on 九宫格 Nine-Grid' },
  { id: 'mountain-legend', nameZh: '缙云山之巅', nameEn: 'Mountain Legend', icon: '🏮', desc: 'Finish Top 3 on 缙云山夜赛 Jinyun Night GP' },
  { id: 'speedrun-chef', nameZh: '极速大厨', nameEn: 'Speedrun Chef', icon: '⏱', desc: 'Beat the track par lap time' },
  { id: 'shortcut-ninja', nameZh: '抄近道侠', nameEn: 'Shortcut Ninja', icon: '🌉', desc: 'Take 2+ plank shortcuts in a single race' },
  { id: 'reverse-master', nameZh: '逆行宗师', nameEn: 'Reverse Master', icon: '🔄', desc: 'Finish Top 3 on any Reverse circuit' },
  { id: 'cliff-conqueror', nameZh: '洪崖洞霸主', nameEn: 'Cliff Conqueror', icon: '🏯', desc: 'Finish Top 3 on 洪崖洞悬锅 Hongyadong Cliff' },
  { id: 'cable-ace', nameZh: '索道飞车', nameEn: 'Cableway Ace', icon: '🚡', desc: 'Finish Top 3 on 长江索道 Yangtze Cableway' },
  { id: 'boil-brawler', nameZh: '沸腾乱斗', nameEn: 'Boil Brawler', icon: '💣', desc: 'Survive 45s or hit 2 rivals in Boil Battle' },
  { id: 'trial-ace', nameZh: '计时精英', nameEn: 'Trial Ace', icon: '🧭', desc: 'Beat the par lap in Time Trial mode' },
  { id: 'full-field-pass', nameZh: '连超群雄', nameEn: 'Pack Breaker', icon: '⚡', desc: 'Climb from 10th-12th place into the Top 4' },
  { id: 'corner-tourist', nameZh: '弯道专家', nameEn: 'Apex Hunter', icon: '📐', desc: 'Clear all 6 named corners on a track' },
  { id: 'soup-alchemist', nameZh: '汤底炼金', nameEn: 'Soup Alchemist', icon: '🧪', desc: 'Surf Red Soup & drift-cool Clear Soup in 1 race' },
];

export function getMedalById(id) {
  return MEDALS.find((m) => m.id === id) || MEDALS[0];
}

/**
 * Evaluate live mid-race medals & race-finish medals.
 * Returns array of newly unlocked medal objects for toast popups.
 */
export function evaluateMedals(player, world, unlockedSet, championshipWon = false) {
  const newlyUnlocked = [];
  const unlock = (id) => {
    if (!unlockedSet.has(id)) {
      unlockedSet.add(id);
      const medal = getMedalById(id);
      newlyUnlocked.push(medal);
    }
  };

  // Live mid-race checks
  if (player.totalDriftCooled >= 120) unlock('drift-cooler');
  if (player.maxRedSoupStreak >= 14) unlock('red-daredevil');
  if (player.itemHits >= 3) unlock('spice-sniper');
  if (player.itemsCollected >= 6) unlock('item-collector');
  if (player.usedCoolTrick) unlock('yinyang-trickster');
  if (player.maxSingleDrift >= 2.2) unlock('drift-chain');
  if (player.hitHotTopSpeed) unlock('speed-demon');
  if (player.completedCleanLap) unlock('clean-lap');
  if (player.bestLapTime <= world.track.def.parLap) unlock('speedrun-chef');
  if (player.shortcutsTaken >= 2) unlock('shortcut-ninja');
  if (player.visitedCorners && player.visitedCorners.size >= 6) unlock('corner-tourist');
  if (player.touchedRedSoup && player.cooledInClearSoup) unlock('soup-alchemist');
  if (world.mode === 'boil-battle' && (world.raceTime >= 45 || player.itemHits >= 2)) unlock('boil-brawler');
  if (world.mode === 'time-trial' && player.bestLapTime <= world.track.def.parLap) unlock('trial-ace');

  // Race-finish checks
  if (player.finished) {
    unlock('first-simmer');
    if (player.rank === 1) unlock('broth-champion');
    if (player.boilOverCount === 0) unlock('cool-customer');
    if (player.boilOverCount >= 1 && player.rank <= 3) unlock('boil-survivor');
    if (player.worstRank >= 6 && player.rank <= 3) unlock('comeback-kid');
    if (player.worstRank >= 10 && player.rank <= 4) unlock('full-field-pass');
    if (player.rank <= 3 && world.track.def.id === 'nine-grid') unlock('nine-grid-pro');
    if (player.rank <= 3 && world.track.def.id === 'jinyun-night') unlock('mountain-legend');
    if (player.rank <= 3 && world.track.def.id === 'hongyadong-cliff') unlock('cliff-conqueror');
    if (player.rank <= 3 && world.track.def.id === 'yangtze-cable') unlock('cable-ace');
    if (player.rank <= 3 && world.track.reverse) unlock('reverse-master');

    // Photo finish: within 1.8s of an adjacent finisher
    if (player.rank <= 3) {
      for (const other of world.karts) {
        if (other.id !== player.id && other.finished && Math.abs(other.finishTime - player.finishTime) <= 1.8) {
          unlock('photo-finish');
          break;
        }
      }
    }
  }

  if (championshipWon) {
    unlock('grand-pot-master');
  }

  return newlyUnlocked;
}
