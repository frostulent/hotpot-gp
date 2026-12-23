// 36 Named Hotpot Food Items — real gameplay effects (boost, heat, shield, projectiles, traps, ghost, vortex, global swap).

export const ITEMS = [
  { id: 'chili-turbo', nameZh: '辣椒涡轮', nameEn: 'Chili Turbo', category: 'boost', color: '#ff3b30', icon: '🌶', minRank: 1, maxRank: 12, desc: '+45% burst speed for 2.2s, +12 heat' },
  { id: 'peppercorn-stun', nameZh: '花椒眩晕', nameEn: 'Peppercorn Stun', category: 'projectile', color: '#9c27b0', icon: '🟣', minRank: 2, maxRank: 12, desc: 'Homing Sichuan peppercorn numbs & spins rival' },
  { id: 'cilantro-shield', nameZh: '香菜护盾', nameEn: 'Cilantro Shield', category: 'defense', color: '#22c55e', icon: '🌿', minRank: 1, maxRank: 9, desc: 'Orbiting cilantro blocks next hit for 8s' },
  { id: 'tripe-grip', nameZh: '毛肚抓地', nameEn: 'Tripe Grip', category: 'buff', color: '#d97706', icon: '🥩', minRank: 1, maxRank: 10, desc: 'Max grip, crisp drift turn & zero off-track drag' },
  { id: 'ice-jelly-coolant', nameZh: '冰粉降温', nameEn: 'Ice-Jelly Coolant', category: 'cool', color: '#06b6d4', icon: '🧊', minRank: 1, maxRank: 12, desc: 'Instant -55 heat + 3.5s thermal shield!' },
  { id: 'yinyang-swap', nameZh: '鸳鸯换边', nameEn: 'Yin-Yang Swap', category: 'global', color: '#f59e0b', icon: '☯', minRank: 2, maxRank: 12, desc: 'Inverts Red & Clear soup across the whole pot (6s)!' },
  { id: 'tallow-boost', nameZh: '牛油加速', nameEn: 'Beef-Tallow Boost', category: 'boost', color: '#f97316', icon: '🔥', minRank: 2, maxRank: 12, desc: '+32% golden tallow speed surge for 3.2s' },
  { id: 'plum-juice', nameZh: '酸梅汤护体', nameEn: 'Plum-Juice Cooler', category: 'cool', color: '#7c3aed', icon: '🧃', minRank: 1, maxRank: 12, desc: 'Cures Boil Over instantly, -35 heat, +18% speed' },
  { id: 'celtuce-spring', nameZh: '贡菜弹射', nameEn: 'Celtuce Spring', category: 'boost', color: '#10b981', icon: '🎋', minRank: 1, maxRank: 10, desc: 'Hop-dash clears hazards with +28% boost' },
  { id: 'duck-lash', nameZh: '鸭肠鞭击', nameEn: 'Duck-Intestine Lash', category: 'attack', color: '#fb7185', icon: '〰', minRank: 2, maxRank: 11, desc: 'Snaps rival ahead, stealing speed burst' },
  { id: 'shrimp-homing', nameZh: '虾滑追踪', nameEn: 'Shrimp-Paste Homing', category: 'projectile', color: '#f472b6', icon: '🍤', minRank: 2, maxRank: 12, desc: 'Bouncy shrimp orb locks onto rival ahead' },
  { id: 'sesame-slick', nameZh: '油碟滑溜', nameEn: 'Sesame-Oil Slick', category: 'trap', color: '#b45309', icon: '🛢', minRank: 1, maxRank: 8, desc: 'Drops glossy sesame-oil spin puddle behind' },
  { id: 'garlic-blast', nameZh: '蒜泥冲击', nameEn: 'Garlic-Blast Wave', category: 'attack', color: '#eab308', icon: '🧄', minRank: 1, maxRank: 11, desc: 'Radial wave shoves nearby rivals & adds +18 heat' },
  { id: 'tofu-barrier', nameZh: '豆腐屏障', nameEn: 'Tofu Barrier', category: 'trap', color: '#fef3c7', icon: '🧈', minRank: 1, maxRank: 8, desc: 'Drops 3 jiggly tofu blocks across the lane' },
  { id: 'noodle-grapple', nameZh: '宽粉牵引', nameEn: 'Wide-Noodle Grapple', category: 'boost', color: '#fde047', icon: '🍜', minRank: 4, maxRank: 12, desc: 'Stretches to rival ahead for +38% catch-up pull' },
  { id: 'enoki-tangle', nameZh: '金针菇缠绕', nameEn: 'Enoki Tangle', category: 'projectile', color: '#fffbeb', icon: '🍄', minRank: 2, maxRank: 11, desc: 'Tangles target steering & cuts speed -35%' },
  { id: 'lotus-disc', nameZh: '藕片飞盘', nameEn: 'Lotus-Slice Disc', category: 'projectile', color: '#fdba74', icon: '🥯', minRank: 1, maxRank: 11, desc: 'High-speed ricocheting lotus disc stuns on hit' },
  { id: 'beef-charge', nameZh: '肥牛冲锋', nameEn: 'Beef-Roll Charge', category: 'boost', color: '#dc2626', icon: '🐂', minRank: 4, maxRank: 12, desc: 'Armored +36% ramming charge knocks rivals aside' },
  { id: 'tofu-glide', nameZh: '豆皮滑翔', nameEn: 'Tofu-Skin Glide', category: 'buff', color: '#fcd34d', icon: '🟨', minRank: 1, maxRank: 10, desc: '+25% smooth glide for 4s ignoring soup drag' },
  { id: 'birdseye-rocket', nameZh: '小米辣火箭', nameEn: "Bird's-Eye Rocket", category: 'boost', color: '#ff1744', icon: '🚀', minRank: 7, maxRank: 12, desc: 'Blazing +62% chili rocket comeback surge!' },
  { id: 'ciba-trap', nameZh: '红糖糍粑', nameEn: 'Sticky Ciba Trap', category: 'trap', color: '#92400e', icon: '🍡', minRank: 1, maxRank: 9, desc: 'Drops sticky brown-sugar trap slowing rivals' },
  { id: 'frozen-tofu-sponge', nameZh: '冻豆腐吸热', nameEn: 'Frozen-Tofu Sponge', category: 'cool', color: '#38bdf8', icon: '🧊', minRank: 1, maxRank: 12, desc: 'Absorbs heat for 5s, turning it into +22% speed' },
  { id: 'tripe-triple', nameZh: '百叶连弹', nameEn: 'Tripe-Triple Shot', category: 'projectile', color: '#fb923c', icon: '💥', minRank: 2, maxRank: 12, desc: 'Fires 3 savory spread shots straight ahead' },
  { id: 'eagle-tea-zen', nameZh: '老鹰茶清心', nameEn: 'Eagle-Tea Zen', category: 'cool', color: '#14b8a6', icon: '🍵', minRank: 1, maxRank: 12, desc: 'Drops heat to 0%, clears debuffs, +50% drift cool' },
  // 12 New v3 Hotpot Items (Total: 36)
  { id: 'star-anise-mine', nameZh: '八角地雷', nameEn: 'Star-Anise Mine', category: 'trap', color: '#a16207', icon: '✦', minRank: 1, maxRank: 9, desc: 'Drops spinning 8-point spice mine blasting rivals' },
  { id: 'bamboo-shoot-ram', nameZh: '脆笋冲锤', nameEn: 'Bamboo-Shoot Ram', category: 'boost', color: '#65a30d', icon: '🎍', minRank: 3, maxRank: 12, desc: '+34% armored dash slams nearby rivals away' },
  { id: 'goji-regen', nameZh: '枸杞回气', nameEn: 'Goji Berry Surge', category: 'cool', color: '#e11d48', icon: '🫐', minRank: 1, maxRank: 12, desc: '-28 heat, clears stun/slow & grants +22% surge' },
  { id: 'jujube-shield', nameZh: '红枣金钟', nameEn: 'Red-Jujube Aegis', category: 'defense', color: '#f59e0b', icon: '🛡', minRank: 1, maxRank: 10, desc: 'Golden double-layer shield blocks 2 hits (9s)' },
  { id: 'scallion-slip', nameZh: '葱花弹幕', nameEn: 'Scallion Scatter', category: 'projectile', color: '#22c55e', icon: '🧅', minRank: 2, maxRank: 12, desc: 'Fires 4 green scallion rings in a wide fan' },
  { id: 'woodear-cloak', nameZh: '木耳隐身', nameEn: 'Wood-Ear Ghost', category: 'buff', color: '#64748b', icon: '👻', minRank: 2, maxRank: 12, desc: 'Ghost phase ignores traps/hits + +18% glide (3.5s)' },
  { id: 'vermicelli-net', nameZh: '粉丝拦网', nameEn: 'Vermicelli Net', category: 'trap', color: '#e2e8f0', icon: '🕸', minRank: 1, maxRank: 8, desc: 'Lays wide sticky glass-noodle barrier across road' },
  { id: 'kelp-whip', nameZh: '海带旋风', nameEn: 'Kelp Vortex', category: 'attack', color: '#0f766e', icon: '🌀', minRank: 1, maxRank: 11, desc: 'Sweeps nearby rivals wide & cools kart -18 heat' },
  { id: 'oyster-mushroom-jet', nameZh: '平菇喷射', nameEn: 'Oyster-Cap Jet', category: 'boost', color: '#a8a29e', icon: '💨', minRank: 4, maxRank: 12, desc: 'High-pressure +38% fungal steam jet for 2.6s' },
  { id: 'corn-cob-roller', nameZh: '玉米滚筒', nameEn: 'Corn-Cob Roller', category: 'projectile', color: '#facc15', icon: '🌽', minRank: 2, maxRank: 12, desc: 'Heavy rolling corn barrel bowls through rivals' },
  { id: 'ginger-flame', nameZh: '姜丝烈焰', nameEn: 'Ginger Flame', category: 'attack', color: '#ea580c', icon: '🔥', minRank: 2, maxRank: 12, desc: 'Twin fiery ginger bolts add +25 heat to rivals!' },
  { id: 'wintermelon-chill', nameZh: '冬瓜冰潮', nameEn: 'Winter-Melon Wave', category: 'global', color: '#2dd4bf', icon: '❄', minRank: 1, maxRank: 12, desc: 'Icy blast cures boil-over, -48 heat & chills pack' },
];

export function getItemById(id) {
  return ITEMS.find((item) => item.id === id) || ITEMS[0];
}

/** Roll an item weighted by racer rank (1st..12th) and heat state. */
export function rollItemForKart(kart, rng) {
  const rank = kart.rank || 6;
  const eligible = ITEMS.filter((it) => rank >= it.minRank && rank <= it.maxRank);
  if (kart.heat > 68 && rng.next() < 0.30) {
    const coolers = eligible.filter((it) => it.category === 'cool' || it.id === 'wintermelon-chill');
    if (coolers.length > 0) return rng.pick(coolers);
  }
  return rng.pick(eligible.length > 0 ? eligible : ITEMS);
}

function findRivalAhead(caster, karts) {
  let best = null;
  let bestDelta = Infinity;
  for (const k of karts) {
    if (k.id === caster.id || k.eliminated) continue;
    const delta = k.progress - caster.progress;
    if (delta > 0.01 && delta < bestDelta) {
      bestDelta = delta;
      best = k;
    }
  }
  if (!best) {
    let bestDist = Infinity;
    for (const k of karts) {
      if (k.id === caster.id || k.eliminated) continue;
      const d = Math.hypot(k.x - caster.x, k.y - caster.y);
      if (d < bestDist) {
        bestDist = d;
        best = k;
      }
    }
  }
  return best;
}

function pushBanner(world, text, color) {
  world.banners.push({ text, color, life: 2.3, maxLife: 2.3 });
  if (world.banners.length > 3) world.banners.shift();
}

/** Activate a kart's held item (all 36 items have concrete distinct behavior). */
export function activateKartItem(kart, world, audio) {
  if (!kart.heldItem || kart.eliminated) return false;
  const item = kart.heldItem;
  kart.heldItem = null;
  kart.itemsUsed += 1;

  const cos = Math.cos(kart.angle);
  const sin = Math.sin(kart.angle);
  const nx = -sin;
  const ny = cos;
  const isPlayer = kart.isPlayer;

  const spawnProj = (kind, speed, angleOffset, homingTarget, color, radius = 14, extra = {}) => {
    const a = kart.angle + angleOffset;
    world.projectiles.push({
      id: world.nextEntityId++,
      kind,
      ownerId: kart.id,
      x: kart.x + Math.cos(a) * 32,
      y: kart.y + Math.sin(a) * 32,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      speed,
      radius,
      color,
      homingId: homingTarget ? homingTarget.id : null,
      life: extra.life || 4.5,
      spin: 0,
      heatDamage: extra.heatDamage || 0,
      piercing: Boolean(extra.piercing),
    });
  };

  const spawnHazard = (kind, x, y, color, radius = 22) => {
    world.hazards.push({
      id: world.nextEntityId++,
      kind,
      ownerId: kart.id,
      x,
      y,
      radius,
      color,
      life: 16.0,
      grace: 0.45,
    });
  };

  const spawnShockwave = (x, y, maxR, color) => {
    world.shockwaves.push({ x, y, r: 14, maxR, color, life: 0.55, maxLife: 0.55 });
  };

  const blockOrHit = (target, applyFn) => {
    if (target.ghostTimer > 0) return false;
    if (target.shieldCharges > 0) {
      target.shieldCharges -= 1;
      if (target.shieldCharges <= 0) target.shieldTimer = 0;
      spawnShockwave(target.x, target.y, 60, '#ffd54f');
      return false;
    }
    if (target.shieldTimer > 0) {
      target.shieldTimer = 0;
      spawnShockwave(target.x, target.y, 58, '#22c55e');
      return false;
    }
    applyFn();
    return true;
  };

  switch (item.id) {
    case 'chili-turbo':
      kart.boostTimer = Math.max(kart.boostTimer, 2.2);
      kart.boostPower = Math.max(kart.boostPower, 1.45);
      kart.heat = Math.min(99, kart.heat + 12);
      break;
    case 'peppercorn-stun': {
      const target = findRivalAhead(kart, world.karts);
      spawnProj('peppercorn', 640, 0, target, '#a855f7', 15, { heatDamage: 10 });
      break;
    }
    case 'cilantro-shield':
      kart.shieldTimer = 8.0;
      kart.shieldCharges = Math.max(kart.shieldCharges, 1);
      break;
    case 'tripe-grip':
      kart.gripBoostTimer = 5.5;
      break;
    case 'ice-jelly-coolant':
      kart.heat = Math.max(0, kart.heat - 55);
      kart.boilOverTimer = 0;
      kart.coolantTimer = 3.5;
      kart.usedCoolTrick = true;
      spawnShockwave(kart.x, kart.y, 95, '#38bdf8');
      break;
    case 'yinyang-swap':
      world.yinYangSwapTimer = 6.0;
      kart.usedCoolTrick = true;
      spawnShockwave(kart.x, kart.y, 180, '#ffca28');
      pushBanner(world, '☯ YIN-YANG SWAP! 鸳鸯换边 — RED COOLS / CLEAR HEATS!', '#ffca28');
      break;
    case 'tallow-boost':
      kart.boostTimer = Math.max(kart.boostTimer, 3.2);
      kart.boostPower = Math.max(kart.boostPower, 1.32);
      break;
    case 'plum-juice':
      kart.boilOverTimer = 0;
      kart.heat = Math.max(0, kart.heat - 35);
      kart.boostTimer = Math.max(kart.boostTimer, 2.5);
      kart.boostPower = Math.max(kart.boostPower, 1.18);
      spawnShockwave(kart.x, kart.y, 85, '#a855f7');
      break;
    case 'celtuce-spring':
      kart.hopTimer = 0.7;
      kart.boostTimer = Math.max(kart.boostTimer, 1.5);
      kart.boostPower = Math.max(kart.boostPower, 1.28);
      break;
    case 'duck-lash': {
      const target = findRivalAhead(kart, world.karts);
      if (target && Math.hypot(target.x - kart.x, target.y - kart.y) < 440) {
        if (blockOrHit(target, () => {
          target.slowTimer = Math.max(target.slowTimer, 1.4);
          kart.itemHits += 1;
        })) {
          world.tethers.push({ x1: kart.x, y1: kart.y, x2: target.x, y2: target.y, color: '#fb7185', life: 0.45 });
        }
      }
      kart.boostTimer = Math.max(kart.boostTimer, 1.8);
      kart.boostPower = Math.max(kart.boostPower, 1.30);
      break;
    }
    case 'shrimp-homing': {
      const target = findRivalAhead(kart, world.karts);
      spawnProj('shrimp', 600, 0, target, '#f472b6', 16);
      break;
    }
    case 'sesame-slick':
      spawnHazard('oil', kart.x - cos * 38, kart.y - sin * 38, '#92400e', 28);
      break;
    case 'garlic-blast':
      spawnShockwave(kart.x, kart.y, 185, '#fde047');
      for (const other of world.karts) {
        if (other.id === kart.id || other.eliminated) continue;
        const dx = other.x - kart.x;
        const dy = other.y - kart.y;
        const d = Math.hypot(dx, dy);
        if (d < 185 && d > 1) {
          blockOrHit(other, () => {
            other.vx += (dx / d) * 260;
            other.vy += (dy / d) * 260;
            other.heat = Math.min(99, other.heat + 18);
            other.stunTimer = Math.max(other.stunTimer, 0.7);
            kart.itemHits += 1;
          });
        }
      }
      break;
    case 'tofu-barrier':
      for (const off of [-34, 0, 34]) {
        spawnHazard('tofu', kart.x - cos * 42 + nx * off, kart.y - sin * 42 + ny * off, '#fffbeb', 17);
      }
      break;
    case 'noodle-grapple': {
      const target = findRivalAhead(kart, world.karts);
      if (target) {
        world.tethers.push({ x1: kart.x, y1: kart.y, x2: target.x, y2: target.y, color: '#fde047', life: 0.55 });
      }
      kart.boostTimer = Math.max(kart.boostTimer, 2.3);
      kart.boostPower = Math.max(kart.boostPower, 1.38);
      break;
    }
    case 'enoki-tangle': {
      const target = findRivalAhead(kart, world.karts);
      spawnProj('enoki', 590, 0, target, '#fef9c3', 16);
      break;
    }
    case 'lotus-disc':
      spawnProj('lotus', 720, 0, null, '#fdba74', 17);
      break;
    case 'beef-charge':
      kart.chargeTimer = 3.0;
      kart.boostTimer = Math.max(kart.boostTimer, 3.0);
      kart.boostPower = Math.max(kart.boostPower, 1.36);
      break;
    case 'tofu-glide':
      kart.gripBoostTimer = Math.max(kart.gripBoostTimer, 4.0);
      kart.boostTimer = Math.max(kart.boostTimer, 4.0);
      kart.boostPower = Math.max(kart.boostPower, 1.25);
      break;
    case 'birdseye-rocket':
      kart.rocketTimer = 2.8;
      kart.boostTimer = Math.max(kart.boostTimer, 2.8);
      kart.boostPower = Math.max(kart.boostPower, 1.62);
      kart.boilOverTimer = 0;
      kart.heat = Math.min(kart.heat, 65);
      if (isPlayer) pushBanner(world, "🚀 BIRD'S-EYE ROCKET! 小米辣火箭!", '#ff1744');
      break;
    case 'ciba-trap':
      spawnHazard('ciba', kart.x - cos * 40, kart.y - sin * 40, '#b45309', 26);
      break;
    case 'frozen-tofu-sponge':
      kart.spongeTimer = 5.0;
      kart.spongeCharge = 0.35;
      spawnShockwave(kart.x, kart.y, 90, '#38bdf8');
      break;
    case 'tripe-triple':
      spawnProj('tripe', 660, -0.18, null, '#fb923c', 12);
      spawnProj('tripe', 690, 0, null, '#fb923c', 12);
      spawnProj('tripe', 660, 0.18, null, '#fb923c', 12);
      break;
    case 'eagle-tea-zen':
      kart.heat = 0;
      kart.boilOverTimer = 0;
      kart.stunTimer = 0;
      kart.slowTimer = 0;
      kart.zenTimer = 6.0;
      spawnShockwave(kart.x, kart.y, 110, '#14b8a6');
      break;
    // ---- 12 New v3 Hotpot Items ----
    case 'star-anise-mine':
      spawnHazard('anise', kart.x - cos * 46, kart.y - sin * 46, '#92400e', 28);
      break;
    case 'bamboo-shoot-ram':
      kart.chargeTimer = Math.max(kart.chargeTimer, 2.2);
      kart.boostTimer = Math.max(kart.boostTimer, 2.2);
      kart.boostPower = Math.max(kart.boostPower, 1.34);
      spawnShockwave(kart.x, kart.y, 85, '#84cc16');
      break;
    case 'goji-regen':
      kart.heat = Math.max(0, kart.heat - 28);
      kart.stunTimer = 0;
      kart.slowTimer = 0;
      kart.boostTimer = Math.max(kart.boostTimer, 2.4);
      kart.boostPower = Math.max(kart.boostPower, 1.22);
      spawnShockwave(kart.x, kart.y, 80, '#fb7185');
      break;
    case 'jujube-shield':
      kart.shieldTimer = 9.0;
      kart.shieldCharges = 2;
      spawnShockwave(kart.x, kart.y, 88, '#fbbf24');
      break;
    case 'scallion-slip':
      for (const ang of [-0.26, -0.09, 0.09, 0.26]) {
        spawnProj('scallion', 650, ang, null, '#4ade80', 11);
      }
      break;
    case 'woodear-cloak':
      kart.ghostTimer = 3.5;
      kart.boostTimer = Math.max(kart.boostTimer, 3.5);
      kart.boostPower = Math.max(kart.boostPower, 1.18);
      break;
    case 'vermicelli-net':
      for (const off of [-52, -18, 18, 52]) {
        spawnHazard('vermicelli', kart.x - cos * 44 + nx * off, kart.y - sin * 44 + ny * off, '#f8fafc', 19);
      }
      break;
    case 'kelp-whip':
      kart.heat = Math.max(0, kart.heat - 18);
      spawnShockwave(kart.x, kart.y, 170, '#14b8a6');
      for (const other of world.karts) {
        if (other.id === kart.id || other.eliminated) continue;
        const dx = other.x - kart.x;
        const dy = other.y - kart.y;
        const d = Math.hypot(dx, dy);
        if (d < 170 && d > 1) {
          blockOrHit(other, () => {
            other.vx += (dx / d) * 200;
            other.vy += (dy / d) * 200;
            other.slowTimer = Math.max(other.slowTimer, 1.8);
            kart.itemHits += 1;
          });
        }
      }
      break;
    case 'oyster-mushroom-jet':
      kart.boostTimer = Math.max(kart.boostTimer, 2.6);
      kart.boostPower = Math.max(kart.boostPower, 1.38);
      spawnShockwave(kart.x, kart.y, 75, '#e7e5e4');
      break;
    case 'corn-cob-roller':
      spawnProj('corn', 560, 0, null, '#facc15', 22, { piercing: true, life: 5.5 });
      break;
    case 'ginger-flame':
      spawnProj('ginger', 680, -0.11, null, '#f97316', 13, { heatDamage: 25 });
      spawnProj('ginger', 680, 0.11, null, '#f97316', 13, { heatDamage: 25 });
      break;
    case 'wintermelon-chill':
      kart.boilOverTimer = 0;
      kart.heat = Math.max(0, kart.heat - 48);
      kart.usedCoolTrick = true;
      spawnShockwave(kart.x, kart.y, 260, '#2dd4bf');
      for (const other of world.karts) {
        if (other.id === kart.id || other.eliminated) continue;
        if (Math.hypot(other.x - kart.x, other.y - kart.y) < 260) {
          other.slowTimer = Math.max(other.slowTimer, 1.5);
        }
      }
      if (isPlayer) pushBanner(world, '❄ WINTER-MELON WAVE! 冬瓜冰潮 — -48 HEAT!', '#2dd4bf');
      break;
  }

  if (isPlayer) {
    if (item.id !== 'yinyang-swap' && item.id !== 'birdseye-rocket' && item.id !== 'wintermelon-chill') {
      pushBanner(world, `${item.icon} ${item.nameZh} ${item.nameEn}!`, item.color);
    }
    if (audio) audio.playItemUse(item.category);
  }
  return true;
}

/** Step all active projectiles, hazards, shockwaves, tethers, and item box pickups. */
export function stepItemsAndHazards(world, dt, rng, audio) {
  const { track, karts, projectiles, hazards, shockwaves, tethers } = world;

  if (world.yinYangSwapTimer > 0) {
    world.yinYangSwapTimer = Math.max(0, world.yinYangSwapTimer - dt);
  }

  // Time Trial disables item boxes so laps stay pure
  if (world.mode !== 'time-trial') {
    for (const box of track.itemBoxes) {
      if (box.respawn > 0) {
        box.respawn = Math.max(0, box.respawn - dt);
        continue;
      }
      for (const kart of karts) {
        if (kart.eliminated) continue;
        if (Math.hypot(kart.x - box.x, kart.y - box.y) < 36) {
          box.respawn = 5.2;
          if (!kart.heldItem) {
            kart.heldItem = rollItemForKart(kart, rng);
            kart.itemsCollected += 1;
            if (kart.isPlayer && audio) audio.playItemPickup();
          }
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            world.particles.push({
              kind: 'spark',
              x: box.x,
              y: box.y,
              vx: Math.cos(a) * 110,
              vy: Math.sin(a) * 110,
              size: 5,
              color: '#ffca28',
              life: 0.45,
              maxLife: 0.45,
            });
          }
          break;
        }
      }
    }
  }

  // Step projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.spin += dt * 11;
    if (p.homingId) {
      const target = karts.find((k) => k.id === p.homingId && !k.eliminated);
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const desiredVx = (dx / d) * p.speed;
        const desiredVy = (dy / d) * p.speed;
        p.vx += (desiredVx - p.vx) * Math.min(1, dt * 6.5);
        p.vy += (desiredVy - p.vy) * Math.min(1, dt * 6.5);
      }
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const rDist = Math.hypot(p.x, p.y);
    if (rDist > track.def.potRadius - 30) {
      if (p.kind === 'lotus' || p.kind === 'corn') {
        const nx = p.x / rDist;
        const ny = p.y / rDist;
        const dot = p.vx * nx + p.vy * ny;
        p.vx -= 2 * dot * nx;
        p.vy -= 2 * dot * ny;
      } else {
        p.life = 0;
      }
    }

    let hit = false;
    for (const k of karts) {
      if (k.eliminated) continue;
      if (k.id === p.ownerId) continue;
      if (k.hopTimer > 0 || k.ghostTimer > 0) continue;
      if (Math.hypot(k.x - p.x, k.y - p.y) < p.radius + 19) {
        if (!p.piercing) hit = true;
        if (k.shieldCharges > 0) {
          k.shieldCharges -= 1;
          if (k.shieldCharges <= 0) k.shieldTimer = 0;
          world.shockwaves.push({ x: k.x, y: k.y, r: 10, maxR: 60, color: '#ffd54f', life: 0.35, maxLife: 0.35 });
        } else if (k.shieldTimer > 0 || k.chargeTimer > 0 || k.rocketTimer > 0) {
          k.shieldTimer = 0;
          world.shockwaves.push({ x: k.x, y: k.y, r: 10, maxR: 58, color: '#22c55e', life: 0.35, maxLife: 0.35 });
        } else {
          if (p.kind === 'enoki') {
            k.slowTimer = Math.max(k.slowTimer, 2.0);
          } else {
            k.stunTimer = Math.max(k.stunTimer, p.kind === 'peppercorn' ? 1.55 : 1.15);
            k.speed *= 0.45;
          }
          if (p.heatDamage) k.heat = Math.min(100, k.heat + p.heatDamage);
          const owner = karts.find((o) => o.id === p.ownerId);
          if (owner) owner.itemHits += 1;
          if ((k.isPlayer || (owner && owner.isPlayer)) && audio) audio.playHit();
          world.shockwaves.push({ x: k.x, y: k.y, r: 8, maxR: 62, color: p.color, life: 0.35, maxLife: 0.35 });
        }
        if (!p.piercing) break;
      }
    }
    if (hit || p.life <= 0) projectiles.splice(i, 1);
  }

  // Step hazards
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.life -= dt;
    h.grace = Math.max(0, h.grace - dt);
    let triggered = false;
    for (const k of karts) {
      if (k.eliminated) continue;
      if (k.id === h.ownerId && h.grace > 0) continue;
      if (k.hopTimer > 0 || k.ghostTimer > 0) continue;
      if (Math.hypot(k.x - h.x, k.y - h.y) < h.radius + 16) {
        triggered = true;
        if (k.shieldCharges > 0) {
          k.shieldCharges -= 1;
          if (k.shieldCharges <= 0) k.shieldTimer = 0;
        } else if (k.shieldTimer > 0 || k.chargeTimer > 0 || k.rocketTimer > 0) {
          k.shieldTimer = 0;
        } else if (h.kind === 'ciba' || h.kind === 'vermicelli') {
          k.slowTimer = Math.max(k.slowTimer, 2.0);
          const owner = karts.find((o) => o.id === h.ownerId);
          if (owner && owner.id !== k.id) owner.itemHits += 1;
        } else if (h.kind === 'anise') {
          k.stunTimer = Math.max(k.stunTimer, 1.35);
          k.heat = Math.min(100, k.heat + 22);
          world.shockwaves.push({ x: h.x, y: h.y, r: 10, maxR: 92, color: '#f97316', life: 0.45, maxLife: 0.45 });
          const owner = karts.find((o) => o.id === h.ownerId);
          if (owner && owner.id !== k.id) owner.itemHits += 1;
          if (k.isPlayer && audio) audio.playHit();
        } else {
          k.stunTimer = Math.max(k.stunTimer, 1.15);
          k.speed *= 0.5;
          const owner = karts.find((o) => o.id === h.ownerId);
          if (owner && owner.id !== k.id) owner.itemHits += 1;
          if (k.isPlayer && audio) audio.playHit();
        }
        break;
      }
    }
    if (triggered || h.life <= 0) hazards.splice(i, 1);
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt;
    sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
    if (sw.life <= 0) shockwaves.splice(i, 1);
  }
  for (let i = tethers.length - 1; i >= 0; i--) {
    tethers[i].life -= dt;
    if (tethers[i].life <= 0) tethers.splice(i, 1);
  }
  for (let i = world.banners.length - 1; i >= 0; i--) {
    world.banners[i].life -= dt;
    if (world.banners[i].life <= 0) world.banners.splice(i, 1);
  }
}
