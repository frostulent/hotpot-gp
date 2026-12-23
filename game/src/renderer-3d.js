// TRUE 3D Software Chase-Camera Perspective Renderer for HOTPOT GP 麻辣大奖赛 (v3)
// Zero external dependencies, zero WebGL failure risk (with automatic fallback to render-pot.js).
// Features: right-handed camera basis, Sutherland-Hodgman near-plane clipping, Lambert face shading,
// bright Chongqing sky gradient + misty mountains + city skyline, radial shimmering broth sea,
// spline-built road ribbon with curbs/boost pads/start gantry, real 3D shortcut plank bridges,
// extruded metallic cauldron rim & divider walls, multi-part 3D karts (box chassis, 4 cylinder wheels,
// spoiler, exhausts, ingredient toppings, driver torso & sphere helmet), 3D chilies/peppercorns/
// skewers/lanterns/mushrooms/lotus props, rotating 3D ? crates, volumetric rising steam & bubbles.

import { getHeatLevel } from './heat-system.js';

const NEAR = 18;
const SUN = normalize3([-0.42, -0.35, 0.84]);
const colorCache = new Map();

function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function parseHex(hex) {
  const h = (hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function shadeRGB(hex, shade, fogHex = null, fogAmt = 0) {
  const sKey = Math.round(shade * 20);
  const fKey = fogHex ? `${fogHex}_${Math.round(fogAmt * 14)}` : '';
  const key = `${hex}_${sKey}_${fKey}`;
  const hit = colorCache.get(key);
  if (hit) return hit;
  const [r0, g0, b0] = parseHex(hex);
  const k = Math.max(0.28, Math.min(1.42, shade));
  let r, g, b;
  if (k <= 1) {
    r = r0 * k; g = g0 * k; b = b0 * k;
  } else {
    const t = Math.min(1, (k - 1) * 0.45);
    r = r0 + (255 - r0) * t;
    g = g0 + (252 - g0) * t;
    b = b0 + (242 - b0) * t;
  }
  if (fogHex && fogAmt > 0.01) {
    const [fr, fg, fb] = parseHex(fogHex);
    const fa = Math.max(0, Math.min(0.88, fogAmt));
    r = r + (fr - r) * fa;
    g = g + (fg - g) * fa;
    b = b + (fb - b) * fa;
  }
  const out = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
  if (colorCache.size > 4000) colorCache.clear();
  colorCache.set(key, out);
  return out;
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) * 0.5;
  let h = 0, s = 0;
  if (d > 1e-5) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h, s, l };
}

function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0, g1 = 0, b1 = 0;
  if (hp < 1) { r1 = c; g1 = x; }
  else if (hp < 2) { r1 = x; g1 = c; }
  else if (hp < 3) { g1 = c; b1 = x; }
  else if (hp < 4) { g1 = x; b1 = c; }
  else if (hp < 5) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  const m = l - c * 0.5;
  const toHex = (v) => Math.round(clamp((v + m) * 255, 0, 255)).toString(16).padStart(2, '0');
  return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`;
}

function hexToHsl(hex) {
  const [r, g, b] = parseHex(hex);
  return rgbToHsl(r, g, b);
}

function makeVividHex(hex, minS = 0.74, minL = 0.36, maxL = 0.50) {
  const { h, s, l } = hexToHsl(hex);
  return hslToHex(h, clamp(Math.max(minS, s * 1.18), 0, 0.96), clamp(l, minL, maxL));
}

function hueDiff(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Derive vivid, saturated body/nose/accent colors from kart & racer palettes (never pale white/grey!). */
function getKartColors(kart) {
  const pHex = kart.kartDef.primary || '#e53935';
  const sHex = kart.kartDef.secondary || '#ffd54f';
  const hHex = (kart.racer && kart.racer.helmetColor) || pHex;
  const pHsl = hexToHsl(pHex);
  const sHsl = hexToHsl(sHex);
  const hHsl = hexToHsl(hHex);

  // Fall back to saturated racer color when kart primary is pale/washed-out or dull brown paired with vivid racer hue
  const isDullBrown = pHsl.h >= 18 && pHsl.h <= 42 && pHsl.l < 0.42 && pHsl.s < 0.68 && hHsl.s > 0.70;
  const bodySrc = (pHsl.l > 0.76 || pHsl.s < 0.25 || isDullBrown) ? hHex : pHex;
  const body = makeVividHex(bodySrc, 0.76, 0.36, 0.50);
  const bodyHsl = hexToHsl(body);

  let nose;
  if (sHsl.s >= 0.62 && sHsl.l >= 0.28 && sHsl.l <= 0.68 && hueDiff(sHsl.h, bodyHsl.h) > 18) {
    nose = makeVividHex(sHex, 0.82, 0.42, 0.54);
  } else if (hHsl.s >= 0.55 && hueDiff(hHsl.h, bodyHsl.h) > 22) {
    nose = makeVividHex(hHex, 0.80, 0.38, 0.52);
  } else {
    const shift = bodyHsl.h >= 20 && bodyHsl.h <= 75 ? -34 : 36;
    nose = hslToHex((bodyHsl.h + shift + 360) % 360, 0.88, 0.49);
  }

  const helmet = makeVividHex(hHex, 0.72, 0.38, 0.52);
  const accent = kart.isPlayer ? makeVividHex('#f59e0b', 0.90, 0.46, 0.52) : nose;
  return { body, nose, accent, helmet };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Build right-handed camera matching physics (x=forward, y=right, h=up). */
function makeCamera(camPos, targetPos, width, height, fovScale = 0.86) {
  const dx = targetPos[0] - camPos[0];
  const dy = targetPos[1] - camPos[1];
  const dh = targetPos[2] - camPos[2];
  const fwd = normalize3([dx, dy, dh]);
  const fhl = Math.hypot(fwd[0], fwd[1]) || 1;
  // Horizontal right = (-fy, fx, 0) matches track.sample.nx,ny (clockwise +angle = right)
  const right = [-fwd[1] / fhl, fwd[0] / fhl, 0];
  // up = cross(fwd, right)
  const up = normalize3([
    fwd[1] * right[2] - fwd[2] * right[1],
    fwd[2] * right[0] - fwd[0] * right[2],
    fwd[0] * right[1] - fwd[1] * right[0],
  ]);
  const focal = Math.min(width * 0.62, height * fovScale);
  const cx = width * 0.5;
  const cy = height * 0.41;
  const yaw = Math.atan2(fwd[1], fwd[0]);

  function toCam(x, y, h) {
    const rx = x - camPos[0];
    const ry = y - camPos[1];
    const rh = h - camPos[2];
    return [
      rx * right[0] + ry * right[1] + rh * right[2],
      rx * up[0] + ry * up[1] + rh * up[2],
      rx * fwd[0] + ry * fwd[1] + rh * fwd[2],
    ];
  }

  function projectCam(c) {
    const z = c[2];
    if (z <= 1) return null;
    return [cx + (c[0] / z) * focal, cy - (c[1] / z) * focal, z];
  }

  function project(x, y, h) {
    const c = toCam(x, y, h);
    if (c[2] < NEAR) return null;
    return [cx + (c[0] / c[2]) * focal, cy - (c[1] / c[2]) * focal, c[2]];
  }

  // Exact horizon Y on screen where a horizontal ray far away meets sky
  const farH = toCam(camPos[0] + fwd[0] * 12000, camPos[1] + fwd[1] * 12000, camPos[2]);
  const horizonY = farH[2] > 10 ? clamp(cy - (farH[1] / farH[2]) * focal, height * 0.08, height * 0.68) : height * 0.28;

  return { pos: camPos, target: targetPos, fwd, right, up, focal, cx, cy, width, height, yaw, horizonY, toCam, projectCam, project };
}

/** Sutherland-Hodgman polygon clip against near plane z >= NEAR in camera space. */
function clipNearCam(camPts) {
  const out = [];
  const n = camPts.length;
  if (n === 0) return out;
  for (let i = 0; i < n; i++) {
    const a = camPts[i];
    const b = camPts[(i + 1) % n];
    const aIn = a[2] >= NEAR;
    const bIn = b[2] >= NEAR;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = (NEAR - a[2]) / ((b[2] - a[2]) || -1e-6);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
    } else if (!aIn && bIn) {
      const t = (NEAR - a[2]) / ((b[2] - a[2]) || 1e-6);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
      out.push(b);
    }
  }
  return out;
}

/** Fill & optionally stroke a 3D world-space polygon with near-plane clipping. */
function drawWorldPoly(ctx, cam, pts3d, fill, stroke = null, lw = 1) {
  const camPts = new Array(pts3d.length);
  let anyIn = false;
  for (let i = 0; i < pts3d.length; i++) {
    const p = pts3d[i];
    const c = cam.toCam(p[0], p[1], p[2]);
    camPts[i] = c;
    if (c[2] >= NEAR) anyIn = true;
  }
  if (!anyIn) return false;
  const clipped = clipNearCam(camPts);
  if (clipped.length < 3) return false;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  ctx.beginPath();
  for (let i = 0; i < clipped.length; i++) {
    const c = clipped[i];
    const sx = cam.cx + (c[0] / c[2]) * cam.focal;
    const sy = cam.cy - (c[1] / c[2]) * cam.focal;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy;
    if (sy > maxY) maxY = sy;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  if (maxX < -40 || minX > cam.width + 40 || maxY < -40 || minY > cam.height + 40) return false;
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lw > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  return true;
}

function drawWorldLine(ctx, cam, p0, p1, stroke, lw) {
  let c0 = cam.toCam(p0[0], p0[1], p0[2]);
  let c1 = cam.toCam(p1[0], p1[1], p1[2]);
  if (c0[2] < NEAR && c1[2] < NEAR) return;
  if (c0[2] < NEAR) {
    const t = (NEAR - c0[2]) / ((c1[2] - c0[2]) || 1e-6);
    c0 = [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, NEAR];
  } else if (c1[2] < NEAR) {
    const t = (NEAR - c1[2]) / ((c0[2] - c1[2]) || 1e-6);
    c1 = [c1[0] + (c0[0] - c1[0]) * t, c1[1] + (c0[1] - c1[1]) * t, NEAR];
  }
  const s0x = cam.cx + (c0[0] / c0[2]) * cam.focal;
  const s0y = cam.cy - (c0[1] / c0[2]) * cam.focal;
  const s1x = cam.cx + (c1[0] / c1[2]) * cam.focal;
  const s1y = cam.cy - (c1[1] / c1[2]) * cam.focal;
  ctx.beginPath();
  ctx.moveTo(s0x, s0y);
  ctx.lineTo(s1x, s1y);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Draw an oriented 3D box (with 6 shaded faces sorted by view depth) in local coordinates. */
function drawBox3D(ctx, cam, origin, axisF, axisR, lx, ly, lh, colors, stroke = 'rgba(38,16,8,0.65)', lw = 1.0) {
  const [ox, oy, oh] = origin;
  const [fx, fy] = axisF;
  const [rx, ry] = axisR;
  const hx = lx * 0.5, hy = ly * 0.5, hh = lh * 0.5;

  const corners = [
    [ox - fx * hx - rx * hy, oy - fy * hx - ry * hy, oh - hh], // 0: BLB
    [ox + fx * hx - rx * hy, oy + fy * hx - ry * hy, oh - hh], // 1: FLB
    [ox + fx * hx + rx * hy, oy + fy * hx + ry * hy, oh - hh], // 2: FRB
    [ox - fx * hx + rx * hy, oy - fy * hx + ry * hy, oh - hh], // 3: BRB
    [ox - fx * hx - rx * hy, oy - fy * hx - ry * hy, oh + hh], // 4: BLT
    [ox + fx * hx - rx * hy, oy + fy * hx - ry * hy, oh + hh], // 5: FLT
    [ox + fx * hx + rx * hy, oy + fy * hx + ry * hy, oh + hh], // 6: FRT
    [ox - fx * hx + rx * hy, oy - fy * hx + ry * hy, oh + hh], // 7: BRT
  ];

  const faces = [
    { idx: [4, 5, 6, 7], n: [0, 0, 1], col: colors.top || colors.main },
    { idx: [1, 2, 6, 5], n: [fx, fy, 0], col: colors.front || colors.main },
    { idx: [3, 0, 4, 7], n: [-fx, -fy, 0], col: colors.back || colors.main },
    { idx: [2, 3, 7, 6], n: [rx, ry, 0], col: colors.side || colors.main },
    { idx: [0, 1, 5, 4], n: [-rx, -ry, 0], col: colors.side || colors.main },
  ];

  const visible = [];
  for (const f of faces) {
    // Center in world space
    let cx = 0, cy = 0, ch = 0;
    for (const k of f.idx) {
      cx += corners[k][0]; cy += corners[k][1]; ch += corners[k][2];
    }
    cx *= 0.25; cy *= 0.25; ch *= 0.25;
    // Backface cull relative to camera ray
    const vx = cam.pos[0] - cx, vy = cam.pos[1] - cy, vh = cam.pos[2] - ch;
    if (vx * f.n[0] + vy * f.n[1] + vh * f.n[2] <= 0) continue;
    const zc = (cx - cam.pos[0]) * cam.fwd[0] + (cy - cam.pos[1]) * cam.fwd[1] + (ch - cam.pos[2]) * cam.fwd[2];
    const lit = 0.62 + Math.max(0, f.n[0] * SUN[0] + f.n[1] * SUN[1] + f.n[2] * SUN[2]) * 0.44;
    visible.push({ f, zc, lit });
  }
  visible.sort((a, b) => b.zc - a.zc);
  for (const v of visible) {
    const pts = v.f.idx.map((k) => corners[k]);
    drawWorldPoly(ctx, cam, pts, shadeRGB(v.col, v.lit), stroke, lw);
  }
}

/** 1. Bright Chongqing sky gradient, clouds, sun, layered misty mountains & skyline silhouettes! */
function drawSkyAndBackdrop(ctx, cam, trackDef, raceTime) {
  const { width, height, horizonY, yaw } = cam;
  const th = trackDef.theme;
  const skyTop = th.skyTop || '#24a0ed';
  const skyMid = th.skyMid || '#7dd3fc';
  const skyHorizon = th.skyHorizon || '#fff1c9';
  const mFar = th.mountainFar || '#6fa8dc';
  const mNear = th.mountainNear || '#d97757';
  const cityTint = th.cityTint || '#e85d4a';

  // Sky dome gradient
  const sg = ctx.createLinearGradient(0, 0, 0, horizonY + 80);
  sg.addColorStop(0, skyTop);
  sg.addColorStop(0.55, skyMid);
  sg.addColorStop(1, skyHorizon);
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, width, horizonY + 90);

  // Lower warm table/broth base beneath horizon so nothing ever shows blank background
  const floorG = ctx.createLinearGradient(0, horizonY, 0, height);
  floorG.addColorStop(0, th.rimInner || '#f4c55a');
  floorG.addColorStop(0.18, th.redBright || '#ff6e26');
  floorG.addColorStop(1, th.redDeep || '#b91c1c');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, horizonY + 1, width, height - horizonY);

  // Bright Sun / Festival Moon Halo
  const sunYaw = -0.65 - yaw;
  const sunX = width * 0.5 + Math.sin(sunYaw) * width * 0.55;
  const sunY = Math.max(46, horizonY * 0.42);
  if (sunX > -180 && sunX < width + 180) {
    const sglow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 165);
    sglow.addColorStop(0, 'rgba(255,253,230,0.95)');
    sglow.addColorStop(0.28, 'rgba(255,232,140,0.58)');
    sglow.addColorStop(1, 'rgba(255,210,100,0)');
    ctx.fillStyle = sglow;
    ctx.fillRect(sunX - 170, sunY - 170, 340, 340);
    ctx.beginPath();
    ctx.arc(sunX, sunY, th.lanternGlow ? 32 : 28, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9db';
    ctx.fill();
  }

  // Fluffy sunlit stylized clouds
  const scrollCloud = ((yaw / (Math.PI * 2)) * width * 1.3 + raceTime * 6) % width;
  ctx.save();
  ctx.fillStyle = th.lanternGlow ? 'rgba(255, 212, 163, 0.34)' : 'rgba(255, 255, 255, 0.72)';
  for (let i = 0; i < 8; i++) {
    const bx = (((i * 220 - scrollCloud) % (width + 260)) + (width + 260)) % (width + 260) - 130;
    const by = 38 + (i % 3) * 34 + Math.sin(i * 1.7) * 14;
    const cw = 64 + (i % 3) * 26;
    ctx.beginPath();
    ctx.ellipse(bx, by, cw, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(bx - cw * 0.42, by + 5, cw * 0.5, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(bx + cw * 0.45, by + 6, cw * 0.45, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Far misty mountain ridge (parallax 0.4)
  const mScroll1 = (yaw * width * 0.35);
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 18);
  for (let x = 0; x <= width + 32; x += 28) {
    const a = (x + mScroll1) * 0.0055;
    const h = 48 + Math.sin(a * 1.7) * 26 + Math.cos(a * 3.1) * 16 + Math.sin(a * 0.8) * 18;
    ctx.lineTo(x, horizonY + 6 - Math.max(12, h));
  }
  ctx.lineTo(width, horizonY + 18);
  ctx.closePath();
  ctx.fillStyle = shadeRGB(mFar, 1.05, skyHorizon, 0.36);
  ctx.fill();

  // Near Chongqing mountain range (parallax 0.65)
  const mScroll2 = (yaw * width * 0.58);
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 20);
  for (let x = 0; x <= width + 24; x += 24) {
    const a = (x + mScroll2) * 0.0072 + 1.4;
    const h = 30 + Math.sin(a * 2.1) * 20 + Math.cos(a * 4.2) * 10;
    ctx.lineTo(x, horizonY + 10 - Math.max(8, h));
  }
  ctx.lineTo(width, horizonY + 20);
  ctx.closePath();
  ctx.fillStyle = shadeRGB(mNear, 1.02, skyHorizon, 0.25);
  ctx.fill();

  // Chongqing City Skyline + Tiered Hongyadong Roofs + Arched River Bridge!
  const cScroll = (yaw * width * 0.88);
  const baseCityY = horizonY + 14;
  ctx.save();
  for (let i = 0; i < 24; i++) {
    const wrapW = width + 440;
    const sx = (((i * 76 - cScroll) % wrapW) + wrapW) % wrapW - 220;
    const bw = 26 + (i % 4) * 12;
    const bh = 28 + ((i * 37) % 72);
    const isPagoda = i % 5 === 0;
    const bodyCol = shadeRGB(cityTint, 0.72 + (i % 3) * 0.14, skyHorizon, 0.32);
    ctx.fillStyle = bodyCol;
    ctx.fillRect(sx, baseCityY - bh, bw, bh + 6);
    if (isPagoda) {
      // Swept tiered golden eaves (Hongyadong stilt-house silhouette!)
      ctx.fillStyle = th.lanternGlow ? '#ffd54f' : '#b45309';
      for (let t = 0; t < 3; t++) {
        const ty = baseCityY - bh + t * 18;
        ctx.fillRect(sx - 6, ty - 4, bw + 12, 5);
      }
    }
    // Warm sunlit windows
    ctx.fillStyle = th.lanternGlow ? 'rgba(255, 232, 128, 0.78)' : 'rgba(255, 250, 224, 0.55)';
    for (let wy = baseCityY - bh + 8; wy < baseCityY - 6; wy += 12) {
      for (let wx = sx + 5; wx < sx + bw - 6; wx += 9) {
        if (((i + wx + wy) & 3) !== 0) ctx.fillRect(wx, wy, 4, 6);
      }
    }
  }
  ctx.restore();

  // Warm atmospheric horizon mist uniting skyline and boiling hotpot cauldron!
  const mist = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 34);
  mist.addColorStop(0, 'rgba(255,245,214,0)');
  mist.addColorStop(0.55, th.lanternGlow ? 'rgba(255,190,115,0.42)' : 'rgba(255,248,225,0.58)');
  mist.addColorStop(1, 'rgba(255,245,214,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizonY - 26, width, 60);
}

/** 2. Shimmering radial broth lake inside the pot + extruded bronze outer cauldron wall! */
function drawBrothAndCauldron(ctx, cam, track, raceTime, swapped) {
  const th = track.def.theme;
  const potR = track.def.potRadius;
  const fogHex = th.skyHorizon || '#fff1c9';

  // Radial polar mesh covering the entire broth surface inside the pot
  const rings = 9;
  const segs = 28;
  for (let ri = 0; ri < rings; ri++) {
    const r0 = (ri / rings) * potR;
    const r1 = ((ri + 1) / rings) * potR;
    for (let si = 0; si < segs; si++) {
      const a0 = (si / segs) * Math.PI * 2;
      const a1 = ((si + 1) / segs) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const rm = (r0 + r1) * 0.5;
      const mx = Math.cos(am) * rm;
      const my = Math.sin(am) * rm;

      // Quick view cull
      const cMid = cam.toCam(mx, my, 0);
      if (cMid[2] < -260 || cMid[2] > 2700) continue;

      let soup = track.def.soupAt(mx, my);
      if (swapped) soup = soup === 'red' ? 'clear' : soup === 'clear' ? 'red' : soup;

      const shimmer = 0.08 * Math.sin(mx * 0.011 + raceTime * 3.2) * Math.cos(my * 0.011 - raceTime * 2.5);
      const baseHex = soup === 'red' ? (shimmer > 0.02 ? th.redBright : th.redDeep) : (shimmer > 0.02 ? th.clearBright : th.clearDeep);
      const fogAmt = clamp((cMid[2] - 750) / 1850, 0, 0.52);
      const fill = shadeRGB(baseHex, 0.94 + shimmer * 1.4, fogHex, fogAmt);

      const pts = [
        [Math.cos(a0) * r0, Math.sin(a0) * r0, 0],
        [Math.cos(a1) * r0, Math.sin(a1) * r0, 0],
        [Math.cos(a1) * r1, Math.sin(a1) * r1, 0],
        [Math.cos(a0) * r1, Math.sin(a0) * r1, 0],
      ];
      drawWorldPoly(ctx, cam, pts, fill, fill, 0.6);
    }
  }

  // Boiling animated broth bubble rings scattered around the visible area
  for (let i = 0; i < 36; i++) {
    const ba = (i * 2.399) % (Math.PI * 2);
    const br = 120 + ((i * 197) % (potR - 180));
    const bx = Math.cos(ba) * br;
    const by = Math.sin(ba) * br;
    const cp = cam.project(bx, by, 1.5);
    if (!cp || cp[2] > 1400 || cp[0] < -20 || cp[0] > cam.width + 20) continue;
    let soup = track.def.soupAt(bx, by);
    if (swapped) soup = soup === 'red' ? 'clear' : 'red';
    const pulse = (raceTime * 1.6 + i * 0.43) % 1;
    const rad = clamp((6 + pulse * 14) * (cam.focal / cp[2]) * 0.72, 2, 36);
    ctx.beginPath();
    ctx.ellipse(cp[0], cp[1], rad, rad * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = soup === 'red'
      ? `rgba(255, 195, 110, ${(1 - pulse) * 0.65})`
      : `rgba(255, 255, 255, ${(1 - pulse) * 0.75})`;
    ctx.fill();
    ctx.strokeStyle = soup === 'red' ? 'rgba(255,245,200,0.55)' : 'rgba(56,189,248,0.45)';
    ctx.lineWidth = Math.max(1, rad * 0.14);
    ctx.stroke();
  }

  // Extruded Metallic Bronze Outer Cauldron Rim Wall (tall curved wall around the arena!)
  const wallSegs = 40;
  const wallH = 96;
  const rimOuter = th.rimOuter || '#b8741e';
  const rimInner = th.rimInner || '#f4c55a';
  const wallItems = [];
  for (let i = 0; i < wallSegs; i++) {
    const a0 = (i / wallSegs) * Math.PI * 2;
    const a1 = ((i + 1) / wallSegs) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const mx = Math.cos(am) * potR;
    const my = Math.sin(am) * potR;
    const cm = cam.toCam(mx, my, wallH * 0.5);
    if (cm[2] < -180) continue;
    wallItems.push({ a0, a1, am, zc: cm[2], i });
  }
  wallItems.sort((a, b) => b.zc - a.zc);

  for (const w of wallItems) {
    const x0 = Math.cos(w.a0) * potR, y0 = Math.sin(w.a0) * potR;
    const x1 = Math.cos(w.a1) * potR, y1 = Math.sin(w.a1) * potR;
    const nx = -Math.cos(w.am), ny = -Math.sin(w.am);
    const lit = 0.68 + Math.max(0, nx * SUN[0] + ny * SUN[1]) * 0.52;
    const fogAmt = clamp((w.zc - 950) / 1800, 0, 0.55);
    const bodyCol = shadeRGB(rimOuter, lit, fogHex, fogAmt);
    const lipCol = shadeRGB(rimInner, Math.min(1.3, lit + 0.18), fogHex, fogAmt);
    drawWorldPoly(ctx, cam, [[x0, y0, 0], [x1, y1, 0], [x1, y1, wallH], [x0, y0, wallH]], bodyCol, 'rgba(62,28,8,0.45)', 1);
    // Decorative bright horizontal brass band halfway up the cauldron wall
    drawWorldPoly(ctx, cam, [[x0, y0, 42], [x1, y1, 42], [x1, y1, 56], [x0, y0, 56]], lipCol, null, 0);
    // Thick rolled golden top rim lip
    const x0o = Math.cos(w.a0) * (potR + 36), y0o = Math.sin(w.a0) * (potR + 36);
    const x1o = Math.cos(w.a1) * (potR + 36), y1o = Math.sin(w.a1) * (potR + 36);
    drawWorldPoly(ctx, cam, [[x0, y0, wallH], [x1, y1, wallH], [x1o, y1o, wallH + 10], [x0o, y0o, wallH + 10]], lipCol, 'rgba(62,28,8,0.35)', 1);
  }

  // Interior brass divider walls for Yin-Yang Pot & Nine-Grid!
  if (track.def.potType === 'yinyang') {
    const r = 1040;
    const divPts = [];
    for (let i = 0; i <= 22; i++) {
      const y = -r + (i / 22) * (r * 2);
      const x = Math.sin((y / r) * Math.PI) * 340;
      divPts.push([x, y]);
    }
    const wallLow = 0, wallTop = 22;
    for (let i = 0; i < divPts.length - 1; i++) {
      const a = divPts[i], b = divPts[i + 1];
      const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
      // Don't block right over the driving road surface if crossing!
      if (track.projectPoint(mx, my, -1).offTrack) {
        drawWorldPoly(ctx, cam, [[a[0], a[1], wallLow], [b[0], b[1], wallLow], [b[0], b[1], wallTop], [a[0], a[1], wallTop]], shadeRGB(th.divider, 0.96, fogHex, 0.2), '#78350f', 0.8);
      }
    }
  } else if (track.def.potType === 'ninegrid') {
    for (const c of [-340, 340]) {
      for (let t = -900; t < 900; t += 120) {
        if (track.projectPoint(c, t + 60, -1).offTrack) {
          drawWorldPoly(ctx, cam, [[c, t, 0], [c, t + 120, 0], [c, t + 120, 24], [c, t, 24]], shadeRGB(th.divider, 1.0, fogHex, 0.2), '#78350f', 0.8);
        }
        if (track.projectPoint(t + 60, c, -1).offTrack) {
          drawWorldPoly(ctx, cam, [[t, c, 0], [t + 120, c, 0], [t + 120, c, 24], [t, c, 24]], shadeRGB(th.divider, 0.92, fogHex, 0.2), '#78350f', 0.8);
        }
      }
    }
  }
}

/** 3. True 3D spline-built Road Ribbon, Curbs, Dashed Centerline, Boost Pads & Shortcut Bridges! */
function drawTrackAndShortcuts(ctx, cam, track, raceTime, swapped) {
  const th = track.def.theme;
  const fogHex = th.skyHorizon || '#fff1c9';
  const samples = track.samples;
  const n = samples.length;
  const halfW = track.def.trackWidth * 0.5;
  const roadH = 4;
  const curbW = 16;
  const curbH = 9;

  // Step by 2 spline samples for rich smooth ribbon without excess overdraw
  const segList = [];
  for (let i = 0; i < n; i += 2) {
    const a = samples[i];
    const b = samples[(i + 2) % n];
    const cm = cam.toCam((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, roadH);
    if (cm[2] < -160 || cm[2] > 2350) continue;
    segList.push({ a, b, i, zc: cm[2] });
  }
  segList.sort((p, q) => q.zc - p.zc);

  for (const seg of segList) {
    const { a, b, i, zc } = seg;
    let soup = a.soup;
    if (swapped) soup = soup === 'red' ? 'clear' : soup === 'clear' ? 'red' : soup;
    const alt = ((i >> 1) & 1) === 0;
    const fogAmt = clamp((zc - 650) / 1650, 0, 0.55);

    // High-contrast cream/tan road surface so track pops cleanly against spicy red broth!
    const roadBase = soup === 'red'
      ? (alt ? '#faf0db' : '#eedab5')
      : (alt ? '#e5cca3' : '#d7b785');
    const roadFill = shadeRGB(roadBase, 1.0, fogHex, fogAmt);

    // Bold red & warm-cream rumble curbs framing the track sharply against both broths
    const curbBase = alt ? '#c81e1e' : '#fff2d6';
    const curbFill = shadeRGB(curbBase, 1.0, fogHex, fogAmt);
    const wallFill = shadeRGB('#6b2109', 0.9, fogHex, fogAmt);

    const aL = [a.x - a.nx * halfW, a.y - a.ny * halfW, roadH];
    const aR = [a.x + a.nx * halfW, a.y + a.ny * halfW, roadH];
    const bR = [b.x + b.nx * halfW, b.y + b.ny * halfW, roadH];
    const bL = [b.x - b.nx * halfW, b.y - b.ny * halfW, roadH];

    // Left raised curb + side skirt plunging into broth
    const aLO = [a.x - a.nx * (halfW + curbW), a.y - a.ny * (halfW + curbW), curbH];
    const bLO = [b.x - b.nx * (halfW + curbW), b.y - b.ny * (halfW + curbW), curbH];
    const aLO0 = [aLO[0], aLO[1], 0], bLO0 = [bLO[0], bLO[1], 0];
    drawWorldPoly(ctx, cam, [aLO0, bLO0, bLO, aLO], wallFill, 'rgba(69,26,3,0.45)', 0.6);
    drawWorldPoly(ctx, cam, [aLO, bLO, bL, aL], curbFill, curbFill, 0.5);

    // Right raised curb + side skirt
    const aRO = [a.x + a.nx * (halfW + curbW), a.y + a.ny * (halfW + curbW), curbH];
    const bRO = [b.x + b.nx * (halfW + curbW), b.y + b.ny * (halfW + curbW), curbH];
    const aRO0 = [aRO[0], aRO[1], 0], bRO0 = [bRO[0], bRO[1], 0];
    drawWorldPoly(ctx, cam, [aRO0, bRO0, bRO, aRO], wallFill, 'rgba(69,26,3,0.45)', 0.6);
    drawWorldPoly(ctx, cam, [aR, bR, bRO, aRO], curbFill, curbFill, 0.5);

    // Main road surface quad (thin same-color stroke hides sub-pixel seams over broth)
    drawWorldPoly(ctx, cam, [aL, aR, bR, bL], roadFill, roadFill, 0.6);

    // Dashed centerline & edge lane accents for exhilarating forward speed feel!
    if (alt) {
      drawWorldLine(ctx, cam, [a.x, a.y, roadH + 0.8], [b.x, b.y, roadH + 0.8], shadeRGB(soup === 'red' ? '#b45309' : '#92400e', 1.0, fogHex, fogAmt), Math.max(1.2, (cam.focal / Math.max(60, zc)) * 5.2));
    }

    // Crisp checkered start/finish stripe on sample 0
    if (i === 0) {
      const checks = 8;
      for (let ci = 0; ci < checks; ci++) {
        const f0 = -1 + (ci / checks) * 2;
        const f1 = -1 + ((ci + 1) / checks) * 2;
        const p0 = [a.x + a.nx * halfW * f0, a.y + a.ny * halfW * f0, roadH + 1.2];
        const p1 = [a.x + a.nx * halfW * f1, a.y + a.ny * halfW * f1, roadH + 1.2];
        const p2 = [b.x + b.nx * halfW * f1, b.y + b.ny * halfW * f1, roadH + 1.2];
        const p3 = [b.x + b.nx * halfW * f0, b.y + b.ny * halfW * f0, roadH + 1.2];
        drawWorldPoly(ctx, cam, [p0, p1, p2, p3], ci % 2 === 0 ? '#1f1008' : '#ffffff');
      }
    }
  }

  // Real Playable Bamboo/Brass Shortcut Bridges!
  for (const sc of track.shortcuts || []) {
    const pts = sc.points;
    const vx = sc.p1.x - sc.p0.x, vy = sc.p1.y - sc.p0.y;
    const vlen = Math.hypot(vx, vy) || 1;
    const snx = -vy / vlen, sny = vx / vlen;
    const hw = sc.width * 0.5;
    const plankCol = sc.kind === 'brass' ? '#f59e0b' : '#c08446';
    const plankAlt = sc.kind === 'brass' ? '#fde047' : '#e0a96d';
    for (let k = 0; k < pts.length - 1; k++) {
      const t0 = k / (pts.length - 1), t1 = (k + 1) / (pts.length - 1);
      const h0 = 5 + Math.sin(t0 * Math.PI) * 14;
      const h1 = 5 + Math.sin(t1 * Math.PI) * 14;
      const p0 = pts[k], p1 = pts[k + 1];
      drawWorldPoly(ctx, cam, [
        [p0.x - snx * hw, p0.y - sny * hw, h0],
        [p0.x + snx * hw, p0.y + sny * hw, h0],
        [p1.x + snx * hw, p1.y + sny * hw, h1],
        [p1.x - snx * hw, p1.y - sny * hw, h1],
      ], k % 2 === 0 ? plankCol : plankAlt, '#451a03', 1.1);
      // Glowing cyan chevron indicator at midpoint!
      if (k === Math.floor((pts.length - 1) / 2)) {
        drawWorldLine(ctx, cam, [p0.x - snx * 16, p0.y - sny * 16, h0 + 2], [p1.x, p1.y, h1 + 2], '#38bdf8', 3.5);
        drawWorldLine(ctx, cam, [p0.x + snx * 16, p0.y + sny * 16, h0 + 2], [p1.x, p1.y, h1 + 2], '#38bdf8', 3.5);
      }
      // Side rail posts
      if (k % 2 === 0) {
        drawWorldLine(ctx, cam, [p0.x - snx * hw, p0.y - sny * hw, 0], [p0.x - snx * hw, p0.y - sny * hw, h0 + 18], '#78350f', 2.8);
        drawWorldLine(ctx, cam, [p0.x + snx * hw, p0.y + sny * hw, 0], [p0.x + snx * hw, p0.y + sny * hw, h0 + 18], '#78350f', 2.8);
      }
    }
  }

  // Glowing Animated Boost Pads!
  for (const pad of track.boostPads) {
    const fx = Math.cos(pad.angle), fy = Math.sin(pad.angle);
    const rx = -fy, ry = fx;
    const cp = cam.toCam(pad.x, pad.y, roadH + 2);
    if (cp[2] < -40 || cp[2] > 1800) continue;
    const pulse = (raceTime * 4) % 1;
    for (let k = -1; k <= 1; k++) {
      const off = k * 24 + pulse * 12;
      const tip = [pad.x + fx * (off + 16), pad.y + fy * (off + 16), roadH + 2.2];
      const lft = [pad.x + fx * (off - 8) - rx * 30, pad.y + fy * (off - 8) - ry * 30, roadH + 2.2];
      const rgt = [pad.x + fx * (off - 8) + rx * 30, pad.y + fy * (off - 8) + ry * 30, roadH + 2.2];
      drawWorldPoly(ctx, cam, [lft, tip, rgt, [pad.x + fx * (off + 2), pad.y + fy * (off + 2), roadH + 2.2]], k === 0 ? '#38bdf8' : '#ffd54f', '#ffffff', 1.1);
    }
  }
}

/** 3D Start/Finish Gantry arch spanning across the track! */
function drawStartGantry3D(ctx, cam, track) {
  const s = track.samples[0];
  const halfW = track.def.trackWidth * 0.5 + 28;
  const lx = s.x - s.nx * halfW, ly = s.y - s.ny * halfW;
  const rx = s.x + s.nx * halfW, ry = s.y + s.ny * halfW;
  const pillarH = 148;
  // Two tall crimson lacquer pillars
  drawBox3D(ctx, cam, [lx, ly, pillarH * 0.5], [s.tx, s.ty], [s.nx, s.ny], 24, 24, pillarH, { main: '#b91c1c', top: '#ffd54f', front: '#dc2626', side: '#991b1b' }, '#451a03', 1.2);
  drawBox3D(ctx, cam, [rx, ry, pillarH * 0.5], [s.tx, s.ty], [s.nx, s.ny], 24, 24, pillarH, { main: '#b91c1c', top: '#ffd54f', front: '#dc2626', side: '#991b1b' }, '#451a03', 1.2);
  // Overhead golden beam & checkered banner
  drawBox3D(ctx, cam, [s.x, s.y, pillarH - 18], [s.tx, s.ty], [s.nx, s.ny], 22, halfW * 2 + 24, 34, { main: '#d9261c', top: '#ffd54f', front: '#ff6b1a', side: '#b91c1c' }, '#ffd54f', 1.5);
  // Checkered crest text facing racers
  const cp = cam.project(s.x, s.y, pillarH - 16);
  if (cp && cp[2] < 1600) {
    const fsz = clamp((cam.focal / cp[2]) * 26, 10, 34);
    ctx.save();
    ctx.font = `900 ${Math.round(fsz)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff8dc';
    ctx.strokeStyle = '#3e1204';
    ctx.lineWidth = Math.max(2, fsz * 0.16);
    ctx.strokeText('HOTPOT GP · 麻辣大奖赛', cp[0], cp[1]);
    ctx.fillText('HOTPOT GP · 麻辣大奖赛', cp[0], cp[1]);
    ctx.restore();
  }
}

/** 3D Cylinder Wheel helper for true volumetric dark rubber kart tires! */
function drawWheel3D(ctx, cam, wx, wy, wh, steerYaw, radius, width, tireColor = '#12141a', rimColor = '#d97706') {
  const fx = Math.cos(steerYaw), fy = Math.sin(steerYaw);
  const rx = -fy, ry = fx;
  const hw = width * 0.5;
  const segs = 10;
  // Build outer rim disc + inner rim disc
  const pOut = [], pIn = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a) * radius, sa = Math.sin(a) * radius;
    pOut.push([wx + fx * ca + rx * hw, wy + fy * ca + ry * hw, wh + sa]);
    pIn.push([wx + fx * ca - rx * hw, wy + fy * ca - ry * hw, wh + sa]);
  }
  const cOut = [wx + rx * hw, wy + ry * hw, wh];
  const cIn = [wx - rx * hw, wy - ry * hw, wh];
  const zOut = cam.toCam(cOut[0], cOut[1], cOut[2])[2];
  const zIn = cam.toCam(cIn[0], cIn[1], cIn[2])[2];
  const farDisc = zOut >= zIn ? pOut : pIn;
  const nearDisc = zOut >= zIn ? pIn : pOut;
  const nearCenter = zOut >= zIn ? cIn : cOut;

  // Draw far disc, then matte dark tread quads sorted back-to-front, then near disc + hubcap
  drawWorldPoly(ctx, cam, farDisc, shadeRGB(tireColor, 0.72), '#05070a', 0.9);
  const treads = [];
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    const aMid = ((i + 0.5) / segs) * Math.PI * 2;
    const ny = Math.sin(aMid);
    const nx = Math.cos(aMid);
    const mx = wx + fx * nx * radius, my = wy + fy * nx * radius, mh = wh + ny * radius;
    const zc = cam.toCam(mx, my, mh)[2];
    const shade = clamp(0.56 + Math.max(0, ny) * 0.36, 0.55, 0.96);
    treads.push({ i, j, zc, shade });
  }
  treads.sort((a, b) => b.zc - a.zc);
  for (const t of treads) {
    drawWorldPoly(ctx, cam, [pIn[t.i], pIn[t.j], pOut[t.j], pOut[t.i]], shadeRGB(tireColor, t.shade), null, 0);
  }
  drawWorldPoly(ctx, cam, nearDisc, tireColor, '#05070a', 1.0);
  const cp = cam.project(nearCenter[0], nearCenter[1], nearCenter[2]);
  if (cp) {
    const hr = Math.max(1.4, (radius * 0.34 * cam.focal) / cp[2]);
    ctx.beginPath();
    ctx.arc(cp[0], cp[1], hr, 0, Math.PI * 2);
    ctx.fillStyle = rimColor;
    ctx.fill();
    ctx.strokeStyle = '#07090d';
    ctx.lineWidth = Math.max(0.6, hr * 0.2);
    ctx.stroke();
  }
}

/** Tapered sloped 3D colored nose cone for kart front profile! */
function drawNoseCone3D(ctx, cam, ox, oy, baseH, fx, fy, rx, ry, noseColor, stripeColor, stroke = 'rgba(22,8,4,0.86)', lw = 1.1) {
  const f0 = 20, f1 = 36;
  const w0 = 11.5, w1 = 6.2;
  const zb = baseH + 5, zt0 = baseH + 16.5, zt1 = baseH + 9.5;
  const bLB = [ox + fx * f0 - rx * w0, oy + fy * f0 - ry * w0, zb];
  const bRB = [ox + fx * f0 + rx * w0, oy + fy * f0 + ry * w0, zb];
  const bLT = [ox + fx * f0 - rx * w0, oy + fy * f0 - ry * w0, zt0];
  const bRT = [ox + fx * f0 + rx * w0, oy + fy * f0 + ry * w0, zt0];
  const fLB = [ox + fx * f1 - rx * w1, oy + fy * f1 - ry * w1, zb];
  const fRB = [ox + fx * f1 + rx * w1, oy + fy * f1 + ry * w1, zb];
  const fLT = [ox + fx * f1 - rx * w1, oy + fy * f1 - ry * w1, zt1];
  const fRT = [ox + fx * f1 + rx * w1, oy + fy * f1 + ry * w1, zt1];

  const lenF = f1 - f0, dw = w0 - w1, dz = zt0 - zt1;
  const faces = [
    { pts: [bLT, fLT, fRT, bRT], n: normalize3([dz * fx, dz * fy, lenF]), col: noseColor, top: true },
    { pts: [fLB, fRB, fRT, fLT], n: [fx, fy, 0], col: noseColor },
    { pts: [bRB, fRB, fRT, bRT], n: normalize3([dw * fx + lenF * rx, dw * fy + lenF * ry, 0]), col: noseColor },
    { pts: [fLB, bLB, bLT, fLT], n: normalize3([dw * fx - lenF * rx, dw * fy - lenF * ry, 0]), col: noseColor },
  ];
  const visible = [];
  for (const f of faces) {
    let cx = 0, cy = 0, ch = 0;
    for (const p of f.pts) { cx += p[0]; cy += p[1]; ch += p[2]; }
    cx *= 0.25; cy *= 0.25; ch *= 0.25;
    if ((cam.pos[0] - cx) * f.n[0] + (cam.pos[1] - cy) * f.n[1] + (cam.pos[2] - ch) * f.n[2] <= 0) continue;
    const zc = (cx - cam.pos[0]) * cam.fwd[0] + (cy - cam.pos[1]) * cam.fwd[1] + (ch - cam.pos[2]) * cam.fwd[2];
    const lit = 0.64 + Math.max(0, f.n[0] * SUN[0] + f.n[1] * SUN[1] + f.n[2] * SUN[2]) * 0.42;
    visible.push({ f, zc, lit });
  }
  visible.sort((a, b) => b.zc - a.zc);
  for (const v of visible) {
    drawWorldPoly(ctx, cam, v.f.pts, shadeRGB(v.f.col, v.lit), stroke, lw);
    if (v.f.top && stripeColor && stripeColor !== noseColor) {
      const sPts = [
        [ox + fx * (f0 + 1) - rx * 3.0, oy + fy * (f0 + 1) - ry * 3.0, zt0 - 0.1],
        [ox + fx * (f1 - 1) - rx * 2.0, oy + fy * (f1 - 1) - ry * 2.0, zt1 + 0.55],
        [ox + fx * (f1 - 1) + rx * 2.0, oy + fy * (f1 - 1) + ry * 2.0, zt1 + 0.55],
        [ox + fx * (f0 + 1) + rx * 3.0, oy + fy * (f0 + 1) + ry * 3.0, zt0 - 0.1],
      ];
      drawWorldPoly(ctx, cam, sPts, shadeRGB(stripeColor, 0.98), null, 0);
    }
  }
}

/** 3D Shaded Sphere helper (driver helmet, peppercorns, meatballs, lanterns). */
function drawSphere3D(ctx, cam, x, y, h, radius, baseColor, specColor = '#ffffff') {
  const cp = cam.project(x, y, h);
  if (!cp) return null;
  const sr = (radius * cam.focal) / cp[2];
  if (sr < 1.2) return null;
  const g = ctx.createRadialGradient(cp[0] - sr * 0.32, cp[1] - sr * 0.32, sr * 0.08, cp[0], cp[1], sr);
  g.addColorStop(0, shadeRGB(baseColor, 1.38));
  g.addColorStop(0.58, baseColor);
  g.addColorStop(1, shadeRGB(baseColor, 0.55));
  ctx.beginPath();
  ctx.arc(cp[0], cp[1], sr, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(38,14,4,0.65)';
  ctx.lineWidth = clamp(sr * 0.08, 0.8, 2.2);
  ctx.stroke();
  // Specular glint
  ctx.beginPath();
  ctx.arc(cp[0] - sr * 0.3, cp[1] - sr * 0.32, sr * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = specColor;
  ctx.globalAlpha = 0.72;
  ctx.fill();
  ctx.globalAlpha = 1;
  return { sx: cp[0], sy: cp[1], sr, zc: cp[2] };
}

/** Draw a FULL TRUE-3D Kart (shadow, 4 cylinder wheels, box chassis, hood, spoiler, exhausts, topping, torso, sphere helmet, aura). */
function drawKart3D(ctx, cam, kart, raceTime, showTag = true) {
  const yaw = kart.visualAngle;
  const fx = Math.cos(yaw), fy = Math.sin(yaw);
  const rx = -fy, ry = fx;
  const baseH = 4 + (kart.hopTimer > 0 ? Math.sin(kart.hopTimer * Math.PI * 1.4) * 26 : 0);
  const isGhost = kart.ghostTimer > 0;
  const { body, nose, accent, helmet } = getKartColors(kart);
  const kartStroke = 'rgba(22,8,4,0.88)';

  ctx.save();
  if (isGhost) ctx.globalAlpha = 0.58;

  // 1. Grounded contact shadow ellipse right beneath kart
  const shPts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    shPts.push([kart.x + fx * Math.cos(a) * 28 + rx * Math.sin(a) * 21, kart.y + fy * Math.cos(a) * 28 + ry * Math.sin(a) * 21, 4.8]);
  }
  drawWorldPoly(ctx, cam, shPts, 'rgba(32, 12, 4, 0.38)');

  // 2. Dark rubber cylinder wheels (front pair pivots slightly with steering!)
  const wheelSteer = yaw + (kart.steer || 0) * 0.28;
  const wheelPositions = [
    { lf: 14, lr: -17, r: 7.5, w: 7, steer: wheelSteer },
    { lf: 14, lr: 17, r: 7.5, w: 7, steer: wheelSteer },
    { lf: -14, lr: -18, r: 9.2, w: 9, steer: yaw },
    { lf: -14, lr: 18, r: 9.2, w: 9, steer: yaw },
  ];
  // Sort wheels far to near
  wheelPositions.sort((a, b) => {
    const za = cam.toCam(kart.x + fx * a.lf + rx * a.lr, kart.y + fy * a.lf + ry * a.lr, baseH + a.r)[2];
    const zb = cam.toCam(kart.x + fx * b.lf + rx * b.lr, kart.y + fy * b.lf + ry * b.lr, baseH + b.r)[2];
    return zb - za;
  });
  for (const wp of wheelPositions) {
    drawWheel3D(ctx, cam, kart.x + fx * wp.lf + rx * wp.lr, kart.y + fy * wp.lf + ry * wp.lr, baseH + wp.r * 0.9, wp.steer, wp.r, wp.w, '#12141a', accent);
  }

  // 3. Saturated box chassis + center racing stripe + tapered colored nose cone (depth-sorted)
  const camDotFront = (cam.pos[0] - kart.x) * fx + (cam.pos[1] - kart.y) * fy;
  const drawChassis = () => {
    drawBox3D(ctx, cam, [kart.x, kart.y, baseH + 11], [fx, fy], [rx, ry], 44, 28, 12, {
      main: body,
      top: body,
      front: body,
      back: body,
      side: body,
    }, kartStroke, 1.35);
    // Crisp center racing stripe on chassis top deck
    drawWorldPoly(ctx, cam, [
      [kart.x - fx * 20 - rx * 4.2, kart.y - fy * 20 - ry * 4.2, baseH + 17.3],
      [kart.x + fx * 19 - rx * 4.2, kart.y + fy * 19 - ry * 4.2, baseH + 17.3],
      [kart.x + fx * 19 + rx * 4.2, kart.y + fy * 19 + ry * 4.2, baseH + 17.3],
      [kart.x - fx * 20 + rx * 4.2, kart.y - fy * 20 + ry * 4.2, baseH + 17.3],
    ], accent, null, 0);
  };
  if (camDotFront > 0) {
    drawChassis();
    drawNoseCone3D(ctx, cam, kart.x, kart.y, baseH, fx, fy, rx, ry, nose, body, kartStroke, 1.15);
  } else {
    drawNoseCone3D(ctx, cam, kart.x, kart.y, baseH, fx, fy, rx, ry, nose, body, kartStroke, 1.15);
    drawChassis();
  }

  // 4. Twin chrome exhaust pipes on rear + boost flame or drift-cooling blue jet!
  for (const side of [-8, 8]) {
    const ex = kart.x - fx * 24 + rx * side;
    const ey = kart.y - fy * 24 + ry * side;
    const eh = baseH + 14;
    drawWorldLine(ctx, cam, [ex + fx * 6, ey + fy * 6, eh], [ex - fx * 6, ey - fy * 6, eh + 4], '#94a3b8', 4.5);
    if (kart.isCoolingByDrift || kart.coolantTimer > 0) {
      drawWorldLine(ctx, cam, [ex - fx * 6, ey - fy * 6, eh + 4], [ex - fx * 19, ey - fy * 19, eh + 7], '#38bdf8', 5.2);
    } else if (kart.boostTimer > 0 || kart.rocketTimer > 0) {
      drawWorldLine(ctx, cam, [ex - fx * 6, ey - fy * 6, eh + 4], [ex - fx * 22, ey - fy * 22, eh + 6], '#ffd54f', 6.0);
    }
  }

  // 5. Rear Spoiler Wing (raised racing wing with twin dark struts, saturated color!)
  const spX = kart.x - fx * 18, spY = kart.y - fy * 18;
  drawWorldLine(ctx, cam, [spX - rx * 10, spY - ry * 10, baseH + 16], [spX - rx * 10, spY - ry * 10, baseH + 26], '#1e293b', 3.0);
  drawWorldLine(ctx, cam, [spX + rx * 10, spY + ry * 10, baseH + 16], [spX + rx * 10, spY + ry * 10, baseH + 26], '#1e293b', 3.0);
  drawBox3D(ctx, cam, [spX, spY, baseH + 27], [fx, fy], [rx, ry], 8, 30, 3.8, {
    main: accent,
    top: accent,
    back: body,
    side: nose,
  }, kartStroke, 1.1);

  // 6. Unique Ingredient Topping on the front/rear deck (compact & saturated so it never washes out body)
  const tp = kart.kartDef.topping;
  if (tp === 'tofu') {
    drawBox3D(ctx, cam, [kart.x + fx * 8, kart.y + fy * 8, baseH + 19.5], [fx, fy], [rx, ry], 8, 10, 5.5, { main: '#e6c98e', top: '#f3dfb2' }, '#5c3a14', 0.9);
  } else if (tp === 'spam') {
    drawBox3D(ctx, cam, [kart.x + fx * 8, kart.y + fy * 8, baseH + 19.5], [fx, fy], [rx, ry], 8, 11, 5.5, { main: '#db2777', top: '#ec4899' }, '#500724', 0.9);
  } else if (tp === 'melon') {
    drawBox3D(ctx, cam, [kart.x + fx * 8, kart.y + fy * 8, baseH + 19.5], [fx, fy], [rx, ry], 8, 11, 5.5, { main: '#16a34a', top: '#22c55e' }, '#052e16', 0.9);
  } else if (tp === 'pot' || tp === 'egg' || tp === 'garlic' || tp === 'beef') {
    drawSphere3D(ctx, cam, kart.x + fx * 12, kart.y + fy * 12, baseH + 18, 5.2, nose, '#fffef0');
  } else if (tp === 'lotus' || tp === 'shrimp') {
    drawSphere3D(ctx, cam, kart.x + fx * 13, kart.y + fy * 13, baseH + 18, 4.8, '#f59e0b', '#ffffff');
  }

  // 7. Driver Torso + Shaded Sphere Helmet + Visor!
  drawBox3D(ctx, cam, [kart.x - fx * 2, kart.y - fy * 2, baseH + 22], [fx, fy], [rx, ry], 13, 15, 11, {
    main: helmet,
    top: helmet,
    back: helmet,
    side: helmet,
  }, kartStroke, 1.05);

  const head = drawSphere3D(ctx, cam, kart.x - fx * 2, kart.y - fy * 2, baseH + 34, 10.5, helmet, '#ffffff');
  if (head) {
    // Show visor when viewed from front; racing stripe + badge when viewed from chase-cam behind!
    if (camDotFront > 0) {
      const vPt = cam.project(kart.x + fx * 5, kart.y + fy * 5, baseH + 34);
      if (vPt) {
        ctx.beginPath();
        ctx.ellipse(vPt[0], vPt[1], Math.max(2, head.sr * 0.56), Math.max(1.5, head.sr * 0.25), 0, 0, Math.PI * 2);
        ctx.fillStyle = kart.racer.visorColor || '#1e293b';
        ctx.fill();
      }
    } else if (head.sr > 7) {
      // Crisp helmet racing stripe + Chinese character badge on rear
      ctx.fillStyle = accent;
      ctx.fillRect(head.sx - head.sr * 0.16, head.sy - head.sr * 0.88, head.sr * 0.32, head.sr * 1.4);
      if (head.sr > 14 && kart.racer.badge) {
        ctx.font = `900 ${Math.round(clamp(head.sr * 0.58, 9, 20))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#240b03';
        ctx.fillText(kart.racer.badge, head.sx, head.sy + head.sr * 0.05);
      }
    }
  }

  // 8. Active 3D Aura Effects (Cilantro/Jujube Shield, Ice Coolant, Boil Warning!)
  if (kart.shieldTimer > 0) {
    const leafCol = kart.shieldCharges >= 2 ? '#fbbf24' : '#22c55e';
    for (let li = 0; li < 4; li++) {
      const a = raceTime * 5 + (li / 4) * Math.PI * 2;
      drawSphere3D(ctx, cam, kart.x + Math.cos(a) * 32, kart.y + Math.sin(a) * 32, baseH + 22 + Math.sin(a * 2) * 5, 5.2, leafCol, '#ffffff');
    }
  }
  if (kart.coolantTimer > 0 || kart.spongeTimer > 0) {
    const cp = cam.project(kart.x, kart.y, baseH + 24);
    if (cp) {
      const sr = (34 * cam.focal) / cp[2];
      ctx.beginPath();
      ctx.arc(cp[0], cp[1], sr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  if (kart.isCoolingByDrift && kart.speed > 90) {
    // Bold bright blue cooling ring under tires while drifting!
    const ringPts = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ringPts.push([kart.x + Math.cos(a) * 33, kart.y + Math.sin(a) * 33, baseH + 5]);
    }
    drawWorldPoly(ctx, cam, ringPts, 'rgba(56,189,248,0.28)', '#7dd3fc', 2.4);
  }
  if (kart.heat >= 70 || kart.boilOverTimer > 0) {
    const cp = cam.project(kart.x, kart.y, baseH + 26);
    if (cp) {
      const sr = ((kart.boilOverTimer > 0 ? 44 : 36) * cam.focal) / cp[2];
      ctx.beginPath();
      ctx.arc(cp[0], cp[1], sr, 0, Math.PI * 2);
      ctx.strokeStyle = kart.boilOverTimer > 0 ? 'rgba(255,23,68,0.92)' : 'rgba(255,140,40,0.72)';
      ctx.lineWidth = Math.max(2, 3.5);
      ctx.stroke();
    }
  }

  // 9. Clean floating rival rank tag (small, crisp)
  if (showTag && !kart.isPlayer && head && head.zc < 850) {
    const ty = head.sy - head.sr - 14;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    const label = `${kart.rank} ${kart.racer.nameZh}`;
    const tw = Math.max(40, ctx.measureText(label).width + 12);
    ctx.fillStyle = 'rgba(38, 16, 8, 0.78)';
    ctx.fillRect(head.sx - tw * 0.5, ty - 10, tw, 18);
    ctx.fillStyle = kart.rank <= 3 ? '#ffd54f' : '#fff8e1';
    ctx.fillText(label, head.sx, ty + 3);
  }

  ctx.restore();
}

/** 3D Rotating Golden ? Item Crate! */
function drawItemBox3D(ctx, cam, box, raceTime) {
  const bob = 18 + Math.sin(raceTime * 3.8 + box.bobPhase) * 7;
  const yaw = raceTime * 1.9 + box.bobPhase;
  const fx = Math.cos(yaw), fy = Math.sin(yaw);
  const rx = -fy, ry = fx;
  // Shadow ring on road
  const sp = cam.project(box.x, box.y, 5);
  if (sp) {
    const sr = Math.max(3, (18 * cam.focal) / sp[2]);
    ctx.beginPath();
    ctx.ellipse(sp[0], sp[1], sr, sr * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 202, 40, 0.36)';
    ctx.fill();
  }
  drawBox3D(ctx, cam, [box.x, box.y, bob], [fx, fy], [rx, ry], 22, 22, 22, {
    main: '#ff9800',
    top: '#fff59d',
    front: '#ffca28',
    side: '#f57c00',
    back: '#ff7043',
  }, '#3e1204', 1.4);
  const cp = cam.project(box.x, box.y, bob + 2);
  if (cp && cp[2] < 1200) {
    const fsz = clamp((cam.focal / cp[2]) * 18, 9, 28);
    ctx.font = `900 ${Math.round(fsz)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3e1204';
    ctx.lineWidth = Math.max(1.5, fsz * 0.16);
    ctx.strokeText('?', cp[0], cp[1]);
    ctx.fillText('?', cp[0], cp[1]);
  }
}

/** 3D Ingredient Props lining the cauldron: chilies, peppercorns, bamboo skewers, Chongqing lanterns, mushrooms, lotus! */
function drawProp3D(ctx, cam, prop, raceTime) {
  const { x, y, kind, scale, angle, phase } = prop;
  const fx = Math.cos(angle), fy = Math.sin(angle);
  const rx = -fy, ry = fx;
  const s = scale || 1;

  if (kind === 'chili3d') {
    // Giant glossy curved red chili pepper arching upward from the soup!
    const p0 = [x, y, 2];
    const p1 = [x + fx * 14 * s, y + fy * 14 * s, 26 * s];
    const p2 = [x + fx * 30 * s, y + fy * 30 * s, 46 * s];
    const p3 = [x + fx * 42 * s, y + fy * 42 * s, 56 * s];
    drawWorldLine(ctx, cam, p0, p1, '#dc2626', clamp(14 * s * (cam.focal / Math.max(120, cam.toCam(x, y, 2)[2])), 3, 28));
    drawWorldLine(ctx, cam, p1, p2, '#ef4444', clamp(10 * s * (cam.focal / Math.max(120, cam.toCam(x, y, 26)[2])), 2.5, 22));
    drawWorldLine(ctx, cam, p2, p3, '#ff6b35', clamp(6 * s * (cam.focal / Math.max(120, cam.toCam(x, y, 46)[2])), 2, 14));
    // Bright green stem
    drawWorldLine(ctx, cam, p0, [x - fx * 10 * s, y - fy * 10 * s, 12 * s], '#16a34a', 4);
  } else if (kind === 'peppercorn3d') {
    drawSphere3D(ctx, cam, x, y, 10 * s, 11 * s, '#6b21a8', '#f3e8ff');
    drawSphere3D(ctx, cam, x + fx * 14 * s, y + fy * 14 * s, 8 * s, 8.5 * s, '#7e22ce', '#fae8ff');
    drawSphere3D(ctx, cam, x - rx * 12 * s, y - ry * 12 * s, 9 * s, 9 * s, '#581c87', '#e9d5ff');
  } else if (kind === 'skewer3d') {
    // Tall angled bamboo skewer pole with meatball, tofu cube & red chili disc!
    const tx = x + fx * 16 * s, ty = y + fy * 16 * s;
    drawWorldLine(ctx, cam, [x, y, 0], [tx, ty, 108 * s], '#deb887', clamp(4, 2, 7));
    drawSphere3D(ctx, cam, x + fx * 5 * s, y + fy * 5 * s, 32 * s, 11 * s, '#c2410c', '#fed7aa');
    drawBox3D(ctx, cam, [x + fx * 9 * s, y + fy * 9 * s, 56 * s], [fx, fy], [rx, ry], 16 * s, 16 * s, 15 * s, { main: '#fef3c7', side: '#fde68a' }, '#78350f', 1.0);
    drawSphere3D(ctx, cam, x + fx * 13 * s, y + fy * 13 * s, 80 * s, 10 * s, '#dc2626', '#fecaca');
  } else if (kind === 'lantern3d' || kind === 'rimLantern') {
    const hPole = kind === 'rimLantern' ? 195 * s : 138 * s;
    const sway = Math.sin(raceTime * 2.2 + phase) * 5;
    const topX = x + fx * 18 + sway, topY = y + fy * 18;
    // Tall lacquered pole
    drawWorldLine(ctx, cam, [x, y, kind === 'rimLantern' ? 92 : 0], [x, y, hPole], '#78350f', 4.5);
    drawWorldLine(ctx, cam, [x, y, hPole], [topX, topY, hPole - 4], '#d97706', 3.5);
    // Swaying crimson Chongqing lantern + golden glow + tassel!
    const lan = drawSphere3D(ctx, cam, topX, topY, hPole - 28, (kind === 'rimLantern' ? 22 : 18) * s, '#ff2d20', '#ffe082');
    if (lan) {
      ctx.beginPath();
      ctx.arc(lan.sx, lan.sy, lan.sr * 1.45, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 196, 61, 0.20)';
      ctx.fill();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = Math.max(1.5, lan.sr * 0.14);
      ctx.beginPath();
      ctx.moveTo(lan.sx - lan.sr * 0.75, lan.sy);
      ctx.lineTo(lan.sx + lan.sr * 0.75, lan.sy);
      ctx.stroke();
    }
    drawWorldLine(ctx, cam, [topX, topY, hPole - 46], [topX + sway * 0.5, topY, hPole - 68], '#ffd54f', 2.6);
  } else if (kind === 'mushroom3d') {
    drawWorldLine(ctx, cam, [x, y, 0], [x, y, 28 * s], '#fef3c7', 7);
    drawSphere3D(ctx, cam, x, y, 32 * s, 18 * s, '#b45309', '#fef3c7');
  } else if (kind === 'lotus3d') {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pts.push([x + Math.cos(a) * 20 * s, y + Math.sin(a) * 20 * s, 14 * s + Math.sin(a) * 14 * s]);
    }
    drawWorldPoly(ctx, cam, pts, '#fef3c7', '#b45309', 1.4);
  }
}

/** 3D Projectiles, Hazards, Shockwaves & Tethers! */
function drawProjectile3D(ctx, cam, p) {
  if (p.kind === 'corn') {
    drawBox3D(ctx, cam, [p.x, p.y, 16], [Math.cos(p.spin), Math.sin(p.spin)], [-Math.sin(p.spin), Math.cos(p.spin)], 16, 30, 16, { main: '#facc15', top: '#fef08a' }, '#713f12', 1.2);
  } else if (p.kind === 'lotus') {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + p.spin;
      pts.push([p.x + Math.cos(a) * 18, p.y + Math.sin(a) * 18, 16]);
    }
    drawWorldPoly(ctx, cam, pts, '#fdba74', '#7c2d12', 1.6);
  } else {
    drawSphere3D(ctx, cam, p.x, p.y, 16, p.radius * 0.92, p.color, '#ffffff');
  }
}

function drawHazard3D(ctx, cam, h, raceTime) {
  if (h.kind === 'tofu') {
    drawBox3D(ctx, cam, [h.x, h.y, 13], [1, 0], [0, 1], 24, 24, 20, { main: '#fffbeb', side: '#fef3c7' }, '#92400e', 1.2);
  } else if (h.kind === 'anise') {
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + raceTime * 3;
      const r = i % 2 === 0 ? 24 : 10;
      pts.push([h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, 10]);
    }
    drawWorldPoly(ctx, cam, pts, '#92400e', '#ffd54f', 1.4);
  } else if (h.kind === 'vermicelli') {
    drawBox3D(ctx, cam, [h.x, h.y, 8], [1, 0], [0, 1], 28, 10, 8, { main: '#f8fafc', top: '#e2e8f0' }, '#64748b', 1.0);
  } else {
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([h.x + Math.cos(a) * h.radius, h.y + Math.sin(a) * h.radius, 5.5]);
    }
    drawWorldPoly(ctx, cam, pts, h.kind === 'oil' ? '#78350f' : h.color, 'rgba(255,230,180,0.65)', 1.2);
  }
}

/** Main 3D render entry point matching render-pot.js signature. */
export function create3DRenderer() {
  function renderWorld(ctx, width, height, world, cameraMode = 'follow') {
    const { track, karts, playerKart, raceTime } = world;
    const swapped = world.yinYangSwapTimer > 0;

    // Choose dramatic chase camera position & target!
    const pAngle = playerKart.angle;
    const fx = Math.cos(pAngle), fy = Math.sin(pAngle);
    const rx = -fy, ry = fx;

    let camPos, tgtPos, fovScale = 0.88;
    if (cameraMode === 'cover') {
      // Heroic dramatic 3/4 chase camera! Player kart HUGE in lower-center, road + rivals + skyline soaring above!
      const sideBias = 34;
      camPos = [playerKart.x - fx * 158 + rx * sideBias, playerKart.y - fy * 158 + ry * sideBias, 66];
      tgtPos = [playerKart.x + fx * 185 - rx * 10, playerKart.y + fy * 185 - ry * 10, 44];
      fovScale = 0.90;
    } else if (cameraMode === 'items-wide') {
      camPos = [playerKart.x - fx * 204 + rx * 26, playerKart.y - fy * 204 + ry * 26, 94];
      tgtPos = [playerKart.x + fx * 175, playerKart.y + fy * 175, 40];
      fovScale = 0.84;
    } else if (cameraMode === 'drift-hero') {
      // Low dramatic sweep beside the rear quarter showcasing cooling steam clouds & red/clear broth horizon!
      const dSide = (playerKart.driftDir || 1) * -42;
      camPos = [playerKart.x - fx * 152 + rx * dSide, playerKart.y - fy * 152 + ry * dSide, 62];
      tgtPos = [playerKart.x + fx * 180, playerKart.y + fy * 180, 40];
      fovScale = 0.88;
    } else {
      // Smooth dynamic chase camera that pulls slightly back & lags gently during drifts!
      const spdBoost = Math.min(24, (playerKart.speed / 440) * 24);
      const driftSwing = playerKart.drifting ? (playerKart.driftDir || 0) * -28 : 0;
      camPos = [playerKart.x - fx * (174 + spdBoost) + rx * driftSwing, playerKart.y - fy * (174 + spdBoost) + ry * driftSwing, 76];
      tgtPos = [playerKart.x + fx * 170, playerKart.y + fy * 170, 38];
      fovScale = 0.86;
    }

    const cam = makeCamera(camPos, tgtPos, width, height, fovScale);

    // 1. Bright Chongqing sky gradient, sun, clouds, mountains & skyline silhouettes
    drawSkyAndBackdrop(ctx, cam, track.def, raceTime);

    // 2. Shimmering radial broth lake, boiling bubbles & extruded metallic cauldron rim walls
    drawBrothAndCauldron(ctx, cam, track, raceTime, swapped);

    // 3. Spline-built 3D road ribbon, curbs, boost pads & real shortcut bridges
    drawTrackAndShortcuts(ctx, cam, track, raceTime, swapped);

    // 4. Ground shockwaves & glowing grapple/lash tethers
    for (const sw of world.shockwaves) {
      const alpha = clamp(sw.life / sw.maxLife, 0, 1);
      const pts = [];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        pts.push([sw.x + Math.cos(a) * sw.r, sw.y + Math.sin(a) * sw.r, 8]);
      }
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      drawWorldPoly(ctx, cam, pts, null, sw.color, 4);
      ctx.restore();
    }
    for (const te of world.tethers) {
      drawWorldLine(ctx, cam, [te.x1, te.y1, 22], [te.x2, te.y2, 22], te.color, 5);
    }

    // 5. Depth-sorted 3D entities: start gantry, props, hazards, ? crates, projectiles & karts!
    const drawList = [];
    const gs = track.samples[0];
    const gCam = cam.toCam(gs.x, gs.y, 40);
    if (gCam[2] > -80 && gCam[2] < 2000) drawList.push({ kind: 'gantry', zc: gCam[2] });

    for (const prop of track.props3d || []) {
      const c = cam.toCam(prop.x, prop.y, 20);
      if (c[2] < 10 || c[2] > 2100) continue;
      drawList.push({ kind: 'prop', zc: c[2], ref: prop });
    }
    for (const h of world.hazards) {
      const c = cam.toCam(h.x, h.y, 10);
      if (c[2] < 10 || c[2] > 1800) continue;
      drawList.push({ kind: 'hazard', zc: c[2], ref: h });
    }
    if (world.mode !== 'time-trial') {
      for (const box of track.itemBoxes) {
        if (box.respawn > 0) continue;
        const c = cam.toCam(box.x, box.y, 18);
        if (c[2] < 10 || c[2] > 1750) continue;
        drawList.push({ kind: 'box', zc: c[2], ref: box });
      }
    }
    for (const p of world.projectiles) {
      const c = cam.toCam(p.x, p.y, 16);
      if (c[2] < 10 || c[2] > 1700) continue;
      drawList.push({ kind: 'proj', zc: c[2], ref: p });
    }
    for (const k of karts) {
      if (k.eliminated) continue;
      const c = cam.toCam(k.x, k.y, 16);
      if (c[2] < 10 || c[2] > 2200) continue;
      drawList.push({ kind: 'kart', zc: c[2], ref: k });
    }
    // Volumetric rising steam / sparks particles sorted by depth (thinned & kept clear of lens)!
    let totalSteam = 0;
    for (const pt of world.particles) {
      if (pt.kind === 'steam') totalSteam++;
    }
    const steamStride = Math.max(3, Math.ceil(totalSteam / 16));
    let steamSeen = 0;
    for (const pt of world.particles) {
      const isSteam = pt.kind === 'steam';
      if (isSteam && (steamSeen++ % steamStride) !== 0) continue;
      const lift = isSteam ? (1 - clamp(pt.life / pt.maxLife, 0, 1)) * 42 + 12 : 16;
      const c = cam.toCam(pt.x, pt.y, lift);
      if (c[2] < (isSteam ? 85 : 16) || c[2] > 1400) continue;
      drawList.push({ kind: 'particle', zc: c[2], ref: pt, lift });
    }

    drawList.sort((a, b) => b.zc - a.zc);

    const showTags = cameraMode !== 'cover';
    for (const item of drawList) {
      switch (item.kind) {
        case 'gantry':
          drawStartGantry3D(ctx, cam, track);
          break;
        case 'prop':
          drawProp3D(ctx, cam, item.ref, raceTime);
          break;
        case 'hazard':
          drawHazard3D(ctx, cam, item.ref, raceTime);
          break;
        case 'box':
          drawItemBox3D(ctx, cam, item.ref, raceTime);
          break;
        case 'proj':
          drawProjectile3D(ctx, cam, item.ref);
          break;
        case 'kart':
          drawKart3D(ctx, cam, item.ref, raceTime, showTags);
          break;
        case 'particle': {
          const pt = item.ref;
          const sp = cam.project(pt.x, pt.y, item.lift);
          if (!sp) break;
          const a = clamp(pt.life / pt.maxLife, 0, 1);
          const isSteam = pt.kind === 'steam';
          ctx.save();
          if (isSteam) {
            const nearFade = clamp((sp[2] - 85) / 90, 0, 1);
            const pr = clamp((pt.size * 0.36 * cam.focal) / sp[2], 1.5, 18);
            const baseCol = pt.color || '#ffffff';
            const [cr, cg, cb] = parseHex(baseCol);
            const alpha = a * 0.24 * nearFade;
            const sg = ctx.createRadialGradient(sp[0], sp[1], pr * 0.1, sp[0], sp[1], pr);
            sg.addColorStop(0, `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`);
            sg.addColorStop(0.55, `rgba(${cr},${cg},${cb},${(alpha * 0.45).toFixed(3)})`);
            sg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(sp[0], sp[1], pr, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const pr = clamp((pt.size * 0.48 * cam.focal) / sp[2], 1.2, 10);
            ctx.globalAlpha = a * 0.78;
            ctx.beginPath();
            ctx.arc(sp[0], sp[1], pr, 0, Math.PI * 2);
            ctx.fillStyle = pt.color || '#ffffff';
            ctx.fill();
          }
          ctx.restore();
          break;
        }
      }
    }

    // 6. Subtle bright ambient rising cauldron steam + boiling heat rim glow!
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const sx = ((i * 230 + raceTime * 22) % (width + 180)) - 90;
      const sy = cam.horizonY + 12 + (i % 3) * 18;
      const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 92);
      sg.addColorStop(0, 'rgba(255,255,255,0.22)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 92, sy - 92, 184, 184);
    }
    // Speed lines on screen edges during boost or rocket!
    if (playerKart.boostTimer > 0 || playerKart.speed > 410) {
      const cx = width * 0.5, cy = height * 0.5;
      ctx.strokeStyle = playerKart.isCoolingByDrift ? 'rgba(125,211,252,0.5)' : 'rgba(255,244,180,0.45)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + (raceTime * 1.4);
        const r0 = Math.min(width, height) * 0.40;
        const r1 = Math.max(width, height) * 0.72;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    // Boiling heat warning rim pulse (bright fiery orange, never dark!)
    const heatLv = getHeatLevel(playerKart.heat, playerKart.boilOverTimer);
    if (heatLv.index >= 2) {
      const pulse = 0.55 + 0.45 * Math.sin(raceTime * 12);
      const maxR = Math.hypot(width, height) * 0.6;
      const vg = ctx.createRadialGradient(width * 0.5, height * 0.5, maxR * 0.5, width * 0.5, height * 0.5, maxR);
      vg.addColorStop(0, 'rgba(255,100,20,0)');
      vg.addColorStop(1, `rgba(255,52,20,${(heatLv.index === 3 ? 0.34 : 0.18) * pulse})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  return { renderWorld };
}
