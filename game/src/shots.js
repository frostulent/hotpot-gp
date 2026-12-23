// Deterministic Screenshot Scene Stager for ?shot=cover | drift | items | podium
// Every shot stages a vibrant, lively, true-3D frame immediately at 1280×800 with ?seed=1.

import { GAME_MANIFEST } from './manifest.js';
import { TRACKS, buildTrackRuntime } from './tracks.js';
import { RACERS } from './racers.js';
import { getItemById, activateKartItem, stepItemsAndHazards } from './items.js';
import { createGridKarts, stepKartPhysics, resolveKartCollisions, updateRaceStandings, stepEffects } from './drift-physics.js';
import { computeAiControl } from './ai-racers.js';
import { MEDALS, getMedalById } from './medals.js';
import { createChampionship } from './championship.js';

export function createRaceWorld(trackIndex, playerKartId, rng, mode = 'grand-prix', reverse = false) {
  const trackDef = TRACKS[trackIndex] || TRACKS[0];
  const track = buildTrackRuntime(trackDef, rng, reverse);
  const karts = createGridKarts(RACERS, track, playerKartId, mode);
  const playerKart = karts.find((k) => k.isPlayer) || karts[0];
  return {
    mode,
    track,
    karts,
    playerKart,
    raceTime: 0,
    countdown: GAME_MANIFEST.race.countdownSeconds,
    goFlashTimer: 0,
    yinYangSwapTimer: 0,
    projectiles: [],
    hazards: [],
    shockwaves: [],
    tethers: [],
    particles: [],
    skids: [],
    banners: [],
    nextEntityId: 1,
  };
}

function runDemoSteps(world, steps, rng, forcePlayerDrift = false) {
  const dt = GAME_MANIFEST.race.fixedDt;
  world.countdown = 0;
  for (let i = 0; i < steps; i++) {
    world.raceTime += dt;
    for (const k of world.karts) {
      const ctrl = computeAiControl(k, world, dt, rng, null);
      if (forcePlayerDrift && k.isPlayer && i > steps - 42) {
        ctrl.drift = true;
        ctrl.steer = 0.72;
        ctrl.throttle = 1.0;
      }
      stepKartPhysics(k, ctrl, world, dt, rng, null);
    }
    resolveKartCollisions(world.karts, null);
    stepItemsAndHazards(world, dt, rng, null);
    stepEffects(world, dt);
    updateRaceStandings(world.karts, world.mode);
  }
}

/**
 * Build a deterministic staged scene for ?shot=cover | drift | items | podium.
 */
export function stageShotScene(shotName, rng) {
  const alias = { start: 'cover', play: 'drift', end: 'podium' };
  const name = alias[shotName] || shotName;

  const uiState = {
    selectedKartId: 'tripe-turbo',
    selectedTrackIdx: 0,
    selectedMode: 'grand-prix',
    reverseTrack: false,
    unlockedMedals: new Set(),
    bestLaps: {},
    medalToasts: [],
    podiumMode: 'race',
  };

  if (name === 'cover') {
    // Shot 1: Dramatic TRUE 3D chase shot! Positioned at u=0.205 looking STRAIGHT across the Yin-Yang Pot:
    // vibrant red chili broth meets golden S-divider & clear broth, shortcut bridge ahead, Chongqing skyline,
    // player kart HUGE in lower foreground with billowing cooling steam, 6 rivals charging right ahead!
    const world = createRaceWorld(0, 'tripe-turbo', rng, 'grand-prix', false);
    const champ = createChampionship('grand-prix', 0);
    const packU = [0.205, 0.245, 0.232, 0.268, 0.295, 0.320, 0.218, 0.355, 0.44, 0.56, 0.72, 0.88];
    const lats = [18, -28, 30, -8, 36, -24, -44, 14, -18, 22, 0, -24];
    for (let i = 0; i < world.karts.length; i++) {
      const k = world.karts[i];
      const s = world.track.sampleAtU(packU[i]);
      k.x = s.x + s.nx * lats[i];
      k.y = s.y + s.ny * lats[i];
      k.angle = s.angle;
      k.vx = s.tx * 392;
      k.vy = s.ty * 392;
      k.speed = 392;
      k.lap = 2;
      k.checkpoint = 1;
      k.splineIdx = Math.floor(packU[i] * world.track.samples.length);
      k.heat = i === 0 ? 79 : 36 + (i * 7) % 48;
      k.rank = i === 0 ? 3 : i + 1;
      k.boostTimer = i === 1 || i === 3 ? 1.2 : 0;
    }
    world.countdown = 0;
    world.raceTime = 34.6;
    const p = world.playerKart;
    p.rank = 3;
    p.heat = 79;
    p.speed = 408;
    p.drifting = true;
    p.driftDir = 1;
    p.driftCharge = 1.32;
    p.visualAngle = p.angle + 0.28;
    p.isCoolingByDrift = true;
    p.boostTimer = 1.2;
    p.currentSoup = 'red';
    p.currentCornerName = 'Ladle Sweeper';
    p.currentCornerZh = '大勺高速弯';
    p.cornerBannerTimer = 2.0;
    // Add one live glowing peppercorn projectile streaking past the pack for kinetic energy!
    const sP = world.track.sampleAtU(0.255);
    world.projectiles.push({
      id: world.nextEntityId++, kind: 'peppercorn', ownerId: world.karts[2].id,
      x: sP.x - sP.nx * 14, y: sP.y - sP.ny * 14, vx: sP.tx * 580, vy: sP.ty * 580,
      speed: 580, radius: 15, color: '#a855f7', homingId: null, life: 3.0, spin: 0.4,
    });
    world.shockwaves.push({ x: world.karts[1].x, y: world.karts[1].y, r: 58, maxR: 130, color: '#ffd54f', life: 0.36, maxLife: 0.55 });

    // Dramatic billowing white/cyan cooling steam plumes + sparks trailing off player & rivals!
    for (const heroIdx of [0, 1, 2]) {
      const hk = world.karts[heroIdx];
      if (!hk) continue;
      hk.drifting = true;
      hk.driftDir = heroIdx === 1 ? -1 : 1;
      hk.isCoolingByDrift = true;
      hk.visualAngle = hk.angle + hk.driftDir * 0.28;
      for (let pi = 0; pi < 14; pi++) {
        const backA = hk.visualAngle + Math.PI + rng.range(-0.35, 0.35);
        const dist = 24 + pi * 9;
        world.particles.push({
          kind: 'steam',
          x: hk.x + Math.cos(backA) * dist,
          y: hk.y + Math.sin(backA) * dist,
          vx: Math.cos(backA) * 40,
          vy: Math.sin(backA) * 40,
          size: 13 + pi * 1.4,
          color: pi % 3 === 0 ? '#e0f2fe' : '#ffffff',
          life: 0.62 - pi * 0.032,
          maxLife: 0.68,
        });
      }
      for (let sp = 0; sp < 8; sp++) {
        const sideA = hk.visualAngle + Math.PI + hk.driftDir * 0.5 + rng.range(-0.3, 0.3);
        const dist = 22 + sp * 8;
        world.particles.push({
          kind: 'spark',
          x: hk.x + Math.cos(sideA) * dist,
          y: hk.y + Math.sin(sideA) * dist,
          vx: 0,
          vy: 0,
          size: rng.range(4.5, 8.0),
          color: sp % 2 === 0 ? '#38bdf8' : '#ffd54f',
          life: 0.36,
          maxLife: 0.42,
        });
      }
    }
    world.banners = [{ text: '🔥 BOIL OVER WARNING · COMEBACK 6TH → 3RD!', color: '#ffd54f', life: 2.2, maxLife: 2.3 }];
    return { screen: 'title', cameraMode: 'cover', world, champ, uiState, isCoverShot: true };
  }

  if (name === 'drift') {
    // Shot 2: Mid-drift cooling steam 3D chase shot!
    const world = createRaceWorld(0, 'duck-drifter', rng, 'grand-prix', false);
    const champ = createChampionship('grand-prix', 0);
    champ.standings[world.playerKart.id].points = 45;

    const packU = [0.165, 0.195, 0.145, 0.220, 0.265, 0.310, 0.44, 0.56, 0.68, 0.78, 0.88, 0.94];
    const lats = [26, -24, -46, 18, -14, 30, 0, 20, -20, 12, -16, 18];
    for (let i = 0; i < world.karts.length; i++) {
      const k = world.karts[i];
      const s = world.track.sampleAtU(packU[i]);
      k.x = s.x + s.nx * lats[i];
      k.y = s.y + s.ny * lats[i];
      k.angle = s.angle;
      k.vx = s.tx * 390;
      k.vy = s.ty * 390;
      k.speed = 390;
      k.lap = 2;
      k.checkpoint = 1;
      k.lapStartTime = 24.1;
      k.bestLapTime = 23.42;
      k.splineIdx = Math.floor(packU[i] * world.track.samples.length);
      k.heat = i === 0 ? 78 : 52 + i * 4;
      k.rank = i + 1;
    }
    world.raceTime = 36.8;
    runDemoSteps(world, 22, rng, true);

    const p = world.playerKart;
    p.heat = 76;
    p.speed = Math.max(p.speed, 396);
    p.drifting = true;
    p.driftDir = 1;
    p.driftCharge = 1.48;
    p.visualAngle = p.angle + 0.36;
    p.isCoolingByDrift = true;
    p.currentSoup = 'red';
    p.heldItem = getItemById('ice-jelly-coolant');
    p.rank = 2;
    p.bestLapTime = 23.42;
    p.shortcutsTaken = 1;
    p.currentCornerName = 'Ladle Sweeper';
    p.currentCornerZh = '大勺高速弯';
    p.cornerBannerTimer = 2.0;

    for (let i = 0; i < 24; i++) {
      const backA = p.visualAngle + Math.PI + rng.range(-0.36, 0.36);
      const dist = 28 + i * 7.2 + rng.range(0, 10);
      world.particles.push({
        kind: 'steam',
        x: p.x + Math.cos(backA) * dist,
        y: p.y + Math.sin(backA) * dist,
        vx: Math.cos(backA) * 55,
        vy: Math.sin(backA) * 55,
        size: 14 + i * 0.9,
        color: i % 3 === 0 ? '#bae6fd' : '#ffffff',
        life: Math.max(0.2, 0.65 - i * 0.02),
        maxLife: 0.68,
      });
    }
    for (let i = 0; i < 16; i++) {
      const sideA = p.visualAngle + Math.PI + 0.52 + rng.range(-0.42, 0.42);
      const dist = 22 + rng.range(0, 58);
      world.particles.push({
        kind: 'spark',
        x: p.x + Math.cos(sideA) * dist,
        y: p.y + Math.sin(sideA) * dist,
        vx: 0,
        vy: 0,
        size: rng.range(4.5, 8.0),
        color: i % 2 === 0 ? '#38bdf8' : '#ffd54f',
        life: 0.35,
        maxLife: 0.4,
      });
    }

    uiState.unlockedMedals = new Set(['first-simmer', 'drift-cooler', 'speed-demon', 'clean-lap', 'shortcut-ninja']);
    uiState.medalToasts = [{ medal: getMedalById('drift-cooler'), life: 3.2 }];
    return { screen: 'play', cameraMode: 'drift-hero', world, champ, uiState, isCoverShot: false };
  }

  if (name === 'items') {
    // Shot 3: 3D Item Chaos on Track 2 (九宫格 Nine-Grid) with new v3 items flying!
    const world = createRaceWorld(1, 'heritage-gold', rng, 'grand-prix', false);
    const champ = createChampionship('grand-prix', 1);
    champ.standings[world.playerKart.id].points = 65;

    const packU = [0.24, 0.275, 0.305, 0.260, 0.33, 0.29, 0.36, 0.42, 0.52, 0.64, 0.78, 0.90];
    const lats = [10, -28, 26, -24, 30, -8, 12, -20, 0, 15, -18, 22];
    for (let i = 0; i < world.karts.length; i++) {
      const k = world.karts[i];
      const s = world.track.sampleAtU(packU[i]);
      k.x = s.x + s.nx * lats[i];
      k.y = s.y + s.ny * lats[i];
      k.angle = s.angle;
      k.vx = s.tx * 365;
      k.vy = s.ty * 365;
      k.speed = 365;
      k.lap = 2;
      k.checkpoint = 1;
      k.lapStartTime = 26.8;
      k.bestLapTime = 26.15;
      k.splineIdx = Math.floor(packU[i] * world.track.samples.length);
      k.heat = 42 + i * 5;
      k.rank = i === 0 ? 5 : i + 1;
    }
    world.raceTime = 41.2;
    runDemoSteps(world, 12, rng, false);

    const p = world.playerKart;
    p.shieldTimer = 6.5;
    p.shieldCharges = 2; // Red-Jujube double shield!
    p.boostTimer = 2.0;
    p.heldItem = getItemById('wintermelon-chill');
    p.heat = 64;
    p.bestLapTime = 26.15;
    p.rank = 5;

    world.karts[1].heldItem = getItemById('corn-cob-roller');
    activateKartItem(world.karts[1], world, null);
    world.karts[2].heldItem = getItemById('tofu-barrier');
    activateKartItem(world.karts[2], world, null);
    world.karts[3].heldItem = getItemById('peppercorn-stun');
    activateKartItem(world.karts[3], world, null);
    world.karts[4].heldItem = getItemById('star-anise-mine');
    activateKartItem(world.karts[4], world, null);
    world.karts[5].heldItem = getItemById('scallion-slip');
    activateKartItem(world.karts[5], world, null);
    world.karts[6].heldItem = getItemById('ginger-flame');
    activateKartItem(world.karts[6], world, null);

    for (let i = 0; i < 8; i++) {
      stepItemsAndHazards(world, GAME_MANIFEST.race.fixedDt, rng, null);
      stepEffects(world, GAME_MANIFEST.race.fixedDt);
    }
    world.shockwaves.push({ x: world.karts[1].x, y: world.karts[1].y, r: 72, maxR: 155, color: '#fde047', life: 0.34, maxLife: 0.55 });
    world.shockwaves.push({ x: p.x, y: p.y, r: 52, maxR: 120, color: '#2dd4bf', life: 0.36, maxLife: 0.55 });
    world.tethers.push({ x1: p.x, y1: p.y, x2: world.karts[1].x, y2: world.karts[1].y, color: '#fde047', life: 0.45 });
    world.banners = [{ text: '🌽 玉米滚筒 · ✦ 八角地雷 · 葱花弹幕 · 🛡 红枣金钟!', color: '#ffca28', life: 2.1, maxLife: 2.3 }];

    uiState.unlockedMedals = new Set(['first-simmer', 'drift-cooler', 'spice-sniper', 'item-collector', 'yinyang-trickster', 'shortcut-ninja']);
    return { screen: 'play', cameraMode: 'items-wide', world, champ, uiState, isCoverShot: false };
  }

  // Shot 4: Podium + 12-Racer Championship Standings + 27-Medal Wall!
  const world = createRaceWorld(6, 'heritage-gold', rng, 'grand-prix', false);
  const champ = createChampionship('grand-prix', 6);
  const ptsTable = GAME_MANIFEST.race.pointsTable;
  const presetPts = [148, 132, 118, 102, 88, 76, 65, 54, 44, 35, 27, 19];
  const presetWins = [4, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0];
  const presetLaps = [22.84, 23.12, 23.45, 23.79, 24.08, 24.36, 24.64, 24.91, 25.22, 25.49, 25.81, 26.15];
  const orderIds = [
    'ala', 'laoguo', 'yachangshao', 'huajiaomei', 'maoduwang', 'bingfengge',
    'xiangcaixia', 'cibaniu', 'majiangjie', 'oupianmei', 'suanrongwang', 'ludanshu',
  ];
  orderIds.forEach((id, idx) => {
    const st = champ.standings[id];
    if (!st) return;
    st.points = presetPts[idx];
    st.lastPoints = ptsTable[idx] ?? 1;
    st.wins = presetWins[idx];
    st.bestLap = presetLaps[idx];
    st.lastRank = idx + 1;
  });
  champ.racesCompleted = 8;
  champ.complete = true;
  world.raceTime = 74.2;

  // Unlock 18 gleaming medals out of 27 on the 3×9 Medal Wall!
  uiState.unlockedMedals = new Set(MEDALS.slice(0, 18).map((m) => m.id));
  return { screen: 'podium', cameraMode: 'cover', world, champ, uiState, isCoverShot: false };
}
