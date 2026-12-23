// HOTPOT GP 麻辣大奖赛 (v5 Live WebGL 3D Edition) — Boot, Fixed-Timestep Loop, Input, Mode Selection & Fallback Safety.
// Supports ?seed=N, ?renderer=2d (fallback), and ?shot=cover|drift|items|podium (window.__shotReady = true after 2 paints).

import { GAME_MANIFEST, RACE_MODES } from './manifest.js';
import { RACERS } from './racers.js';
import { TRACKS, getTotalNamedCorners, getTotalShortcuts } from './tracks.js';
import { KARTS } from './karts.js';
import { ITEMS, activateKartItem, stepItemsAndHazards } from './items.js';
import { HEAT_LEVELS } from './heat-system.js';
import { MEDALS, evaluateMedals } from './medals.js';
import { createRandom } from './random.js';
import { stepKartPhysics, resolveKartCollisions, updateRaceStandings, stepEffects } from './drift-physics.js';
import { computeAiControl } from './ai-racers.js';
import { createChampionship, recordRaceResults, getChampionshipTable, advanceChampionshipTrack } from './championship.js';
import { createAudioSynth } from './audio-synth.js';
import { loadSaveData, writeSaveData } from './save.js';
import { create3DRenderer } from './renderer-webgl.js';
import { createPotRenderer } from './render-pot.js';
import { createHudRenderer } from './hud.js';
import { createRaceWorld, stageShotScene } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const force2D = params.get('renderer') === '2d';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const baseSeed = Number.isInteger(seedParam) ? seedParam : 20261222;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const touchControlsEl = document.getElementById('touch-controls');
const ctx = canvas.getContext('2d');

const renderer3D = create3DRenderer();
const renderer2D = createPotRenderer();
let activeRenderer = force2D ? '2d' : '3d';
const hud = createHudRenderer();
const audio = createAudioSynth();

function renderScene(width, height, world, cameraMode) {
  if (activeRenderer === '3d') {
    try {
      renderer3D.renderWorld(ctx, width, height, world, cameraMode);
      return;
    } catch (err) {
      console.warn('3D renderer error; falling back to 2D renderer:', err);
      activeRenderer = '2d';
    }
  }
  renderer2D.renderWorld(ctx, width, height, world, cameraMode);
}

function renderPodiumScene(width, height, world, champ, uiState) {
  if (activeRenderer === '3d' && renderer3D.renderPodium) {
    try {
      renderer3D.renderPodium(ctx, width, height, world, champ, uiState);
      return;
    } catch (err) {
      console.warn('3D podium renderer error; falling back to 2D backdrop:', err);
      activeRenderer = '2d';
    }
  }
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, '#991b1b');
  g.addColorStop(1, '#3b0a0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, window.innerWidth);
  const h = Math.max(240, window.innerHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width: w, height: h };
}

let viewport = resizeCanvas();
window.addEventListener('resize', () => {
  viewport = resizeCanvas();
});

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

// ---------------------------------------------------------------- Screenshot Mode (?shot=...)

function runShotMode(name) {
  if (touchControlsEl) touchControlsEl.style.display = 'none';
  const rng = createRandom(baseSeed);
  const staged = stageShotScene(name, rng);
  staged.uiState.isShotMode = true;

  let painted = 0;
  function paint() {
    viewport = resizeCanvas();
    const { width, height } = viewport;
    if (staged.screen === 'podium') {
      renderPodiumScene(width, height, staged.world, staged.champ, staged.uiState);
      hud.drawPodiumScreen(ctx, width, height, staged.world, staged.champ, staged.uiState);
    } else {
      renderScene(width, height, staged.world, staged.cameraMode);
      if (staged.screen === 'title') {
        hud.drawTitleScreen(ctx, width, height, staged.world, staged.uiState, staged.isCoverShot);
      } else {
        hud.drawRacingHud(ctx, width, height, staged.world, staged.champ, staged.uiState);
      }
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// ---------------------------------------------------------------- Live Playable Game Mode

function runInteractiveGame() {
  const save = loadSaveData();
  const uiState = {
    selectedKartId: save.selectedKartId,
    selectedTrackIdx: Math.max(0, Math.min(TRACKS.length - 1, save.selectedTrackIdx || 0)),
    selectedMode: 'grand-prix',
    reverseTrack: false,
    unlockedMedals: new Set(save.unlockedMedals),
    bestLaps: { ...save.bestLaps },
    medalToasts: [],
    podiumMode: 'race',
  };

  let screen = 'title'; // 'title' | 'play' | 'paused' | 'podium'
  let rng = createRandom(baseSeed);
  let champ = createChampionship('grand-prix', uiState.selectedTrackIdx, uiState.reverseTrack);
  let world = createRaceWorld(uiState.selectedTrackIdx, uiState.selectedKartId, rng, 'grand-prix', uiState.reverseTrack);
  world.countdown = 0;
  let lastCountdownBeep = 4;

  const keys = new Set();
  const touchState = { left: false, right: false, gas: false, drift: false };

  function persist() {
    writeSaveData({
      selectedKartId: uiState.selectedKartId,
      selectedTrackIdx: uiState.selectedTrackIdx,
      unlockedMedals: [...uiState.unlockedMedals],
      bestLaps: uiState.bestLaps,
      championshipWins: save.championshipWins,
      racesFinished: save.racesFinished,
    });
  }

  function refreshDemoWorld() {
    world = createRaceWorld(uiState.selectedTrackIdx, uiState.selectedKartId, createRandom(baseSeed), uiState.selectedMode, uiState.reverseTrack);
    world.countdown = 0;
  }

  function startRace(mode, trackIndex, reverse) {
    audio.unlock();
    const useMode = mode || champ.mode;
    const useRev = typeof reverse === 'boolean' ? reverse : champ.reverse;
    if (mode) {
      champ = createChampionship(useMode, trackIndex, useRev);
    }
    uiState.selectedTrackIdx = trackIndex;
    uiState.selectedMode = useMode;
    uiState.reverseTrack = useRev;
    rng = createRandom(baseSeed + trackIndex * 997 + champ.racesCompleted * 131 + (useRev ? 53 : 0));
    world = createRaceWorld(trackIndex, uiState.selectedKartId, rng, useMode, useRev);
    lastCountdownBeep = 4;
    screen = 'play';
    uiState.podiumMode = 'race';
    persist();
    announce(`Racing ${world.track.def.nameEn} (${useMode}).`);
  }

  function finishCurrentRace() {
    const sorted = updateRaceStandings(world.karts, world.mode);
    recordRaceResults(champ, sorted, world.raceTime);
    const p = world.playerKart;
    const trackId = `${world.track.def.id}${world.track.reverse ? '_rev' : ''}`;
    if (Number.isFinite(p.bestLapTime) && (!uiState.bestLaps[trackId] || p.bestLapTime < uiState.bestLaps[trackId])) {
      uiState.bestLaps[trackId] = p.bestLapTime;
    }
    const table = getChampionshipTable(champ);
    const champWon = champ.complete && champ.mode === 'grand-prix' && table[0]?.id === p.id;
    if (champWon) save.championshipWins += 1;
    save.racesFinished += 1;

    const earned = evaluateMedals(p, world, uiState.unlockedMedals, champWon);
    for (const m of earned) {
      uiState.medalToasts.push({ medal: m, life: 4.5 });
      audio.playMedal();
    }
    persist();
    screen = 'podium';
    uiState.podiumMode = 'race';
    audio.updateDriving(0, false, 0, false);
    announce(`Finished in position ${p.rank}.`);
  }

  function usePlayerItem() {
    if (screen !== 'play' || world.countdown > 0 || world.mode === 'time-trial') return;
    activateKartItem(world.playerKart, world, audio);
  }

  function handleUiAction(actionId) {
    if (!actionId) return;
    audio.unlock();
    switch (actionId) {
      case 'prev-kart': {
        const idx = KARTS.findIndex((k) => k.id === uiState.selectedKartId);
        uiState.selectedKartId = KARTS[(idx - 1 + KARTS.length) % KARTS.length].id;
        refreshDemoWorld();
        persist();
        break;
      }
      case 'next-kart': {
        const idx = KARTS.findIndex((k) => k.id === uiState.selectedKartId);
        uiState.selectedKartId = KARTS[(idx + 1) % KARTS.length].id;
        refreshDemoWorld();
        persist();
        break;
      }
      case 'prev-track':
        uiState.selectedTrackIdx = (uiState.selectedTrackIdx - 1 + TRACKS.length) % TRACKS.length;
        refreshDemoWorld();
        persist();
        break;
      case 'next-track':
        uiState.selectedTrackIdx = (uiState.selectedTrackIdx + 1) % TRACKS.length;
        refreshDemoWorld();
        persist();
        break;
      case 'toggle-dir':
        uiState.reverseTrack = !uiState.reverseTrack;
        refreshDemoWorld();
        break;
      case 'cycle-mode': {
        const idx = RACE_MODES.findIndex((m) => m.id === uiState.selectedMode);
        uiState.selectedMode = RACE_MODES[(idx + 1) % RACE_MODES.length].id;
        refreshDemoWorld();
        break;
      }
      case 'view-medals':
        uiState.podiumMode = 'medals';
        screen = 'podium';
        break;
      case 'start-gp':
        startRace('grand-prix', 0, uiState.reverseTrack);
        break;
      case 'start-mode':
        startRace(uiState.selectedMode, uiState.selectedTrackIdx, uiState.reverseTrack);
        break;
      case 'resume':
        screen = 'play';
        break;
      case 'restart':
        startRace(null, world.track.def.index, world.track.reverse);
        break;
      case 'next-track-race':
        if (advanceChampionshipTrack(champ)) {
          startRace(null, champ.trackIndex, champ.reverse);
        }
        break;
      case 'play-again':
        startRace('grand-prix', 0, false);
        break;
      case 'to-title':
        screen = 'title';
        audio.updateDriving(0, false, 0, false);
        refreshDemoWorld();
        break;
    }
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    keys.add(code);
    audio.unlock();

    if (code === 'KeyP' || code === 'Escape') {
      if (screen === 'play') {
        screen = 'paused';
        audio.updateDriving(0, false, 0, false);
      } else if (screen === 'paused') {
        screen = 'play';
      }
    } else if (code === 'KeyR' && (screen === 'play' || screen === 'paused')) {
      startRace(null, world.track.def.index, world.track.reverse);
    } else if (code === 'KeyM') {
      audio.toggleMute();
    } else if (code === 'KeyE' || code === 'KeyF' || code === 'KeyX' || code === 'KeyK' || code === 'Enter') {
      if (screen === 'play') {
        usePlayerItem();
      } else if (screen === 'title' && code === 'Enter') {
        startRace('grand-prix', 0, uiState.reverseTrack);
      } else if (screen === 'podium' && code === 'Enter') {
        if (uiState.podiumMode !== 'medals' && !champ.complete) handleUiAction('next-track-race');
        else handleUiAction('to-title');
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const action = hud.hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (action) handleUiAction(action);
  });

  if (touchControlsEl) {
    const bindHold = (selector, prop) => {
      const el = touchControlsEl.querySelector(selector);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); touchState[prop] = true; });
      const release = () => { touchState[prop] = false; };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointerleave', release);
      el.addEventListener('pointercancel', release);
    };
    bindHold('[data-touch="left"]', 'left');
    bindHold('[data-touch="right"]', 'right');
    bindHold('[data-touch="gas"]', 'gas');
    bindHold('[data-touch="drift"]', 'drift');
    const itemBtn = touchControlsEl.querySelector('[data-touch="item"]');
    if (itemBtn) {
      itemBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); usePlayerItem(); });
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      audio.updateDriving(0, false, 0, false);
    }
  });

  function readPlayerControl() {
    const up = keys.has('ArrowUp') || keys.has('KeyW') || touchState.gas;
    const down = keys.has('ArrowDown') || keys.has('KeyS');
    const left = keys.has('ArrowLeft') || keys.has('KeyA') || touchState.left;
    const right = keys.has('ArrowRight') || keys.has('KeyD') || touchState.right;
    const drift = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space') || touchState.drift;
    return {
      throttle: (up ? 1 : 0) - (down ? 1 : 0),
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift,
    };
  }

  const fixedDt = GAME_MANIFEST.race.fixedDt;
  let accumulator = 0;
  let lastTime = performance.now();

  function stepSimulation(dt) {
    if (screen === 'title') {
      world.raceTime += dt;
      for (const k of world.karts) {
        const ctrl = computeAiControl(k, world, dt, rng, null);
        stepKartPhysics(k, ctrl, world, dt, rng, null);
      }
      resolveKartCollisions(world.karts, null);
      stepItemsAndHazards(world, dt, rng, null);
      stepEffects(world, dt);
      updateRaceStandings(world.karts, world.mode);
      return;
    }

    if (screen !== 'play') return;

    if (world.countdown > 0) {
      world.countdown = Math.max(0, world.countdown - dt);
      const sec = Math.ceil(world.countdown);
      if (sec < lastCountdownBeep && sec >= 1) {
        lastCountdownBeep = sec;
        audio.playCountdown(false);
      }
      if (world.countdown <= 0) {
        world.goFlashTimer = 0.9;
        audio.playCountdown(true);
      }
    } else {
      world.raceTime += dt;
      if (world.goFlashTimer > 0) world.goFlashTimer = Math.max(0, world.goFlashTimer - dt);
    }

    const playerCtrl = readPlayerControl();
    for (const k of world.karts) {
      const ctrl = k.isPlayer ? playerCtrl : computeAiControl(k, world, dt, rng, audio);
      stepKartPhysics(k, ctrl, world, dt, rng, audio);
    }
    resolveKartCollisions(world.karts, audio);
    stepItemsAndHazards(world, dt, rng, audio);
    stepEffects(world, dt);
    updateRaceStandings(world.karts, world.mode);

    const earned = evaluateMedals(world.playerKart, world, uiState.unlockedMedals, false);
    if (earned.length > 0) {
      for (const m of earned) {
        uiState.medalToasts.push({ medal: m, life: 4.0 });
        audio.playMedal();
      }
      persist();
    }

    for (let i = uiState.medalToasts.length - 1; i >= 0; i--) {
      uiState.medalToasts[i].life -= dt;
      if (uiState.medalToasts[i].life <= 0) uiState.medalToasts.splice(i, 1);
    }

    const p = world.playerKart;
    audio.updateDriving(Math.min(1, p.speed / 440), p.isCoolingByDrift, p.heat, world.countdown <= 0);

    // End conditions: laps finished, Boil-Over Battle timer or elimination
    const aliveCount = world.karts.filter((k) => !k.eliminated).length;
    if (p.finished || (world.mode === 'boil-battle' && (world.raceTime >= GAME_MANIFEST.race.boilBattleDuration || aliveCount <= 1))) {
      finishCurrentRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.12, (now - lastTime) / 1000);
    lastTime = now;

    if (screen === 'title' || screen === 'play') {
      accumulator += dt;
      while (accumulator >= fixedDt) {
        stepSimulation(fixedDt);
        accumulator -= fixedDt;
        if (screen !== 'title' && screen !== 'play') break;
      }
    } else if (screen === 'podium') {
      world.raceTime += dt;
      accumulator = 0;
    } else {
      accumulator = 0;
    }

    if (touchControlsEl) {
      touchControlsEl.style.display = screen === 'play' ? '' : 'none';
    }

    const { width, height } = viewport;
    if (screen === 'podium') {
      renderPodiumScene(width, height, world, champ, uiState);
      hud.drawPodiumScreen(ctx, width, height, world, champ, uiState);
    } else {
      const camMode = screen === 'title' ? 'cover' : 'follow';
      renderScene(width, height, world, camMode);
      if (screen === 'title') {
        hud.drawTitleScreen(ctx, width, height, world, uiState, false);
      } else {
        hud.drawRacingHud(ctx, width, height, world, champ, uiState);
        if (screen === 'paused') hud.drawPauseOverlay(ctx, width, height);
      }
    }
  }

  window.__HOTPOT_GP__ = {
    renderer: activeRenderer,
    counts: {
      racers: RACERS.length,
      tracks: TRACKS.length,
      directions: 2,
      circuitVariants: TRACKS.length * 2,
      items: ITEMS.length,
      medals: MEDALS.length,
      karts: KARTS.length,
      heatLevels: HEAT_LEVELS.length,
      modes: RACE_MODES.length,
      namedCorners: getTotalNamedCorners(),
      shortcuts: getTotalShortcuts(),
      pointsTableLength: GAME_MANIFEST.race.pointsTable.length,
    },
  };

  announce('HOTPOT GP v5 WebGL 3D ready. Pick your kart, track, direction, and mode.');
  requestAnimationFrame(frame);
}

if (shotParam) runShotMode(shotParam);
else runInteractiveGame();
