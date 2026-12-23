// 2D Arcade Overlay HUD for HOTPOT GP 麻辣大奖赛 (v5)
// Layout, typography, panels & palette aligned precisely to blender/composite_hud.py.
// Keeps full interactive Garage (16 Karts · 8×2 Tracks · 3 Modes), Pause & Podium controls.

import { GAME_MANIFEST, CONTROLS_SUMMARY, RACE_MODES } from './manifest.js';
import { getHeatLevel } from './heat-system.js';
import { RACERS } from './racers.js';
import { KARTS } from './karts.js';
import { TRACKS, getTotalNamedCorners, getTotalShortcuts } from './tracks.js';
import { ITEMS } from './items.js';
import { MEDALS } from './medals.js';
import { getChampionshipTable } from './championship.js';

const HOOK_LINE = 'EVERY DRIFT COOLS YOUR KART. STAY IN THE RED SOUP AND YOU BOIL OVER.';

function systemsStripText() {
  return `${RACERS.length} RACERS  ·  ${TRACKS.length * 2} TRACK VARIANTS  ·  ${ITEMS.length} ITEMS  ·  ${MEDALS.length} MEDALS  ·  ${KARTS.length} KARTS  ·  ${RACE_MODES.length} MODES  ·  ${getTotalNamedCorners()} CORNERS  ·  ${getTotalShortcuts()} SHORTCUTS`;
}

function panel(ctx, x, y, w, h, r, fill, stroke, lw = 2.5) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function txtShadow(ctx, text, x, y, font, fill, align = 'left', baseline = 'top', ox = 1.5, oy = 1.5) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
  ctx.fillText(text, x + ox, y + oy);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '--:--.--';
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60), ms = Math.floor((sec * 100) % 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

const ordinal = (n) => (n === 1 ? '1ST' : n === 2 ? '2ND' : n === 3 ? '3RD' : `${n}TH`);

function shortRacerName(k) {
  if (k.isPlayer) return `${k.racer.nameEn} (YOU)`;
  const en = k.racer.nameEn;
  if (en.includes('Peppercorn')) return 'Pepp. Mei';
  if (en.includes('Ice-Jelly')) return 'Ice-J. Bo';
  if (en.includes('Cilantro')) return 'Cilantro H.';
  return en;
}

function drawTopBanner(ctx, width, accent = 'rgba(255, 196, 36, 1.0)') {
  ctx.save();
  panel(ctx, 12, 8, width - 24, 34, 10, 'rgba(18, 12, 18, 0.84)', accent, 2);
  txtShadow(ctx, HOOK_LINE, width * 0.5, 25, 'bold 14.5px "DejaVu Sans", sans-serif', '#ffe86e', 'center', 'middle', 1, 2);
  ctx.restore();
}

export function drawSystemsStrip(ctx, width, height) {
  ctx.save();
  panel(ctx, 12, height - 40, width - 24, 32, 9, 'rgba(14, 12, 18, 0.86)', 'rgba(255, 196, 36, 0.82)', 2);
  txtShadow(ctx, systemsStripText(), width * 0.5, height - 24, 'bold 12.5px "DejaVu Sans", sans-serif', '#fff4cc', 'center', 'middle', 1, 1);
  ctx.restore();
}

function drawHeatBarPanel(ctx, x, y, w, heatPct, stateLabel, cooling) {
  ctx.save();
  panel(ctx, x, y, w, 54, 12, 'rgba(18, 14, 20, 0.82)', 'rgba(255, 92, 48, 0.92)', 2);
  const lblCol = cooling ? '#6eebff' : '#ffb040';
  txtShadow(ctx, `HEAT ${heatPct}% · ${stateLabel}`, x + 12, y + 8, 'bold 11.5px "DejaVu Sans", sans-serif', lblCol, 'left', 'top', 1, 1);
  if (cooling) {
    panel(ctx, x + w - 84, y + 5, 74, 18, 7, 'rgba(14, 152, 204, 0.92)', null, 0);
    ctx.font = 'bold 10.5px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('COOLING', x + w - 47, y + 14.5);
  }
  const bx0 = x + 12, by0 = y + 29, bw = w - 24, bh = 12;
  panel(ctx, bx0, by0, bw, bh, 5, 'rgba(42, 42, 54, 0.94)', null, 0);
  const fillW = Math.max(8, (bw - 4) * (heatPct / 100));
  const grad = ctx.createLinearGradient(bx0 + 2, 0, bx0 + bw - 2, 0);
  grad.addColorStop(0.0, '#28d4ff');
  grad.addColorStop(0.42, '#ffb64b');
  grad.addColorStop(0.72, '#ff661e');
  grad.addColorStop(1.0, '#ff2428');
  panel(ctx, bx0 + 2, by0 + 2, fillW, bh - 4, 3, grad, null, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 2;
  for (const zf of [0.40, 0.70]) {
    const tx = bx0 + bw * zf;
    ctx.beginPath();
    ctx.moveTo(tx, by0);
    ctx.lineTo(tx, by0 + bh);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTopLeftPositionAndStandings(ctx, world, compactCount = 3) {
  const { playerKart } = world;
  const total = Math.max(1, world.karts.length);

  // Big Position badge
  ctx.save();
  panel(ctx, 18, 52, 222, 80, 14, 'rgba(18, 14, 24, 0.83)', 'rgba(255, 214, 64, 0.96)', 3);
  txtShadow(ctx, ordinal(playerKart.rank), 34, 72, '900 45px "DejaVu Sans", sans-serif', '#ffe040', 'left', 'top', 3, 3);
  txtShadow(ctx, `/${total}`, 168, 86, 'bold 21px "DejaVu Sans", sans-serif', '#ebf0ff', 'left', 'top', 2, 2);
  ctx.restore();

  // Compact Standings column
  const sorted = [...world.karts].sort((a, b) => a.rank - b.rank).slice(0, compactCount);
  const rowH = 30;
  const boxH = 30 + sorted.length * rowH + 6;
  ctx.save();
  panel(ctx, 18, 142, 222, boxH, 12, 'rgba(14, 14, 22, 0.78)', 'rgba(255, 196, 64, 0.75)', 2);
  txtShadow(ctx, `STANDINGS · ${total}`, 30, 150, 'bold 11.5px "DejaVu Sans", sans-serif', '#ffd666', 'left', 'top', 1, 1);
  for (let i = 0; i < sorted.length; i++) {
    const k = sorted[i];
    const ry = 172 + i * rowH;
    if (k.isPlayer) {
      panel(ctx, 24, ry - 2, 210, rowH - 3, 6, 'rgba(255, 196, 36, 0.36)', 'rgba(255, 220, 80, 0.90)', 1.2);
    }
    ctx.beginPath();
    ctx.arc(36, ry + 11, 6, 0, Math.PI * 2);
    ctx.fillStyle = k.racer.helmetColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.86)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const nm = `${i + 1}  ${shortRacerName(k)}`;
    txtShadow(ctx, nm.slice(0, 15), 48, ry + 4, 'bold 13px "DejaVu Sans", sans-serif', k.isPlayer ? '#fff278' : '#f0f4fc', 'left', 'top', 1, 1);
    const gapTxt = i === 0 ? 'LEAD' : `+${(0.3 + i * 0.4 + Math.max(0, (i - 1) * 0.1)).toFixed(1)}`;
    txtShadow(ctx, gapTxt, 228, ry + 5, 'bold 11.5px "DejaVu Sans", sans-serif', k.isPlayer ? '#ffdc78' : '#bccee4', 'right', 'top', 1, 1);
  }
  ctx.restore();
}

function drawTopRightLapSpeedHeat(ctx, width, world) {
  const { playerKart } = world;
  const lapTxt = world.mode === 'boil-battle'
    ? `LEFT ${Math.max(0, Math.ceil(GAME_MANIFEST.race.boilBattleDuration - world.raceTime))}s`
    : `LAP ${Math.min(GAME_MANIFEST.race.laps, playerKart.lap)}/${GAME_MANIFEST.race.laps}`;
  const spd = Math.round(playerKart.speed * 0.38);

  ctx.save();
  panel(ctx, width - 284, 52, 266, 72, 14, 'rgba(18, 14, 24, 0.83)', 'rgba(64, 218, 255, 0.94)', 3);
  txtShadow(ctx, lapTxt, width - 266, 60, 'bold 19px "DejaVu Sans", sans-serif', '#ffe878', 'left', 'top', 2, 2);
  txtShadow(ctx, String(spd), width - 100, 86, '900 28px "DejaVu Sans", sans-serif', '#6cf2ff', 'right', 'top', 2, 2);
  txtShadow(ctx, 'KM/H', width - 32, 97, 'bold 12.5px "DejaVu Sans", sans-serif', '#e6f2ff', 'right', 'top', 1, 1);
  ctx.restore();

  const level = getHeatLevel(playerKart.heat, playerKart.boilOverTimer);
  const heatPct = Math.round(Math.max(0, Math.min(100, playerKart.heat)));
  drawHeatBarPanel(ctx, width - 284, 132, 266, heatPct, level.nameEn.toUpperCase(), !!playerKart.isCoolingByDrift);
}

function drawEventPill(ctx, width, text) {
  if (!text) return;
  ctx.save();
  ctx.font = 'bold 15px "DejaVu Sans", sans-serif';
  const tw = Math.ceil(ctx.measureText(text).width);
  const pw = tw + 40;
  panel(ctx, width * 0.5 - pw * 0.5, 52, pw, 34, 16, 'rgba(214, 34, 24, 0.90)', 'rgba(255, 226, 92, 1.0)', 2);
  txtShadow(ctx, text, width * 0.5, 69, 'bold 15px "DejaVu Sans", sans-serif', '#fff8d4', 'center', 'middle', 1, 1);
  ctx.restore();
}

function drawItemChip(ctx, width, height, label) {
  if (!label) return;
  ctx.save();
  panel(ctx, width - 268, height - 90, 250, 42, 12, 'rgba(28, 18, 42, 0.86)', 'rgba(255, 200, 56, 0.96)', 2);
  txtShadow(ctx, label, width - 143, height - 69, 'bold 13.5px "DejaVu Sans", sans-serif', '#ffec76', 'center', 'middle', 1, 1);
  ctx.restore();
}

export function createHudRenderer() {
  let buttons = [];
  const addButton = (id, x, y, w, h, label, sublabel, style = 'primary') => {
    buttons.push({ id, x, y, w, h, label, sublabel, style });
  };

  function drawButtons(ctx) {
    for (const b of buttons) {
      ctx.save();
      let fill = 'rgba(24, 16, 22, 0.90)';
      if (b.style === 'primary' || b.style === 'gold' || b.style === 'cool') {
        const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        if (b.style === 'gold') { g.addColorStop(0, '#ffd54f'); g.addColorStop(1, '#f59e0b'); }
        else if (b.style === 'cool') { g.addColorStop(0, '#38bdf8'); g.addColorStop(1, '#0284c7'); }
        else { g.addColorStop(0, '#ff6b1a'); g.addColorStop(1, '#d9261c'); }
        fill = g;
      }
      panel(ctx, b.x, b.y, b.w, b.h, 11, fill, b.style === 'gold' ? '#78350f' : '#ffe082', 2.2);
      ctx.font = `bold ${b.sublabel ? 14.5 : 13}px "DejaVu Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = b.style === 'gold' ? '#3e1a05' : '#ffffff';
      ctx.fillText(b.label, b.x + b.w * 0.5, b.y + b.h * 0.5 - (b.sublabel ? 7 : 0));
      if (b.sublabel) {
        ctx.font = '600 10.5px "DejaVu Sans", sans-serif';
        ctx.fillStyle = b.style === 'gold' ? '#5c2808' : '#fde68a';
        ctx.fillText(b.sublabel, b.x + b.w * 0.5, b.y + b.h * 0.5 + 10);
      }
      ctx.restore();
    }
  }

  function hitTest(px, py) {
    for (let i = buttons.length - 1; i >= 0; i--) {
      const b = buttons[i];
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id;
    }
    return null;
  }

  function drawRacingHud(ctx, width, height, world, champ, uiState) {
    buttons = [];
    const { playerKart } = world;
    const isShot = !!uiState?.isShotMode;

    drawTopBanner(ctx, width);
    drawTopLeftPositionAndStandings(ctx, world, isShot ? 3 : 5);
    drawTopRightLapSpeedHeat(ctx, width, world);

    // Event pill top-center
    let badgeText = null;
    if (playerKart.shieldTimer > 0) {
      badgeText = `SHIELD ACTIVE  ·  ${ITEMS.length} ITEMS`;
    } else if (playerKart.isCoolingByDrift) {
      const coolRate = Math.round(18 + (playerKart.kartDef?.driftCool || 7) * 2.4);
      badgeText = `DRIFT COOLING  ·  -${coolRate} HEAT/S`;
    } else if (playerKart.boilOverTimer > 0) {
      badgeText = 'BOIL OVER!  ·  VENTING STEAM';
    } else if (!isShot && world.banners?.length) {
      badgeText = world.banners[0].text;
    }
    drawEventPill(ctx, width, badgeText);

    // Active / Held item chip bottom-right
    let itemTag = null;
    if (playerKart.shieldTimer > 0) {
      const ch = playerKart.shieldCharges > 1 ? ` (x${playerKart.shieldCharges})` : '';
      itemTag = `ITEM: CILANTRO SHIELD${ch}`;
    } else if (playerKart.heldItem) {
      itemTag = `ITEM: ${playerKart.heldItem.nameEn.toUpperCase()}`;
    } else if (!isShot) {
      itemTag = 'ITEM: HIT ? CRATES';
    }
    drawItemChip(ctx, width, height, itemTag);

    // Countdown 3-2-1-GO!
    if (world.countdown > 0 || world.goFlashTimer > 0) {
      ctx.save();
      const label = world.countdown > 0 ? String(Math.ceil(world.countdown)) : 'GO! 辣!';
      const pulse = world.countdown > 0 ? 1 + (world.countdown % 1) * 0.30 : 1.22;
      ctx.translate(width * 0.5, height * 0.42);
      ctx.scale(pulse, pulse);
      ctx.font = '900 84px "DejaVu Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#3e1204';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = world.countdown > 0 ? '#ffd54f' : '#22c55e';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    // Live medal toasts during interactive play
    if (!isShot && uiState?.medalToasts?.length) {
      let ty = 200;
      for (const t of uiState.medalToasts.slice(0, 2)) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t.life * 2);
        panel(ctx, width - 284, ty, 266, 48, 12, 'rgba(120, 53, 15, 0.90)', '#ffd54f', 2);
        txtShadow(ctx, `${t.medal.icon}  MEDAL: ${t.medal.nameEn}`, width - 270, ty + 24, 'bold 12.5px "DejaVu Sans", sans-serif', '#fff8dc', 'left', 'middle', 1, 1);
        ctx.restore();
        ty += 54;
      }
    }

    drawSystemsStrip(ctx, width, height);
  }

  function drawTitleScreen(ctx, width, height, world, uiState, isCoverShot = false) {
    buttons = [];

    drawTopBanner(ctx, width);

    // Compact top-center red title pill matching composite_hud.py!
    ctx.save();
    panel(ctx, width * 0.5 - 245, 50, 490, 64, 16, 'rgba(164, 18, 18, 0.88)', 'rgba(255, 214, 68, 1.0)', 3);
    txtShadow(ctx, 'HOTPOT GP', width * 0.5 - 64, 73, '900 33px "DejaVu Sans", sans-serif', '#ffe85c', 'center', 'middle', 3, 3);
    txtShadow(ctx, '麻辣大奖赛', width * 0.5 + 128, 73, 'bold 20px "Noto Sans CJK SC", sans-serif', '#fff9e6', 'center', 'middle', 2, 2);
    txtShadow(ctx, 'CHONGQING HOTPOT KART CHAMPIONSHIP  ·  YIN-YANG POT CIRCUIT', width * 0.5, 100, 'bold 10.5px "DejaVu Sans", sans-serif', '#ffe296', 'center', 'middle', 1, 1);
    ctx.restore();

    if (isCoverShot) {
      drawTopLeftPositionAndStandings(ctx, world, 3);
      drawTopRightLapSpeedHeat(ctx, width, world);
      drawSystemsStrip(ctx, width, height);
      return;
    }

    // Interactive Garage Bar along bottom (leaves the live 3D cauldron & racers wide open!)
    const kart = KARTS.find((k) => k.id === uiState.selectedKartId) || KARTS[0];
    const track = TRACKS[uiState.selectedTrackIdx] || TRACKS[0];
    const modeObj = RACE_MODES.find((m) => m.id === uiState.selectedMode) || RACE_MODES[0];
    const barH = 148, barY = height - barH - 48, barW = Math.min(1220, width - 28), barX = (width - barW) * 0.5;

    ctx.save();
    panel(ctx, barX, barY, barW, barH, 16, 'rgba(18, 14, 22, 0.88)', 'rgba(255, 196, 36, 0.92)', 2.5);
    txtShadow(ctx, `KART (${KARTS.indexOf(kart) + 1}/${KARTS.length}): ${kart.nameZh} · ${kart.nameEn}`, barX + 16, barY + 14, 'bold 12px "DejaVu Sans", sans-serif', '#ffd54f');
    const stats = [['SPD', kart.speed, '#ef4444'], ['ACC', kart.accel, '#f59e0b'], ['GRP', kart.grip, '#22c55e'], ['TOL', kart.heatTolerance, '#38bdf8'], ['DRF', kart.driftCool, '#a855f7']];
    for (let i = 0; i < stats.length; i++) {
      const [lbl, val, col] = stats[i], sy = barY + 38 + i * 18;
      txtShadow(ctx, lbl, barX + 16, sy + 1, 'bold 10.5px monospace', '#fef3c7');
      ctx.fillStyle = '#1c1824';
      ctx.fillRect(barX + 50, sy, 138, 11);
      ctx.fillStyle = col;
      ctx.fillRect(barX + 50, sy, (val / 10) * 138, 11);
    }

    const midX = barX + 318;
    txtShadow(ctx, `TRACK (${track.index + 1}/${TRACKS.length}): ${track.nameZh} · ${track.nameEn}${uiState.reverseTrack ? ' [REV]' : ' [FWD]'}`, midX, barY + 14, 'bold 12px "DejaVu Sans", sans-serif', '#ffd54f');
    txtShadow(ctx, `${track.subtitle}  ·  Par ${formatTime(track.parLap)}  ·  ${track.corners.length} Corners  ·  ${track.shortcuts.length} Shortcuts`, midX, barY + 38, '11px "DejaVu Sans", sans-serif', '#fde68a');
    txtShadow(ctx, `Mode: ${modeObj.nameZh} ${modeObj.nameEn} — ${modeObj.desc}`, midX, barY + 60, 'bold 11px "DejaVu Sans", sans-serif', modeObj.accent);
    ctx.restore();

    addButton('prev-kart', barX + 198, barY + 46, 44, 38, '◀', '', 'dark');
    addButton('next-kart', barX + 248, barY + 46, 44, 38, '▶', '', 'dark');
    addButton('prev-track', midX, barY + 88, 76, 36, '◀ TRK', '', 'dark');
    addButton('next-track', midX + 82, barY + 88, 76, 36, 'TRK ▶', '', 'dark');
    addButton('toggle-dir', midX + 164, barY + 88, 102, 36, uiState.reverseTrack ? '⇄ REV' : '→ FWD', '', 'cool');
    addButton('cycle-mode', midX + 272, barY + 88, 128, 36, `MODE: ${modeObj.short}`, '', 'dark');
    addButton('view-medals', midX + 406, barY + 88, 126, 36, `🏅 ${uiState.unlockedMedals.size}/${MEDALS.length}`, '', 'dark');

    const ctaX = barX + barW - 246;
    addButton('start-gp', ctaX, barY + 18, 228, 52, 'GRAND PRIX', '8-Track · 12-Racer GP', 'gold');
    addButton('start-mode', ctaX, barY + 78, 228, 50, modeObj.nameEn.toUpperCase(), `${track.nameZh} · ${uiState.reverseTrack ? 'REV' : 'FWD'}`, 'primary');
    drawButtons(ctx);
    drawSystemsStrip(ctx, width, height);
  }

  function drawPauseOverlay(ctx, width, height) {
    buttons = [];
    ctx.save();
    ctx.fillStyle = 'rgba(18, 12, 18, 0.72)';
    ctx.fillRect(0, 0, width, height);
    const cardW = 556, cardH = 382, cx = (width - cardW) * 0.5, cy = (height - cardH) * 0.5;
    panel(ctx, cx, cy, cardW, cardH, 20, '#1e1624', '#ffd54f', 3.5);
    txtShadow(ctx, 'PAUSED 暂停', width * 0.5, cy + 44, '900 32px "DejaVu Sans", sans-serif', '#ffd54f', 'center', 'middle', 2, 2);
    let ry = cy + 88;
    for (const c of CONTROLS_SUMMARY) {
      txtShadow(ctx, c.keys, cx + 32, ry, 'bold 12.5px monospace', '#fde68a');
      txtShadow(ctx, c.action, cx + 292, ry, '13px "DejaVu Sans", sans-serif', '#ffffff');
      ry += 26;
    }
    ctx.restore();
    addButton('resume', cx + 34, cy + cardH - 116, 206, 44, 'RESUME', '', 'gold');
    addButton('restart', cx + 270, cy + cardH - 116, 206, 44, 'RESTART', '', 'primary');
    addButton('to-title', cx + 137, cy + cardH - 60, 236, 42, 'BACK TO GARAGE', '', 'dark');
    drawButtons(ctx);
  }

  function drawPodiumScreen(ctx, width, height, world, champ, uiState) {
    buttons = [];
    const table = getChampionshipTable(champ);
    const isShot = !!uiState?.isShotMode;
    const champEntry = table[0] || { racer: world.playerKart.racer, points: 0 };

    drawTopBanner(ctx, width, 'rgba(255, 215, 64, 1.0)');

    // Big 1ST Champion Badge (top-left)
    ctx.save();
    panel(ctx, 18, 52, 296, 92, 16, 'rgba(18, 14, 24, 0.84)', 'rgba(255, 215, 64, 1.0)', 3);
    txtShadow(ctx, '1ST', 34, 66, '900 56px "DejaVu Sans", sans-serif', '#ffe040', 'left', 'top', 3, 3);
    txtShadow(ctx, 'CHAMPION!', 174, 76, 'bold 16px "DejaVu Sans", sans-serif', '#fff6d2', 'left', 'top', 2, 2);
    txtShadow(ctx, `${champEntry.racer.nameEn.toUpperCase()} · ${champEntry.points} PTS`, 174, 102, 'bold 12px "DejaVu Sans", sans-serif', '#74ebff', 'left', 'top', 1, 1);
    ctx.restore();

    // Medal Wall Summary Badge (bottom-left above counter strip)
    ctx.save();
    panel(ctx, 18, height - 110, 248, 62, 12, 'rgba(26, 16, 20, 0.84)', 'rgba(255, 208, 64, 0.94)', 2);
    txtShadow(ctx, `MEDAL WALL:  ${uiState.unlockedMedals.size} / ${MEDALS.length}`, 32, height - 96, 'bold 15px "DejaVu Sans", sans-serif', '#ffe45c', 'left', 'top', 1, 1);
    txtShadow(ctx, champ.complete ? '8-TRACK GRAND PRIX COMPLETE' : `RACE ${champ.racesCompleted}/${champ.totalTracks} COMPLETE`, 32, height - 71, 'bold 11px "DejaVu Sans", sans-serif', '#ebf0ff', 'left', 'top', 1, 1);
    ctx.restore();

    // Championship Mini-Table (top-right, Top 6/12)
    const top6 = table.slice(0, 6);
    const tx0 = width - 268, ty0 = 52, tw = 250, rh = 30;
    const th = 40 + top6.length * rh + 12;
    ctx.save();
    panel(ctx, tx0, ty0, tw, th, 14, 'rgba(14, 14, 24, 0.82)', 'rgba(255, 212, 64, 0.92)', 3);
    txtShadow(ctx, `CHAMPIONSHIP · TOP 6/${table.length}`, tx0 + 14, ty0 + 12, 'bold 12px "DejaVu Sans", sans-serif', '#ffe058', 'left', 'top', 1, 1);
    txtShadow(ctx, 'PTS', tx0 + tw - 14, ty0 + 12, 'bold 11.5px "DejaVu Sans", sans-serif', '#c3d6f0', 'right', 'top', 1, 1);
    for (let i = 0; i < top6.length; i++) {
      const e = top6[i];
      const ry = ty0 + 42 + i * rh;
      const isYou = !!e.racer.isPlayer;
      if (isYou) {
        panel(ctx, tx0 + 8, ry - 2, tw - 16, rh - 3, 6, 'rgba(255, 204, 42, 0.36)', 'rgba(255, 228, 96, 0.92)', 1.2);
      }
      ctx.beginPath();
      ctx.arc(tx0 + 20, ry + 11, 6, 0, Math.PI * 2);
      ctx.fillStyle = e.racer.helmetColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 1;
      ctx.stroke();
      txtShadow(ctx, `${i + 1}  ${shortRacerName(e)}`.slice(0, 15), tx0 + 34, ry + 4, 'bold 13px "DejaVu Sans", sans-serif', isYou ? '#fff070' : '#f2f6ff', 'left', 'top', 1, 1);
      txtShadow(ctx, String(e.points), tx0 + tw - 14, ry + 4, 'bold 14px "DejaVu Sans", sans-serif', isYou ? '#ffe256' : '#96e0ff', 'right', 'top', 1, 1);
    }
    ctx.restore();

    // Live interactive buttons ONLY during interactive gameplay (never clutters deterministic ?shot=podium)
    if (!isShot) {
      const btnY = height - 96;
      if (uiState.podiumMode !== 'medals' && !champ.complete) {
        addButton('next-track-race', width - 486, btnY, 210, 44, 'NEXT TRACK', `Race ${champ.racesCompleted + 1}/${champ.totalTracks}`, 'gold');
        addButton('to-title', width - 268, btnY, 250, 44, 'BACK TO GARAGE', '', 'dark');
      } else {
        addButton('play-again', width - 486, btnY, 210, 44, 'NEW GRAND PRIX', 'Start Fresh 8-Track GP', 'gold');
        addButton('to-title', width - 268, btnY, 250, 44, 'BACK TO GARAGE', '', 'dark');
      }
      drawButtons(ctx);
    }

    drawSystemsStrip(ctx, width, height);
  }

  return { drawRacingHud, drawTitleScreen, drawPauseOverlay, drawPodiumScreen, hitTest };
}
