// Bright, Saturated Pseudo-3D Canvas Renderer (v2) for HOTPOT GP 麻辣大奖赛
// Tilted isometric-perspective camera, extruded 3D bronze hotpot cauldron & brass dividers,
// slice-extruded 3D ingredient karts with spherical driver helmets, 3D hovering item crates,
// animated chili-oil sheen, glossy boiling bubbles, additive rising steam columns & warm studio lighting.

import { getHeatLevel } from './heat-system.js';

const shadeCache = new Map();

function parseHex(hex) {
  const h = (hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function shadeHex(hex, factor) {
  const key = `${hex}_${factor}`;
  const hit = shadeCache.get(key);
  if (hit) return hit;
  const [r, g, b] = parseHex(hex);
  let out;
  if (factor <= 1) {
    out = `rgb(${Math.round(r * factor)},${Math.round(g * factor)},${Math.round(b * factor)})`;
  } else {
    const t = Math.min(1, factor - 1);
    out = `rgb(${Math.round(r + (255 - r) * t)},${Math.round(g + (250 - g) * t)},${Math.round(b + (240 - b) * t)})`;
  }
  shadeCache.set(key, out);
  return out;
}

function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, r, stroke, lw) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function stroke3DBar(ctx, x1, y1, x2, y2, wallCol, midCol, hiCol, wOuter, wMid, wHi) {
  // Cast shadow on broth surface (light from top-left)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1 + 12, y1 + 18);
  ctx.lineTo(x2 + 12, y2 + 18);
  ctx.strokeStyle = 'rgba(42, 14, 4, 0.34)';
  ctx.lineWidth = wOuter + 6;
  ctx.stroke();

  // Extruded vertical wall side of brass divider
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 10);
  ctx.lineTo(x2, y2 + 10);
  ctx.strokeStyle = wallCol;
  ctx.lineWidth = wOuter;
  ctx.stroke();

  // Top metallic ridge
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = wallCol;
  ctx.lineWidth = wOuter;
  ctx.stroke();
  ctx.strokeStyle = midCol;
  ctx.lineWidth = wMid;
  ctx.stroke();
  if (hiCol) {
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 3);
    ctx.lineTo(x2, y2 - 3);
    ctx.strokeStyle = hiCol;
    ctx.lineWidth = wHi;
    ctx.stroke();
  }
  ctx.restore();
}

function stroke3DRing(ctx, cx, cy, r, wallCol, midCol, hiCol, wOuter, wMid, wHi) {
  ctx.save();
  ring(ctx, cx + 10, cy + 16, r, 'rgba(42, 14, 4, 0.30)', wOuter + 4);
  ring(ctx, cx, cy + 9, r, wallCol, wOuter);
  ring(ctx, cx, cy, r, wallCol, wOuter);
  ring(ctx, cx, cy, r, midCol, wMid);
  if (hiCol) ring(ctx, cx, cy - 3, r, hiCol, wHi);
  ctx.restore();
}

/** Pre-render static pot broth texture + 3D extruded brass dividers onto an offscreen canvas. */
export function buildPotSurfaceCache(trackDef, swapped = false) {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const potR = trackDef.potRadius;
  const scale = (size * 0.46) / potR;
  const theme = trackDef.theme;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rDeep = parseHex(theme.redDeep), rBright = parseHex(theme.redBright);
  const cDeep = parseHex(theme.clearDeep), cBright = parseHex(theme.clearBright);

  const step = 4;
  for (let py = 0; py < size; py += step) {
    const wy = (py - cy) / scale;
    for (let px = 0; px < size; px += step) {
      const wx = (px - cx) / scale;
      const dist = Math.hypot(wx, wy);
      if (dist > potR + 14) continue;
      let soup = trackDef.soupAt(wx, wy);
      if (swapped) soup = soup === 'red' ? 'clear' : soup === 'clear' ? 'red' : soup;

      const swirlA = Math.sin(wx * 0.014 + wy * 0.011) * Math.cos(wx * 0.008 - wy * 0.016);
      const swirlB = Math.sin((wx - wy) * 0.022 + swirlA * 1.4);
      const wave = 0.5 + 0.34 * swirlA + 0.16 * swirlB;
      // Subtle top-left overhead illumination gradient across the liquid bowl
      const dirLight = Math.max(-0.18, Math.min(0.22, (-wx * 0.45 - wy * 0.75) / potR * 0.28));
      const bowlDepth = (1 - Math.min(1, dist / potR)) * 0.24;
      const mix = Math.max(0, Math.min(1, 0.26 + 0.48 * wave + bowlDepth + dirLight));

      const base = soup === 'red' ? rDeep : cDeep;
      const hi = soup === 'red' ? rBright : cBright;
      let r = base[0] + (hi[0] - base[0]) * mix;
      let g = base[1] + (hi[1] - base[1]) * mix;
      let b = base[2] + (hi[2] - base[2]) * mix;

      // Glossy chili-oil marbling shimmer on red soup
      if (soup === 'red' && swirlB > 0.72) {
        const oil = (swirlB - 0.72) / 0.28;
        r += (255 - r) * oil * 0.38;
        g += (208 - g) * oil * 0.34;
        b += (92 - b) * oil * 0.22;
      }

      const ri = Math.min(255, Math.max(0, Math.round(r)));
      const gi = Math.min(255, Math.max(0, Math.round(g)));
      const bi = Math.min(255, Math.max(0, Math.round(b)));
      for (let dy = 0; dy < step && py + dy < size; dy++) {
        for (let dx = 0; dx < step && px + dx < size; dx++) {
          const idx = ((py + dy) * size + (px + dx)) * 4;
          data[idx] = ri; data[idx + 1] = gi; data[idx + 2] = bi; data[idx + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Pot-specific 3D metallic brass dividers baked onto cached surface
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, potR - 6, 0, Math.PI * 2);
  ctx.clip();

  if (trackDef.potType === 'yinyang') {
    const traceSCurve = (ox, oy) => {
      ctx.beginPath();
      for (let y = -potR; y <= potR; y += 16) {
        const x = Math.sin((y / 1040) * Math.PI) * 340;
        if (y === -potR) ctx.moveTo(x + ox, y + oy);
        else ctx.lineTo(x + ox, y + oy);
      }
    };
    traceSCurve(12, 18);
    ctx.strokeStyle = 'rgba(42, 14, 4, 0.32)'; ctx.lineWidth = 38; ctx.stroke();
    traceSCurve(0, 11);
    ctx.strokeStyle = '#5c2d08'; ctx.lineWidth = 34; ctx.stroke();
    traceSCurve(0, 0);
    ctx.strokeStyle = '#78420c'; ctx.lineWidth = 32; ctx.stroke();
    ctx.strokeStyle = theme.divider; ctx.lineWidth = 20; ctx.stroke();
    traceSCurve(-2, -4);
    ctx.strokeStyle = '#fff6cc'; ctx.lineWidth = 6; ctx.stroke();

    for (const ey of [-1040 * 0.48, 1040 * 0.48]) {
      stroke3DRing(ctx, 0, ey, 220, '#6a3609', theme.divider, '#fff5c4', 24, 14, 4);
    }
  } else if (trackDef.potType === 'ninegrid') {
    ctx.lineCap = 'round';
    for (const pos of [-340, 340]) {
      stroke3DBar(ctx, pos, -potR, pos, potR, '#5c2d08', theme.divider, '#fff6c2', 36, 22, 6);
      stroke3DBar(ctx, -potR, pos, potR, pos, '#5c2d08', theme.divider, '#fff6c2', 36, 22, 6);
    }
    // Gleaming brass junction caps at the 4 grid crossings
    for (const gx of [-340, 340]) {
      for (const gy of [-340, 340]) {
        disc(ctx, gx + 4, gy + 8, 22, '#5c2d08');
        disc(ctx, gx, gy, 21, theme.divider);
        disc(ctx, gx - 5, gy - 5, 7, '#fff9db');
      }
    }
  } else if (trackDef.potType === 'skewer') {
    for (let y = -840; y <= 840; y += 360) {
      stroke3DBar(ctx, -potR, y, potR, y, '#6b3e16', '#f3c677', '#fff4d6', 22, 11, 3.5);
    }
  } else if (trackDef.potType === 'factory') {
    for (const x of [-540, 540]) {
      stroke3DBar(ctx, x, -potR, x, potR, '#5c2808', '#fbbf24', '#fef3c7', 30, 15, 4.5);
    }
  } else if (trackDef.potType === 'lantern') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      stroke3DBar(ctx, Math.cos(a) * 420, Math.sin(a) * 420, Math.cos(a) * potR, Math.sin(a) * potR, '#7c2408', '#ffd43b', '#fff9db', 24, 11, 3.5);
    }
    stroke3DRing(ctx, 0, 0, 420, '#7c2408', '#ffd43b', '#fff9db', 22, 12, 4);
  }

  ctx.restore();
  return { canvas, scale, size };
}

function draw3DSauceBowl(ctx, bx, by, sauceCol) {
  const r = 108;
  const bowlH = 44;
  ctx.save();
  // Grounded soft shadow on tabletop
  const sh = ctx.createRadialGradient(bx + 16, by + bowlH + 14, r * 0.2, bx + 16, by + bowlH + 14, r * 1.28);
  sh.addColorStop(0, 'rgba(38, 16, 4, 0.36)');
  sh.addColorStop(0.7, 'rgba(38, 16, 4, 0.14)');
  sh.addColorStop(1, 'rgba(38, 16, 4, 0)');
  disc(ctx, bx + 16, by + bowlH + 14, r * 1.28, sh);

  // Extruded porcelain bowl outer wall (tapered bottom cylinder)
  const wallGrad = ctx.createLinearGradient(bx - r, by, bx + r, by);
  wallGrad.addColorStop(0, '#e8d8c3');
  wallGrad.addColorStop(0.28, '#fffdf9');
  wallGrad.addColorStop(0.72, '#e2cdb2');
  wallGrad.addColorStop(1, '#b89a78');
  ctx.fillStyle = wallGrad;
  ctx.beginPath();
  ctx.arc(bx, by, r, Math.PI, 0, true);
  ctx.lineTo(bx + r * 0.84, by + bowlH);
  ctx.arc(bx, by + bowlH, r * 0.84, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(138, 72, 28, 0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Decorative ceramic stripe around outer wall
  ctx.strokeStyle = '#c2410c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(bx, by + bowlH * 0.42, r * 0.92, 0.15, Math.PI - 0.15);
  ctx.stroke();

  // Top porcelain rim
  disc(ctx, bx, by, r, '#fffaf2');
  ring(ctx, bx, by, r - 2, '#c2410c', 8);

  // Recessed inner bowl wall shadow
  const innerWall = ctx.createLinearGradient(bx, by - r * 0.84, bx, by + r * 0.84);
  innerWall.addColorStop(0, '#d8c3a5');
  innerWall.addColorStop(0.4, '#f5ebd8');
  innerWall.addColorStop(1, '#fffdf9');
  disc(ctx, bx, by, r * 0.84, innerWall);

  // Glossy liquid dipping sauce
  const sGrad = ctx.createRadialGradient(bx - 18, by - 16, 8, bx, by, r * 0.76);
  sGrad.addColorStop(0, shadeHex(sauceCol, 1.32));
  sGrad.addColorStop(0.65, sauceCol);
  sGrad.addColorStop(1, shadeHex(sauceCol, 0.68));
  disc(ctx, bx, by + 5, r * 0.74, sGrad);

  // Crisp glossy liquid specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.beginPath();
  ctx.ellipse(bx - 24, by - 16, 22, 11, -0.45, 0, Math.PI * 2);
  ctx.fill();
  disc(ctx, bx - 4, by - 32, 6, 'rgba(255, 255, 255, 0.65)');
  ctx.restore();
}

function drawTableBackground(ctx, trackDef, time) {
  const { theme, potRadius: potR } = trackDef;
  ctx.fillStyle = theme.tableBg;
  ctx.fillRect(-3800, -3800, 7600, 7600);

  // Subtle radial tabletop lighting from overhead lamp
  const tblLight = ctx.createRadialGradient(-220, -340, 200, 0, 0, potR + 1350);
  tblLight.addColorStop(0, 'rgba(255, 252, 235, 0.34)');
  tblLight.addColorStop(0.55, 'rgba(255, 240, 210, 0.08)');
  tblLight.addColorStop(1, 'rgba(60, 24, 6, 0.22)');
  ctx.fillStyle = tblLight;
  ctx.fillRect(-3800, -3800, 7600, 7600);

  // Lazy-Susan bevelled wood table rings
  for (let r = potR + 180; r <= potR + 980; r += 200) {
    ring(ctx, 0, 14, r, 'rgba(255, 252, 240, 0.32)', 6);
    ring(ctx, 0, 0, r, theme.tableAccent, 18);
  }

  // Giant festive 3D chopsticks resting on tabletop (top-right)
  ctx.save();
  ctx.translate(potR + 180, -potR * 0.66);
  ctx.rotate(0.46);
  for (const off of [-24, 24]) {
    // Tabletop cast shadow
    ctx.fillStyle = 'rgba(36, 14, 4, 0.28)';
    ctx.fillRect(-22, off + 10, 540, 18);
    // Lower dark wood side wall
    ctx.fillStyle = '#3b1803';
    ctx.fillRect(-30, off - 3, 540, 18);
    // Top lacquered wood face
    const chopGrad = ctx.createLinearGradient(-30, off - 10, -30, off + 8);
    chopGrad.addColorStop(0, '#8d4110');
    chopGrad.addColorStop(0.45, '#5d2906');
    chopGrad.addColorStop(1, '#3b1803');
    ctx.fillStyle = chopGrad;
    ctx.fillRect(-30, off - 10, 540, 16);
    // Gold tip band
    const goldGrad = ctx.createLinearGradient(420, off - 10, 420, off + 8);
    goldGrad.addColorStop(0, '#fff3b0');
    goldGrad.addColorStop(0.5, '#e0a93e');
    goldGrad.addColorStop(1, '#8c540e');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(420, off - 10, 78, 16);
    // Glossy specular ridge
    ctx.fillStyle = 'rgba(255, 248, 220, 0.42)';
    ctx.fillRect(-26, off - 8, 520, 3.5);
  }
  ctx.restore();

  // Three 3D Ceramic Dipping Sauce Bowls on table
  draw3DSauceBowl(ctx, -potR - 220, -potR * 0.46, '#f59e0b');
  draw3DSauceBowl(ctx, potR + 225, potR * 0.46, '#ef4444');
  draw3DSauceBowl(ctx, -potR - 210, potR * 0.48, '#22c55e');
}

/** Draw the grounded pot shadow, burner glow, extruded 3D cauldron belly & shaded handles. */
function drawPotCauldronBase(ctx, trackDef, time, tiltY) {
  const { potRadius: potR, theme } = trackDef;
  const rOuter = potR + 58;
  const wallH = Math.round(188 / tiltY);
  const rBase = potR + 12;

  // Soft layered tabletop drop shadow underneath the heavy cauldron
  const shY = wallH + 34;
  const potShadow = ctx.createRadialGradient(22, shY, rBase * 0.52, 22, shY, rOuter + 140);
  potShadow.addColorStop(0, 'rgba(30, 10, 2, 0.46)');
  potShadow.addColorStop(0.66, 'rgba(36, 14, 4, 0.28)');
  potShadow.addColorStop(0.86, 'rgba(36, 14, 4, 0.10)');
  potShadow.addColorStop(1, 'rgba(36, 14, 4, 0)');
  disc(ctx, 22, shY, rOuter + 140, potShadow);

  // Warm sizzling stove / burner ring glow radiating out from beneath the pot
  const pulse = 0.85 + 0.15 * Math.sin(time * 4.5);
  const glow = ctx.createRadialGradient(0, wallH * 0.55, potR * 0.86, 0, wallH * 0.55, rOuter + 155);
  glow.addColorStop(0, 'rgba(255, 96, 20, 0.55)');
  glow.addColorStop(0.58, `rgba(255, 152, 0, ${0.26 * pulse})`);
  glow.addColorStop(1, 'rgba(255, 152, 0, 0)');
  disc(ctx, 0, wallH * 0.55, rOuter + 155, glow);

  // 3D Sculpted Metallic Handles (drawn behind rim lip, attached to cauldron sides)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * (potR + 56), 0);
    // Cast shadow on tabletop below handle
    ctx.fillStyle = 'rgba(30, 10, 2, 0.28)';
    ctx.beginPath();
    ctx.ellipse(side * 12 + 12, wallH * 0.52, 82, 162, 0, 0, Math.PI * 2);
    ctx.fill();

    // Extruded dark lower thickness of handle loop
    ctx.strokeStyle = shadeHex(theme.rimOuter, 0.48);
    ctx.lineWidth = 46;
    ctx.beginPath();
    ctx.ellipse(0, 34, 66, 156, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Main curved handle outer metal
    const hGrad = ctx.createLinearGradient(-70, -155, 70, 155);
    hGrad.addColorStop(0, '#fff2b2');
    hGrad.addColorStop(0.32, theme.rimInner);
    hGrad.addColorStop(0.70, theme.rimOuter);
    hGrad.addColorStop(1, shadeHex(theme.rimOuter, 0.55));
    ctx.strokeStyle = hGrad;
    ctx.lineWidth = 44;
    ctx.beginPath();
    ctx.ellipse(0, 0, 66, 156, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Inner bevel & glossy upper highlight on handle
    ctx.strokeStyle = theme.rimInner;
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 252, 224, 0.72)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, -6, 66, 152, 0, side < 0 ? Math.PI * 0.65 : -Math.PI * 0.35, side < 0 ? Math.PI * 1.45 : Math.PI * 0.35);
    ctx.stroke();

    // Riveted mounting brackets joining handle to cauldron wall
    for (const my of [-115, 115]) {
      ctx.fillStyle = shadeHex(theme.rimOuter, 0.65);
      ctx.fillRect(side < 0 ? -10 : -22, my - 18, 32, 42);
      ctx.fillStyle = theme.rimInner;
      ctx.fillRect(side < 0 ? -10 : -22, my - 22, 32, 32);
      disc(ctx, side < 0 ? 4 : -4, my - 6, 7, '#fff6cc');
    }
    ctx.restore();
  }

  // Extruded 3D Cauldron Exterior Belly (visible along the front/bottom half)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI, false);
  ctx.quadraticCurveTo(-rOuter * 0.99, wallH * 0.65, -rBase, wallH);
  ctx.arc(0, wallH, rBase, Math.PI, 0, true);
  ctx.quadraticCurveTo(rOuter * 0.99, wallH * 0.65, rOuter, 0);
  ctx.closePath();

  // Horizontal cylindrical brushed-brass metallic reflection gradient
  const cylGrad = ctx.createLinearGradient(-rOuter, 0, rOuter, 0);
  cylGrad.addColorStop(0.0, shadeHex(theme.rimOuter, 0.52));
  cylGrad.addColorStop(0.16, theme.rimOuter);
  cylGrad.addColorStop(0.32, theme.rimInner);
  cylGrad.addColorStop(0.41, '#fff5c8');
  cylGrad.addColorStop(0.54, theme.rimInner);
  cylGrad.addColorStop(0.78, theme.rimOuter);
  cylGrad.addColorStop(0.92, shadeHex(theme.rimOuter, 0.45));
  cylGrad.addColorStop(1.0, shadeHex(theme.rimOuter, 0.68));
  ctx.fillStyle = cylGrad;
  ctx.fill();

  // Radial under-rim cast shadow + curved belly shading clipped to cauldron exterior
  ctx.clip();
  const bellyShade = ctx.createRadialGradient(0, 0, rOuter - 12, 0, wallH * 0.15, rOuter + wallH + 18);
  bellyShade.addColorStop(0.0, 'rgba(28, 10, 2, 0.56)');
  bellyShade.addColorStop(0.24, 'rgba(32, 12, 2, 0.14)');
  bellyShade.addColorStop(0.55, 'rgba(255, 244, 200, 0.08)');
  bellyShade.addColorStop(0.84, 'rgba(30, 10, 2, 0.24)');
  bellyShade.addColorStop(1.0, 'rgba(22, 8, 2, 0.55)');
  ctx.fillStyle = bellyShade;
  ctx.fillRect(-rOuter - 20, -20, (rOuter + 20) * 2, rBase + wallH + 60);

  // Embossed ornamental brass belt wrapping around the cauldron belly
  ctx.strokeStyle = 'rgba(255, 246, 200, 0.52)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, wallH * 0.46, rOuter - 20, 0.06, Math.PI - 0.06);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(64, 28, 6, 0.42)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, wallH * 0.52, rOuter - 20, 0.06, Math.PI - 0.06);
  ctx.stroke();

  // Embossed decorative brass rivets along front belly
  for (let i = 1; i <= 9; i++) {
    const a = 0.18 + (i / 10) * (Math.PI - 0.36);
    const rx = Math.cos(a) * (rOuter - 22);
    const ry = wallH * 0.49 + Math.sin(a) * (rOuter - 22);
    disc(ctx, rx + 2, ry + 4, 9, 'rgba(42, 16, 4, 0.45)');
    disc(ctx, rx, ry, 8.5, theme.rimInner);
    disc(ctx, rx - 2.5, ry - 2.5, 3, '#fff9db');
  }
  ctx.restore();

  // Crisp cauldron exterior bottom edge outline
  ctx.strokeStyle = shadeHex(theme.rimOuter, 0.42);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, wallH, rBase, 0.05, Math.PI - 0.05);
  ctx.stroke();

  // Solid base circle under the rim so no subpixel gap appears between rim and broth
  disc(ctx, 0, 0, rOuter, theme.rimOuter);
}

/** Draw the deep inner metallic pot wall (thickest along the top edge), broth meniscus, and rolled 3D rim lip. */
function drawPotInnerWallAndRim(ctx, trackDef, time) {
  const { potRadius: potR, theme } = trackDef;

  // 1. Inner metallic cauldron wall & recessed shadow (clipped inside potR)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, potR, 0, Math.PI * 2);
  ctx.clip();

  // Asymmetric inner wall visible along the upper interior curve (3D bowl depth!)
  const wallDrop = 54;
  ctx.beginPath();
  ctx.arc(0, 0, potR + 8, 0, Math.PI * 2);
  ctx.arc(0, wallDrop, potR - 14, 0, Math.PI * 2, true);
  const innerGrad = ctx.createLinearGradient(-potR, -potR, potR, -potR * 0.3);
  innerGrad.addColorStop(0, shadeHex(theme.rimOuter, 0.48));
  innerGrad.addColorStop(0.32, theme.rimOuter);
  innerGrad.addColorStop(0.55, theme.rimInner);
  innerGrad.addColorStop(0.82, shadeHex(theme.rimOuter, 0.62));
  innerGrad.addColorStop(1, shadeHex(theme.rimOuter, 0.42));
  ctx.fillStyle = innerGrad;
  ctx.fill('evenodd');

  // Deep ambient occlusion shadow where the boiling broth meets the inner brass wall
  const innerShadow = ctx.createRadialGradient(0, 26, potR - 92, 0, 12, potR + 6);
  innerShadow.addColorStop(0, 'rgba(42, 12, 2, 0)');
  innerShadow.addColorStop(0.68, 'rgba(42, 12, 2, 0.18)');
  innerShadow.addColorStop(1, 'rgba(30, 8, 2, 0.56)');
  disc(ctx, 0, 0, potR + 4, innerShadow);

  // Glossy liquid meniscus specular ring along the soup edge
  ring(ctx, 0, wallDrop, potR - 16, 'rgba(255, 248, 210, 0.34)', 5);
  ctx.restore();

  // 2. Thick rolled metallic rim lip (annulus from potR to potR + 58)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, potR + 58, 0, Math.PI * 2);
  ctx.arc(0, 0, potR - 2, 0, Math.PI * 2, true);
  const rimGrad = ctx.createLinearGradient(-potR - 50, -potR - 50, potR + 50, potR + 50);
  rimGrad.addColorStop(0.0, '#fff4bd');
  rimGrad.addColorStop(0.24, '#ffe082');
  rimGrad.addColorStop(0.48, theme.rimInner);
  rimGrad.addColorStop(0.76, theme.rimOuter);
  rimGrad.addColorStop(1.0, '#ffd15c');
  ctx.fillStyle = rimGrad;
  ctx.fill('evenodd');

  // Rolled rim inner & outer bevel rings + bright top-left specular crescent
  ring(ctx, 0, 0, potR + 56, shadeHex(theme.rimOuter, 0.52), 7);
  ring(ctx, 0, 0, potR + 3, '#4e2406', 10);
  ring(ctx, 0, 0, potR + 28, 'rgba(255, 252, 224, 0.36)', 14);

  ctx.strokeStyle = 'rgba(255, 255, 240, 0.78)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, potR + 32, -Math.PI * 0.88, -Math.PI * 0.14);
  ctx.stroke();

  // Warm glowing lanterns around Jinyun Night GP rim
  if (theme.lanternGlow) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + time * 0.08;
      const lx = Math.cos(a) * (potR + 32), ly = Math.sin(a) * (potR + 32);
      const lGlow = ctx.createRadialGradient(lx, ly - 10, 4, lx, ly - 10, 44);
      lGlow.addColorStop(0, i % 2 === 0 ? 'rgba(255, 110, 40, 0.65)' : 'rgba(255, 224, 90, 0.65)');
      lGlow.addColorStop(1, 'rgba(255, 150, 40, 0)');
      disc(ctx, lx, ly - 10, 44, lGlow);
      disc(ctx, lx + 3, ly + 4, 16, 'rgba(30, 8, 2, 0.35)');
      disc(ctx, lx, ly - 8, 17, i % 2 === 0 ? '#ff5722' : '#ffd43b');
      disc(ctx, lx - 4, ly - 13, 6, '#fffdf0');
    }
  }
  ctx.restore();
}

function drawChiliOilSheenAndBubbles(ctx, trackDef, time, swapped) {
  const potR = trackDef.potRadius - 42;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, trackDef.potRadius - 8, 0, Math.PI * 2);
  ctx.clip();

  // 1. Animated glossy chili-oil sheen streaks on red soup & simmering caustic arcs on clear soup
  for (let i = 0; i < 34; i++) {
    const seed = i * 93.71;
    const rad = (0.14 + ((i * 37) % 82) / 100) * potR;
    const ang = seed + Math.sin(time * 0.55 + i) * 0.06;
    const sx = Math.cos(ang) * rad;
    const sy = Math.sin(ang) * rad;
    let soup = trackDef.soupAt(sx, sy);
    if (swapped) soup = soup === 'red' ? 'clear' : 'red';
    const shimmer = 0.55 + 0.45 * Math.sin(time * 2.6 + i * 1.3);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang + 0.9 + Math.sin(time * 0.9 + i) * 0.25);
    if (soup === 'red') {
      ctx.strokeStyle = `rgba(255, 222, 115, ${0.28 * shimmer})`;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-48, 0);
      ctx.quadraticCurveTo(0, -16, 48, 4);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 250, 220, ${0.36 * shimmer})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-30, -3);
      ctx.quadraticCurveTo(0, -14, 30, 0);
      ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 * shimmer})`;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.quadraticCurveTo(0, -10, 36, 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Dimensional boiling bubbles with dome shading, specular highlight dot & pop ripples
  for (let i = 0; i < 56; i++) {
    const seed = i * 137.508;
    const cycle = (time * (0.78 + (i % 5) * 0.22) + i * 0.37) % 1;
    const r = (0.08 + ((i * 73) % 90) / 100) * potR;
    const bx = Math.cos(seed) * r + Math.sin(time * 1.4 + i) * 6;
    const by = Math.sin(seed) * r + Math.cos(time * 1.1 + i) * 5;
    let soup = trackDef.soupAt(bx, by);
    if (swapped) soup = soup === 'red' ? 'clear' : 'red';
    const red = soup === 'red';
    const maxR = red ? 16.5 : 11.5;

    if (cycle < 0.78) {
      const grow = Math.sin((cycle / 0.78) * Math.PI * 0.85);
      const radius = 3.5 + grow * maxR;
      // Submerged base shadow
      disc(ctx, bx + 2.5, by + 4, radius * 1.04, red ? 'rgba(95, 16, 4, 0.28)' : 'rgba(130, 102, 56, 0.16)');
      // Translucent glossy bubble dome
      const bGrad = ctx.createRadialGradient(bx - radius * 0.32, by - radius * 0.35, radius * 0.1, bx, by, radius);
      if (red) {
        bGrad.addColorStop(0, 'rgba(255, 252, 224, 0.88)');
        bGrad.addColorStop(0.38, 'rgba(255, 178, 66, 0.52)');
        bGrad.addColorStop(0.82, 'rgba(235, 64, 24, 0.36)');
        bGrad.addColorStop(1, 'rgba(255, 224, 130, 0.65)');
      } else {
        bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        bGrad.addColorStop(0.55, 'rgba(255, 250, 232, 0.42)');
        bGrad.addColorStop(1, 'rgba(255, 255, 255, 0.72)');
      }
      disc(ctx, bx, by, radius, bGrad);
      // Crisp white top-left specular glint
      disc(ctx, bx - radius * 0.34, by - radius * 0.34, Math.max(1.8, radius * 0.24), 'rgba(255, 255, 255, 0.92)');
    } else {
      // Popping ripple ring
      const popT = (cycle - 0.78) / 0.22;
      const rippleR = maxR * (0.95 + popT * 0.85);
      const alpha = (1 - popT) * 0.62;
      ring(ctx, bx, by, rippleR, red ? `rgba(255, 236, 153, ${alpha})` : `rgba(255, 255, 255, ${alpha})`, 2.6);
    }
  }
  ctx.restore();
}

function drawGarnishes(ctx, garnishes, time) {
  for (let i = 0; i < garnishes.length; i++) {
    const g = garnishes[i];
    const bob = Math.sin(time * 2.4 + g.phase) * 3.5;
    ctx.save();
    ctx.translate(g.x, g.y + bob);
    ctx.rotate(g.angle + Math.sin(time * 1.1 + g.phase) * 0.12);
    ctx.scale(g.scale, g.scale);

    // Soft submerged shadow beneath floating garnish
    disc(ctx, 3, 5, 13, 'rgba(42, 12, 4, 0.22)');

    if (g.kind === 'chili') {
      ctx.fillStyle = '#b71c1c';
      ctx.beginPath(); ctx.moveTo(-22, -4); ctx.quadraticCurveTo(0, -14, 24, 4); ctx.quadraticCurveTo(2, 12, -22, 4); ctx.fill();
      ctx.fillStyle = '#ff5252'; ctx.beginPath(); ctx.ellipse(2, -1, 13, 4.2, 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.ellipse(-2, -3, 7, 1.8, 0.08, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-30, -4); ctx.stroke();
    } else if (g.kind === 'peppercorn') {
      disc(ctx, 0, 0, 7.5, '#5d1049');
      disc(ctx, -2.5, -2.5, 2.8, '#ffb74d');
    } else if (g.kind === 'anise') {
      ctx.fillStyle = '#5c2306';
      for (let p = 0; p < 8; p++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.ellipse(9, 0, 8, 3.6, 0, 0, Math.PI * 2); ctx.fill(); }
      disc(ctx, 0, 0, 4.5, '#ffcc80');
    } else if (g.kind === 'meatball') {
      const mb = ctx.createRadialGradient(-4, -4, 2, 0, 0, 14.5);
      mb.addColorStop(0, '#e07a5f'); mb.addColorStop(0.65, '#8d3b24'); mb.addColorStop(1, '#581f10');
      disc(ctx, 0, 0, 14.5, mb);
      disc(ctx, -5, -5, 3.2, 'rgba(255,245,230,0.55)');
    } else if (g.kind === 'mushroom') {
      const ms = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16);
      ms.addColorStop(0, '#bcaaa4'); ms.addColorStop(0.7, '#795548'); ms.addColorStop(1, '#4e342e');
      disc(ctx, 0, 0, 16, ms);
      ctx.strokeStyle = '#fff8e1'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -7); ctx.lineTo(0, 7); ctx.stroke();
    } else if (g.kind === 'scallion') {
      ring(ctx, 0, 0, 8.5, '#1b5e20', 5);
      ring(ctx, 0, 0, 5.5, '#81c784', 2.4);
    } else if (g.kind === 'jujube') {
      ctx.fillStyle = '#c62828'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8a80'; ctx.beginPath(); ctx.ellipse(-3, -3, 5.5, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      disc(ctx, -5, -4, 1.8, 'rgba(255,255,255,0.75)');
    } else if (g.kind === 'lotus') {
      disc(ctx, 0, 0, 16, '#ffe0b2');
      ring(ctx, 0, 0, 16, '#d99b52', 2);
      for (let h = 0; h < 6; h++) { const ha = (h / 6) * Math.PI * 2; disc(ctx, Math.cos(ha) * 8, Math.sin(ha) * 8, 2.7, '#c68443'); }
    } else if (g.kind === 'tofu') {
      ctx.fillStyle = '#e5d4b7'; ctx.fillRect(-12, -8, 24, 24);
      ctx.fillStyle = '#fffdf7'; ctx.fillRect(-12, -13, 24, 24);
      ctx.strokeStyle = '#e0caa4'; ctx.lineWidth = 2; ctx.strokeRect(-12, -13, 24, 24);
    } else {
      ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 4.2, 0, 0, Math.PI * 2); ctx.fill();
      disc(ctx, -2, -1.5, 1.6, 'rgba(255,255,255,0.65)');
    }
    ctx.restore();
  }
}

function drawTrackCircuit(ctx, track, time, tiltY) {
  const { samples } = track;
  const w = track.def.trackWidth;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const traceTrack = (ox = 0, oy = 0) => {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      if (i === 0) ctx.moveTo(samples[i].x + ox, samples[i].y + oy);
      else ctx.lineTo(samples[i].x + ox, samples[i].y + oy);
    }
    ctx.closePath();
  };

  // Subtle submerged drop-shadow rim under racing ribbon for 3D floating lane depth
  traceTrack(0, 10);
  ctx.strokeStyle = 'rgba(54, 18, 4, 0.20)';
  ctx.lineWidth = w + 26;
  ctx.stroke();

  // Outer luminous golden-cream curb & glossy translucent track surface
  traceTrack(0, 0);
  ctx.strokeStyle = 'rgba(255, 236, 179, 0.78)';
  ctx.lineWidth = w + 18;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 252, 236, 0.18)';
  ctx.lineWidth = w;
  ctx.stroke();

  // Specular liquid sheen ribbon running along the inner lane highlight
  traceTrack(-6, -8);
  ctx.strokeStyle = 'rgba(255, 255, 245, 0.16)';
  ctx.lineWidth = w * 0.44;
  ctx.stroke();

  // Animated racing centerline dashes
  traceTrack(0, 0);
  ctx.setLineDash([28, 30]);
  ctx.lineDashOffset = -time * 42;
  ctx.strokeStyle = 'rgba(255, 250, 224, 0.56)';
  ctx.lineWidth = 5.5;
  ctx.stroke();
  ctx.setLineDash([]);

  // Checkered Start / Finish Line
  const start = samples[0];
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const cellH = w / 10;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#26140c';
      ctx.fillRect(-18 + c * 18, -w / 2 + r * cellH, 18, cellH);
    }
  }
  ctx.restore();

  // 3D Upright Start / Finish Gantry Pillars
  for (const side of [-1, 1]) {
    const px = start.x + start.nx * side * (w / 2 + 18);
    const py = start.y + start.ny * side * (w / 2 + 18);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, 1 / tiltY);
    disc(ctx, 6, 6, 18, 'rgba(30, 10, 2, 0.34)');
    const postGrad = ctx.createLinearGradient(-12, 0, 12, 0);
    postGrad.addColorStop(0, '#78350f');
    postGrad.addColorStop(0.4, '#fcd34d');
    postGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = postGrad;
    ctx.fillRect(-10, -48, 20, 48);
    disc(ctx, 0, 0, 12, '#92400e');
    // Glowing golden orb topper
    const orb = ctx.createRadialGradient(-4, -56, 2, 0, -52, 16);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.45, '#fde047');
    orb.addColorStop(1, '#d97706');
    disc(ctx, 0, -52, 16, orb);
    ctx.restore();
  }

  // Glowing 3D-feel Boost Pads
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(255, 193, 7, 0.42)';
    ctx.fillRect(-34, -36, 68, 72);
    ctx.strokeStyle = 'rgba(255, 248, 200, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-34, -36, 68, 72);
    for (let k = -1; k <= 1; k++) {
      const glow = 0.65 + 0.35 * Math.sin(time * 9 - k * 1.4);
      ctx.strokeStyle = `rgba(255, 250, 180, ${glow})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(k * 17 - 10, -22);
      ctx.lineTo(k * 17 + 9, 0);
      ctx.lineTo(k * 17 - 10, 22);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Draw one hovering, spinning 3D bevelled golden Spice-Crate Item Box. */
function draw3DItemBox(ctx, box, time, tiltY) {
  const hoverZ = 16 + Math.sin(time * 4.5 + box.bobPhase) * 5;
  const rot = time * 1.6 + box.bobPhase;
  const half = 17;

  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(1, 1 / tiltY);

  // Soft broth drop shadow at z = 0
  ctx.save();
  ctx.translate(6, 7);
  ctx.scale(1, tiltY);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(34, 12, 4, 0.32)';
  ctx.fillRect(-half, -half, half * 2, half * 2);
  ctx.restore();

  // Warm golden glow halo behind hovering cube
  const halo = ctx.createRadialGradient(0, -hoverZ - 8, 4, 0, -hoverZ - 8, 34);
  halo.addColorStop(0, 'rgba(255, 238, 128, 0.55)');
  halo.addColorStop(1, 'rgba(255, 193, 7, 0)');
  disc(ctx, 0, -hoverZ - 8, 34, halo);

  // Extruded cube slices (gives authentic 3D rotating cube volume!)
  const layers = [
    { z: 0, fill: '#b45309', stroke: '#78350f' },
    { z: 4, fill: '#d97706', stroke: null },
    { z: 8, fill: '#f59e0b', stroke: null },
    { z: 12, fill: '#fbbf24', stroke: null },
  ];
  for (const ly of layers) {
    ctx.save();
    ctx.translate(0, -(hoverZ + ly.z));
    ctx.scale(1, tiltY);
    ctx.rotate(rot);
    ctx.fillStyle = ly.fill;
    ctx.fillRect(-half, -half, half * 2, half * 2);
    if (ly.stroke) {
      ctx.strokeStyle = ly.stroke;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-half, -half, half * 2, half * 2);
    }
    ctx.restore();
  }

  // Gleaming beveled top face
  ctx.save();
  ctx.translate(0, -(hoverZ + 15));
  ctx.scale(1, tiltY);
  ctx.rotate(rot);
  const topGrad = ctx.createLinearGradient(-half, -half, half, half);
  topGrad.addColorStop(0, '#fffde7');
  topGrad.addColorStop(0.45, '#ffd54f');
  topGrad.addColorStop(1, '#ff8f00');
  ctx.fillStyle = topGrad;
  ctx.fillRect(-half, -half, half * 2, half * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(-half, -half, half * 2, half * 2);
  ctx.restore();

  // Upright crisp '?' floating on top of the 3D crate
  ctx.fillStyle = '#7c2d12';
  ctx.font = '900 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, -(hoverZ + 14));
  ctx.restore();
}

function traceKartHull(ctx, shrink = 0) {
  const s = shrink;
  ctx.beginPath();
  ctx.moveTo(25 - s, 0);
  ctx.quadraticCurveTo(23 - s, -(14.5 - s), 6, -(16 - s));
  ctx.lineTo(-(19 - s), -(14.5 - s));
  ctx.quadraticCurveTo(-(25 - s), -(10 - s), -(25 - s), 0);
  ctx.quadraticCurveTo(-(25 - s), 10 - s, -(19 - s), 14.5 - s);
  ctx.lineTo(6, 16 - s);
  ctx.quadraticCurveTo(23 - s, 14.5 - s, 25 - s, 0);
  ctx.closePath();
}

/**
 * Draw one extruded 3D ingredient-themed kart (used on the race track AND on the Podium stage!).
 * Uses multi-layer slice extrusion so the kart has genuine 3D walls, wheel depth, glossy top
 * bevel, rear spoiler & spherical shaded driver helmet at any 360-degree orientation.
 */
export function drawKartSprite(ctx, kart, time, scale = 1.0, showLabels = true, tiltY = 0.76, inWorldSpace = false) {
  const def = kart.kartDef;
  const level = getHeatLevel(kart.heat, kart.boilOverTimer);
  const theta = kart.visualAngle;
  const hopZ = kart.hopTimer > 0 ? Math.sin((kart.hopTimer / 0.7) * Math.PI) * 28 : 0;
  const bobZ = Math.sin(time * 13 + (kart.racer?.index ?? 0) * 1.9) * 0.7;
  const baseZ = hopZ + bobZ;

  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Counter-scale vertical axis when inside the tilted world transform so the kart stands UP in 3D!
  ctx.scale(scale, inWorldSpace ? scale / tiltY : scale);

  // 1. Ground-plane broth wake ripples when racing at speed
  if (inWorldSpace && kart.speed > 65 && hopZ < 4) {
    ctx.save();
    ctx.scale(1, tiltY);
    ctx.rotate(theta);
    const wakeA = Math.min(0.45, kart.speed / 820);
    ctx.strokeStyle = kart.isCoolingByDrift
      ? `rgba(125, 211, 252, ${wakeA + 0.2})`
      : `rgba(255, 250, 230, ${wakeA})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-18, -14); ctx.quadraticCurveTo(-34, -22, -46, -27);
    ctx.moveTo(-18, 14); ctx.quadraticCurveTo(-34, 22, -46, 27);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Ground-plane directional drop shadow (consistent top-left lighting -> shadow offset down-right)
  ctx.save();
  ctx.translate(5.5 + hopZ * 0.34, 8 + hopZ * 0.34);
  ctx.scale(1, tiltY);
  ctx.rotate(theta);
  ctx.fillStyle = `rgba(28, 10, 2, ${Math.max(0.16, 0.40 - hopZ * 0.006)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 28, 19.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Ground-plane status auras & boiling heat shimmer glow
  if (kart.coolantTimer > 0 || kart.spongeTimer > 0) {
    ctx.save();
    ctx.scale(1, tiltY);
    ring(ctx, 0, 0, 35, 'rgba(56, 189, 248, 0.88)', 4.5);
    ctx.restore();
  }
  if (kart.chargeTimer > 0 || kart.rocketTimer > 0) {
    ctx.save();
    ctx.scale(1, tiltY);
    ring(ctx, 0, 0, 37, 'rgba(255, 61, 0, 0.92)', 5.5);
    ctx.restore();
  }
  if (level.index >= 2) {
    const p = 0.55 + 0.45 * Math.sin(time * 14);
    const aura = ctx.createRadialGradient(0, -baseZ - 6, 8, 0, -baseZ - 6, 44);
    if (level.index === 3) {
      aura.addColorStop(0, `rgba(255, 255, 255, ${0.65 * p})`);
      aura.addColorStop(0.55, `rgba(255, 82, 82, ${0.42 * p})`);
      aura.addColorStop(1, 'rgba(255, 23, 68, 0)');
    } else {
      aura.addColorStop(0, `rgba(255, 138, 43, ${0.42 * p})`);
      aura.addColorStop(0.65, `rgba(255, 59, 48, ${0.26 * p})`);
      aura.addColorStop(1, 'rgba(255, 59, 48, 0)');
    }
    disc(ctx, 0, -baseZ - 6, 44, aura);
  }

  // 4. Four 3D Extruded Rubber Wheels with visible side depth & alloy rims
  const steerVis = kart.drifting ? (kart.driftDir || 0) * 0.24 : 0;
  const wheels = [
    [13.5, -16.5, true],
    [13.5, 16.5, true],
    [-14.5, -17.5, false],
    [-14.5, 17.5, false],
  ];
  const wheelSlices = [
    { z: 1.5, col: '#140c09', rim: null },
    { z: 3.5, col: '#221611', rim: '#78716c' },
    { z: 5.5, col: '#2f211b', rim: '#d6d3d1' },
    { z: 7.5, col: '#44332a', rim: null },
  ];
  for (const ws of wheelSlices) {
    ctx.save();
    ctx.translate(0, -(baseZ + ws.z));
    ctx.scale(1, tiltY);
    ctx.rotate(theta);
    for (const [wx, wy, isFront] of wheels) {
      ctx.save();
      ctx.translate(wx, wy);
      if (isFront && steerVis !== 0) ctx.rotate(steerVis);
      ctx.fillStyle = ws.col;
      ctx.fillRect(-6.5, -4.4, 13, 8.8);
      if (ws.rim) {
        ctx.fillStyle = ws.rim;
        ctx.fillRect(-3, wy < 0 ? -4.5 : 2.1, 6, 2.4);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // 5. Extruded 3D Kart Body (stacked bevelled slices -> genuine 3D side walls from any angle!)
  const bodySlices = [
    { z: 3.0, shrink: 0.0, col: shadeHex(def.primary, 0.42), outline: '#1e0d06' },
    { z: 5.2, shrink: 0.0, col: shadeHex(def.primary, 0.58), outline: null },
    { z: 7.4, shrink: 0.0, col: shadeHex(def.primary, 0.74), outline: null },
    { z: 9.6, shrink: 0.2, col: shadeHex(def.primary, 0.88), outline: null },
    { z: 11.8, shrink: 0.5, col: def.primary, outline: '#26140c' },
    { z: 13.6, shrink: 2.2, col: shadeHex(def.primary, 1.18), outline: null },
  ];
  for (const bs of bodySlices) {
    ctx.save();
    ctx.translate(0, -(baseZ + bs.z));
    ctx.scale(1, tiltY);
    ctx.rotate(theta);
    traceKartHull(ctx, bs.shrink);
    ctx.fillStyle = bs.col;
    ctx.fill();
    if (bs.outline) {
      ctx.strokeStyle = bs.outline;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Twin 3D Rear Exhausts + Boost / Drift-Cool Jets & Raised Rear Wing
  ctx.save();
  ctx.translate(0, -(baseZ + 11.5));
  ctx.scale(1, tiltY);
  ctx.rotate(theta);
  const exCol = kart.isCoolingByDrift ? '#38bdf8' : kart.boostTimer > 0 ? '#ffca28' : '#78716c';
  for (const ey of [-8.5, 4.0]) {
    ctx.fillStyle = '#292524';
    ctx.fillRect(-29, ey, 7, 5.2);
    ctx.fillStyle = exCol;
    ctx.fillRect(-28, ey + 1, 5, 3.2);
    if (kart.isCoolingByDrift || kart.boostTimer > 0) {
      const fLen = 10 + Math.sin(time * 32) * 4;
      ctx.fillStyle = kart.isCoolingByDrift ? 'rgba(56, 189, 248, 0.85)' : 'rgba(255, 213, 79, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-29, ey + 0.5);
      ctx.lineTo(-29 - fLen, ey + 2.6);
      ctx.lineTo(-29, ey + 4.7);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Raised 3D Rear Spoiler Fin
  for (const [sz, scol] of [[13.5, shadeHex(def.secondary, 0.65)], [15.5, def.secondary]]) {
    ctx.save();
    ctx.translate(0, -(baseZ + sz));
    ctx.scale(1, tiltY);
    ctx.rotate(theta);
    ctx.fillStyle = scol;
    ctx.fillRect(-24, -13, 5.5, 26);
    if (sz > 14) {
      ctx.strokeStyle = '#26140c';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-24, -13, 5.5, 26);
    }
    ctx.restore();
  }

  // 7. Glossy Top Hood Highlight & Raised Ingredient Topping Detail
  ctx.save();
  ctx.translate(0, -(baseZ + 14.2));
  ctx.scale(1, tiltY);
  ctx.rotate(theta);

  // Raised hood accent medallion with tiny bevel shadow
  ctx.fillStyle = shadeHex(def.secondary, 0.68);
  ctx.beginPath(); ctx.ellipse(9.5, 1.2, 10.5, 8.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.secondary;
  ctx.beginPath(); ctx.ellipse(9.5, 0, 10.2, 8.0, 0, 0, Math.PI * 2); ctx.fill();

  if (def.topping === 'lotus') {
    for (let h = 0; h < 5; h++) {
      const ha = (h / 5) * Math.PI * 2;
      disc(ctx, 9.5 + Math.cos(ha) * 4.5, Math.sin(ha) * 4.5, 1.6, '#b87638');
    }
  } else if (def.topping === 'beef' || def.topping === 'spam') {
    ctx.strokeStyle = def.primary; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(4.5, -5); ctx.lineTo(14.5, 5); ctx.moveTo(14.5, -5); ctx.lineTo(4.5, 5); ctx.stroke();
  } else if (def.topping === 'tofu') {
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6; ctx.strokeRect(4.5, -5, 10, 10);
  } else if (def.topping === 'egg') {
    ctx.fillStyle = '#5d4037'; ctx.fillRect(7.5, -3, 2.2, 2.2); ctx.fillRect(11.5, 1, 2.2, 2.2);
  }

  // Curved glossy top lacquer reflection across nose & sidepods
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.beginPath();
  ctx.ellipse(11, -4.5, 11, 3.6, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 8. 3D Driver Cockpit & Spherical Shaded Helmet (never squashed!)
  const seatX = Math.cos(theta) * -4.2;
  const seatY = Math.sin(theta) * -4.2 * tiltY;
  const helmX = seatX;
  const helmY = seatY - (baseZ + 22);
  const helmR = 11.4;

  // Cockpit collar shadow under helmet
  disc(ctx, seatX, seatY - (baseZ + 14.5), 9.5, 'rgba(28, 12, 6, 0.55)');

  // 3D sphere radial gradient for driver helmet (top-left key light + core shadow + warm bounce light)
  const hCol = kart.racer.helmetColor;
  const hGrad = ctx.createRadialGradient(helmX - 4.0, helmY - 4.5, 1.2, helmX, helmY, helmR);
  hGrad.addColorStop(0.0, '#ffffff');
  hGrad.addColorStop(0.20, shadeHex(hCol, 1.28));
  hGrad.addColorStop(0.60, hCol);
  hGrad.addColorStop(0.88, shadeHex(hCol, 0.45));
  hGrad.addColorStop(1.0, shadeHex(hCol, 0.68));
  disc(ctx, helmX, helmY, helmR, hGrad);
  ring(ctx, helmX, helmY, helmR, '#241108', 2.0);

  // Curved glossy visor positioned along kart heading
  const vx = helmX + Math.cos(theta) * 5.0;
  const vy = helmY + Math.sin(theta) * 4.4 * tiltY + 0.8;
  ctx.save();
  ctx.translate(vx, vy);
  ctx.rotate(theta * 0.25);
  ctx.fillStyle = kart.racer.visorColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.8, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f1008';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Crisp visor specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.ellipse(-1.8, -1.2, 2.2, 1.1, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 9. Orbiting 3D Cilantro Shield Leaves wrapping around the kart
  if (kart.shieldTimer > 0) {
    ctx.save();
    ctx.translate(0, -(baseZ + 12));
    ctx.save();
    ctx.scale(1, tiltY);
    ring(ctx, 0, 0, 36, 'rgba(34, 197, 94, 0.82)', 3.8);
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = time * 5.2 + (i * Math.PI) / 2;
      const lx = Math.cos(a) * 36;
      const ly = Math.sin(a) * 36 * tiltY;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a);
      ctx.fillStyle = '#15803d';
      ctx.beginPath(); ctx.ellipse(0, 2, 8.5, 5.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.ellipse(0, 0, 8.0, 4.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 10. Crisp Un-squashed Floating Status Label above helmet
  if (showLabels) {
    ctx.save();
    ctx.translate(0, -(baseZ + 44));
    ctx.textAlign = 'center';
    if (kart.isPlayer) {
      if (kart.boilOverTimer > 0) {
        ctx.fillStyle = 'rgba(30, 8, 2, 0.45)'; ctx.fillRect(-52, -21, 108, 21);
        ctx.fillStyle = '#ff1744'; ctx.fillRect(-54, -24, 108, 21);
        ctx.strokeStyle = '#fff59d'; ctx.lineWidth = 1.6; ctx.strokeRect(-54, -24, 108, 21);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('💥 BOIL OVER!', 0, -9.5);
      } else if (kart.isCoolingByDrift) {
        ctx.fillStyle = 'rgba(12, 32, 54, 0.42)'; ctx.fillRect(-58, -21, 120, 21);
        ctx.fillStyle = '#0284c7'; ctx.fillRect(-60, -24, 120, 21);
        ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.6; ctx.strokeRect(-60, -24, 120, 21);
        ctx.fillStyle = '#f0f9ff'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('💨 DRIFT COOLING', 0, -9.5);
      } else {
        ctx.fillStyle = '#ffca28'; ctx.strokeStyle = '#26140c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-8, -11); ctx.lineTo(8, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    } else if (kart.boilOverTimer > 0) {
      ctx.fillStyle = '#ff1744'; ctx.font = 'bold 11.5px sans-serif'; ctx.fillText('爆缸!', 0, -2);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawGroundEffects(ctx, world, time, tiltY) {
  // Skid / broth wake trails
  for (const s of world.skids) {
    ctx.globalAlpha = Math.max(0, s.life / s.maxLife) * 0.68;
    disc(ctx, s.x, s.y, s.size, s.color);
  }
  ctx.globalAlpha = 1;

  // 3D Hazards on track
  for (const h of world.hazards) {
    ctx.save();
    ctx.translate(h.x, h.y);
    if (h.kind === 'oil') {
      ctx.fillStyle = 'rgba(110, 44, 10, 0.88)';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, 0, h.radius, h.radius * 0.78, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 248, 200, 0.65)';
      ctx.beginPath(); ctx.ellipse(-7, -6, 9, 4.5, 0.25, 0, Math.PI * 2); ctx.fill();
    } else if (h.kind === 'tofu') {
      // Extruded 3D Tofu Barrier Cube!
      ctx.scale(1, 1 / tiltY);
      ctx.fillStyle = 'rgba(34, 12, 4, 0.30)';
      ctx.fillRect(-12, -4, 30, 22);
      ctx.fillStyle = '#e7d5b4';
      ctx.fillRect(-15, -14, 30, 22);
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(-15, -26, 30, 22);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-15, -26, 30, 22);
      ctx.strokeRect(-15, -14, 30, 22);
    } else {
      disc(ctx, 4, 6, h.radius, 'rgba(34, 12, 4, 0.30)');
      disc(ctx, 0, 0, h.radius, '#78350f');
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-10, -7, 20, 12);
    }
    ctx.restore();
  }

  // Glowing electric/noodle tethers
  for (const t of world.tethers) {
    const mx = (t.x1 + t.x2) / 2 + Math.sin(time * 24) * 18;
    const my = (t.y1 + t.y2) / 2 + Math.cos(time * 24) * 18;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 170, 0.45)';
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.quadraticCurveTo(mx, my, t.x2, t.y2); ctx.stroke();
    ctx.strokeStyle = t.color;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.restore();
  }

  // Glowing expanding shockwaves
  for (const sw of world.shockwaves) {
    const a = Math.max(0, sw.life / sw.maxLife);
    ctx.save();
    ctx.globalAlpha = a * 0.88;
    ring(ctx, sw.x, sw.y, sw.r, sw.color, 7 + (1 - a) * 6);
    ctx.globalAlpha = a * 0.45;
    ring(ctx, sw.x, sw.y, sw.r * 0.86, '#ffffff', 3);
    ctx.restore();
  }
}

function draw3DProjectile(ctx, p, tiltY) {
  const hoverZ = 14;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1, 1 / tiltY);

  // Drop shadow on soup
  disc(ctx, 5, 6, p.radius * 0.95, 'rgba(30, 10, 2, 0.30)');

  // Glowing energy aura
  const aura = ctx.createRadialGradient(0, -hoverZ, 2, 0, -hoverZ, p.radius + 12);
  aura.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
  disc(ctx, 0, -hoverZ, p.radius + 12, aura);

  ctx.translate(0, -hoverZ);
  ctx.rotate(p.spin);
  // Shaded 3D projectile sphere/disc
  const pGrad = ctx.createRadialGradient(-p.radius * 0.3, -p.radius * 0.35, 1.5, 0, 0, p.radius);
  pGrad.addColorStop(0, '#ffffff');
  pGrad.addColorStop(0.28, shadeHex(p.color, 1.22));
  pGrad.addColorStop(0.75, p.color);
  pGrad.addColorStop(1, shadeHex(p.color, 0.55));
  disc(ctx, 0, 0, p.radius, pGrad);
  ring(ctx, 0, 0, p.radius, '#26140c', 2.4);

  if (p.kind === 'lotus') {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      disc(ctx, Math.cos(a) * 7, Math.sin(a) * 7, 2.6, '#9a3412');
    }
  } else if (p.kind === 'peppercorn') {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(6, 6); ctx.moveTo(6, -6); ctx.lineTo(-6, 6); ctx.stroke();
  }
  ctx.restore();
}

function drawVolumetricParticles(ctx, world, tiltY) {
  for (const pt of world.particles) {
    const t = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    const age = 1 - t;
    ctx.save();
    if (pt.kind === 'steam') {
      // Rising volumetric 3D steam puff (lifts upward in screen -Y as it ages!)
      const riseY = -(10 + age * 42) / tiltY;
      const rad = pt.size * (0.9 + age * 0.55);
      ctx.translate(pt.x, pt.y + riseY);
      ctx.scale(1, 1 / tiltY);
      const isCool = pt.color === '#e0f2fe' || pt.color === '#bae6fd';
      const sg = ctx.createRadialGradient(-rad * 0.15, -rad * 0.15, rad * 0.1, 0, 0, rad);
      if (isCool) {
        sg.addColorStop(0, `rgba(224, 247, 255, ${t * 0.62})`);
        sg.addColorStop(0.5, `rgba(125, 211, 252, ${t * 0.34})`);
        sg.addColorStop(1, 'rgba(125, 211, 252, 0)');
      } else {
        sg.addColorStop(0, `rgba(255, 255, 255, ${t * 0.58})`);
        sg.addColorStop(0.55, `rgba(255, 250, 242, ${t * 0.28})`);
        sg.addColorStop(1, 'rgba(255, 250, 242, 0)');
      }
      disc(ctx, 0, 0, rad, sg);
    } else {
      // Crisp bright drifting/collision sparks with additive glow halo
      const riseY = -(12 + age * 22) / tiltY;
      ctx.translate(pt.x, pt.y + riseY);
      ctx.scale(1, 1 / tiltY);
      ctx.globalAlpha = t;
      disc(ctx, 0, 0, pt.size * 1.9, 'rgba(255, 245, 200, 0.35)');
      disc(ctx, 0, 0, pt.size, pt.color);
    }
    ctx.restore();
  }
}

/** Soft white additive rising steam columns drifting upward out of the hot boiling broth. */
function drawAmbientSteamColumns(ctx, trackDef, time, tiltY, swapped, heatBoost) {
  const potR = trackDef.potRadius - 120;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let col = 0; col < 16; col++) {
    const seed = col * 2.39996 + 0.5;
    const rad = (0.18 + ((col * 43) % 72) / 100) * potR;
    const bx = Math.cos(seed) * rad;
    const by = Math.sin(seed) * rad;
    let soup = trackDef.soupAt(bx, by);
    if (swapped) soup = soup === 'red' ? 'clear' : 'red';
    const strength = (soup === 'red' ? 1.0 : 0.45) * (1 + heatBoost * 0.35);

    for (let k = 0; k < 3; k++) {
      const phase = (time * 0.34 + col * 0.21 + k / 3) % 1;
      const lift = (phase * 155) / tiltY;
      const sway = Math.sin(time * 1.5 + col + phase * 4.2) * (18 + phase * 22);
      const puffR = 26 + phase * 58;
      const fade = Math.sin(phase * Math.PI);
      const alpha = fade * 0.14 * strength;
      if (alpha <= 0.01) continue;

      const px = bx + sway;
      const py = by - lift;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(1, 1 / tiltY);
      const g = ctx.createRadialGradient(0, 0, puffR * 0.12, 0, 0, puffR);
      g.addColorStop(0, `rgba(255, 252, 244, ${alpha})`);
      g.addColorStop(0.55, `rgba(255, 245, 230, ${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(255, 245, 230, 0)');
      disc(ctx, 0, 0, puffR, g);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Screen-space studio lighting: warm radial overhead key light, subtle corner vignette & boiling heat shimmer. */
function drawScreenLighting(ctx, width, height, world, cameraMode) {
  const { playerKart, raceTime } = world;

  // 1. Warm overhead radial key light from top-center-left (keeps scene bright & lustrous!)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const topLight = ctx.createRadialGradient(width * 0.44, height * 0.16, 20, width * 0.44, height * 0.22, Math.max(width, height) * 0.65);
  topLight.addColorStop(0, 'rgba(255, 250, 224, 0.14)');
  topLight.addColorStop(0.45, 'rgba(255, 236, 185, 0.06)');
  topLight.addColorStop(1, 'rgba(255, 220, 150, 0)');
  ctx.fillStyle = topLight;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 2. Gentle warm edge vignette (frames the 3D scene without making it dark!)
  const maxR = Math.hypot(width, height) * 0.62;
  const vig = ctx.createRadialGradient(width * 0.5, height * 0.48, maxR * 0.56, width * 0.5, height * 0.5, maxR * 1.04);
  vig.addColorStop(0, 'rgba(42, 16, 4, 0)');
  vig.addColorStop(0.76, 'rgba(42, 16, 4, 0.06)');
  vig.addColorStop(1, 'rgba(38, 14, 4, 0.24)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // 3. Boiling heat shimmer rim glow when kart heat is scalding/boiling in gameplay
  if (cameraMode !== 'cover' && (playerKart.heat >= 68 || playerKart.boilOverTimer > 0)) {
    const heatNorm = playerKart.boilOverTimer > 0 ? 1 : Math.min(1, (playerKart.heat - 68) / 32);
    const pulse = 0.72 + 0.28 * Math.sin(raceTime * 11);
    const heatGlow = ctx.createRadialGradient(width * 0.5, height * 0.5, maxR * 0.48, width * 0.5, height * 0.5, maxR * 1.02);
    heatGlow.addColorStop(0, 'rgba(255, 100, 20, 0)');
    heatGlow.addColorStop(0.74, `rgba(255, 120, 20, ${0.07 * heatNorm * pulse})`);
    heatGlow.addColorStop(1, `rgba(255, 68, 24, ${0.22 * heatNorm * pulse})`);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = heatGlow;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

export function createPotRenderer() {
  const surfaceCache = new Map();
  const getSurface = (trackDef, swapped) => {
    const key = `${trackDef.id}_${swapped ? 's' : 'n'}`;
    if (!surfaceCache.has(key)) surfaceCache.set(key, buildPotSurfaceCache(trackDef, swapped));
    return surfaceCache.get(key);
  };

  function renderWorld(ctx, width, height, world, cameraMode = 'follow') {
    const { track, karts, playerKart, raceTime } = world;
    const swapped = world.yinYangSwapTimer > 0;
    let camX = 0, camY = 0, zoom = 1, tiltY = 0.82;

    if (cameraMode === 'cover') {
      // Dramatic angled 3D cauldron filling the frame heroically with full bronze belly visible
      tiltY = 0.68;
      const potDia = (track.def.potRadius + 95) * 2;
      zoom = Math.min(width / (potDia * 1.05), height / (potDia * tiltY * 1.19));
      camY = 104;
    } else if (cameraMode === 'items-wide') {
      tiltY = 0.80;
      camX = playerKart.x + Math.cos(playerKart.angle) * 42;
      camY = playerKart.y + Math.sin(playerKart.angle) * 42;
      zoom = Math.min(width / 1140, height / 730) * 0.94;
    } else {
      tiltY = 0.82;
      const lead = Math.min(82, playerKart.speed * 0.17);
      camX = playerKart.x + Math.cos(playerKart.angle) * lead;
      camY = playerKart.y + Math.sin(playerKart.angle) * lead;
      zoom = Math.min(width / 1000, height / 650) * (1 - Math.min(0.10, (playerKart.speed / 500) * 0.10)) * 1.16;
    }

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(zoom, zoom * tiltY);
    ctx.translate(-camX, -camY);

    // 1. Restaurant tabletop + 3D sauce bowls & chopsticks
    drawTableBackground(ctx, track.def, raceTime);

    // 2. Grounded cauldron shadow, burner glow, extruded 3D pot belly & handles
    drawPotCauldronBase(ctx, track.def, raceTime, tiltY);

    // 3. Cached broth surface & 3D extruded brass dividers
    const surf = getSurface(track.def, swapped);
    if (surf) {
      const half = (surf.size / 2) / surf.scale;
      ctx.drawImage(surf.canvas, -half, -half, half * 2, half * 2);
    }

    // 4. Deep inner metallic pot wall, meniscus shadow & thick rolled rim lip
    drawPotInnerWallAndRim(ctx, track.def, raceTime);

    // 5. Animated chili oil sheen, 3D boiling bubbles & submerged floating garnishes
    drawChiliOilSheenAndBubbles(ctx, track.def, raceTime, swapped);
    drawGarnishes(ctx, track.garnishes, raceTime);

    // 6. Track circuit, glossy racing line, 3D start gantry & boost pads
    drawTrackCircuit(ctx, track, raceTime, tiltY);

    // 7. Ground-plane skids, 3D hazards, shockwaves & tethers
    drawGroundEffects(ctx, world, raceTime, tiltY);

    // 8. Depth-sorted (Y-sorted) 3D world entities: hovering item crates, projectiles & karts
    const drawables = [];
    for (const box of track.itemBoxes) {
      if (box.respawn <= 0) drawables.push({ kind: 'box', y: box.y, ref: box });
    }
    for (const p of world.projectiles) {
      drawables.push({ kind: 'proj', y: p.y, ref: p });
    }
    for (const k of karts) {
      drawables.push({ kind: 'kart', y: k.y, ref: k });
    }
    drawables.sort((a, b) => a.y - b.y);

    const isCover = cameraMode === 'cover';
    const aiScale = isCover ? 1.88 : cameraMode === 'items-wide' ? 1.28 : 1.32;
    const playerScale = isCover ? 2.08 : cameraMode === 'items-wide' ? 1.36 : 1.42;

    for (const d of drawables) {
      if (d.kind === 'box') {
        draw3DItemBox(ctx, d.ref, raceTime, tiltY);
      } else if (d.kind === 'proj') {
        draw3DProjectile(ctx, d.ref, tiltY);
      } else {
        const k = d.ref;
        drawKartSprite(ctx, k, raceTime, k.isPlayer ? playerScale : aiScale, !isCover, tiltY, true);
      }
    }

    // 9. Rising volumetric drift steam puffs & glowing sparks
    drawVolumetricParticles(ctx, world, tiltY);

    // 10. Soft white additive rising steam columns over boiling broth
    const heatBoost = Math.max(0, (playerKart.heat - 55) / 45);
    drawAmbientSteamColumns(ctx, track.def, raceTime, tiltY, swapped, heatBoost);

    ctx.restore();

    // 11. Screen-space lighting: overhead light, subtle warm vignette & boiling shimmer (HUD stays untouched!)
    drawScreenLighting(ctx, width, height, world, cameraMode);
  }

  return { renderWorld };
}
