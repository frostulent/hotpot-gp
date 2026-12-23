// Procedural Smooth-Shaded 3D Geometry Builders for HOTPOT GP 麻辣大奖赛 (v5)
// Mirrors blender/hotpot_scene.py proportions & beveled/lathed/tubed toy-like forms.
// Right-handed Z-up; kart forward = +Y, right = +X, up = +Z.

import {
  v3Add, v3Sub, v3Cross, v3Norm, v3Scale, v3Len,
  m4TRS, m4NormalMat3, transformPoint, transformDir,
  clamp, smoothstep,
} from './webgl-math.js';

/** Convert dynamic JS arrays into packed typed-array mesh descriptor. */
export function packMesh(pos, nrm, uv, idx) {
  const use32 = pos.length / 3 > 65535;
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nrm),
    uvs: new Float32Array(uv),
    indices: use32 ? new Uint32Array(idx) : new Uint16Array(idx),
    indexType: use32 ? 32 : 16,
  };
}

/** Merge multiple mesh descriptors into one draw call, applying optional mat4 transform to each. */
export function mergeMeshes(list) {
  const pos = [], nrm = [], uv = [], idx = [];
  let vBase = 0;
  for (const item of list) {
    if (!item) continue;
    const mesh = item.mesh || item;
    const mat = item.mat || null;
    const nMat = mat ? m4NormalMat3(mat) : null;
    const p = mesh.positions, n = mesh.normals, u = mesh.uvs, ii = mesh.indices;
    const vCount = p.length / 3;
    for (let i = 0; i < vCount; i++) {
      const px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2];
      const nx = n[i * 3], ny = n[i * 3 + 1], nz = n[i * 3 + 2];
      if (mat) {
        const tp = transformPoint(mat, [px, py, pz]);
        const tn = transformDir(nMat, [nx, ny, nz]);
        pos.push(tp[0], tp[1], tp[2]);
        nrm.push(tn[0], tn[1], tn[2]);
      } else {
        pos.push(px, py, pz);
        nrm.push(nx, ny, nz);
      }
      uv.push(u[i * 2], u[i * 2 + 1]);
    }
    for (let i = 0; i < ii.length; i++) idx.push(ii[i] + vBase);
    vBase += vCount;
  }
  return packMesh(pos, nrm, uv, idx);
}

/** Push a flat-shaded quad with automatic outward normal. */
function pushQuad(pos, nrm, uv, idx, a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1, forceN = null) {
  const e1 = v3Sub(b, a);
  const e2 = v3Sub(c, a);
  const n = forceN || v3Norm(v3Cross(e1, e2));
  const base = pos.length / 3;
  pos.push(...a, ...b, ...c, ...d);
  nrm.push(...n, ...n, ...n, ...n);
  uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

// ---------------------------------------------------------------- Primitives

/** Fast 12-triangle sharp box for distant skyline buildings, thin glow strips, bars & confetti. */
export function createBox(sx, sy, sz) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const pos = [], nrm = [], uv = [], idx = [];
  pushQuad(pos, nrm, uv, idx, [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], 0, 0, 1, 1, [0, 0, 1]);
  pushQuad(pos, nrm, uv, idx, [-hx, hy, -hz], [hx, hy, -hz], [hx, -hy, -hz], [-hx, -hy, -hz], 0, 0, 1, 1, [0, 0, -1]);
  pushQuad(pos, nrm, uv, idx, [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz], 0, 0, 1, 1, [1, 0, 0]);
  pushQuad(pos, nrm, uv, idx, [-hx, hy, -hz], [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], 0, 0, 1, 1, [-1, 0, 0]);
  pushQuad(pos, nrm, uv, idx, [-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], 0, 0, 1, 1, [0, 1, 0]);
  pushQuad(pos, nrm, uv, idx, [-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], 0, 0, 1, 1, [0, -1, 0]);
  return packMesh(pos, nrm, uv, idx);
}

/** Rounded/beveled box via superellipsoid/SDF corner rounding — glossy specular edges like Blender Bevel! */
export function createRoundedBox(sx, sy, sz, bevel = 0.08, segs = 2) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const r = Math.min(bevel, hx * 0.92, hy * 0.92, hz * 0.92);
  const ix = hx - r, iy = hy - r, iz = hz - r;
  const pos = [], nrm = [], uv = [], idx = [];
  const faces = [
    // u, v, w axes for cube faces (+X,-X,+Y,-Y,+Z,-Z)
    { n: [1, 0, 0],  u: [0, 1, 0], v: [0, 0, 1] },
    { n: [-1, 0, 0], u: [0, -1, 0], v: [0, 0, 1] },
    { n: [0, 1, 0],  u: [-1, 0, 0], v: [0, 0, 1] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { n: [0, 0, 1],  u: [1, 0, 0], v: [0, 1, 0] },
    { n: [0, 0, -1], u: [1, 0, 0], v: [0, -1, 0] },
  ];
  const s = Math.max(2, segs);
  // Sample non-uniform grid so vertices concentrate along beveled edges!
  const coords = [];
  for (let i = 0; i <= s * 2; i++) {
    const t = i / (s * 2);
    // Ease slightly toward +/- 1 ends for crisp rounded corners with flat broad sides
    coords.push(t < 0.5
      ? -1 + Math.pow(t * 2, 0.72)
      : 1 - Math.pow((1 - t) * 2, 0.72));
  }
  const nLine = coords.length;
  for (const f of faces) {
    const base = pos.length / 3;
    for (let j = 0; j < nLine; j++) {
      const vc = coords[j];
      for (let i = 0; i < nLine; i++) {
        const uc = coords[i];
        const px = (f.n[0] + f.u[0] * uc + f.v[0] * vc) * hx;
        const py = (f.n[1] + f.u[1] * uc + f.v[1] * vc) * hy;
        const pz = (f.n[2] + f.u[2] * uc + f.v[2] * vc) * hz;
        // Clamp to inner box, push out along direction by bevel radius
        const cx = clamp(px, -ix, ix);
        const cy = clamp(py, -iy, iy);
        const cz = clamp(pz, -iz, iz);
        let dx = px - cx, dy = py - cy, dz = pz - cz;
        const dl = Math.hypot(dx, dy, dz);
        if (dl > 1e-6) {
          dx /= dl; dy /= dl; dz /= dl;
        } else {
          dx = f.n[0]; dy = f.n[1]; dz = f.n[2];
        }
        pos.push(cx + dx * r, cy + dy * r, cz + dz * r);
        nrm.push(dx, dy, dz);
        uv.push((uc + 1) * 0.5, (vc + 1) * 0.5);
      }
    }
    for (let j = 0; j < nLine - 1; j++) {
      for (let i = 0; i < nLine - 1; i++) {
        const a = base + j * nLine + i;
        const b = a + 1;
        const c = a + nLine + 1;
        const d = a + nLine;
        idx.push(a, b, c, a, c, d);
      }
    }
  }
  return packMesh(pos, nrm, uv, idx);
}

/** Tapered rounded box (ideal for sleek kart nose cones). */
export function createNoseCone(wBack, wFront, len, hBack, hFront, bevel = 0.08) {
  const m = createRoundedBox(wBack, len, hBack, bevel, 4);
  const p = m.positions, n = m.normals;
  const halfL = len * 0.5;
  for (let i = 0; i < p.length; i += 3) {
    const t = clamp((p[i + 1] + halfL) / len, 0, 1); // 0 back -> 1 front (+Y)
    const sx = 1 + (wFront / wBack - 1) * Math.pow(t, 1.3);
    const sz = 1 + (hFront / hBack - 1) * Math.pow(t, 1.2);
    p[i] *= sx;
    p[i + 2] = p[i + 2] * sz - t * (hBack - hFront) * 0.42;
  }
  return recomputeNormals(m);
}

/** Simple textured quad plane facing -Y or +Z. */
export function createPlane(w, h, axis = 'z') {
  const hw = w * 0.5, hh = h * 0.5;
  const pos = [], nrm = [], uv = [], idx = [];
  if (axis === 'z') {
    pushQuad(pos, nrm, uv, idx, [-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0], 0, 0, 1, 1, [0, 0, 1]);
  } else if (axis === '-y') {
    pushQuad(pos, nrm, uv, idx, [-hw, 0, -hh], [hw, 0, -hh], [hw, 0, hh], [-hw, 0, hh], 0, 0, 1, 1, [0, -1, 0]);
  } else {
    pushQuad(pos, nrm, uv, idx, [hw, 0, -hh], [-hw, 0, -hh], [-hw, 0, hh], [hw, 0, hh], 0, 0, 1, 1, [0, 1, 0]);
  }
  return packMesh(pos, nrm, uv, idx);
}

/** Smooth UV sphere with optional anisotropic scaling & lantern ribbing. */
export function createSphere(radius = 1, uSegs = 24, vSegs = 16, sx = 1, sy = 1, sz = 1, ribAmp = 0, ribFreq = 12) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const th = u * Math.PI * 2;
      const rib = ribAmp > 0 ? 1 + ribAmp * Math.abs(Math.cos(th * ribFreq * 0.5)) : 1;
      const x = Math.cos(th) * sp * rib * radius * sx;
      const y = Math.sin(th) * sp * rib * radius * sy;
      const z = cp * radius * sz;
      pos.push(x, y, z);
      const nn = v3Norm([Math.cos(th) * sp / sx, Math.sin(th) * sp / sy, cp / sz]);
      nrm.push(...nn);
      uv.push(u, v);
    }
  }
  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      if (iv > 0) idx.push(a, d, b);
      if (iv < vSegs - 1) idx.push(b, d, c);
    }
  }
  return packMesh(pos, nrm, uv, idx);
}

/** Lathe profile [(r, z), ...] spun around Z axis. Profile winds bottom->top for outward normals. */
export function createLathe(profile, segs = 48, smooth = true) {
  const pos = [], nrm = [], uv = [], idx = [];
  const pLen = profile.length;
  // Compute profile tangents for smooth outward normals
  const pNorms = [];
  for (let j = 0; j < pLen; j++) {
    const prev = profile[Math.max(0, j - 1)];
    const next = profile[Math.min(pLen - 1, j + 1)];
    const dr = next[0] - prev[0];
    const dz = next[1] - prev[1];
    // Outward normal for bottom->top profile (counter-clockwise looking from top)
    const nl = Math.hypot(dz, -dr) || 1;
    pNorms.push([dz / nl, -dr / nl]);
  }
  if (!smooth) {
    // Hard-edge rings per segment pair
    for (let j = 0; j < pLen - 1; j++) {
      const [r0, z0] = profile[j];
      const [r1, z1] = profile[j + 1];
      const dr = r1 - r0, dz = z1 - z0;
      const nl = Math.hypot(dz, -dr) || 1;
      const nr = dz / nl, nz = -dr / nl;
      const base = pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const a = u * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(r0 * ca, r0 * sa, z0, r1 * ca, r1 * sa, z1);
        nrm.push(nr * ca, nr * sa, nz, nr * ca, nr * sa, nz);
        uv.push(u, j / (pLen - 1), u, (j + 1) / (pLen - 1));
      }
      for (let i = 0; i < segs; i++) {
        const k = base + i * 2;
        idx.push(k, k + 2, k + 3, k, k + 3, k + 1);
      }
    }
    return packMesh(pos, nrm, uv, idx);
  }
  for (let j = 0; j < pLen; j++) {
    const [r, z] = profile[j];
    const [nr, nz] = pNorms[j];
    const v = j / Math.max(1, pLen - 1);
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(r * ca, r * sa, z);
      nrm.push(nr * ca, nr * sa, nz);
      uv.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let j = 0; j < pLen - 1; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      idx.push(a, b, c, a, c, d);
    }
  }
  return packMesh(pos, nrm, uv, idx);
}

/** Smooth torus around Z axis, optionally elliptical in XY / Z. */
export function createTorus(rMaj, rMin, uSegs = 48, vSegs = 16, rMinZ = null) {
  const rz = rMinZ == null ? rMin : rMinZ;
  const pos = [], nrm = [], uv = [], idx = [];
  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    const a = u * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= vSegs; j++) {
      const v = j / vSegs;
      const b = v * Math.PI * 2;
      const cb = Math.cos(b), sb = Math.sin(b);
      const rr = rMaj + rMin * cb;
      pos.push(rr * ca, rr * sa, rz * sb);
      const nn = v3Norm([cb * ca / rMin, cb * sa / rMin, sb / rz]);
      nrm.push(...nn);
      uv.push(u, v);
    }
  }
  const stride = vSegs + 1;
  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      idx.push(a, b, c, a, c, d);
    }
  }
  return packMesh(pos, nrm, uv, idx);
}

/** Smooth cylinder / cone aligned along Z axis, with optional rounded shoulder bevels. */
export function createCylinder(rBot, rTop, h, segs = 20, cap = true, bevel = 0) {
  const hh = h * 0.5;
  if (bevel > 0 && cap) {
    const b = Math.min(bevel, hh * 0.45, Math.min(rBot, rTop) * 0.4);
    const prof = [
      [0, -hh],
      [rBot - b, -hh],
      [rBot - b * 0.25, -hh + b * 0.25],
      [rBot, -hh + b],
      [rTop, hh - b],
      [rTop - b * 0.25, hh - b * 0.25],
      [rTop - b, hh],
      [0, hh],
    ];
    return createLathe(prof, segs, true);
  }
  const prof = cap ? [[0, -hh], [rBot, -hh], [rBot, -hh], [rTop, hh], [rTop, hh], [0, hh]] : [[rBot, -hh], [rTop, hh]];
  return createLathe(prof, segs, !cap);
}

/** Extruded smooth tube along 3D polyline with optional taper function. */
export function createTube(pts, radius, segs = 10, cap = true, taper = null) {
  const pos = [], nrm = [], uv = [], idx = [];
  const n = pts.length;
  if (n < 2) return packMesh(pos, nrm, uv, idx);
  let prevU = null;
  for (let i = 0; i < n; i++) {
    const t = v3Norm(
      i === 0 ? v3Sub(pts[1], pts[0])
        : i === n - 1 ? v3Sub(pts[n - 1], pts[n - 2])
          : v3Sub(pts[i + 1], pts[i - 1])
    );
    let u;
    if (!prevU) {
      const ref = Math.abs(t[2]) < 0.88 ? [0, 0, 1] : [1, 0, 0];
      u = v3Norm(v3Cross(t, ref));
    } else {
      // Parallel transport to prevent twist jumps
      const proj = v3Sub(prevU, v3Scale(t, prevU[0] * t[0] + prevU[1] * t[1] + prevU[2] * t[2]));
      u = v3Len(proj) > 1e-4 ? v3Norm(proj) : v3Norm(v3Cross(t, [0, 0, 1]));
    }
    prevU = u;
    const v = v3Cross(t, u);
    const frac = i / (n - 1);
    const r = taper ? radius * taper(frac) : radius;
    const p = pts[i];
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = u[0] * ca + v[0] * sa;
      const ny = u[1] * ca + v[1] * sa;
      const nz = u[2] * ca + v[2] * sa;
      pos.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r);
      nrm.push(nx, ny, nz);
      uv.push(s / segs, frac);
    }
  }
  const stride = segs + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const a = i * stride + s;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      idx.push(a, b, c, a, c, d);
    }
  }
  if (cap) {
    // Start cap
    const t0 = v3Norm(v3Sub(pts[1], pts[0]));
    const n0 = v3Scale(t0, -1);
    const c0 = pos.length / 3;
    pos.push(...pts[0]); nrm.push(...n0); uv.push(0.5, 0.5);
    const r0 = taper ? radius * taper(0) : radius;
    for (let s = 0; s < segs; s++) {
      const pA = [pos[(s) * 3], pos[(s) * 3 + 1], pos[(s) * 3 + 2]];
      const pB = [pos[(s + 1) * 3], pos[(s + 1) * 3 + 1], pos[(s + 1) * 3 + 2]];
      const ia = pos.length / 3;
      if (r0 > 0) {
        pos.push(...pB, ...pA);
        nrm.push(...n0, ...n0);
        uv.push(0, 0, 1, 0);
        idx.push(c0, ia, ia + 1);
      }
    }
    // End cap
    const t1 = v3Norm(v3Sub(pts[n - 1], pts[n - 2]));
    const c1 = pos.length / 3;
    pos.push(...pts[n - 1]); nrm.push(...t1); uv.push(0.5, 0.5);
    const off = (n - 1) * stride;
    for (let s = 0; s < segs; s++) {
      const pA = [pos[(off + s) * 3], pos[(off + s) * 3 + 1], pos[(off + s) * 3 + 2]];
      const pB = [pos[(off + s + 1) * 3], pos[(off + s + 1) * 3 + 1], pos[(off + s + 1) * 3 + 2]];
      const ia = pos.length / 3;
      pos.push(...pA, ...pB);
      nrm.push(...t1, ...t1);
      uv.push(0, 0, 1, 0);
      idx.push(c1, ia, ia + 1);
    }
  }
  return packMesh(pos, nrm, uv, idx);
}

/** 3D faceted 5-point star (for orbiting stun stars). */
export function createStar3D(rOut = 0.17, rIn = 0.075, thick = 0.065) {
  const pos = [], nrm = [], uv = [], idx = [];
  const vf = [], vb = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? rOut : rIn;
    vf.push([r * Math.cos(a), thick * 0.5, r * Math.sin(a)]);
    vb.push([r * Math.cos(a), -thick * 0.5, r * Math.sin(a)]);
  }
  const cf = [0, thick * 0.9, 0];
  const cb = [0, -thick * 0.9, 0];
  const pushTri = (a, b, c) => {
    const n = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    nrm.push(...n, ...n, ...n);
    uv.push(0, 0, 1, 0, 0.5, 1);
    idx.push(base, base + 1, base + 2);
  };
  for (let i = 0; i < 10; i++) {
    const i1 = (i + 1) % 10;
    pushTri(cf, vf[i], vf[i1]);
    pushTri(cb, vb[i1], vb[i]);
    pushQuad(pos, nrm, uv, idx, vf[i], vb[i], vb[i1], vf[i1]);
  }
  return packMesh(pos, nrm, uv, idx);
}

/** Recompute smooth vertex normals by averaging adjacent face normals. */
export function recomputeNormals(mesh) {
  const p = mesh.positions, ii = mesh.indices;
  const n = new Float32Array(p.length);
  for (let k = 0; k < ii.length; k += 3) {
    const i0 = ii[k] * 3, i1 = ii[k + 1] * 3, i2 = ii[k + 2] * 3;
    const e1x = p[i1] - p[i0], e1y = p[i1 + 1] - p[i0 + 1], e1z = p[i1 + 2] - p[i0 + 2];
    const e2x = p[i2] - p[i0], e2y = p[i2 + 1] - p[i0 + 1], e2z = p[i2 + 2] - p[i0 + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    n[i0] += nx; n[i0 + 1] += ny; n[i0 + 2] += nz;
    n[i1] += nx; n[i1 + 1] += ny; n[i1 + 2] += nz;
    n[i2] += nx; n[i2 + 1] += ny; n[i2 + 2] += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return { ...mesh, normals: n };
}

/** Thick quad block extruded vertically between zDn and zUp (for curbs, dashes, checkered lines). */
function addThickQuad(pos, nrm, uv, idx, a, b, c, d, zUp, zDn, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  const ta = [a[0], a[1], a[2] + zUp], tb = [b[0], b[1], b[2] + zUp];
  const tc = [c[0], c[1], c[2] + zUp], td = [d[0], d[1], d[2] + zUp];
  const ba = [a[0], a[1], a[2] + zDn], bb = [b[0], b[1], b[2] + zDn];
  const bc = [c[0], c[1], c[2] + zDn], bd = [d[0], d[1], d[2] + zDn];
  pushQuad(pos, nrm, uv, idx, ta, tb, tc, td, u0, v0, u1, v1);
  pushQuad(pos, nrm, uv, idx, bd, bc, bb, ba, u0, v0, u1, v1);
  pushQuad(pos, nrm, uv, idx, ba, bb, tb, ta);
  pushQuad(pos, nrm, uv, idx, bb, bc, tc, tb);
  pushQuad(pos, nrm, uv, idx, bc, bd, td, tc);
  pushQuad(pos, nrm, uv, idx, bd, ba, ta, td);
}

// ---------------------------------------------------------------- Shared Prop Prototypes

export function buildChiliMesh() {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const ang = t * 1.15;
    pts.push([Math.sin(ang) * 0.72, (t - 0.5) * 1.45, 0.08 * Math.sin(t * Math.PI)]);
  }
  const body = createTube(pts, 0.175, 10, true, (u) => Math.max(0.08, Math.sin((1 - u) * Math.PI * 0.72) * (1 - u * 0.35)));
  const stem = createTube(
    [[0.0, -0.70, 0.02], [-0.08, -0.92, 0.10], [-0.18, -1.08, 0.16]],
    0.048, 6, true, (u) => 1 - 0.45 * u
  );
  return { body, stem };
}

export function buildScallionRingMesh() {
  return createTorus(0.19, 0.055, 16, 8, 0.048);
}

export function buildLotusMesh() {
  const body = createCylinder(0.62, 0.62, 0.14, 22, true, 0.025);
  const holes = [];
  holes.push({ mesh: createCylinder(0.088, 0.088, 0.165, 10, true), mat: m4TRS([0, 0, 0]) });
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    holes.push({ mesh: createCylinder(0.088, 0.088, 0.165, 10, true), mat: m4TRS([0.33 * Math.cos(a), 0.33 * Math.sin(a), 0]) });
  }
  return { body, holes: mergeMeshes(holes) };
}

export function buildMushroomMesh() {
  const cap = createSphere(0.45, 14, 10, 1, 1, 0.62);
  const p = cap.positions;
  for (let i = 0; i < p.length; i += 3) {
    if (p[i + 2] < 0) p[i + 2] *= 0.2;
  }
  return recomputeNormals(cap);
}

export function buildLanternMeshes() {
  const body = createSphere(1.0, 22, 14, 0.90, 0.90, 0.72, 0.068, 12);
  const capParts = [
    { mesh: createCylinder(0.28, 0.22, 0.12, 14, true, 0.02), mat: m4TRS([0, 0, 0.70]) },
    { mesh: createCylinder(0.22, 0.28, 0.12, 14, true, 0.02), mat: m4TRS([0, 0, -0.70]) },
    { mesh: createCylinder(0.032, 0.072, 0.44, 8, true), mat: m4TRS([0, 0, -0.98]) },
  ];
  return { body, goldTrim: mergeMeshes(capParts) };
}

export function buildSkewerMeshes() {
  const stick = createCylinder(0.11, 0.048, 8.2, 8, true);
  const meatballList = [];
  const fishcakeList = [];
  const scallionList = [];
  const zs = [1.8, 3.0, 4.2, 5.4, 6.4];
  for (let k = 0; k < zs.length; k++) {
    const z = zs[k];
    if (k === 0 || k === 2 || k === 4) {
      meatballList.push({ mesh: createSphere(0.62, 14, 10, 1, 1, 0.86), mat: m4TRS([0, 0, z]) });
    } else if (k === 1) {
      fishcakeList.push({ mesh: createCylinder(0.56, 0.56, 0.64, 14, true, 0.08), mat: m4TRS([0, 0, z]) });
    } else {
      scallionList.push({ mesh: createCylinder(0.46, 0.46, 0.46, 12, true, 0.06), mat: m4TRS([0, 0, z]) });
    }
  }
  return {
    stick: mergeMeshes([{ mesh: stick, mat: m4TRS([0, 0, 3.0]) }]),
    meatball: mergeMeshes(meatballList),
    fishcake: mergeMeshes(fishcakeList),
    scallion: mergeMeshes(scallionList),
  };
}

export function buildCrateMeshes() {
  const body = createRoundedBox(0.92, 0.92, 0.92, 0.11, 2);
  const bars = [];
  for (const sz of [-0.465, 0.465]) {
    for (const sy of [-0.465, 0.465]) {
      bars.push({ mesh: createBox(1.00, 0.088, 0.088), mat: m4TRS([0, sy, sz]) });
    }
  }
  for (const sx of [-0.465, 0.465]) {
    for (const sy of [-0.465, 0.465]) {
      bars.push({ mesh: createBox(0.088, 0.088, 1.00), mat: m4TRS([sx, sy, 0]) });
    }
  }
  for (const sx of [-0.465, 0.465]) {
    for (const sz of [-0.465, 0.465]) {
      bars.push({ mesh: createBox(0.088, 1.00, 0.088), mat: m4TRS([sx, 0, sz]) });
    }
  }
  const faces = mergeMeshes([
    { mesh: createPlane(0.84, 0.84, '-y'), mat: m4TRS([0, -0.472, 0]) },
    { mesh: createPlane(0.84, 0.84, '+y'), mat: m4TRS([0, 0.472, 0]) },
    { mesh: createPlane(0.84, 0.84, '-y'), mat: m4TRS([-0.472, 0, 0], 0, 0, -Math.PI * 0.5) },
    { mesh: createPlane(0.84, 0.84, '-y'), mat: m4TRS([0.472, 0, 0], 0, 0, Math.PI * 0.5) },
    { mesh: createPlane(0.84, 0.84, 'z'),  mat: m4TRS([0, 0, 0.472]) },
  ]);
  return { body, rim: mergeMeshes(bars), faces };
}

export function buildStarMineMesh() {
  const parts = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    parts.push({
      mesh: createCylinder(0.145, 0.04, 0.48, 8, true),
      mat: m4TRS([0.27 * Math.cos(a), 0.27 * Math.sin(a), 0.12], 0, Math.PI * 0.5, a),
    });
  }
  parts.push({ mesh: createSphere(0.18, 12, 8), mat: m4TRS([0, 0, 0.13]) });
  return mergeMeshes(parts);
}

export function buildExhaustFlamesMesh() {
  const outList = [];
  const inList = [];
  for (const sgn of [-1, 1]) {
    // Flame points backward (-Y) and slightly upward (+Z), angled outward slightly
    const m = m4TRS([sgn * 0.27, -1.46, 0.67], -Math.PI * 0.5 + 0.28, 0, sgn * -0.17);
    const mIn = m4TRS([sgn * 0.27, -1.32, 0.63], -Math.PI * 0.5 + 0.28, 0, sgn * -0.17);
    outList.push({ mesh: createCylinder(0.015, 0.105, 0.96, 12, true), mat: m });
    inList.push({ mesh: createCylinder(0.008, 0.058, 0.58, 10, true), mat: mIn });
  }
  return { outer: mergeMeshes(outList), inner: mergeMeshes(inList) };
}

export function buildDriftSparksMesh() {
  const listA = [], listB = [];
  for (let k = 0; k < 10; k++) {
    const px = 0.86 + 0.14 * (k % 3) + 0.06 * k;
    const py = -0.82 - k * 0.17;
    const pz = 0.11 + 0.06 * Math.sin(k * 0.9) + (k % 2) * 0.05;
    const rad = 0.045 + 0.02 * (1 - k / 11);
    const m = m4TRS([px, py, pz], -Math.PI * 0.5 + 0.22, 0, 0.30);
    (k % 2 === 0 ? listA : listB).push({ mesh: createCylinder(0.005, rad, 0.38, 6, true), mat: m });
  }
  return { a: mergeMeshes(listA), b: mergeMeshes(listB) };
}

export function buildStunStarsMesh() {
  const parts = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    parts.push({
      mesh: createStar3D(0.17, 0.075, 0.065),
      mat: m4TRS([0.52 * Math.cos(a), -0.10 + 0.52 * Math.sin(a), 1.62 + 0.06 * Math.sin(k * 2)], 0, 0, a),
    });
  }
  return mergeMeshes(parts);
}

// ---------------------------------------------------------------- Hero Multi-Part Kart Builder

export function buildKartBaseMeshes() {
  // Primary painted glossy chassis (facing +Y)
  const body = mergeMeshes([
    { mesh: createRoundedBox(1.06, 1.88, 0.24, 0.08, 2), mat: m4TRS([0, 0, 0.30]) },
    { mesh: createNoseCone(0.76, 0.52, 0.72, 0.28, 0.18, 0.08), mat: m4TRS([0, 0.92, 0.38]) },
    { mesh: createRoundedBox(0.36, 1.24, 0.34, 0.09, 2), mat: m4TRS([-0.50, -0.05, 0.42]) },
    { mesh: createRoundedBox(0.36, 1.24, 0.34, 0.09, 2), mat: m4TRS([0.50, -0.05, 0.42]) },
    { mesh: createRoundedBox(0.92, 0.68, 0.42, 0.10, 2), mat: m4TRS([0, -0.68, 0.50]) },
  ]);

  // Secondary trim (front bumper, center hood stripe, side skirts, rear spoiler wing & struts & endplates)
  const trim = mergeMeshes([
    { mesh: createRoundedBox(0.86, 0.24, 0.16, 0.05, 2), mat: m4TRS([0, 1.24, 0.26]) },
    { mesh: createBox(0.32, 0.86, 0.09), mat: m4TRS([0, 0.80, 0.50]) },
    { mesh: createBox(0.09, 0.96, 0.18), mat: m4TRS([-0.65, -0.05, 0.42]) },
    { mesh: createBox(0.09, 0.96, 0.18), mat: m4TRS([0.65, -0.05, 0.42]) },
  ]);

  const spoiler = mergeMeshes([
    { mesh: createBox(0.08, 0.24, 0.44), mat: m4TRS([-0.34, -0.84, 0.86], -0.31) },
    { mesh: createBox(0.08, 0.24, 0.44), mat: m4TRS([0.34, -0.84, 0.86], -0.31) },
    { mesh: createRoundedBox(1.42, 0.42, 0.088, 0.03, 2), mat: m4TRS([0, -0.92, 1.10], 0.24) },
    { mesh: createBox(0.075, 0.48, 0.28), mat: m4TRS([-0.72, -0.92, 1.12]) },
    { mesh: createBox(0.075, 0.48, 0.28), mat: m4TRS([0.72, -0.92, 1.12]) },
  ]);

  // Dark cockpit tub, seat backrest, steering column + wheel, gloves
  const cockpit = mergeMeshes([
    { mesh: createBox(0.64, 0.72, 0.20), mat: m4TRS([0, -0.08, 0.44]) },
    { mesh: createBox(0.56, 0.16, 0.46), mat: m4TRS([0, -0.34, 0.64], -0.28) },
    { mesh: createCylinder(0.038, 0.032, 0.38, 8, true), mat: m4TRS([0, 0.30, 0.62], 0.66) },
    { mesh: createTorus(0.14, 0.028, 14, 6), mat: m4TRS([0, 0.18, 0.76], 0.91) },
    { mesh: createSphere(0.074, 8, 6), mat: m4TRS([-0.135, 0.18, 0.76]) },
    { mesh: createSphere(0.074, 8, 6), mat: m4TRS([0.135, 0.18, 0.76]) },
  ]);

  // Twin headlights
  const headlights = mergeMeshes([
    { mesh: createSphere(0.095, 12, 8, 1, 0.55, 1), mat: m4TRS([-0.30, 1.20, 0.42]) },
    { mesh: createSphere(0.095, 12, 8, 1, 0.55, 1), mat: m4TRS([0.30, 1.20, 0.42]) },
  ]);

  // Driver suit torso + bent arms
  const driverSuit = mergeMeshes([
    { mesh: createCylinder(0.23, 0.20, 0.40, 14, true, 0.05), mat: m4TRS([0, -0.14, 0.68]) },
    { mesh: createTube([[-0.21, -0.10, 0.80], [-0.26, 0.05, 0.76], [-0.14, 0.18, 0.76]], 0.070, 8, true) },
    { mesh: createTube([[0.21, -0.10, 0.80], [0.26, 0.05, 0.76], [0.14, 0.18, 0.76]], 0.070, 8, true) },
  ]);

  // Oversized glossy helmet sphere + curved forward visor
  const helmet = mergeMeshes([
    { mesh: createSphere(0.295, 24, 18), mat: m4TRS([0, -0.12, 1.12]) },
  ]);
  const visor = mergeMeshes([
    { mesh: createSphere(0.278, 18, 12, 0.98, 0.92, 0.55), mat: m4TRS([0, -0.052, 1.13]) },
  ]);

  // Chrome twin exhausts + axles
  const chrome = mergeMeshes([
    { mesh: createCylinder(0.09, 0.118, 0.46, 14, true, 0.018), mat: m4TRS([-0.27, -1.04, 0.56], -Math.PI * 0.5 + 0.28, 0, 0.20) },
    { mesh: createCylinder(0.09, 0.118, 0.46, 14, true, 0.018), mat: m4TRS([0.27, -1.04, 0.56], -Math.PI * 0.5 + 0.28, 0, -0.20) },
    { mesh: createCylinder(0.052, 0.052, 1.36, 10, true), mat: m4TRS([0, 0.66, 0.27], 0, Math.PI * 0.5, 0) },
    { mesh: createCylinder(0.062, 0.062, 1.50, 10, true), mat: m4TRS([0, -0.60, 0.34], 0, Math.PI * 0.5, 0) },
  ]);

  // 4 chunky beveled tires (front & rear) + gold rims + hubcaps
  const wheelSpecs = [
    [-0.68, 0.66, 0.27, 0.22],
    [0.68, 0.66, 0.27, 0.22],
    [-0.76, -0.60, 0.34, 0.29],
    [0.76, -0.60, 0.34, 0.29],
  ];
  const frontTire = createCylinder(0.27, 0.27, 0.22, 16, true, 0.05);
  const rearTire = createCylinder(0.34, 0.34, 0.29, 16, true, 0.06);
  const frontRim = mergeMeshes([
    { mesh: createCylinder(0.156, 0.156, 0.255, 12, true, 0.016) },
    { mesh: createCylinder(0.062, 0.045, 0.31, 8, true) },
  ]);
  const rearRim = mergeMeshes([
    { mesh: createCylinder(0.198, 0.198, 0.325, 12, true, 0.02) },
    { mesh: createCylinder(0.078, 0.056, 0.38, 8, true) },
  ]);

  const tireParts = [];
  const rimParts = [];
  for (let i = 0; i < wheelSpecs.length; i++) {
    const [wx, wy, wr] = wheelSpecs[i];
    const m = m4TRS([wx, wy, wr], 0, Math.PI * 0.5, 0);
    tireParts.push({ mesh: i < 2 ? frontTire : rearTire, mat: m });
    rimParts.push({ mesh: i < 2 ? frontRim : rearRim, mat: m });
  }

  return {
    body,
    trim,
    spoiler,
    cockpit,
    headlights,
    driverSuit,
    helmet,
    visor,
    chrome,
    tires: mergeMeshes(tireParts),
    rims: mergeMeshes(rimParts),
  };
}

/** Signature hotpot ingredient topping mounted behind the cockpit (all 16 karts supported!). */
export function buildToppingMeshes(topping) {
  const pos = [0, -0.62, 0.84];
  switch (topping) {
    case 'egg':
    case 'quail':
      return [
        { mesh: createSphere(0.28, 14, 10, 1.0, 1.32, 0.48), mat: m4TRS([pos[0], pos[1], pos[2] - 0.04]), color: '#fffbf0', rough: 0.18, coat: 0.85 },
        { mesh: createSphere(0.155, 12, 10, 1.0, 1.0, 0.65), mat: m4TRS([pos[0], pos[1] + 0.02, pos[2] + 0.07]), color: '#ff9800', rough: 0.12, coat: 0.95, emis: 0.25 },
      ];
    case 'pot':
      return [
        { mesh: createCylinder(0.25, 0.32, 0.26, 18, true, 0.03), mat: m4TRS([pos[0], pos[1], pos[2] + 0.02]), color: '#ffd43b', metal: 0.96, rough: 0.14, coat: 0.5 },
        { mesh: createCylinder(0.27, 0.27, 0.06, 16, true), mat: m4TRS([pos[0], pos[1], pos[2] + 0.14]), color: '#e01f0c', rough: 0.08, coat: 1.0, emis: 0.22 },
      ];
    case 'lotus':
      return [
        { mesh: createCylinder(0.34, 0.34, 0.12, 20, true, 0.02), mat: m4TRS([pos[0], pos[1], pos[2] + 0.14], 1.18), color: '#f7e8cb', rough: 0.30, coat: 0.45 },
      ];
    case 'shrimp':
      return [
        { mesh: createTube([[0, -0.22, 0], [0.14, 0.04, 0.16], [0, 0.26, 0.22]], 0.14, 10, true, (u) => 1 - 0.55 * u), mat: m4TRS([pos[0], pos[1], pos[2] + 0.02]), color: '#ff758f', rough: 0.22, coat: 0.85 },
      ];
    case 'mushroom':
    case 'enoki':
      return [
        { mesh: createSphere(0.31, 14, 8, 1, 1, 0.65), mat: m4TRS([pos[0], pos[1], pos[2] + 0.06]), color: topping === 'enoki' ? '#fff3d4' : '#854e26', rough: 0.30, coat: 0.55 },
        { mesh: createCylinder(0.11, 0.09, 0.22, 10, true), mat: m4TRS([pos[0], pos[1], pos[2] - 0.04]), color: '#efe0c4', rough: 0.48 },
      ];
    case 'tofu':
    case 'spam':
    case 'ciba':
      return [
        {
          mesh: createRoundedBox(0.46, 0.42, 0.24, 0.05, 3),
          mat: m4TRS([pos[0], pos[1], pos[2] + 0.05], 0.12),
          color: topping === 'tofu' ? '#e1f5fe' : topping === 'spam' ? '#ff80ab' : '#a16207',
          rough: 0.28, coat: 0.55,
        },
      ];
    case 'celtuce':
    case 'melon':
      return [
        { mesh: createCylinder(0.24, 0.20, 0.42, 14, true, 0.05), mat: m4TRS([pos[0], pos[1], pos[2] + 0.08], 1.25), color: '#22c55e', rough: 0.26, coat: 0.65 },
      ];
    case 'garlic':
    case 'sesame':
      return [
        { mesh: createSphere(0.26, 14, 10, 1.0, 1.0, 1.1), mat: m4TRS([pos[0], pos[1], pos[2] + 0.07]), color: topping === 'garlic' ? '#fef9c3' : '#f59e0b', rough: 0.26, coat: 0.6 },
      ];
    case 'aorta':
    case 'ribbon':
      return [
        { mesh: createTorus(0.20, 0.075, 16, 8), mat: m4TRS([pos[0], pos[1], pos[2] + 0.08], 0.9), color: topping === 'aorta' ? '#ffca28' : '#fb923c', rough: 0.22, coat: 0.8 },
      ];
    default: {
      // 'tripe', 'beef', 'chili' -> bold curved glossy chili horn
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        pts.push([0, -0.34 + t * 0.80, 0.14 * Math.sin(t * Math.PI)]);
      }
      return [
        {
          mesh: createTube(pts, 0.145, 10, true, (u) => Math.max(0.12, Math.sin((1 - u) * Math.PI * 0.72))),
          mat: m4TRS([pos[0], pos[1] + 0.08, pos[2] + 0.08], 0.28, 0, -0.2),
          color: '#ee1814', rough: 0.14, coat: 0.95, emis: 0.15,
        },
      ];
    }
  }
}

// ---------------------------------------------------------------- Podium, Trophy & Medal Wall

export function buildTrophyMeshes() {
  const plinth = createCylinder(0.54, 0.46, 0.36, 22, true, 0.03);
  const prof = [
    [0.0, 0.36], [0.36, 0.36], [0.28, 0.50], [0.14, 0.62], [0.12, 0.90],
    [0.24, 1.05], [0.48, 1.32], [0.58, 1.72], [0.63, 1.88], [0.56, 1.90],
    [0.46, 1.56], [0.28, 1.24], [0.0, 1.20],
  ];
  const cup = createLathe(prof, 36, true);
  const handles = [];
  for (const sgn of [-1, 1]) {
    handles.push({
      mesh: createTube([
        [sgn * 0.44, 0, 1.28],
        [sgn * 0.79, 0, 1.36],
        [sgn * 0.85, 0, 1.66],
        [sgn * 0.58, 0, 1.78],
      ], 0.064, 10, true),
    });
  }
  return { plinth, cup: mergeMeshes([{ mesh: cup }, ...handles]) };
}

export function buildPodiumStageMeshes(unlockedCount = 18) {
  // Centered at (0,0,0) in local podium root space, Z=0 is table surface
  const stageDeck = mergeMeshes([
    { mesh: createRoundedBox(10.8, 6.8, 0.50, 0.08, 3), mat: m4TRS([0, -0.4, 0.25]) },
  ]);
  const stageTrim = mergeMeshes([
    { mesh: createRoundedBox(10.9, 0.18, 0.14, 0.03, 2), mat: m4TRS([0, -3.82, 0.45]) },
  ]);

  const specs = [
    { label: '1', x: 0, h: 2.25, w: 3.35, d: 3.45 },
    { label: '2', x: -3.25, h: 1.55, w: 2.95, d: 3.05 },
    { label: '3', x: 3.25, h: 1.02, w: 2.95, d: 3.05 },
  ];
  const blocks = [];
  const caps = [];
  const numPlanes = [];
  const stepTops = {};
  for (const s of specs) {
    blocks.push(mergeMeshes([{ mesh: createRoundedBox(s.w, s.d, s.h, 0.09, 2), mat: m4TRS([s.x, 0, 0.5 + s.h * 0.5]) }]));
    caps.push(mergeMeshes([{ mesh: createRoundedBox(s.w + 0.22, s.d + 0.22, 0.14, 0.04, 2), mat: m4TRS([s.x, 0, 0.5 + s.h + 0.06]) }]));
    numPlanes.push(createPlane(s.label === '1' ? 1.15 : 0.95, s.label === '1' ? 1.25 : 1.05, '-y'));
    stepTops[s.label] = [s.x, 0.15, 0.5 + s.h + 0.13];
  }

  // Two symmetrical flanking 27-medal wall boards (5x3 = 15 left, 4x3 = 12 right!) with convex gleaming discs
  const discMesh = createSphere(0.255, 16, 10, 1.0, 1.0, 0.36);
  const discXform = m4TRS([0, 0, 0], Math.PI * 0.5, 0, 0);
  const boards = [];
  const boardRims = [];
  const goldDiscs = [];
  const lockDiscs = [];
  const wingSpecs = [
    { ox: -5.2, oy: 2.55, yaw: 0.28, cols: 5, rows: 3 },
    { ox: 5.2, oy: 2.55, yaw: -0.28, cols: 4, rows: 3 },
  ];
  let gIdx = 0;
  for (const w of wingSpecs) {
    const bw = w.cols * 0.68 + 0.55;
    const bh = w.rows * 0.68 + 0.65;
    const wm = m4TRS([w.ox, w.oy, 2.65], 0, 0, w.yaw);
    boards.push({ mesh: createRoundedBox(bw, 0.16, bh, 0.06, 3), mat: wm });
    for (const sz of [-bh * 0.5, bh * 0.5]) {
      boardRims.push({ mesh: createRoundedBox(bw + 0.18, 0.22, 0.12, 0.03, 2), mat: multiplyM(wm, m4TRS([0, -0.02, sz])) });
    }
    for (let r = 0; r < w.rows; r++) {
      for (let c = 0; c < w.cols; c++) {
        const mx = (c - (w.cols - 1) * 0.5) * 0.66;
        const mz = ((w.rows - 1) * 0.5 - r) * 0.66;
        const dm = multiplyM(wm, multiplyM(m4TRS([mx, -0.10, mz]), discXform));
        // Mirror screenshot pattern cleanly when 18/27 unlocked (12 left + 6 right)
        const unlocked = gIdx < unlockedCount;
        (unlocked ? goldDiscs : lockDiscs).push({ mesh: discMesh, mat: dm });
        gIdx++;
      }
    }
  }

  return {
    stageDeck,
    stageTrim,
    stepBlocks: blocks,
    stepCaps: caps,
    numPlanes,
    numCoords: specs.map((s) => [s.x, -s.d * 0.5 - 0.055, 0.5 + s.h * 0.52]),
    stepTops,
    medalBoards: mergeMeshes(boards),
    medalRims: mergeMeshes(boardRims),
    medalGold: mergeMeshes(goldDiscs),
    medalLock: mergeMeshes(lockDiscs),
  };
}

function multiplyM(a, b) {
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

// ---------------------------------------------------------------- Dynamic World Builders (for ANY Track!)

/** Build giant cauldron pot wall, thick brass torus rim, outer belt & rivets, ear handles, table, bowls, chopsticks, mountains & skyline. */
export function buildCauldronAndEnvironment(potR, tableZ = -3.65) {
  const scaleR = potR / 14.9;
  const prof = [
    [0.0, -3.55],
    [11.6 * scaleR, -3.55],
    [13.8 * scaleR, -3.05],
    [15.4 * scaleR, -1.90],
    [16.25 * scaleR, -0.30],
    [16.05 * scaleR, 0.85],
    [15.60 * scaleR, 1.18],
    [14.90 * scaleR, 1.05],
    [14.90 * scaleR, -1.10],
    [0.0, -1.10],
  ];
  const potBody = createLathe(prof, 80, true);
  const rimTorus = mergeMeshes([
    { mesh: createTorus(15.62 * scaleR, 0.84 * scaleR, 80, 18, 0.45), mat: m4TRS([0, 0, 1.24]) },
  ]);

  const decorParts = [];
  for (const [zb, rad] of [[0.15, 16.24 * scaleR], [-1.45, 15.74 * scaleR]]) {
    decorParts.push({ mesh: createCylinder(rad, rad * 0.996, 0.24, 68, false), mat: m4TRS([0, 0, zb]) });
  }
  const rivet = createSphere(0.15, 8, 6);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    decorParts.push({ mesh: rivet, mat: m4TRS([16.30 * scaleR * Math.cos(a), 16.30 * scaleR * Math.sin(a), 0.15]) });
  }
  // Twin heavy curved Chongqing ear handles
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const ang = ((-52 + 104 * t) * Math.PI) / 180;
      const rr = (16.1 + 2.35 * Math.sin(t * Math.PI)) * scaleR;
      pts.push([rr * Math.sin(ang * 0.34), side * rr * Math.cos(ang * 0.34), 0.65 + 0.85 * Math.sin(t * Math.PI)]);
    }
    decorParts.push({ mesh: createTube(pts, 0.34, 12, true) });
    for (const end of [pts[0], pts[pts.length - 1]]) {
      decorParts.push({ mesh: createSphere(0.52, 10, 8, 1.0, 0.55, 1.0), mat: m4TRS(end) });
    }
  }
  const brassDecor = mergeMeshes(decorParts);

  // Dark warm walnut wood table plane
  const tablePos = [], tableNrm = [], tableUv = [], tableIdx = [];
  const tw = 95;
  pushQuad(tablePos, tableNrm, tableUv, tableIdx, [-tw, -tw, tableZ], [tw, -tw, tableZ], [tw, tw, tableZ], [-tw, tw, tableZ], 0, 0, 12, 12, [0, 0, 1]);
  const woodTable = packMesh(tablePos, tableNrm, tableUv, tableIdx);

  // Outer dipping bowls & lacquered chopsticks for scale cues (seen in podium shot)
  const bowlProf = [[0, 0], [1.1, 0], [1.55, 0.65], [1.85, 1.45], [1.72, 1.50], [1.42, 0.72], [0, 0.38]];
  const bowlMesh = createLathe(bowlProf, 26, true);
  const sideBowls = mergeMeshes([
    { mesh: bowlMesh, mat: m4TRS([-21.5 * scaleR, -10.0 * scaleR, tableZ], 0, 0, 0, 1.3, 1.3, 1.3) },
    { mesh: bowlMesh, mat: m4TRS([21.0 * scaleR, -7.5 * scaleR, tableZ], 0, 0, 0, 1.15, 1.15, 1.15) },
    { mesh: bowlMesh, mat: m4TRS([19.5 * scaleR, 13.0 * scaleR, tableZ], 0, 0, 0, 1.4, 1.4, 1.4) },
  ]);
  const chopsticks = mergeMeshes([
    { mesh: createCylinder(0.14, 0.07, 13.5, 8, true), mat: m4TRS([19.2 * scaleR, -13.5 * scaleR, tableZ + 0.16], Math.PI * 0.5, 0, 1.25) },
    { mesh: createCylinder(0.14, 0.07, 13.5, 8, true), mat: m4TRS([19.8 * scaleR, -13.5 * scaleR, tableZ + 0.16], Math.PI * 0.5, 0, 1.25) },
  ]);

  // Distant hazy rolling Chongqing mountain rings
  const makeMtn = (rad, baseH, amp, phase) => {
    const p = [], n = [], u = [], ii = [];
    const segs = 72;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const h = baseH + amp * (0.45 + 0.55 * Math.sin(a * 5 + phase)) * (0.65 + 0.35 * Math.cos(a * 3));
      const x = rad * Math.cos(a), y = rad * Math.sin(a);
      p.push(x, y, tableZ - 1.5, x, y, h);
      const nx = -Math.cos(a), ny = -Math.sin(a);
      n.push(nx, ny, 0.2, nx, ny, 0.2);
      u.push(i / segs, 0, i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const k = i * 2;
      ii.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
    return packMesh(p, n, u, ii);
  };
  const mountainNear = makeMtn(58 * scaleR, 5.4, 5.0, 0.0);
  const mountainFar = makeMtn(80 * scaleR, 9.2, 6.8, 1.4);

  // Tall hazy blue city skyline silhouettes around the cauldron horizon
  const cityList = [];
  for (let i = 0; i < 44; i++) {
    const hVal = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
    const f1 = hVal - Math.floor(hVal);
    const hVal2 = Math.sin(i * 78.233 + 1.1) * 43758.5453;
    const f2 = hVal2 - Math.floor(hVal2);
    const hVal3 = Math.sin(i * 39.425 + 9.2) * 43758.5453;
    const f3 = hVal3 - Math.floor(hVal3);
    const a = (i / 44) * Math.PI * 2 + (f1 - 0.5) * 0.08;
    const rad = (43 + f2 * 8.5) * scaleR;
    const w = 1.7 + f3 * 1.65;
    const d = 1.6 + f1 * 1.25;
    const h = 4.6 + f2 * 7.8;
    cityList.push({
      mesh: createBox(w, d, h),
      mat: m4TRS([rad * Math.cos(a), rad * Math.sin(a), tableZ + h * 0.5], 0, 0, a + Math.PI * 0.5),
    });
  }
  const citySkyline = mergeMeshes(cityList);

  return { potBody, rimTorus, brassDecor, woodTable, sideBowls, chopsticks, mountainNear, mountainFar, citySkyline };
}

/**
 * Build dynamic red & clear broth surfaces + smooth brass divider walls directly from ANY track's soupAt(x,y)!
 * Uses high-res grid + marching-squares contour extraction + Laplacian smoothing for razor-smooth brass walls.
 */
export function buildBrothAndDividers(track, scale, trackZAtFn = null) {
  const potRWorld = track.def.potRadius;
  const potR = potRWorld * scale;
  const gridN = 64;
  const step = (potR * 2.04) / gridN;
  const isRed = new Uint8Array((gridN + 1) * (gridN + 1));
  const distGrid = new Float32Array((gridN + 1) * (gridN + 1));

  const idxOf = (ix, iy) => iy * (gridN + 1) + ix;
  for (let iy = 0; iy <= gridN; iy++) {
    const wy = (-gridN * 0.5 + iy) * step;
    for (let ix = 0; ix <= gridN; ix++) {
      const wx = (-gridN * 0.5 + ix) * step;
      const soup = track.def.soupAt(wx / scale, wy / scale);
      isRed[idxOf(ix, iy)] = soup === 'red' ? 1 : 0;
      distGrid[idxOf(ix, iy)] = Math.hypot(wx, wy);
    }
  }

  // Distance to track centerline (so divider crest gracefully dips beneath track crossings!)
  const tSamples = track.samples;
  const trackHalfW = track.def.trackWidth * 0.5 * scale;
  const minTrackDist = (wx, wy) => {
    let best2 = 1e9;
    for (let i = 0; i < tSamples.length; i += 3) {
      const dx = wx - tSamples[i].x * scale;
      const dy = wy - tSamples[i].y * scale;
      const d2 = dx * dx + dy * dy;
      if (d2 < best2) best2 = d2;
    }
    return Math.sqrt(best2);
  };

  // Build red & clear broth triangle meshes (slight overlap hides seams under brass divider)
  const redPos = [], redNrm = [], redUv = [], redIdx = [];
  const clrPos = [], clrNrm = [], clrUv = [], clrIdx = [];
  for (let iy = 0; iy < gridN; iy++) {
    const wy0 = (-gridN * 0.5 + iy) * step;
    const wy1 = wy0 + step;
    for (let ix = 0; ix < gridN; ix++) {
      const wx0 = (-gridN * 0.5 + ix) * step;
      const wx1 = wx0 + step;
      const cx = (wx0 + wx1) * 0.5, cy = (wy0 + wy1) * 0.5;
      if (Math.hypot(cx, cy) > potR + 0.55) continue;
      const c00 = isRed[idxOf(ix, iy)];
      const c10 = isRed[idxOf(ix + 1, iy)];
      const c11 = isRed[idxOf(ix + 1, iy + 1)];
      const c01 = isRed[idxOf(ix, iy + 1)];
      const mixed = !(c00 === c10 && c10 === c11 && c11 === c01);
      const waveZ = (x, y) => 0.025 * Math.sin(x * 0.72 + y * 0.45) + 0.018 * Math.cos(x * 0.35 - y * 0.85);
      const p00 = [wx0, wy0, waveZ(wx0, wy0)];
      const p10 = [wx1, wy0, waveZ(wx1, wy0)];
      const p11 = [wx1, wy1, waveZ(wx1, wy1)];
      const p01 = [wx0, wy1, waveZ(wx0, wy1)];
      const pushCell = (P, N, U, I, zOff = 0) => {
        const a = [p00[0], p00[1], p00[2] + zOff];
        const b = [p10[0], p10[1], p10[2] + zOff];
        const c = [p11[0], p11[1], p11[2] + zOff];
        const d = [p01[0], p01[1], p01[2] + zOff];
        pushQuad(P, N, U, I, a, b, c, d, wx0 * 0.1, wy0 * 0.1, wx1 * 0.1, wy1 * 0.1, [0, 0, 1]);
      };
      if (c00 || mixed) pushCell(redPos, redNrm, redUv, redIdx, 0);
      if (!c00 || mixed) pushCell(clrPos, clrNrm, clrUv, clrIdx, mixed ? -0.022 : 0);
    }
  }

  // Extract boundary segments along red/clear transitions -> stitch? Even cleaner: render smooth beveled divider ribbons along cell edges!
  // Let's stitch adjacent segments into polylines & Laplacian-smooth them so the brass S-curve looks gleaming and seamless!
  const rawSegs = [];
  const edgeMid = (x0, y0, x1, y1) => [(x0 + x1) * 0.5, (y0 + y1) * 0.5];
  for (let iy = 0; iy < gridN; iy++) {
    const wy0 = (-gridN * 0.5 + iy) * step;
    const wy1 = wy0 + step;
    for (let ix = 0; ix < gridN; ix++) {
      const wx0 = (-gridN * 0.5 + ix) * step;
      const wx1 = wx0 + step;
      const cx = (wx0 + wx1) * 0.5, cy = (wy0 + wy1) * 0.5;
      if (Math.hypot(cx, cy) > potR + 0.25) continue;
      const b0 = isRed[idxOf(ix, iy)];
      const b1 = isRed[idxOf(ix + 1, iy)];
      const b2 = isRed[idxOf(ix + 1, iy + 1)];
      const b3 = isRed[idxOf(ix, iy + 1)];
      const code = (b0 << 0) | (b1 << 1) | (b2 << 2) | (b3 << 3);
      if (code === 0 || code === 15) continue;
      const eS = edgeMid(wx0, wy0, wx1, wy0);
      const eE = edgeMid(wx1, wy0, wx1, wy1);
      const eN = edgeMid(wx0, wy1, wx1, wy1);
      const eW = edgeMid(wx0, wy0, wx0, wy1);
      const addS = (pA, pB) => rawSegs.push([pA, pB]);
      switch (code) {
        case 1: case 14: addS(eW, eS); break;
        case 2: case 13: addS(eS, eE); break;
        case 3: case 12: addS(eW, eE); break;
        case 4: case 11: addS(eE, eN); break;
        case 5: addS(eW, eN); addS(eS, eE); break;
        case 6: case 9: addS(eS, eN); break;
        case 7: case 8: addS(eW, eN); break;
        case 10: addS(eW, eS); addS(eN, eE); break;
      }
    }
  }

  // Build gleaming brass divider wall ribbons & rounded gold cap crest from segments
  const divPos = [], divNrm = [], divUv = [], divIdx = [];
  const capPos = [], capNrm = [], capUv = [], capIdx = [];
  const keyPt = (p) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
  const adj = new Map();
  for (let i = 0; i < rawSegs.length; i++) {
    const [a, b] = rawSegs[i];
    const ka = keyPt(a), kb = keyPt(b);
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka).push({ seg: i, pt: a, next: b, nk: kb });
    adj.get(kb).push({ seg: i, pt: b, next: a, nk: ka });
  }
  const used = new Uint8Array(rawSegs.length);
  const chains = [];
  for (let i = 0; i < rawSegs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain = [rawSegs[i][0], rawSegs[i][1]];
    // Extend forward
    let curK = keyPt(chain[chain.length - 1]);
    for (let stepN = 0; stepN < 300; stepN++) {
      const list = adj.get(curK) || [];
      const nxt = list.find((e) => !used[e.seg]);
      if (!nxt) break;
      used[nxt.seg] = 1;
      chain.push(nxt.next);
      curK = nxt.nk;
    }
    // Extend backward
    curK = keyPt(chain[0]);
    for (let stepN = 0; stepN < 300; stepN++) {
      const list = adj.get(curK) || [];
      const nxt = list.find((e) => !used[e.seg]);
      if (!nxt) break;
      used[nxt.seg] = 1;
      chain.unshift(nxt.next);
      curK = nxt.nk;
    }
    if (chain.length >= 3) {
      // Laplacian smooth 4 iterations (pin endpoints)
      let pts = chain.map((p) => [p[0], p[1]]);
      for (let it = 0; it < 4; it++) {
        const nxtPts = pts.map((p) => [p[0], p[1]]);
        for (let k = 1; k < pts.length - 1; k++) {
          nxtPts[k][0] = pts[k][0] * 0.4 + (pts[k - 1][0] + pts[k + 1][0]) * 0.3;
          nxtPts[k][1] = pts[k][1] * 0.4 + (pts[k - 1][1] + pts[k + 1][1]) * 0.3;
        }
        pts = nxtPts;
      }
      chains.push(pts);
    }
  }

  for (const pts of chains) {
    const hw = 0.24, cw = 0.36;
    let prevL = null, prevR = null, prevCap = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[Math.min(pts.length - 1, i + 1)];
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const dl = Math.hypot(dx, dy) || 1;
      const nx = -dy / dl, ny = dx / dl;
      const dTrk = minTrackDist(p[0], p[1]);
      const baseZ = trackZAtFn ? trackZAtFn(p[0], p[1]) : 0.45;
      let topZ = 0.78;
      if (dTrk < trackHalfW + 0.45) {
        topZ = Math.min(0.22, baseZ - 0.28);
      } else if (dTrk < trackHalfW + 1.5) {
        const f = smoothstep(trackHalfW + 0.45, trackHalfW + 1.5, dTrk);
        topZ = 0.22 + (0.78 - 0.22) * f;
      }
      const bL = [p[0] - nx * hw, p[1] - ny * hw, -0.75];
      const bR = [p[0] + nx * hw, p[1] + ny * hw, -0.75];
      const tR = [p[0] + nx * hw, p[1] + ny * hw, topZ];
      const tL = [p[0] - nx * hw, p[1] - ny * hw, topZ];
      const c0 = [p[0] - nx * cw, p[1] - ny * cw, topZ - 0.04];
      const c1 = [p[0] - nx * (cw * 0.65), p[1] - ny * (cw * 0.65), topZ + 0.14];
      const c2 = [p[0] + nx * (cw * 0.65), p[1] + ny * (cw * 0.65), topZ + 0.14];
      const c3 = [p[0] + nx * cw, p[1] + ny * cw, topZ - 0.04];
      if (prevL) {
        pushQuad(divPos, divNrm, divUv, divIdx, prevL[0], bL, tL, prevL[1]);
        pushQuad(divPos, divNrm, divUv, divIdx, bR, prevR[0], prevR[1], tR);
        pushQuad(divPos, divNrm, divUv, divIdx, prevL[1], tL, tR, prevR[1], 0, 0, 1, 1, [0, 0, 1]);
        pushQuad(capPos, capNrm, capUv, capIdx, prevCap[0], c0, c1, prevCap[1]);
        pushQuad(capPos, capNrm, capUv, capIdx, prevCap[1], c1, c2, prevCap[2], 0, 0, 1, 1, [0, 0, 1]);
        pushQuad(capPos, capNrm, capUv, capIdx, prevCap[2], c2, c3, prevCap[3]);
      }
      prevL = [bL, tL]; prevR = [bR, tR]; prevCap = [c0, c1, c2, c3];
    }
  }

  return {
    redBroth: packMesh(redPos, redNrm, redUv, redIdx),
    clearBroth: packMesh(clrPos, clrNrm, clrUv, clrIdx),
    divider: recomputeNormals(packMesh(divPos, divNrm, divUv, divIdx)),
    dividerCap: recomputeNormals(packMesh(capPos, capNrm, capUv, capIdx)),
  };
}

/** Build spline-based raised asphalt road ribbon, underside slab, pylons, beveled red/white curbs, center dashes, checkered line, start arch, bamboo shortcut bridges & boost pads! */
export function buildTrackMeshes(track, scale) {
  const sArr = track.samples;
  const n = sArr.length;
  const halfW = track.def.trackWidth * 0.5 * scale;
  const roadZ = 0.56;
  const slabD = 0.28;

  const rdPos = [], rdNrm = [], rdUv = [], rdIdx = [];
  const slPos = [], slNrm = [], slUv = [], slIdx = [];
  const crPos = [], crNrm = [], crUv = [], crIdx = [];
  const cwPos = [], cwNrm = [], cwUv = [], cwIdx = [];
  const lnPos = [], lnNrm = [], lnUv = [], lnIdx = [];

  for (let i = 0; i < n; i++) {
    const a = sArr[i];
    const b = sArr[(i + 1) % n];
    const ax = a.x * scale, ay = a.y * scale, anx = a.nx, any = a.ny;
    const bx = b.x * scale, by = b.y * scale, bnx = b.nx, bny = b.ny;
    const aL = [ax - anx * halfW, ay - any * halfW, roadZ];
    const aR = [ax + anx * halfW, ay + any * halfW, roadZ];
    const bL = [bx - bnx * halfW, by - bny * halfW, roadZ];
    const bR = [bx + bnx * halfW, by + bny * halfW, roadZ];
    pushQuad(rdPos, rdNrm, rdUv, rdIdx, aL, aR, bR, bL, 0, i * 0.15, 1, (i + 1) * 0.15, [0, 0, 1]);

    // Underside dark metallic slab
    addThickQuad(slPos, slNrm, slUv, slIdx,
      [aL[0], aL[1], roadZ], [aR[0], aR[1], roadZ], [bR[0], bR[1], roadZ], [bL[0], bL[1], roadZ],
      -0.015, -slabD
    );

    // Alternating beveled red & white rumble curbs (2 samples per block for bold legible stripes!)
    const isRed = Math.floor(i / 2) % 2 === 0;
    const tPos = isRed ? crPos : cwPos;
    const tNrm = isRed ? crNrm : cwNrm;
    const tUv = isRed ? crUv : cwUv;
    const tIdx = isRed ? crIdx : cwIdx;
    const curbW = 0.34;
    for (const sgn of [-1, 1]) {
      const aIn = [ax + anx * sgn * (halfW - 0.04), ay + any * sgn * (halfW - 0.04), roadZ];
      const aOut = [ax + anx * sgn * (halfW + curbW), ay + any * sgn * (halfW + curbW), roadZ];
      const bIn = [bx + bnx * sgn * (halfW - 0.04), by + bny * sgn * (halfW - 0.04), roadZ];
      const bOut = [bx + bnx * sgn * (halfW + curbW), by + bny * sgn * (halfW + curbW), roadZ];
      addThickQuad(tPos, tNrm, tUv, tIdx, aIn, aOut, bOut, bIn, 0.095, -0.14);
    }

    // Center white dashed stripes
    if (Math.floor(i / 2) % 2 === 0) {
      const lw = 0.105;
      addThickQuad(lnPos, lnNrm, lnUv, lnIdx,
        [ax - anx * lw, ay - any * lw, roadZ],
        [ax + anx * lw, ay + any * lw, roadZ],
        [bx + bnx * lw, by + bny * lw, roadZ],
        [bx - bnx * lw, by - bny * lw, roadZ],
        0.022, 0.002
      );
    }
  }

  // Support pylons dropping cleanly from below slab into broth
  const pylonsList = [];
  const pylonMesh = createCylinder(0.24, 0.20, roadZ - slabD + 1.0, 10, true);
  for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 20))) {
    const s = sArr[i];
    for (const sgn of [-0.72, 0.72]) {
      const px = s.x * scale + s.nx * (halfW * sgn);
      const py = s.y * scale + s.ny * (halfW * sgn);
      pylonsList.push({ mesh: pylonMesh, mat: m4TRS([px, py, (roadZ - slabD - 1.0) * 0.5]) });
    }
  }

  // Checkered start/finish stripe at u = 0
  const s0 = sArr[0];
  const sx0 = s0.x * scale, sy0 = s0.y * scale;
  const chkWPos = [], chkWNrm = [], chkWUv = [], chkWIdx = [];
  const chkBPos = [], chkBNrm = [], chkBUv = [], chkBIdx = [];
  const cols = 10, rows = 2;
  for (let ri = 0; ri < rows; ri++) {
    for (let ci = 0; ci < cols; ci++) {
      const u0 = -halfW + (2 * halfW * ci) / cols;
      const u1 = -halfW + (2 * halfW * (ci + 1)) / cols;
      const v0 = -0.45 + ri * 0.45;
      const v1 = v0 + 0.45;
      const pt = (u, v) => [sx0 + s0.nx * u + s0.tx * v, sy0 + s0.ny * u + s0.ty * v, roadZ];
      const w = (ri + ci) % 2 === 0;
      addThickQuad(
        w ? chkWPos : chkBPos, w ? chkWNrm : chkBNrm, w ? chkWUv : chkBUv, w ? chkWIdx : chkBIdx,
        pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), 0.028, 0.002
      );
    }
  }

  // Lacquered crimson & gold start/finish gantry arch with upturned Chongqing eaves
  const archRot = Math.atan2(s0.ny, s0.nx);
  const archMat = m4TRS([sx0, sy0, roadZ], 0, 0, archRot);
  const span = halfW + 0.58;
  const ph = 4.6;
  const archRed = [], archGold = [];
  for (const sgn of [-1, 1]) {
    archRed.push({ mesh: createCylinder(0.32, 0.24, ph, 16, true), mat: multiplyM(archMat, m4TRS([sgn * span, 0, ph * 0.5 - 0.15])) });
    archGold.push({ mesh: createCylinder(0.45, 0.39, 0.42, 16, true, 0.04), mat: multiplyM(archMat, m4TRS([sgn * span, 0, 0.12])) });
    for (const zr of [1.5, 3.0, ph - 0.2]) {
      archGold.push({ mesh: createCylinder(0.35, 0.35, 0.18, 16, true, 0.03), mat: multiplyM(archMat, m4TRS([sgn * span, 0, zr])) });
    }
    archGold.push({
      mesh: createCylinder(0.22, 0.04, 1.15, 8, true),
      mat: multiplyM(archMat, m4TRS([sgn * span * 1.46, 0, ph + 0.56], 0, sgn * -1.08)),
    });
  }
  archRed.push({ mesh: createRoundedBox(span * 2.38, 0.52, 1.24, 0.06, 3), mat: multiplyM(archMat, m4TRS([0, 0, ph - 0.32])) });
  archGold.push({ mesh: createRoundedBox(span * 2.75, 0.72, 0.24, 0.05, 2), mat: multiplyM(archMat, m4TRS([0, 0, ph + 0.40])) });
  const archSignF = mergeMeshes([{ mesh: createPlane(span * 2.08, 0.96, '-y'), mat: multiplyM(archMat, m4TRS([0, -0.285, ph - 0.32])) }]);
  const archSignB = mergeMeshes([{ mesh: createPlane(span * 2.08, 0.96, '+y'), mat: multiplyM(archMat, m4TRS([0, 0.285, ph - 0.32])) }]);

  // Real 3D Bamboo / Brass Shortcut Bridges with emerald glowing edge strips & dark rails/posts!
  const brPlankList = [], brRailList = [], brGlowList = [];
  for (const sc of track.shortcuts || []) {
    const p0 = [sc.p0.x * scale, sc.p0.y * scale, roadZ + 0.06];
    const p1 = [sc.p1.x * scale, sc.p1.y * scale, roadZ + 0.06];
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const steps = Math.max(10, Math.round(len / 0.65));
    const halfBW = Math.max(0.95, sc.width * 0.5 * scale * 1.45);
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const archLift = Math.sin(t * Math.PI) * 0.52;
      pts.push([p0[0] + dx * t, p0[1] + dy * t, p0[2] + archLift]);
    }
    const dir = v3Norm([dx, dy, 0]);
    const rt = [dir[1], -dir[0], 0];
    const segLen = len / steps;
    const yaw = Math.atan2(rt[1], rt[0]);
    for (let i = 0; i < steps; i++) {
      const a = pts[i], b = pts[i + 1];
      const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
      const pitch = Math.atan2(b[2] - a[2], segLen);
      const pm = m4TRS(mid, pitch, 0, yaw);
      brPlankList.push({ mesh: createBox(halfBW * 2, segLen * 0.84, 0.14), mat: pm });
      for (const sgn of [-1, 1]) {
        brGlowList.push({
          mesh: createBox(0.11, segLen * 0.72, 0.05),
          mat: multiplyM(pm, m4TRS([sgn * (halfBW - 0.13), 0, 0.085])),
        });
      }
    }
    for (const sgn of [-1, 1]) {
      const railPts = pts.map((p) => [p[0] + rt[0] * sgn * (halfBW + 0.08), p[1] + rt[1] * sgn * (halfBW + 0.08), p[2] + 0.58]);
      brRailList.push({ mesh: createTube(railPts, 0.082, 8, true) });
      for (let i = 0; i <= steps; i += 3) {
        const rp = railPts[i];
        brRailList.push({ mesh: createCylinder(0.075, 0.065, 0.82, 8, true), mat: m4TRS([rp[0], rp[1], rp[2] - 0.36]) });
      }
    }
  }

  // Boost pad glowing chevron plates sitting slightly above asphalt
  const boostList = [];
  for (const bp of track.boostPads || []) {
    const bm = m4TRS([bp.x * scale, bp.y * scale, roadZ + 0.025], 0, 0, bp.angle - Math.PI * 0.5);
    boostList.push({ mesh: createPlane(halfW * 0.92, 1.55, 'z'), mat: bm });
  }

  return {
    asphalt: packMesh(rdPos, rdNrm, rdUv, rdIdx),
    slab: packMesh(slPos, slNrm, slUv, slIdx),
    curbsRed: packMesh(crPos, crNrm, crUv, crIdx),
    curbsWhite: packMesh(cwPos, cwNrm, cwUv, cwIdx),
    centerDashes: packMesh(lnPos, lnNrm, lnUv, lnIdx),
    pylons: mergeMeshes(pylonsList),
    chkWhite: packMesh(chkWPos, chkWNrm, chkWUv, chkWIdx),
    chkBlack: packMesh(chkBPos, chkBNrm, chkBUv, chkBIdx),
    archRed: mergeMeshes(archRed),
    archGold: mergeMeshes(archGold),
    archSignF,
    archSignB,
    bridgePlanks: brPlankList.length ? mergeMeshes(brPlankList) : null,
    bridgeRails: brRailList.length ? mergeMeshes(brRailList) : null,
    bridgeGlow: brGlowList.length ? mergeMeshes(brGlowList) : null,
    boostPads: boostList.length ? mergeMeshes(boostList) : null,
  };
}
