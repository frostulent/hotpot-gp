// Offline WebGL Math & Color Utilities for HOTPOT GP 麻辣大奖赛 (v5)
// Right-handed Z-up coordinate system matching blender/hotpot_scene.py.

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------- Vector3

export function v3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

export function v3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function v3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function v3Scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function v3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function v3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function v3Len(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

export function v3Norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
}

export function v3Lerp(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

// ---------------------------------------------------------------- Matrix4 (column-major)

export function m4Identity() {
  const m = new Float32Array(16);
  m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1;
  return m;
}

export function m4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function m4Translate(x, y, z) {
  const m = m4Identity();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}

export function m4Scale(x, y, z) {
  const m = m4Identity();
  m[0] = x; m[5] = y; m[10] = z;
  return m;
}

export function m4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = m4Identity();
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
  return m;
}

export function m4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = m4Identity();
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
  return m;
}

export function m4RotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = m4Identity();
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
  return m;
}

export function m4TRS(pos, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  let m = m4Translate(pos[0], pos[1], pos[2]);
  if (rz !== 0) m = m4Multiply(m, m4RotateZ(rz));
  if (ry !== 0) m = m4Multiply(m, m4RotateY(ry));
  if (rx !== 0) m = m4Multiply(m, m4RotateX(rx));
  if (sx !== 1 || sy !== 1 || sz !== 1) m = m4Multiply(m, m4Scale(sx, sy, sz));
  return m;
}

export function m4Perspective(fovYRad, aspect, near, far) {
  const f = 1 / Math.tan(fovYRad * 0.5);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

export function m4Ortho(left, right, bottom, top, near, far) {
  const m = new Float32Array(16);
  const rl = right - left;
  const tb = top - bottom;
  const fn = far - near;
  m[0] = 2 / rl;
  m[5] = 2 / tb;
  m[10] = -2 / fn;
  m[12] = -(right + left) / rl;
  m[13] = -(top + bottom) / tb;
  m[14] = -(far + near) / fn;
  m[15] = 1;
  return m;
}

export function m4LookAt(eye, target, up = [0, 0, 1], rollRad = 0) {
  const f = v3Norm(v3Sub(target, eye));
  let s = v3Norm(v3Cross(f, up));
  let u = v3Cross(s, f);
  if (rollRad !== 0) {
    const cr = Math.cos(rollRad), sr = Math.sin(rollRad);
    const s2 = v3Add(v3Scale(s, cr), v3Scale(u, sr));
    const u2 = v3Add(v3Scale(s, -sr), v3Scale(u, cr));
    s = s2;
    u = u2;
  }
  const m = new Float32Array(16);
  m[0] = s[0];  m[1] = u[0];  m[2] = -f[0]; m[3] = 0;
  m[4] = s[1];  m[5] = u[1];  m[6] = -f[1]; m[7] = 0;
  m[8] = s[2];  m[9] = u[2];  m[10] = -f[2]; m[11] = 0;
  m[12] = -v3Dot(s, eye);
  m[13] = -v3Dot(u, eye);
  m[14] = v3Dot(f, eye);
  m[15] = 1;
  return m;
}

/** Upper-left 3x3 inverse transpose for transforming normals under non-uniform scale. */
export function m4NormalMat3(m) {
  const a00 = m[0], a01 = m[1], a02 = m[2];
  const a10 = m[4], a11 = m[5], a12 = m[6];
  const a20 = m[8], a21 = m[9], a22 = m[10];
  const b01 = a22 * a11 - a12 * a21;
  const b11 = -a22 * a10 + a12 * a20;
  const b21 = a21 * a10 - a11 * a20;
  let det = a00 * b01 + a01 * b11 + a02 * b21;
  if (Math.abs(det) < 1e-10) {
    return new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }
  det = 1 / det;
  // Transpose of inverse of upper-left 3x3 (column-major)
  return new Float32Array([
    b01 * det,
    b11 * det,
    b21 * det,
    (-a22 * a01 + a02 * a21) * det,
    (a22 * a00 - a02 * a20) * det,
    (-a21 * a00 + a01 * a20) * det,
    (a12 * a01 - a02 * a11) * det,
    (-a12 * a00 + a02 * a10) * det,
    (a11 * a00 - a01 * a10) * det,
  ]);
}

export function transformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

export function transformDir(nMat3, d) {
  const x = d[0], y = d[1], z = d[2];
  return v3Norm([
    nMat3[0] * x + nMat3[3] * y + nMat3[6] * z,
    nMat3[1] * x + nMat3[4] * y + nMat3[7] * z,
    nMat3[2] * x + nMat3[5] * y + nMat3[8] * z,
  ]);
}

// ---------------------------------------------------------------- Color Conversion

export function parseHex(hex) {
  const h = (hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [
    (parseInt(full.slice(0, 2), 16) || 0) / 255,
    (parseInt(full.slice(2, 4), 16) || 0) / 255,
    (parseInt(full.slice(4, 6), 16) || 0) / 255,
  ];
}

function srgbToLin(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function hexToLin(hex) {
  const [r, g, b] = parseHex(hex);
  return [srgbToLin(r), srgbToLin(g), srgbToLin(b)];
}

export function hexToSRGB(hex) {
  return parseHex(hex);
}

export function rgbToHsl(r, g, b) {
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

export function hslToHex(h, s, l) {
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
  const toH = (v) => Math.round(clamp((v + m) * 255, 0, 255)).toString(16).padStart(2, '0');
  return `#${toH(r1)}${toH(g1)}${toH(b1)}`;
}

export function makeVividHex(hex, minS = 0.72, minL = 0.36, maxL = 0.54) {
  const [r, g, b] = parseHex(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  return hslToHex(h, clamp(Math.max(minS, s * 1.15), 0, 0.96), clamp(l, minL, maxL));
}

export function seededRand(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
