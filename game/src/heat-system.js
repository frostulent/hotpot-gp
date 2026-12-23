// 4 Heat Levels — core broth thermal mechanic:
// "Every drift cools your kart in the broth — stay in the red soup too long and you boil over."

export const HEAT_LEVELS = [
  {
    index: 0,
    id: 'warm',
    nameZh: '温热',
    nameEn: 'Warm',
    min: 0,
    max: 40,
    color: '#22c55e',
    glow: '#86efac',
    speedBonus: 1.0,
    warning: '',
    description: 'Comfortable simmer. Full control and steady pace.',
  },
  {
    index: 1,
    id: 'scalding',
    nameZh: '滚烫',
    nameEn: 'Scalding',
    min: 40,
    max: 70,
    color: '#f59e0b',
    glow: '#fde68a',
    speedBonus: 1.05,
    warning: 'HEATING UP',
    description: 'Spicy adrenaline! +5% speed surge, light steam rising.',
  },
  {
    index: 2,
    id: 'boiling',
    nameZh: '沸腾',
    nameEn: 'Boiling',
    min: 70,
    max: 100,
    color: '#ef4444',
    glow: '#fca5a5',
    speedBonus: 1.11,
    warning: 'DRIFT OR CLEAR SOUP!',
    description: 'Peak risk +11% speed — drift now or dive into clear soup!',
  },
  {
    index: 3,
    id: 'boilover',
    nameZh: '爆缸',
    nameEn: 'Boil Over',
    min: 100,
    max: 100,
    color: '#ff1744',
    glow: '#ffffff',
    speedBonus: 0.44,
    warning: 'BOIL OVER! 爆缸!',
    description: 'Forced slowdown + steam burst! Wait for pressure vent.',
  },
];

export const SOUP_MODIFIERS = {
  red: {
    nameZh: '麻辣红汤',
    nameEn: 'Red Soup',
    speedMult: 1.19,
    heatRate: 21.5, // heat/sec before kart heatTolerance multiplier
    color: '#ef4444',
  },
  clear: {
    nameZh: '清汤',
    nameEn: 'Clear Soup',
    speedMult: 0.93,
    heatRate: -25.0, // cools fast!
    color: '#38bdf8',
  },
  neutral: {
    nameZh: '锅沿',
    nameEn: 'Broth Rim',
    speedMult: 1.0,
    heatRate: -6.0,
    color: '#f59e0b',
  },
};

/** Resolve which of the 4 heat levels applies to a kart. */
export function getHeatLevel(heat, boilOverTimer = 0) {
  if (boilOverTimer > 0 || heat >= 100) return HEAT_LEVELS[3];
  if (heat >= HEAT_LEVELS[2].min) return HEAT_LEVELS[2];
  if (heat >= HEAT_LEVELS[1].min) return HEAT_LEVELS[1];
  return HEAT_LEVELS[0];
}

/**
 * Step a kart's thermal state for one fixed frame.
 * Returns { soupType, level, heatDelta, cooledByDrift, boiledNow }.
 */
export function updateKartHeat(kart, rawSoupType, dt, worldState) {
  // Yin-Yang Swap item flips red <-> clear soup across the entire pot!
  const swapped = worldState.yinYangSwapTimer > 0;
  let soupType = rawSoupType;
  if (swapped) {
    if (rawSoupType === 'red') soupType = 'clear';
    else if (rawSoupType === 'clear') soupType = 'red';
  }
  kart.currentSoup = soupType;

  const soup = SOUP_MODIFIERS[soupType] || SOUP_MODIFIERS.neutral;
  let boiledNow = false;
  let cooledByDrift = 0;

  if (kart.boilOverTimer > 0) {
    kart.boilOverTimer = Math.max(0, kart.boilOverTimer - dt);
    // Vent steam rapidly down toward 34% during boil-over recovery
    kart.heat = Math.max(34, kart.heat - 28 * dt);
    kart.isCoolingByDrift = false;
    return {
      soupType,
      level: HEAT_LEVELS[3],
      heatDelta: -28 * dt,
      cooledByDrift: 0,
      boiledNow: false,
    };
  }

  let deltaRate = soup.heatRate;

  // Apply kart heat tolerance when heating up
  if (deltaRate > 0) {
    deltaRate *= kart.tuning.heatGainMult;
    // Ice-Jelly Coolant or Frozen-Tofu Sponge buffs block heat gain
    if (kart.coolantTimer > 0) {
      deltaRate = -18;
    } else if (kart.spongeTimer > 0) {
      // Frozen tofu absorbs incoming heat and converts it into speed!
      kart.spongeCharge = Math.min(1, kart.spongeCharge + deltaRate * dt * 0.05);
      deltaRate = -4;
    }
  }

  // CORE HOOK: Every drift cools your kart in the broth!
  // Drifting always sheds heat quickly — even in red soup it nets strong cooling!
  let isCooling = false;
  if (kart.drifting && kart.speed > 75) {
    const zenMult = kart.zenTimer > 0 ? 1.5 : 1.0;
    const coolPower = kart.tuning.driftCoolRate * zenMult;
    // In red soup, drifting overrides heating to shed heat cleanly (-14 to -24/sec net)
    const before = deltaRate;
    deltaRate = Math.min(deltaRate - coolPower, -12 * zenMult);
    cooledByDrift = Math.max(0, (before - deltaRate) * dt);
    isCooling = true;
    kart.totalDriftCooled += Math.max(0, -deltaRate * dt);
  }
  kart.isCoolingByDrift = isCooling;

  // Track time spent in red soup without boiling over (for medal!)
  if (soupType === 'red') {
    kart.redSoupStreak += dt;
  }

  const prevHeat = kart.heat;
  kart.heat = Math.max(0, Math.min(100, kart.heat + deltaRate * dt));

  // Trigger Boil Over at 100%!
  if (kart.heat >= 100 && prevHeat < 100) {
    kart.heat = 100;
    kart.boilOverTimer = 2.45;
    kart.drifting = false;
    kart.driftCharge = 0;
    kart.boilOverCount += 1;
    kart.redSoupStreak = 0;
    kart.lapClean = false;
    boiledNow = true;
  }

  const level = getHeatLevel(kart.heat, kart.boilOverTimer);
  return {
    soupType,
    level,
    heatDelta: kart.heat - prevHeat,
    cooledByDrift,
    boiledNow,
  };
}
