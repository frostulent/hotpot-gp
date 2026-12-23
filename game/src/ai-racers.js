// 11 AI Racers — spline steering, personality-driven soup heat management, cooling drifts & item tactics.

import { activateKartItem } from './items.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Compute driving control { throttle, steer, drift } for an AI kart (or demo autopilot). */
export function computeAiControl(kart, world, dt, rng, audio) {
  if (kart.eliminated) return { throttle: 0, steer: 0, drift: false };
  const { track } = world;
  const ai = kart.racer.ai;
  const proj = track.projectPoint(kart.x, kart.y, kart.splineIdx);

  // Look ahead along the track spline
  const lookAheadU = (proj.u + 0.052) % 1;
  const farAheadU = (proj.u + 0.105) % 1;
  const nearSample = track.sampleAtU(lookAheadU);
  const farSample = track.sampleAtU(farAheadU);

  // Decide preferred soup zone based on heat & personality!
  // Hot AI racers actively dive toward clear soup lanes!
  const hotThreshold = 82 - ai.heatCaution * 28; // 54 .. 70
  const wantClearSoup = kart.heat > hotThreshold || kart.boilOverTimer > 0;
  const wantRedSoup = !wantClearSoup && kart.heat < 52 && ai.redSoupAppetite > 0.55;

  // Probe left, center, right lateral offsets on the upcoming sample to pick the best soup lane
  const halfW = track.def.trackWidth * 0.36;
  const candidates = [-halfW, 0, halfW];
  let bestLat = kart.aiTargetLat;
  let bestScore = -999;

  for (const lat of candidates) {
    const px = nearSample.x + nearSample.nx * lat;
    const py = nearSample.y + nearSample.ny * lat;
    let soup = track.def.soupAt(px, py);
    if (world.yinYangSwapTimer > 0) {
      soup = soup === 'red' ? 'clear' : soup === 'clear' ? 'red' : soup;
    }
    let score = -Math.abs(lat - kart.aiTargetLat) * 0.004;
    if (wantClearSoup && soup === 'clear') score += 3.0;
    if (wantRedSoup && soup === 'red') score += 2.2;
    // Slight preference for grabbing nearby active item box if slot empty
    if (!kart.heldItem) {
      for (const box of track.itemBoxes) {
        if (box.respawn <= 0 && Math.hypot(box.x - px, box.y - py) < 55) {
          score += 1.6;
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestLat = lat;
    }
  }

  // Smooth lateral lane change
  kart.aiTargetLat += (bestLat - kart.aiTargetLat) * Math.min(1, dt * 3.5);

  const tx = nearSample.x + nearSample.nx * kart.aiTargetLat;
  const ty = nearSample.y + nearSample.ny * kart.aiTargetLat;
  const desiredAngle = Math.atan2(ty - kart.y, tx - kart.x);
  const angleErr = wrapAngle(desiredAngle - kart.angle);

  // Curve sharpness ahead for drift initiation
  const curveDiff = Math.abs(wrapAngle(farSample.angle - nearSample.angle));
  kart.aiDriftCooldown = Math.max(0, kart.aiDriftCooldown - dt);

  let drift = false;
  // Drift on sharp corners OR deliberately drift-cool when heat is high in red soup!
  const emergencyDriftCool = kart.heat > hotThreshold + 8 && kart.currentSoup === 'red' && ai.driftSkill > 0.7;
  if (kart.boilOverTimer <= 0 && kart.speed > 175) {
    if (kart.drifting) {
      // Hold drift until cooled nicely or curve straightens out
      drift = (kart.driftTime < 1.35 && (curveDiff > 0.22 || kart.heat > 55)) || kart.driftTime < 0.55;
    } else if (kart.aiDriftCooldown <= 0 && (curveDiff > 0.36 || emergencyDriftCool)) {
      if (rng.next() < ai.driftSkill * 0.35 + (emergencyDriftCool ? 0.45 : 0)) {
        drift = true;
        kart.aiDriftCooldown = 1.6;
      }
    }
  }

  // Steer proportionally
  const steer = Math.max(-1, Math.min(1, angleErr * 2.4));
  const throttle = Math.abs(angleErr) > 1.35 ? 0.55 : 1.0;

  // Smart item usage for AI racers (not player unless demo mode)
  if (kart.heldItem && world.countdown <= 0) {
    kart.aiItemDelay -= dt;
    const cat = kart.heldItem.category;
    const urgentCool = cat === 'cool' && (kart.heat > 64 || kart.boilOverTimer > 0);
    const urgentShield = cat === 'defense' && kart.rank <= 3;
    if (urgentCool || urgentShield || kart.aiItemDelay <= 0) {
      activateKartItem(kart, world, audio);
      kart.aiItemDelay = 1.3 + (1 - ai.itemAggression) * 2.2 + rng.range(0, 1.4);
    }
  }

  return { throttle, steer, drift };
}
