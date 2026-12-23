// Arcade Kart Drift Physics, 12-Racer Grid, Real Plank Shortcuts, 48 Named Corners,
// Broth Splashes, Boost Pads, Collisions, Off-Track Recovery, Boil-Over Battle Lives & Lap Tracking.

import { GAME_MANIFEST } from './manifest.js';
import { computeKartTuning, getKartById } from './karts.js';
import { SOUP_MODIFIERS, updateKartHeat } from './heat-system.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Instantiate up to 12 racers on a staggered 2×6 starting grid behind the finish line. */
export function createGridKarts(racers, track, playerKartId, mode = 'grand-prix') {
  const karts = [];
  const activeRacers = mode === 'time-trial' ? racers.filter((r) => r.isPlayer) : racers;
  const startHeat = mode === 'boil-battle' ? 46 : 14;
  for (let i = 0; i < activeRacers.length; i++) {
    const racer = activeRacers[i];
    const kartDef = getKartById(racer.isPlayer ? playerKartId : racer.defaultKart);
    const tuning = computeKartTuning(kartDef);
    // Staggered 2×6 starting grid (u ~ 0.988 .. 0.913)
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const startU = (0.988 - row * 0.0145 + 1) % 1;
    const sample = track.sampleAtU(startU);
    const latOffset = col * 38;
    const x = sample.x + sample.nx * latOffset;
    const y = sample.y + sample.ny * latOffset;

    karts.push({
      id: racer.id,
      racer,
      kartDef,
      tuning,
      isPlayer: racer.isPlayer,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: sample.angle,
      visualAngle: sample.angle,
      speed: 0,
      steer: 0,
      drifting: false,
      driftDir: 0,
      driftTime: 0,
      driftCharge: 0,
      isCoolingByDrift: false,
      // Heat state
      heat: startHeat,
      currentSoup: sample.soup,
      boilOverTimer: 0,
      boilOverCount: 0,
      redSoupStreak: 0,
      maxRedSoupStreak: 0,
      totalDriftCooled: 0,
      maxSingleDrift: 0,
      hitHotTopSpeed: false,
      touchedRedSoup: false,
      cooledInClearSoup: false,
      // Boil-Over Battle state
      lives: GAME_MANIFEST.race.boilBattleLives,
      eliminated: false,
      // Item / status timers
      heldItem: null,
      boostTimer: 0,
      boostPower: 1.0,
      shieldTimer: 0,
      shieldCharges: 0,
      gripBoostTimer: 0,
      coolantTimer: 0,
      spongeTimer: 0,
      spongeCharge: 0,
      zenTimer: 0,
      chargeTimer: 0,
      rocketTimer: 0,
      ghostTimer: 0,
      hopTimer: 0,
      stunTimer: 0,
      slowTimer: 0,
      padCooldown: 0,
      // Race & lap progress
      splineIdx: Math.floor(startU * track.samples.length),
      lastU: startU,
      checkpoint: 0,
      lap: 1,
      progress: -0.02 - row * 0.0145,
      rank: i + 1,
      worstRank: i + 1,
      finished: false,
      finishTime: 0,
      lapStartTime: 0,
      bestLapTime: Infinity,
      lastLapTime: 0,
      lapClean: true,
      completedCleanLap: false,
      offTrackTimer: 0,
      stuckTimer: 0,
      // Shortcuts & Named Corners tracking
      onShortcutId: null,
      shortcutsTaken: 0,
      usedShortcutIds: new Set(),
      visitedCorners: new Set(),
      currentCornerName: '',
      currentCornerZh: '',
      cornerBannerTimer: 0,
      // Stats for medals
      itemsCollected: 0,
      itemsUsed: 0,
      itemHits: 0,
      usedCoolTrick: false,
      // AI runtime state
      aiTargetLat: latOffset * 0.5,
      aiItemDelay: 1.1 + i * 0.2,
      aiDriftCooldown: 0,
      // Visual state
      wheelPhase: 0,
      spinVisual: 0,
    });
  }
  return karts;
}

/** Step one kart's movement, drifting, broth heat, shortcuts, named corners, boost pads & recovery. */
export function stepKartPhysics(kart, control, world, dt, rng, audio) {
  const { track, raceTime, particles, skids } = world;
  if (kart.eliminated) return;

  kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  if (kart.boostTimer <= 0) kart.boostPower = 1.0;
  kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  if (kart.shieldTimer <= 0) kart.shieldCharges = 0;
  kart.gripBoostTimer = Math.max(0, kart.gripBoostTimer - dt);
  kart.coolantTimer = Math.max(0, kart.coolantTimer - dt);
  kart.spongeTimer = Math.max(0, kart.spongeTimer - dt);
  if (kart.spongeTimer <= 0) kart.spongeCharge = 0;
  kart.zenTimer = Math.max(0, kart.zenTimer - dt);
  kart.chargeTimer = Math.max(0, kart.chargeTimer - dt);
  kart.rocketTimer = Math.max(0, kart.rocketTimer - dt);
  kart.ghostTimer = Math.max(0, kart.ghostTimer - dt);
  kart.hopTimer = Math.max(0, kart.hopTimer - dt);
  kart.stunTimer = Math.max(0, kart.stunTimer - dt);
  kart.slowTimer = Math.max(0, kart.slowTimer - dt);
  kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  kart.cornerBannerTimer = Math.max(0, kart.cornerBannerTimer - dt);

  const proj = track.projectPoint(kart.x, kart.y, kart.splineIdx);
  kart.splineIdx = proj.index;

  // Named corner detection (6 per track = 48 total!)
  if (track.corners && track.corners.length > 0) {
    for (const c of track.corners) {
      let du = Math.abs(proj.u - c.u);
      if (du > 0.5) du = 1 - du;
      if (du < 0.032) {
        if (!kart.visitedCorners.has(c.index)) {
          kart.visitedCorners.add(c.index);
        }
        if (kart.currentCornerName !== c.nameEn) {
          kart.currentCornerName = c.nameEn;
          kart.currentCornerZh = c.nameZh;
          kart.cornerBannerTimer = 2.0;
        }
        break;
      }
    }
  }

  // Real Shortcut bridge bonus & counting
  if (proj.onShortcut) {
    if (kart.onShortcutId !== proj.onShortcut.id) {
      kart.onShortcutId = proj.onShortcut.id;
      if (!kart.usedShortcutIds.has(proj.onShortcut.id)) {
        kart.usedShortcutIds.add(proj.onShortcut.id);
        kart.shortcutsTaken += 1;
        if (kart.isPlayer && world.banners) {
          world.banners.push({ text: `🌉 SHORTCUT! ${proj.onShortcut.nameZh} ${proj.onShortcut.nameEn} +10%`, color: '#38bdf8', life: 2.0, maxLife: 2.0 });
        }
      }
    }
  } else {
    kart.onShortcutId = null;
  }

  // Thermal system step (Boil-Over Battle runs 35% hotter!)
  const heatInfo = updateKartHeat(kart, proj.soup, dt * (world.mode === 'boil-battle' ? 1.35 : 1.0), world);
  if (kart.currentSoup === 'red') kart.touchedRedSoup = true;
  if (kart.currentSoup === 'clear' && kart.isCoolingByDrift) kart.cooledInClearSoup = true;
  if (kart.redSoupStreak > kart.maxRedSoupStreak) {
    kart.maxRedSoupStreak = kart.redSoupStreak;
  }

  // Boil-over steam explosion burst!
  if (heatInfo.boiledNow) {
    if (kart.isPlayer && audio) audio.playBoilOver();
    if (world.mode === 'boil-battle') {
      kart.lives = Math.max(0, kart.lives - 1);
      if (kart.isPlayer && world.banners) {
        world.banners.push({ text: `💥 BOIL OVER! ${kart.lives} ${kart.lives === 1 ? 'LIFE' : 'LIVES'} LEFT!`, color: '#ff1744', life: 2.4, maxLife: 2.4 });
      }
      if (kart.lives <= 0) {
        kart.eliminated = true;
        kart.finished = true;
        kart.finishTime = raceTime;
      }
    }
    world.shockwaves.push({ x: kart.x, y: kart.y, r: 10, maxR: 120, color: '#ffffff', life: 0.6, maxLife: 0.6 });
    for (let i = 0; i < 24; i++) {
      const a = rng.range(0, Math.PI * 2);
      const spd = rng.range(60, 210);
      particles.push({
        kind: 'steam',
        x: kart.x + Math.cos(a) * 10,
        y: kart.y + Math.sin(a) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: rng.range(12, 26),
        color: i % 3 === 0 ? '#ff6b6b' : '#ffffff',
        life: rng.range(0.55, 1.05),
        maxLife: 1.05,
      });
    }
  }

  if (world.countdown > 0) {
    kart.speed = 0;
    kart.vx = 0;
    kart.vy = 0;
    kart.visualAngle = kart.angle;
    return;
  }

  let throttle = control.throttle;
  let steerInput = control.steer;
  let wantDrift = control.drift;

  if (kart.rocketTimer > 0) {
    const ahead = track.sampleAtU((proj.u + 0.045) % 1);
    const desired = Math.atan2(ahead.y - kart.y, ahead.x - kart.x);
    const diff = wrapAngle(desired - kart.angle);
    steerInput = Math.max(-1, Math.min(1, diff * 2.8));
    throttle = 1;
    wantDrift = false;
  }

  if (kart.stunTimer > 0) {
    kart.spinVisual += dt * 13;
    throttle = Math.min(throttle, 0.25);
    wantDrift = false;
  } else {
    kart.spinVisual = 0;
  }

  const canDrift = kart.boilOverTimer <= 0 && kart.stunTimer <= 0 && kart.speed > 130;
  if (wantDrift && canDrift) {
    if (!kart.drifting) {
      kart.drifting = true;
      kart.driftDir = steerInput !== 0 ? Math.sign(steerInput) : (kart.driftDir || 1);
      kart.driftTime = 0;
      kart.driftCharge = 0;
    }
    kart.driftTime += dt;
    kart.driftCharge = Math.min(2.2, kart.driftCharge + dt);
    if (kart.driftTime > kart.maxSingleDrift) kart.maxSingleDrift = kart.driftTime;
  } else if (kart.drifting) {
    if (kart.driftCharge >= 0.75 && kart.boilOverTimer <= 0) {
      const tier2 = kart.driftCharge >= 1.55;
      kart.boostTimer = Math.max(kart.boostTimer, tier2 ? 1.15 : 0.65);
      kart.boostPower = Math.max(kart.boostPower, tier2 ? 1.32 : 1.18);
      if (kart.isPlayer && audio) audio.playMiniTurbo(tier2);
      for (let i = 0; i < (tier2 ? 14 : 8); i++) {
        const a = kart.angle + Math.PI + rng.range(-0.6, 0.6);
        particles.push({
          kind: 'spark',
          x: kart.x,
          y: kart.y,
          vx: Math.cos(a) * rng.range(90, 190),
          vy: Math.sin(a) * rng.range(90, 190),
          size: tier2 ? 6 : 4,
          color: tier2 ? '#38bdf8' : '#ffca28',
          life: 0.4,
          maxLife: 0.4,
        });
      }
    }
    kart.drifting = false;
    kart.driftTime = 0;
    kart.driftCharge = 0;
  }

  const soupMod = SOUP_MODIFIERS[kart.currentSoup] || SOUP_MODIFIERS.neutral;
  let maxSpd = kart.tuning.maxSpeed * soupMod.speedMult * heatInfo.level.speedBonus;
  if (proj.onShortcut) maxSpd *= 1.10;
  if (kart.boostTimer > 0) maxSpd *= kart.boostPower;
  if (kart.spongeTimer > 0) maxSpd *= 1 + kart.spongeCharge * 0.22;
  if (kart.slowTimer > 0) maxSpd *= 0.62;
  if (proj.offTrack && kart.gripBoostTimer <= 0 && kart.rocketTimer <= 0) {
    maxSpd *= 0.76;
    kart.offTrackTimer += dt;
    if (kart.offTrackTimer > 0.7) kart.lapClean = false;
  } else {
    kart.offTrackTimer = 0;
  }

  if (!kart.isPlayer && !kart.finished && world.playerKart && world.mode !== 'time-trial') {
    const gap = world.playerKart.progress - kart.progress;
    const rb = kart.racer.ai.rubberBand;
    const rbFactor = 1 + Math.max(-0.08, Math.min(0.15, gap * rb * 1.45));
    maxSpd *= kart.racer.ai.skill * rbFactor;
  }

  const gripMult = kart.gripBoostTimer > 0 ? 1.25 : 1.0;
  const speedSteerFactor = Math.min(1, Math.max(0.28, Math.abs(kart.speed) / 170));
  let turnVel = 0;
  if (kart.drifting) {
    const carve = kart.driftDir * 0.55 + steerInput * 0.75;
    turnVel = carve * kart.tuning.turnRate * 1.12 * gripMult;
  } else {
    turnVel = steerInput * kart.tuning.turnRate * speedSteerFactor * gripMult;
  }
  if (kart.boilOverTimer > 0) {
    turnVel += Math.sin(raceTime * 16 + kart.splineIdx) * 1.1;
  }
  kart.angle = wrapAngle(kart.angle + turnVel * dt);

  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  const rx = -fy;
  const ry = fx;

  let forwardSpd = kart.vx * fx + kart.vy * fy;
  let lateralSpd = kart.vx * rx + kart.vy * ry;

  const accelForce = kart.tuning.accel * (kart.boostTimer > 0 ? 1.7 : 1.0);
  if (throttle > 0) forwardSpd += throttle * accelForce * dt;
  else if (throttle < 0) forwardSpd += throttle * accelForce * 0.85 * dt;
  else forwardSpd *= Math.max(0, 1 - GAME_MANIFEST.race.baseDrag * dt);

  if (forwardSpd > maxSpd) forwardSpd += (maxSpd - forwardSpd) * Math.min(1, dt * 4.2);
  if (forwardSpd < -130) forwardSpd = -130;

  const latGrip = (kart.drifting ? kart.tuning.lateralGrip * 0.42 : kart.tuning.lateralGrip) * gripMult;
  lateralSpd *= Math.max(0, 1 - latGrip * dt);
  if (kart.drifting) lateralSpd += -kart.driftDir * 48 * dt;

  kart.vx = fx * forwardSpd + rx * lateralSpd;
  kart.vy = fy * forwardSpd + ry * lateralSpd;
  kart.speed = Math.hypot(kart.vx, kart.vy);

  if (heatInfo.level.index >= 1 && kart.speed >= kart.tuning.maxSpeed * 1.12) {
    kart.hitHotTopSpeed = true;
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelPhase += kart.speed * dt * 0.09;
  kart.steer = steerInput;

  const targetVisualAngle = kart.angle + (kart.drifting ? kart.driftDir * 0.34 : 0) + kart.spinVisual;
  kart.visualAngle = targetVisualAngle;

  const maxPotR = track.def.potRadius - 42;
  const distFromCenter = Math.hypot(kart.x, kart.y);
  if (distFromCenter > maxPotR) {
    const nx = kart.x / distFromCenter;
    const ny = kart.y / distFromCenter;
    kart.x = nx * maxPotR;
    kart.y = ny * maxPotR;
    const outDot = kart.vx * nx + kart.vy * ny;
    if (outDot > 0) {
      kart.vx -= 1.45 * outDot * nx;
      kart.vy -= 1.45 * outDot * ny;
    }
  }

  // Only enforce road corridor when NOT on a shortcut bridge!
  const maxCorridor = track.def.trackWidth * 1.08;
  if (!proj.onShortcut && Math.abs(proj.lateral) > maxCorridor) {
    const pullDir = -Math.sign(proj.lateral);
    kart.x += proj.sample.nx * pullDir * (Math.abs(proj.lateral) - maxCorridor) * 0.55;
    kart.y += proj.sample.ny * pullDir * (Math.abs(proj.lateral) - maxCorridor) * 0.55;
    kart.vx *= 0.88;
    kart.vy *= 0.88;
  }

  if (kart.speed < 25 && Math.abs(throttle) > 0.2 && kart.boilOverTimer <= 0 && kart.stunTimer <= 0) {
    kart.stuckTimer += dt;
    if (kart.stuckTimer > 2.2) {
      kart.x = proj.sample.x;
      kart.y = proj.sample.y;
      kart.angle = proj.sample.angle;
      kart.vx = proj.sample.tx * 110;
      kart.vy = proj.sample.ty * 110;
      kart.stuckTimer = 0;
    }
  } else {
    kart.stuckTimer = 0;
  }

  if (kart.padCooldown <= 0) {
    for (const pad of track.boostPads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 42) {
        kart.boostTimer = Math.max(kart.boostTimer, 1.05);
        kart.boostPower = Math.max(kart.boostPower, 1.32);
        kart.padCooldown = 0.8;
        if (kart.isPlayer && audio) audio.playMiniTurbo(true);
        break;
      }
    }
  }

  if (kart.drifting && kart.speed > 100) {
    skids.push({
      x: kart.x - Math.cos(kart.visualAngle) * 16,
      y: kart.y - Math.sin(kart.visualAngle) * 16,
      color: kart.currentSoup === 'red' ? 'rgba(255, 224, 178, 0.55)' : 'rgba(125, 211, 252, 0.55)',
      size: 6,
      life: 0.75,
      maxLife: 0.75,
    });
    if (rng.next() < 0.75) {
      const backA = kart.visualAngle + Math.PI + rng.range(-0.55, 0.55);
      particles.push({
        kind: 'steam',
        x: kart.x + Math.cos(backA) * 14,
        y: kart.y + Math.sin(backA) * 14,
        vx: Math.cos(backA) * rng.range(40, 110),
        vy: Math.sin(backA) * rng.range(40, 110) - 18,
        size: rng.range(9, 17),
        color: '#ffffff',
        life: rng.range(0.38, 0.68),
        maxLife: 0.68,
      });
    }
    if (rng.next() < 0.65) {
      const sideA = kart.visualAngle + kart.driftDir * 1.9 + rng.range(-0.4, 0.4);
      const dropColor = kart.driftCharge >= 1.55
        ? '#38bdf8'
        : kart.driftCharge >= 0.75
          ? '#ffca28'
          : (kart.currentSoup === 'red' ? '#ff5722' : '#bae6fd');
      particles.push({
        kind: 'splash',
        x: kart.x,
        y: kart.y,
        vx: Math.cos(sideA) * rng.range(80, 165),
        vy: Math.sin(sideA) * rng.range(80, 165),
        size: rng.range(4, 7),
        color: dropColor,
        life: rng.range(0.25, 0.45),
        maxLife: 0.45,
      });
    }
  } else if (heatInfo.level.index >= 2 || kart.boilOverTimer > 0) {
    if (rng.next() < (kart.boilOverTimer > 0 ? 0.85 : 0.45)) {
      particles.push({
        kind: 'steam',
        x: kart.x + rng.range(-10, 10),
        y: kart.y + rng.range(-10, 10),
        vx: rng.range(-30, 30),
        vy: rng.range(-55, -20),
        size: rng.range(10, 19),
        color: kart.boilOverTimer > 0 ? '#ffe4e6' : '#ffffff',
        life: 0.55,
        maxLife: 0.55,
      });
    }
  } else if (kart.boostTimer > 0 && rng.next() < 0.65) {
    const backA = kart.angle + Math.PI + rng.range(-0.3, 0.3);
    particles.push({
      kind: 'flame',
      x: kart.x + Math.cos(backA) * 18,
      y: kart.y + Math.sin(backA) * 18,
      vx: Math.cos(backA) * 110,
      vy: Math.sin(backA) * 110,
      size: rng.range(6, 11),
      color: rng.next() < 0.5 ? '#ffca28' : '#ff3d00',
      life: 0.28,
      maxLife: 0.28,
    });
  }

  const u = proj.u;
  if (kart.checkpoint === 0 && u >= 0.2 && u < 0.45) kart.checkpoint = 1;
  else if (kart.checkpoint === 1 && u >= 0.45 && u < 0.72) kart.checkpoint = 2;
  else if (kart.checkpoint === 2 && u >= 0.72) kart.checkpoint = 3;
  else if (kart.checkpoint === 3 && kart.lastU > 0.8 && u < 0.22) {
    const lapTime = raceTime - kart.lapStartTime;
    kart.lastLapTime = lapTime;
    if (lapTime < kart.bestLapTime) kart.bestLapTime = lapTime;
    if (kart.lapClean) kart.completedCleanLap = true;
    kart.lapStartTime = raceTime;
    kart.lapClean = true;
    kart.checkpoint = 0;

    if (world.mode !== 'boil-battle') {
      if (kart.lap >= GAME_MANIFEST.race.laps) {
        if (!kart.finished) {
          kart.finished = true;
          kart.finishTime = raceTime;
          if (kart.isPlayer && audio) audio.playFinish();
        }
      } else {
        kart.lap += 1;
        if (kart.isPlayer && audio) audio.playLapChime(kart.lap === GAME_MANIFEST.race.laps);
      }
    } else {
      kart.lap += 1;
      if (kart.isPlayer && audio) audio.playLapChime(false);
    }
  }
  kart.lastU = u;

  const effectiveU = (kart.lap === 1 && kart.checkpoint === 0 && u > 0.8) ? u - 1 : u;
  kart.progress = (kart.finished && !kart.eliminated
    ? GAME_MANIFEST.race.laps + 1 - kart.finishTime * 0.0001
    : (kart.lap - 1) + effectiveU);
}

export function resolveKartCollisions(karts, audio) {
  const minDist = 34;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      if (a.eliminated || b.eliminated || a.ghostTimer > 0 || b.ghostTimer > 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minDist) {
        const nx = dx / d;
        const ny = dy / d;
        const overlap = minDist - d;
        const totalMass = a.tuning.mass + b.tuning.mass;
        const shareA = b.tuning.mass / totalMass;
        const shareB = a.tuning.mass / totalMass;
        a.x -= nx * overlap * shareA;
        a.y -= ny * overlap * shareA;
        b.x += nx * overlap * shareB;
        b.y += ny * overlap * shareB;

        const push = 95;
        a.vx -= nx * push * shareA;
        a.vy -= ny * push * shareA;
        b.vx += nx * push * shareB;
        b.vy += ny * push * shareB;

        // Thermal bump rub in hotpot racing (raises rival heat slightly!)
        if (a.heat > b.heat + 15) b.heat = Math.min(100, b.heat + 2.5);
        else if (b.heat > a.heat + 15) a.heat = Math.min(100, a.heat + 2.5);

        if (a.chargeTimer > 0 && b.chargeTimer <= 0 && b.shieldTimer <= 0) {
          b.vx += nx * 240;
          b.vy += ny * 240;
          b.stunTimer = Math.max(b.stunTimer, 0.75);
          b.heat = Math.min(100, b.heat + 10);
          a.itemHits += 1;
        } else if (b.chargeTimer > 0 && a.chargeTimer <= 0 && a.shieldTimer <= 0) {
          a.vx -= nx * 240;
          a.vy -= ny * 240;
          a.stunTimer = Math.max(a.stunTimer, 0.75);
          a.heat = Math.min(100, a.heat + 10);
          b.itemHits += 1;
        }
        if ((a.isPlayer || b.isPlayer) && audio && overlap > 3) {
          audio.playBump();
        }
      }
    }
  }
}

export function updateRaceStandings(karts, mode = 'grand-prix') {
  const sorted = [...karts].sort((a, b) => {
    if (mode === 'boil-battle') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.lives !== a.lives) return b.lives - a.lives;
      if (b.itemHits !== a.itemHits) return b.itemHits - a.itemHits;
      return b.progress - a.progress;
    }
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  for (let i = 0; i < sorted.length; i++) {
    sorted[i].rank = i + 1;
    if (sorted[i].rank > sorted[i].worstRank) {
      sorted[i].worstRank = sorted[i].rank;
    }
  }
  return sorted;
}

export function stepEffects(world, dt) {
  const { particles, skids } = world;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'steam') {
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.size += dt * 14;
    }
    if (p.life <= 0) particles.splice(i, 1);
  }
  if (particles.length > 300) particles.splice(0, particles.length - 300);

  for (let i = skids.length - 1; i >= 0; i--) {
    skids[i].life -= dt;
    if (skids[i].life <= 0) skids.splice(i, 1);
  }
  if (skids.length > 260) skids.splice(0, skids.length - 260);
}
