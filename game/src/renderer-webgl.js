// True GPU WebGL 3D Renderer for HOTPOT GP 麻辣大奖赛 (v5)
// Offline, zero external dependencies. Mirrors blender/hotpot_scene.py materials, lighting,
// beveled/lathed/tubed geometry, and camera staging so the live game matches v4 key art.
// Exports create3DRenderer() (plus renderPodium) with safe fallback compatibility to render-pot.js.

import {
  v3Add, v3Sub, v3Scale, v3Norm, v3Cross, v3Dot,
  m4Identity, m4Multiply, m4TRS, m4Perspective, m4Ortho, m4LookAt, m4NormalMat3,
  hexToLin, parseHex, rgbToHsl, hslToHex, clamp, seededRand,
} from './webgl-math.js';
import {
  createBox, createRoundedBox, createSphere, createCylinder, createPlane, createTorus,
  buildChiliMesh, buildScallionRingMesh, buildLotusMesh, buildMushroomMesh,
  buildLanternMeshes, buildSkewerMeshes, buildCrateMeshes, buildStarMineMesh,
  buildExhaustFlamesMesh, buildDriftSparksMesh, buildStunStarsMesh,
  buildKartBaseMeshes, buildToppingMeshes,
  buildTrophyMeshes, buildPodiumStageMeshes,
  buildCauldronAndEnvironment, buildBrothAndDividers, buildTrackMeshes,
} from './webgl-geom.js';

const WORLD_SCALE = 1 / 75.0; // tracks.js potRadius 1120 -> 14.93m (matches blender/hotpot_scene.py)
const ROAD_Z = 0.56;
const TABLE_Z = -3.65;
const SHADOW_SIZE = 768;

// ---------------------------------------------------------------- GLSL ES 1.00 Shaders

const SHADOW_VS = `
attribute vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
varying float vDepth;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vec4 lp = uLightVP * wp;
  vDepth = lp.z * 0.5 + 0.5;
  gl_Position = lp;
}
`;

const SHADOW_FS = `
precision highp float;
varying float vDepth;
vec4 packDepth(float v) {
  const vec4 bitShift = vec4(1.0, 255.0, 65025.0, 16581375.0);
  const vec4 bitMask  = vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0);
  vec4 res = fract(v * bitShift);
  res -= res.yzww * bitMask;
  return res;
}
void main() {
  gl_FragColor = packDepth(clamp(vDepth, 0.0, 1.0));
}
`;

const MAIN_VS = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec2 aUv;

uniform mat4 uVP;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform mat4 uLightVP;

varying vec3 vWorldPos;
varying vec3 vWorldNrm;
varying vec2 vUv;
varying vec4 vLightPos;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNrm = normalize(uNormalMat * aNrm);
  vUv = aUv;
  vLightPos = uLightVP * wp;
  gl_Position = uVP * wp;
}
`;

const MAIN_FS = `
precision highp float;

varying vec3 vWorldPos;
varying vec3 vWorldNrm;
varying vec2 vUv;
varying vec4 vLightPos;

uniform vec3 uCamPos;
uniform float uTime;
uniform int uMatMode;
uniform vec3 uBaseColor;
uniform vec3 uEmissive;
uniform float uEmissiveStrength;
uniform float uMetallic;
uniform float uRoughness;
uniform float uCoat;
uniform float uCoatRough;
uniform float uAlpha;
uniform int uUseTex;
uniform sampler2D uTex;
uniform sampler2D uShadowMap;
uniform sampler2D uNoiseTex;
uniform int uUseShadow;
uniform int uReceiveShadow;

// Per-track mood & sky colors (linear space)
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uFogStart;
uniform float uFogEnd;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uRedBrothA;
uniform vec3 uRedBrothB;
uniform vec3 uRedBrothC;
uniform vec3 uClearBrothA;
uniform vec3 uClearBrothB;
uniform vec3 uClearBrothC;

const float PI = 3.14159265359;

// Fast seamless GPU texture noise lookup (50x faster than nested CPU/SwiftShader FBM!)
float vnoise(vec2 p) {
  return texture2D(uNoiseTex, p * 0.125).r;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float fbm(vec2 p) {
  float a = texture2D(uNoiseTex, p * 0.085).r;
  float b = texture2D(uNoiseTex, p * 0.21 + vec2(0.37, 0.71)).g;
  return a * 0.65 + b * 0.35;
}

float unpackDepth(vec4 rgba) {
  const vec4 bitShift = vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0);
  return dot(rgba, bitShift);
}

float sampleShadow(vec4 lp, float ndotl) {
  if (uUseShadow == 0 || uReceiveShadow == 0) return 1.0;
  vec3 proj = lp.xyz / max(lp.w, 1e-5);
  vec2 uv = proj.xy * 0.5 + 0.5;
  float z = proj.z * 0.5 + 0.5;
  if (uv.x < 0.01 || uv.x > 0.99 || uv.y < 0.01 || uv.y > 0.99 || z > 0.999) return 1.0;
  float bias = max(0.0028, 0.0068 * (1.0 - ndotl));
  float texel = 1.0 / ${SHADOW_SIZE}.0;
  float lit = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      float sd = unpackDepth(texture2D(uShadowMap, uv + vec2(float(dx), float(dy)) * texel * 1.4));
      lit += (z - bias <= sd) ? 1.0 : 0.24;
    }
  }
  return lit / 9.0;
}

// Analytical environment reflection (sky zenith->horizon + sun disk + hotpot bounce + dark bronze rim bands!)
vec3 sampleEnv(vec3 R, float rough) {
  float h = clamp(R.z, -1.0, 1.0);
  vec3 skyCol = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.28, max(h, 0.0)));
  skyCol = mix(skyCol, uSkyZenith, smoothstep(0.22, 0.85, max(h, 0.0)));
  // Crisp sky reflection blended with warm studio bounce so metals (gold/brass/trophy) gleam pure gold, NOT green!
  vec3 warmSky = mix(skyCol, vec3(0.95, 0.80, 0.56), 0.36);
  // Warm golden sun lobe
  float sDot = max(dot(R, uSunDir), 0.0);
  float sunSharp = mix(120.0, 6.0, rough * rough);
  skyCol += uSunColor * pow(sDot, sunSharp) * mix(2.2, 0.32, rough);
  warmSky += uSunColor * pow(sDot, sunSharp) * mix(2.4, 0.35, rough);
  // Subtle warm lantern & cauldron reflections in lower hemisphere
  vec3 groundCol = mix(vec3(0.05, 0.025, 0.015), vec3(0.45, 0.09, 0.02), smoothstep(-0.1, -0.7, h) * 0.55);
  // Warm horizon band for rich brass sheen
  float horBand = exp(-abs(h - 0.02) * mix(16.0, 4.0, rough));
  vec3 col = mix(groundCol, warmSky, smoothstep(-0.12, 0.08, h));
  col += vec3(1.0, 0.52, 0.12) * horBand * 0.36;
  // Crisp overhead warm lantern glint blobs on smooth metal/helmets
  float l1 = pow(max(dot(R, normalize(vec3(-0.4, 0.6, 0.65))), 0.0), mix(40.0, 4.0, rough));
  float l2 = pow(max(dot(R, normalize(vec3(0.5, 0.45, 0.72))), 0.0), mix(40.0, 4.0, rough));
  col += vec3(1.0, 0.38, 0.10) * (l1 + l2) * 0.38;
  return col;
}

float ggxDistribution(float ndh, float alpha) {
  float a2 = alpha * alpha;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denom * denom, 1e-4);
}

vec3 fresnelSchlick(float cosT, vec3 f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosT, 0.0, 1.0), 5.0);
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 applyPost(vec3 colLin, float dist) {
  // Subtle aerial distance haze for depth (disabled on sky, steam, shield)
  if (uMatMode != 8 && uMatMode != 10 && uMatMode != 9) {
    float fogT = clamp((dist - uFogStart) / max(uFogEnd - uFogStart, 1.0), 0.0, 0.72);
    colLin = mix(colLin, uFogColor, fogT * fogT);
  }
  // AgX-Punchy inspired exposure, tone map, saturation boost & contrast curve
  vec3 mapped = acesToneMap(colLin * 0.88);
  mapped = pow(max(mapped, 0.0), vec3(1.06));
  float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  mapped = clamp(mix(vec3(luma), mapped, 1.24), 0.0, 1.0);
  // Linear -> sRGB
  vec3 srgb = mix(mapped * 12.92, 1.055 * pow(max(mapped, 0.0), vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), mapped));
  return clamp(srgb, 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vWorldNrm);
  if (!gl_FrontFacing && uMatMode != 8) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  float dist = length(uCamPos - vWorldPos);

  // Mode 8: Procedural Chongqing Sky Dome
  if (uMatMode == 8) {
    vec3 dir = normalize(vWorldPos - uCamPos);
    float z = dir.z;
    vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(-0.02, 0.22, z));
    col = mix(col, uSkyZenith, smoothstep(0.18, 0.65, z));
    float sDot = max(dot(dir, uSunDir), 0.0);
    col += uSunColor * pow(sDot, 90.0) * 1.3 + uSunColor * pow(sDot, 10.0) * 0.25;
    gl_FragColor = vec4(applyPost(col, 0.0), 1.0);
    return;
  }

  // Mode 10: Soft Backlit Wispy Steam Cloud (facing falloff + noise dissolve, never hard polka-dots!)
  if (uMatMode == 10) {
    float ndv = abs(dot(N, V));
    float wisp = fbm(vWorldPos.xy * 0.65 + vec2(uTime * 0.22, -uTime * 0.16) + vWorldPos.z * 0.4);
    float edge = smoothstep(0.14, 0.82, ndv) * mix(0.68, 1.15, wisp);
    float a = clamp(edge * uAlpha, 0.0, 0.72);
    vec3 col = mix(uBaseColor * 0.92, uEmissive * 1.35, smoothstep(0.15, 0.9, ndv));
    gl_FragColor = vec4(applyPost(col, 0.0), a);
    return;
  }

  // Mode 9: Translucent Fresnel Shield Bubble (emerald/mint rim glow!)
  if (uMatMode == 9) {
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 2.25);
    float pulse = 0.92 + 0.08 * sin(uTime * 5.0 + vWorldPos.z * 3.0);
    float swirl = 0.90 + 0.10 * sin(vUv.x * 36.0 + uTime * 2.5) * cos(vUv.y * 20.0 - uTime * 1.8);
    float a = mix(0.13, 0.84, fres) * uAlpha * swirl;
    vec3 col = mix(uBaseColor * 0.85, uEmissive * 2.1, fres) * pulse;
    gl_FragColor = vec4(applyPost(col, 0.0), a);
    return;
  }

  // Mode 11: Unlit / Emissive Glow (exhaust flames, sparks, boost glow strips, stun stars, confetti, headlights)
  if (uMatMode == 11) {
    vec3 base = uBaseColor;
    float alpha = uAlpha;
    if (uUseTex == 1) {
      vec4 tex = texture2D(uTex, vUv);
      base *= tex.rgb;
      alpha *= tex.a;
    }
    vec3 col = base * (1.0 + uEmissiveStrength) + uEmissive * uEmissiveStrength * 0.65;
    gl_FragColor = vec4(applyPost(col, dist * 0.25), alpha);
    return;
  }

  // Base Material Properties
  vec3 albedo = uBaseColor;
  vec3 emissive = uEmissive * uEmissiveStrength;
  float metal = uMetallic;
  float rough = uRoughness;
  float coat = uCoat;
  float coatRough = uCoatRough;
  float alpha = uAlpha;

  if (uUseTex == 1) {
    vec4 tex = texture2D(uTex, vUv);
    if (tex.a < 0.08) discard;
    albedo = tex.rgb;
    if (uMatMode == 12) {
      // Glowing decal face (crate ?, arch banner, boost chevron)
      emissive = tex.rgb * uEmissiveStrength;
    }
    alpha *= tex.a;
  }

  // Mode 1: Spicy Red Chili-Oil Broth (deep ruby-crimson chili oil, NO pink sky veil!)
  if (uMatMode == 1) {
    vec2 p = vWorldPos.xy * 0.34;
    vec4 nA = texture2D(uNoiseTex, p * 0.22 + vec2(uTime * 0.015, -uTime * 0.011));
    vec4 nB = texture2D(uNoiseTex, p * 0.48 + nA.rg * 0.28 + vec2(-uTime * 0.01, uTime * 0.014));
    float f = nA.r * 0.52 + nB.g * 0.48;
    vec3 c = mix(uRedBrothA, uRedBrothB, smoothstep(0.20, 0.56, f));
    c = mix(c, uRedBrothC, smoothstep(0.56, 0.86, f));
    albedo = c;
    emissive = c * 0.26;
    rough = 0.09;
    coat = 0.18;
    coatRough = 0.03;
    N = normalize(N + vec3((nB.b - 0.5) * 0.42, (nA.g - 0.5) * 0.42, 0.0));
  }

  // Mode 2: Creamy Clear Bone Broth (warm ivory-gold marbled surface)
  else if (uMatMode == 2) {
    vec2 p = vWorldPos.xy * 0.36;
    vec4 nA = texture2D(uNoiseTex, p * 0.24 + vec2(-uTime * 0.01, uTime * 0.012));
    vec4 nB = texture2D(uNoiseTex, p * 0.42 + nA.rg * 0.18);
    float f = nA.r * 0.58 + nB.g * 0.42;
    vec3 c = mix(uClearBrothA, uClearBrothB, smoothstep(0.24, 0.58, f));
    c = mix(c, uClearBrothC, smoothstep(0.58, 0.88, f));
    albedo = c;
    emissive = c * 0.06;
    rough = 0.16;
    coat = 0.42;
    coatRough = 0.05;
    N = normalize(N + vec3((nB.b - 0.5) * 0.24, (nA.g - 0.5) * 0.24, 0.0));
  }

  // Mode 3: Fine-grain Dark Slate Asphalt Track (crisp dark blue-charcoal road across ALL tracks!)
  else if (uMatMode == 3) {
    float g = fbm(vWorldPos.xy * 8.5);
    float fine = hash21(floor(vWorldPos.xy * 42.0));
    albedo = mix(vec3(0.012, 0.016, 0.030), vec3(0.025, 0.032, 0.052), g * 0.72 + fine * 0.28);
    rough = 0.78;
    coat = 0.0;
  }

  // Mode 4: Hammered Cauldron Bronze / Gunmetal
  else if (uMatMode == 4) {
    float h = fbm(vWorldPos.xy * 1.6 + vWorldPos.z * 2.2);
    albedo = mix(vec3(0.010, 0.006, 0.004), vec3(0.044, 0.024, 0.012), h);
    float hx = fbm(vWorldPos.xy * 1.6 + vec2(0.12, 0.0) + vWorldPos.z * 2.2);
    N = normalize(N + vec3((h - hx) * 0.45, 0.0, (h - hx) * 0.35));
    metal = 0.88;
    rough = 0.28;
    coat = 0.30;
  }

  // Mode 5: Dark Warm Walnut Wood Table
  else if (uMatMode == 5) {
    float grain = sin(vWorldPos.y * 0.95 + fbm(vWorldPos.xy * 0.35) * 6.5) * 0.5 + 0.5;
    albedo = mix(vec3(0.010, 0.005, 0.004), vec3(0.042, 0.018, 0.008), grain);
    rough = 0.38;
    coat = 0.25;
  }

  // Mode 6: Glowing Chongqing Red Paper Lantern (deep crimson rim -> rich jewel red -> warm orange core)
  else if (uMatMode == 6) {
    float facing = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 0.78);
    vec3 c = mix(vec3(0.24, 0.002, 0.002), vec3(0.76, 0.014, 0.005), smoothstep(0.04, 0.58, facing));
    c = mix(c, vec3(1.0, 0.24, 0.01), smoothstep(0.58, 0.98, facing));
    gl_FragColor = vec4(applyPost(c * 1.55, dist * 0.35), 1.0);
    return;
  }

  // Mode 7: Distant Chongqing City Skyline Silhouettes (hazy blue blocks + warm lit windows!)
  else if (uMatMode == 7) {
    vec2 wCoord = vec2(atan(vWorldPos.y, vWorldPos.x) * 42.0, vWorldPos.z * 1.4);
    vec2 cell = fract(wCoord);
    vec2 cid = floor(wCoord);
    float mask = step(0.32, cell.x) * step(cell.x, 0.68) * step(0.35, cell.y) * step(cell.y, 0.72);
    float lit = step(0.76, hash21(cid)) * mask * smoothstep(2.0, -1.5, vWorldPos.z) * (1.0 - abs(N.z));
    vec3 baseCol = mix(uBaseColor * 0.85, uBaseColor * 1.15, smoothstep(-3.5, 9.0, vWorldPos.z));
    vec3 winCol = vec3(1.0, 0.56, 0.14) * lit * 0.85;
    float ndl = max(dot(N, uSunDir), 0.0) * 0.32 + 0.68;
    gl_FragColor = vec4(applyPost(baseCol * ndl + winCol, dist * 0.5), 1.0);
    return;
  }

  // PBR Lighting: Warm Sun + Sky Fill Hemisphere + Warm Rim + Procedural Clearcoat Reflections + PCF Shadow
  float ndl = max(dot(N, uSunDir), 0.0);
  float ndv = max(dot(N, V), 0.001);
  vec3 H = normalize(uSunDir + V);
  float ndh = max(dot(N, H), 0.0);
  float hdv = max(dot(H, V), 0.0);

  float shadow = sampleShadow(vLightPos, ndl);

  vec3 f0 = mix(vec3(0.045), albedo, metal);
  vec3 F = fresnelSchlick(hdv, f0);
  float a = max(rough * rough, 0.002);
  float D = ggxDistribution(ndh, a);
  float kG = (rough + 1.0);
  kG = (kG * kG) * 0.125;
  float G = (ndv / (ndv * (1.0 - kG) + kG)) * (ndl / (ndl * (1.0 - kG) + kG));
  vec3 specDirect = (D * G * F) / max(4.0 * ndv * ndl, 0.001);

  vec3 kD = (1.0 - F) * (1.0 - metal);
  vec3 directDiff = (kD * albedo / PI) * uSunColor * ndl * 2.05 * shadow;
  vec3 directSpec = specDirect * uSunColor * ndl * 2.15 * shadow;

  // Hemisphere Sky-Cyan Fill + Warm Broth Bounce from below (calibrated for punchy contrast!)
  float hemi = N.z * 0.5 + 0.5;
  vec3 skyAmb = mix(vec3(0.14, 0.07, 0.04), vec3(0.26, 0.42, 0.68), hemi);
  vec3 indirectDiff = kD * albedo * skyAmb * 0.85;

  // Procedural Env Specular Reflection (strong on metals/helmets, suppressed on asphalt & red broth so they stay deep!)
  vec3 R = reflect(-V, N);
  vec3 envCol = sampleEnv(R, rough);
  vec3 Fenv = fresnelSchlick(ndv, f0);
  float envMask = (uMatMode == 3) ? 0.14 : (uMatMode == 1) ? 0.22 : (metal > 0.5 ? 1.05 : 0.22);
  vec3 indirectSpec = envCol * Fenv * mix(0.85, 0.16, rough) * envMask;

  // Clearcoat Gloss Lobe (tight sun glint + controlled sky sheen)
  vec3 coatCol = vec3(0.0);
  if (coat > 0.01) {
    float ca = max(coatRough * coatRough, 0.0012);
    float cD = ggxDistribution(ndh, ca);
    vec3 cF = fresnelSchlick(ndv, vec3(0.04));
    float envCoatAmt = (uMatMode == 1) ? 0.18 : 0.42;
    coatCol = (cD * cF * uSunColor * ndl * 0.85 * shadow + sampleEnv(R, coatRough) * cF * envCoatAmt) * coat;
  }

  // Warm Golden Rim Light grazing silhouette from behind
  vec3 rimDir = normalize(vec3(-0.35, 0.85, 0.38));
  float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), 3.2) * (max(dot(N, rimDir), 0.0) * 0.65 + 0.35);
  vec3 rimCol = vec3(1.0, 0.62, 0.24) * rim * 0.34 * (1.0 - rough * 0.55);

  vec3 total = directDiff + directSpec + indirectDiff + indirectSpec + coatCol + rimCol + emissive;
  gl_FragColor = vec4(applyPost(total, dist), alpha);
}
`;

// ---------------------------------------------------------------- Texture Helpers

function makeCanvasTexture(gl, sizeW, sizeH, drawFn, repeat = false) {
  const c = document.createElement('canvas');
  c.width = sizeW;
  c.height = sizeH;
  const ctx = c.getContext('2d');
  drawFn(ctx, sizeW, sizeH);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}

function createSharedTextures(gl) {
  const crateQ = makeCanvasTexture(gl, 256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 14, w * 0.5, h * 0.5, w * 0.66);
    g.addColorStop(0, '#f55c00');
    g.addColorStop(0.62, '#d84315');
    g.addColorStop(1, '#9c1c0c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e91e63';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, w - 22, h - 22);
    ctx.save();
    ctx.shadowColor = 'rgba(255, 240, 200, 0.7)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 176px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', w * 0.5, h * 0.54);
    ctx.restore();
  });

  const archBanner = makeCanvasTexture(gl, 512, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#b91c1c');
    g.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.fillStyle = '#ffe066';
    ctx.shadowColor = '#450a0a';
    ctx.shadowBlur = 10;
    ctx.font = '900 72px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOTPOT GP', w * 0.5, h * 0.44);
    ctx.fillStyle = '#fff8e1';
    ctx.font = 'bold 34px "Noto Sans CJK SC", sans-serif';
    ctx.fillText('麻辣大奖赛', w * 0.5, h * 0.78);
  });

  const boostPad = makeCanvasTexture(gl, 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0, 180, 110, 0.35)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) {
      const y = 36 + i * 74;
      ctx.beginPath();
      ctx.moveTo(28, y + 48);
      ctx.lineTo(w * 0.5, y);
      ctx.lineTo(w - 28, y + 48);
      ctx.lineTo(w - 28, y + 72);
      ctx.lineTo(w * 0.5, y + 24);
      ctx.lineTo(28, y + 72);
      ctx.closePath();
      ctx.fillStyle = i === 1 ? '#fde047' : '#34d399';
      ctx.fill();
    }
  });

  const makeNumTex = (num, colTop, colBot) => makeCanvasTexture(gl, 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 30, 0, h - 30);
    g.addColorStop(0, colTop);
    g.addColorStop(1, colBot);
    ctx.font = '900 198px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(40, 18, 6, 0.65)';
    ctx.strokeText(num, w * 0.5, h * 0.54);
    ctx.fillStyle = g;
    ctx.fillText(num, w * 0.5, h * 0.54);
  });

  const shadowOval = makeCanvasTexture(gl, 128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.48);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  // Seamless tileable multi-channel procedural FBM noise texture (R=low FBM, G=mid FBM, B=ripples)
  const noiseTex = (() => {
    const sz = 128;
    const data = new Uint8Array(sz * sz * 4);
    const tileNoise = (x, y, period) => {
      const ix = ((Math.floor(x) % period) + period) % period;
      const iy = ((Math.floor(y) % period) + period) % period;
      const ix1 = (ix + 1) % period;
      const iy1 = (iy + 1) % period;
      const fx = x - Math.floor(x), fy = y - Math.floor(y);
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const h = (a, b, p) => {
        let n = Math.sin(a * 127.1 + b * 311.7 + p * 17.3) * 43758.5453;
        return n - Math.floor(n);
      };
      const v00 = h(ix, iy, period), v10 = h(ix1, iy, period);
      const v01 = h(ix, iy1, period), v11 = h(ix1, iy1, period);
      return (v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy;
    };
    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = x / sz, v = y / sz;
        const r = tileNoise(u * 4, v * 4, 4) * 0.55 + tileNoise(u * 8, v * 8, 8) * 0.30 + tileNoise(u * 16, v * 16, 16) * 0.15;
        const g = tileNoise(u * 8 + 3, v * 8 + 1, 8) * 0.55 + tileNoise(u * 16, v * 16, 16) * 0.45;
        const b = tileNoise(u * 12 + 5, v * 12 + 7, 12) * 0.65 + tileNoise(u * 24, v * 24, 24) * 0.35;
        const o = (y * sz + x) * 4;
        data[o] = Math.round(clamp(r * 255, 0, 255));
        data[o + 1] = Math.round(clamp(g * 255, 0, 255));
        data[o + 2] = Math.round(clamp(b * 255, 0, 255));
        data[o + 3] = 255;
      }
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sz, sz, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  })();

  return {
    crateQ,
    archBanner,
    boostPad,
    num1: makeNumTex('1', '#fff3a0', '#b45309'),
    num2: makeNumTex('2', '#f8fafc', '#64748b'),
    num3: makeNumTex('3', '#fdba74', '#9a3412'),
    shadowOval,
    noiseTex,
  };
}

// ---------------------------------------------------------------- Vivid Kart Color Helper

function vividKartPalette(kart) {
  const pHex = kart.kartDef?.primary || '#e53935';
  const sHex = kart.kartDef?.secondary || '#ffd54f';
  const hHex = kart.racer?.helmetColor || pHex;
  const [pr, pg, pb] = parseHex(pHex);
  const pHsl = rgbToHsl(pr, pg, pb);
  const [hr, hg, hb] = parseHex(hHex);
  const hHsl = rgbToHsl(hr, hg, hb);
  const isPale = pHsl.l > 0.78 || pHsl.s < 0.22;
  const primary = isPale ? hslToHex(hHsl.h, Math.max(0.75, hHsl.s), clamp(hHsl.l, 0.36, 0.50)) : pHex;
  return {
    primary,
    secondary: sHex,
    helmet: hHex,
    suit: kart.isPlayer ? '#f4f6fa' : sHex,
  };
}

// ---------------------------------------------------------------- Shader / Buffer Helpers

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile error: ${info}`);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${info}`);
  }
  return prog;
}

function uploadMesh(gl, geom, hasUint32) {
  if (!geom || !geom.indices || geom.indices.length === 0) return null;
  const vboPos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
  gl.bufferData(gl.ARRAY_BUFFER, geom.positions, gl.STATIC_DRAW);

  const vboNrm = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vboNrm);
  gl.bufferData(gl.ARRAY_BUFFER, geom.normals, gl.STATIC_DRAW);

  const vboUv = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vboUv);
  gl.bufferData(gl.ARRAY_BUFFER, geom.uvs, gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, gl.STATIC_DRAW);

  const is32 = geom.indexType === 32 && hasUint32;
  return {
    vboPos, vboNrm, vboUv, ibo,
    count: geom.indices.length,
    type: is32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
  };
}

function disposeMesh(gl, m) {
  if (!m) return;
  gl.deleteBuffer(m.vboPos);
  gl.deleteBuffer(m.vboNrm);
  gl.deleteBuffer(m.vboUv);
  gl.deleteBuffer(m.ibo);
}

// ---------------------------------------------------------------- Main Renderer Factory

export function create3DRenderer() {
  let gl = null;
  let glCanvas = null;
  let hasUint32 = false;
  let mainProg = null;
  let shadowProg = null;
  let uMain = {};
  let uShad = {};
  let shadowFBO = null;
  let shadowTex = null;
  let textures = null;
  let proto = null;
  let toppingCache = new Map();
  let trackCache = new Map();
  let podiumCache = null;
  let initFailed = false;

  // Reusable screen-space soft radial glow helper
  let glowCanvas = null;
  function getGlowSprite() {
    if (glowCanvas) return glowCanvas;
    glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const gctx = glowCanvas.getContext('2d');
    const g = gctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 190, 90, 0.72)');
    g.addColorStop(0.35, 'rgba(255, 85, 20, 0.30)');
    g.addColorStop(1, 'rgba(255, 40, 0, 0.0)');
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 128, 128);
    return glowCanvas;
  }

  function ensureGL(width, height) {
    if (initFailed) throw new Error('WebGL unavailable');
    if (!gl) {
      glCanvas = document.createElement('canvas');
      glCanvas.width = Math.max(320, Math.round(width));
      glCanvas.height = Math.max(240, Math.round(height));
      const opts = {
        antialias: true,
        alpha: false,
        depth: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      };
      gl = glCanvas.getContext('webgl2', opts) || glCanvas.getContext('webgl', opts) || glCanvas.getContext('experimental-webgl', opts);
      if (!gl) {
        initFailed = true;
        throw new Error('Could not initialize WebGL context');
      }
      hasUint32 = (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) || !!gl.getExtension('OES_element_index_uint');

      mainProg = linkProgram(gl, MAIN_VS, MAIN_FS);
      shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS);

      const mainAttribs = ['aPos', 'aNrm', 'aUv'];
      uMain = {
        attribs: Object.fromEntries(mainAttribs.map((k) => [k, gl.getAttribLocation(mainProg, k)])),
        uVP: gl.getUniformLocation(mainProg, 'uVP'),
        uModel: gl.getUniformLocation(mainProg, 'uModel'),
        uNormalMat: gl.getUniformLocation(mainProg, 'uNormalMat'),
        uLightVP: gl.getUniformLocation(mainProg, 'uLightVP'),
        uCamPos: gl.getUniformLocation(mainProg, 'uCamPos'),
        uTime: gl.getUniformLocation(mainProg, 'uTime'),
        uMatMode: gl.getUniformLocation(mainProg, 'uMatMode'),
        uBaseColor: gl.getUniformLocation(mainProg, 'uBaseColor'),
        uEmissive: gl.getUniformLocation(mainProg, 'uEmissive'),
        uEmissiveStrength: gl.getUniformLocation(mainProg, 'uEmissiveStrength'),
        uMetallic: gl.getUniformLocation(mainProg, 'uMetallic'),
        uRoughness: gl.getUniformLocation(mainProg, 'uRoughness'),
        uCoat: gl.getUniformLocation(mainProg, 'uCoat'),
        uCoatRough: gl.getUniformLocation(mainProg, 'uCoatRough'),
        uAlpha: gl.getUniformLocation(mainProg, 'uAlpha'),
        uUseTex: gl.getUniformLocation(mainProg, 'uUseTex'),
        uTex: gl.getUniformLocation(mainProg, 'uTex'),
        uShadowMap: gl.getUniformLocation(mainProg, 'uShadowMap'),
        uNoiseTex: gl.getUniformLocation(mainProg, 'uNoiseTex'),
        uUseShadow: gl.getUniformLocation(mainProg, 'uUseShadow'),
        uReceiveShadow: gl.getUniformLocation(mainProg, 'uReceiveShadow'),
        uSkyZenith: gl.getUniformLocation(mainProg, 'uSkyZenith'),
        uSkyMid: gl.getUniformLocation(mainProg, 'uSkyMid'),
        uSkyHorizon: gl.getUniformLocation(mainProg, 'uSkyHorizon'),
        uFogColor: gl.getUniformLocation(mainProg, 'uFogColor'),
        uFogStart: gl.getUniformLocation(mainProg, 'uFogStart'),
        uFogEnd: gl.getUniformLocation(mainProg, 'uFogEnd'),
        uSunDir: gl.getUniformLocation(mainProg, 'uSunDir'),
        uSunColor: gl.getUniformLocation(mainProg, 'uSunColor'),
        uRedBrothA: gl.getUniformLocation(mainProg, 'uRedBrothA'),
        uRedBrothB: gl.getUniformLocation(mainProg, 'uRedBrothB'),
        uRedBrothC: gl.getUniformLocation(mainProg, 'uRedBrothC'),
        uClearBrothA: gl.getUniformLocation(mainProg, 'uClearBrothA'),
        uClearBrothB: gl.getUniformLocation(mainProg, 'uClearBrothB'),
        uClearBrothC: gl.getUniformLocation(mainProg, 'uClearBrothC'),
      };
      uShad = {
        aPos: gl.getAttribLocation(shadowProg, 'aPos'),
        uLightVP: gl.getUniformLocation(shadowProg, 'uLightVP'),
        uModel: gl.getUniformLocation(shadowProg, 'uModel'),
      };

      // Shadow map FBO (RGBA-packed depth — works identically on WebGL1 & WebGL2 SwiftShader!)
      shadowTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADOW_SIZE, SHADOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADOW_SIZE, SHADOW_SIZE);
      shadowFBO = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      textures = createSharedTextures(gl);
      buildPrototypes();
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(320, Math.round(width * dpr));
    const ph = Math.max(240, Math.round(height * dpr));
    if (glCanvas.width !== pw || glCanvas.height !== ph) {
      glCanvas.width = pw;
      glCanvas.height = ph;
    }
    return { pw, ph };
  }

  function buildPrototypes() {
    const up = (g) => uploadMesh(gl, g, hasUint32);
    const kartBase = buildKartBaseMeshes();
    const chili = buildChiliMesh();
    const lotus = buildLotusMesh();
    const lantern = buildLanternMeshes();
    const skewer = buildSkewerMeshes();
    const crate = buildCrateMeshes();
    const flames = buildExhaustFlamesMesh();
    const sparks = buildDriftSparksMesh();
    const trophy = buildTrophyMeshes();

    proto = {
      skyDome: up(createSphere(150, 28, 18, 1, 1, 1)),
      sphereLo: up(createSphere(1, 12, 8)),
      sphereMd: up(createSphere(1, 20, 14)),
      carrotDisc: up(createCylinder(0.32, 0.32, 0.08, 16, true, 0.02)),
      cornSlice: up(createCylinder(0.38, 0.38, 0.24, 14, true, 0.03)),
      confetti: up(createBox(0.28, 0.12, 0.018)),
      shadowQuad: up(createPlane(1, 1, 'z')),
      chiliBody: up(chili.body),
      chiliStem: up(chili.stem),
      scallion: up(buildScallionRingMesh()),
      lotusBody: up(lotus.body),
      lotusHoles: up(lotus.holes),
      mushroom: up(buildMushroomMesh()),
      lanternBody: up(lantern.body),
      lanternTrim: up(lantern.goldTrim),
      skewerStick: up(skewer.stick),
      skewerMB: up(skewer.meatball),
      skewerFC: up(skewer.fishcake),
      skewerSC: up(skewer.scallion),
      crateBody: up(crate.body),
      crateRim: up(crate.rim),
      crateFaces: up(crate.faces),
      starMine: up(buildStarMineMesh()),
      flameOuter: up(flames.outer),
      flameInner: up(flames.inner),
      sparksA: up(sparks.a),
      sparksB: up(sparks.b),
      stunStars: up(buildStunStarsMesh()),
      trophyPlinth: up(trophy.plinth),
      trophyCup: up(trophy.cup),
      wireSeg: up(createCylinder(0.042, 0.042, 1.0, 6, false)),
      pole: up(createCylinder(0.18, 0.12, 1.0, 10, true)),
      kart: {
        body: up(kartBase.body),
        trim: up(kartBase.trim),
        spoiler: up(kartBase.spoiler),
        cockpit: up(kartBase.cockpit),
        headlights: up(kartBase.headlights),
        driverSuit: up(kartBase.driverSuit),
        helmet: up(kartBase.helmet),
        visor: up(kartBase.visor),
        chrome: up(kartBase.chrome),
        tires: up(kartBase.tires),
        rims: up(kartBase.rims),
      },
    };
  }

  function getTopping(topping) {
    if (toppingCache.has(topping)) return toppingCache.get(topping);
    const raw = buildToppingMeshes(topping);
    const entry = raw.map((p) => ({
      mesh: uploadMesh(gl, p.mesh, hasUint32),
      mat: p.mat,
      color: hexToLin(p.color || '#ee1814'),
      metal: p.metal || 0,
      rough: p.rough != null ? p.rough : 0.25,
      coat: p.coat != null ? p.coat : 0.6,
      emis: p.emis || 0,
    }));
    toppingCache.set(topping, entry);
    return entry;
  }

  function getTrackAssets(track) {
    const key = `${track.def.id}_${track.reverse ? 'r' : 'f'}`;
    if (trackCache.has(key)) return trackCache.get(key);
    const potR = track.def.potRadius * WORLD_SCALE;
    const up = (g) => (g ? uploadMesh(gl, g, hasUint32) : null);

    const env = buildCauldronAndEnvironment(potR, TABLE_Z);
    const broth = buildBrothAndDividers(track, WORLD_SCALE, () => ROAD_Z);
    const trk = buildTrackMeshes(track, WORLD_SCALE);

    // Deterministic floating broth ingredients cleanly avoiding track & divider!
    const rng = seededRand(1007 + track.def.index * 991 + (track.reverse ? 17 : 0));
    const tSamples = track.samples;
    const halfW = track.def.trackWidth * 0.5 * WORLD_SCALE;
    const minDistTrack = (wx, wy) => {
      let best2 = 1e9;
      for (let i = 0; i < tSamples.length; i += 2) {
        const dx = wx - tSamples[i].x * WORLD_SCALE;
        const dy = wy - tSamples[i].y * WORLD_SCALE;
        const d2 = dx * dx + dy * dy;
        if (d2 < best2) best2 = d2;
      }
      return Math.sqrt(best2);
    };
    const isNearDivider = (wx, wy) => {
      const s0 = track.def.soupAt(wx / WORLD_SCALE, wy / WORLD_SCALE);
      const eps = 0.65 / WORLD_SCALE;
      return track.def.soupAt(wx / WORLD_SCALE + eps, wy / WORLD_SCALE) !== s0
        || track.def.soupAt(wx / WORLD_SCALE - eps, wy / WORLD_SCALE) !== s0
        || track.def.soupAt(wx / WORLD_SCALE, wy / WORLD_SCALE + eps) !== s0
        || track.def.soupAt(wx / WORLD_SCALE, wy / WORLD_SCALE - eps) !== s0;
    };
    const sampleSpot = (wantRed) => {
      for (let t = 0; t < 45; t++) {
        const r = Math.sqrt(rng()) * (potR - 0.85);
        const a = rng() * Math.PI * 2;
        const wx = r * Math.cos(a), wy = r * Math.sin(a);
        const soup = track.def.soupAt(wx / WORLD_SCALE, wy / WORLD_SCALE);
        if ((soup === 'red') !== wantRed) continue;
        if (minDistTrack(wx, wy) < halfW + 0.55) continue;
        if (isNearDivider(wx, wy)) continue;
        return [wx, wy];
      }
      return null;
    };

    const redItems = { chilies: [], peppers: [], scallions: [], carrots: [], bubbles: [] };
    const clrItems = { lotus: [], goji: [], jujube: [], mushrooms: [], corn: [], bubbles: [] };
    for (let i = 0; i < 42; i++) {
      const sp = sampleSpot(true);
      if (sp) redItems.chilies.push({ x: sp[0], y: sp[1], yaw: rng() * 6.28, s: 0.78 + rng() * 0.55 });
    }
    for (let i = 0; i < 38; i++) {
      const sp = sampleSpot(true);
      if (sp) redItems.peppers.push({ x: sp[0], y: sp[1], r: 0.13 + rng() * 0.09 });
    }
    for (let i = 0; i < 28; i++) {
      const sp = sampleSpot(true);
      if (sp) redItems.scallions.push({ x: sp[0], y: sp[1], yaw: rng() * 6.28, s: 0.95 + rng() * 0.35 });
    }
    for (let i = 0; i < 26; i++) {
      const sp = sampleSpot(true);
      if (sp) redItems.carrots.push({ x: sp[0], y: sp[1], r: 0.72 + rng() * 0.45 });
    }
    for (let i = 0; i < 36; i++) {
      const sp = sampleSpot(true);
      if (sp) redItems.bubbles.push({ x: sp[0], y: sp[1], r: 0.16 + rng() * 0.28, phase: rng() * 6.28 });
    }
    for (let i = 0; i < 20; i++) {
      const sp = sampleSpot(false);
      if (sp) clrItems.lotus.push({ x: sp[0], y: sp[1], yaw: rng() * 6.28, s: 0.85 + rng() * 0.35 });
    }
    for (let i = 0; i < 32; i++) {
      const sp = sampleSpot(false);
      if (sp) clrItems.goji.push({ x: sp[0], y: sp[1], yaw: rng() * 6.28, s: 0.14 + rng() * 0.08 });
    }
    for (let i = 0; i < 14; i++) {
      const sp = sampleSpot(false);
      if (sp) clrItems.jujube.push({ x: sp[0], y: sp[1], yaw: rng() * 6.28, s: 0.24 + rng() * 0.10 });
    }
    for (let i = 0; i < 16; i++) {
      const sp = sampleSpot(false);
      if (sp) clrItems.mushrooms.push({ x: sp[0], y: sp[1], yaw: rng() * 6.28, s: 0.85 + rng() * 0.4 });
    }
    for (let i = 0; i < 10; i++) {
      const sp = sampleSpot(false);
      if (sp) clrItems.corn.push({ x: sp[0], y: sp[1], yaw: rng() * 6.28 });
    }
    for (let i = 0; i < 26; i++) {
      const sp = sampleSpot(false);
      if (sp) clrItems.bubbles.push({ x: sp[0], y: sp[1], r: 0.14 + rng() * 0.24, phase: rng() * 6.28 });
    }

    // Overhead sagging Chongqing red paper lantern arcs (poles shifted slightly off center so view stays clean!)
    const lanternArcs = [
      { p0: [-15.8 * (potR / 14.9), 6.2, 8.9], p1: [15.8 * (potR / 14.9), 6.2, 8.9], count: 7, sag: 1.55 },
      { p0: [-14.2 * (potR / 14.9), -9.6, 8.8], p1: [-3.2, 14.4 * (potR / 14.9), 9.4], count: 6, sag: 1.35 },
      { p0: [14.2 * (potR / 14.9), -9.6, 8.8], p1: [3.2, 14.4 * (potR / 14.9), 9.4], count: 6, sag: 1.35 },
    ];

    // Skewers angled dramatically around the outer pot rim
    const skewers = [
      [13.8, 9.0, 0.34, -0.24, 0.2],
      [-13.5, 9.6, -0.32, -0.22, 1.0],
      [-14.7, -1.6, -0.28, 0.24, 1.8],
      [14.9, -2.0, 0.30, 0.22, 2.5],
      [2.5, 14.4, 0.26, 0.28, 0.8],
    ].map(([x, y, rx, ry, rz]) => ({ x: x * (potR / 14.9), y: y * (potR / 14.9), rx, ry, rz }));

    // Giant rim chilies perched on the gleaming brass rim
    const giantChilies = [0.18, 0.34, 0.56, 0.72, -0.18].map((f) => {
      const a = f * Math.PI * 2;
      return { x: (potR + 0.72) * Math.cos(a), y: (potR + 0.72) * Math.sin(a), yaw: a + 1.25 };
    });

    // Soft rising steam clusters over red & clear pools
    const steamSpots = [];
    for (let i = 0; i < 6; i++) {
      const sp = sampleSpot(i % 2 === 0);
      if (sp) steamSpots.push({ x: sp[0], y: sp[1], cool: i % 2 === 1, seed: rng() * 10 });
    }

    const entry = {
      potR,
      potBody: up(env.potBody),
      rimTorus: up(env.rimTorus),
      brassDecor: up(env.brassDecor),
      woodTable: up(env.woodTable),
      sideBowls: up(env.sideBowls),
      chopsticks: up(env.chopsticks),
      mountainNear: up(env.mountainNear),
      mountainFar: up(env.mountainFar),
      citySkyline: up(env.citySkyline),
      redBroth: up(broth.redBroth),
      clearBroth: up(broth.clearBroth),
      divider: up(broth.divider),
      dividerCap: up(broth.dividerCap),
      asphalt: up(trk.asphalt),
      slab: up(trk.slab),
      curbsRed: up(trk.curbsRed),
      curbsWhite: up(trk.curbsWhite),
      centerDashes: up(trk.centerDashes),
      pylons: up(trk.pylons),
      chkWhite: up(trk.chkWhite),
      chkBlack: up(trk.chkBlack),
      archRed: up(trk.archRed),
      archGold: up(trk.archGold),
      archSignF: up(trk.archSignF),
      archSignB: up(trk.archSignB),
      bridgePlanks: up(trk.bridgePlanks),
      bridgeRails: up(trk.bridgeRails),
      bridgeGlow: up(trk.bridgeGlow),
      boostPads: up(trk.boostPads),
      redItems, clrItems, lanternArcs, skewers, giantChilies, steamSpots,
    };
    if (trackCache.size > 4) {
      const firstKey = trackCache.keys().next().value;
      const old = trackCache.get(firstKey);
      for (const k of Object.keys(old)) {
        if (old[k] && old[k].vboPos) disposeMesh(gl, old[k]);
      }
      trackCache.delete(firstKey);
    }
    trackCache.set(key, entry);
    return entry;
  }

  function getPodiumAssets(unlockedCount) {
    if (podiumCache && podiumCache.unlockedCount === unlockedCount) return podiumCache;
    if (podiumCache) {
      for (const k of ['stageDeck', 'stageTrim', 'medalBoards', 'medalRims', 'medalGold', 'medalLock']) {
        disposeMesh(gl, podiumCache[k]);
      }
      for (const m of podiumCache.stepBlocks) disposeMesh(gl, m);
      for (const m of podiumCache.stepCaps) disposeMesh(gl, m);
      for (const m of podiumCache.numPlanes) disposeMesh(gl, m);
    }
    const raw = buildPodiumStageMeshes(unlockedCount);
    const up = (g) => uploadMesh(gl, g, hasUint32);
    podiumCache = {
      unlockedCount,
      stageDeck: up(raw.stageDeck),
      stageTrim: up(raw.stageTrim),
      stepBlocks: raw.stepBlocks.map(up),
      stepCaps: raw.stepCaps.map(up),
      numPlanes: raw.numPlanes.map(up),
      numCoords: raw.numCoords,
      stepTops: raw.stepTops,
      medalBoards: up(raw.medalBoards),
      medalRims: up(raw.medalRims),
      medalGold: up(raw.medalGold),
      medalLock: up(raw.medalLock),
    };
    return podiumCache;
  }

  // ---------------------------------------------------------------- Draw Queue Helpers

  function bindMesh(progInfo, mesh, isShadow) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboPos);
    const posLoc = isShadow ? progInfo.aPos : progInfo.attribs.aPos;
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);
    if (!isShadow) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboNrm);
      gl.enableVertexAttribArray(progInfo.attribs.aNrm);
      gl.vertexAttribPointer(progInfo.attribs.aNrm, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboUv);
      gl.enableVertexAttribArray(progInfo.attribs.aUv);
      gl.vertexAttribPointer(progInfo.attribs.aUv, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
  }

  function applyThemeUniforms(theme, time, forceClassic = false) {
    const isNight = !forceClassic && (theme?.id === 'jinyun-night' || theme?.lanternGlow);
    const skyZenith = isNight ? hexToLin('#1e1b4b') : hexToLin(forceClassic ? '#0e4db8' : (theme?.skyTop || '#0e4db8'));
    const skyMid = isNight ? hexToLin('#6d28d9') : hexToLin(forceClassic ? '#2d8ee8' : (theme?.skyMid || '#2d8ee8'));
    const skyHorizon = isNight ? hexToLin('#fb923c') : hexToLin(forceClassic ? '#5da8ee' : (theme?.skyHorizon || '#5da8ee'));
    gl.uniform3fv(uMain.uSkyZenith, skyZenith);
    gl.uniform3fv(uMain.uSkyMid, skyMid);
    gl.uniform3fv(uMain.uSkyHorizon, skyHorizon);
    gl.uniform3fv(uMain.uFogColor, isNight ? hexToLin('#311461') : hexToLin('#447ebc'));
    gl.uniform1f(uMain.uFogStart, 38.0);
    gl.uniform1f(uMain.uFogEnd, 125.0);
    gl.uniform3fv(uMain.uSunDir, v3Norm([-0.46, -0.38, 0.80]));
    gl.uniform3fv(uMain.uSunColor, hexToLin(isNight ? '#ffbe76' : '#ffe6bc'));
    gl.uniform3fv(uMain.uRedBrothA, hexToLin('#400201'));
    gl.uniform3fv(uMain.uRedBrothB, hexToLin('#a00803'));
    gl.uniform3fv(uMain.uRedBrothC, hexToLin('#e82e04'));
    gl.uniform3fv(uMain.uClearBrothA, hexToLin('#c49c62'));
    gl.uniform3fv(uMain.uClearBrothB, hexToLin('#e6ca94'));
    gl.uniform3fv(uMain.uClearBrothC, hexToLin('#faebcb'));
    gl.uniform1f(uMain.uTime, time);
  }

  function execDraw(item, isShadow) {
    if (!item.mesh) return;
    if (isShadow) {
      if (!item.castShadow) return;
      gl.uniformMatrix4fv(uShad.uModel, false, item.model);
      bindMesh(uShad, item.mesh, true);
      gl.drawElements(gl.TRIANGLES, item.mesh.count, item.mesh.type, 0);
      return;
    }
    const nm = m4NormalMat3(item.model);
    gl.uniformMatrix4fv(uMain.uModel, false, item.model);
    gl.uniformMatrix3fv(uMain.uNormalMat, false, nm);
    gl.uniform1i(uMain.uMatMode, item.mode || 0);
    gl.uniform3fv(uMain.uBaseColor, item.color || [1, 1, 1]);
    gl.uniform3fv(uMain.uEmissive, item.emissive || [0, 0, 0]);
    gl.uniform1f(uMain.uEmissiveStrength, item.emisStr || 0);
    gl.uniform1f(uMain.uMetallic, item.metal || 0);
    gl.uniform1f(uMain.uRoughness, item.rough != null ? item.rough : 0.35);
    gl.uniform1f(uMain.uCoat, item.coat || 0);
    gl.uniform1f(uMain.uCoatRough, item.coatRough != null ? item.coatRough : 0.04);
    gl.uniform1f(uMain.uAlpha, item.alpha != null ? item.alpha : 1.0);
    gl.uniform1i(uMain.uReceiveShadow, item.recvShadow === false ? 0 : 1);
    if (item.tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, item.tex);
      gl.uniform1i(uMain.uTex, 0);
      gl.uniform1i(uMain.uUseTex, 1);
    } else {
      gl.uniform1i(uMain.uUseTex, 0);
    }
    if (item.cull === 'front') { gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); }
    else if (item.cull === 'back') { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }
    else { gl.disable(gl.CULL_FACE); }

    bindMesh(uMain, item.mesh, false);
    gl.drawElements(gl.TRIANGLES, item.mesh.count, item.mesh.type, 0);
  }

  // Materials constants (linear RGB)
  const MAT = {
    brass: hexToLin('#eb981c'),
    gold: hexToLin('#ffbe24'),
    silver: hexToLin('#d9e4ec'),
    bronze: hexToLin('#c97336'),
    chrome: hexToLin('#f2f6fa'),
    chili: hexToLin('#ee1814'),
    chiliStem: hexToLin('#2d8a34'),
    peppercorn: hexToLin('#3e100c'),
    scallion: hexToLin('#2ebd4b'),
    carrot: hexToLin('#ff7b1c'),
    oilRed: hexToLin('#ff6b14'),
    oilClr: hexToLin('#fff0bd'),
    lotus: hexToLin('#f7e8cb'),
    lotusHole: hexToLin('#4a3320'),
    goji: hexToLin('#ff2a14'),
    jujube: hexToLin('#941620'),
    mushroom: hexToLin('#854e26'),
    corn: hexToLin('#ffcf24'),
    meatball: hexToLin('#a15022'),
    fishcake: hexToLin('#ffe6eb'),
    bamboo: hexToLin('#9e6828'),
    bambooCord: hexToLin('#3c2410'),
    curbRed: hexToLin('#eb2020'),
    curbWhite: hexToLin('#f7f9fc'),
    laneWhite: hexToLin('#fffef5'),
    trackSlab: hexToLin('#3a2c24'),
    lacquerRed: hexToLin('#c41218'),
    checkBlack: hexToLin('#141720'),
    darkTrim: hexToLin('#181b22'),
    tire: hexToLin('#121418'),
    visor: hexToLin('#0e1726'),
    visorGold: hexToLin('#ffbe3b'),
    headlight: hexToLin('#fff4b8'),
    flameHot: hexToLin('#ff5500'),
    flameCool: hexToLin('#4cb8ff'),
    flameCore: hexToLin('#fff6c2'),
    sparkGold: hexToLin('#ffbe00'),
    sparkCyan: hexToLin('#4cd8ff'),
    stunPurple: hexToLin('#c43bff'),
    boostGreen: hexToLin('#00e07d'),
    crateBody: hexToLin('#ff9a14'),
    crateRim: hexToLin('#ff2e88'),
    shield: hexToLin('#29f2c8'),
    steamWarm: hexToLin('#ffffff'),
    steamCool: hexToLin('#dff7ff'),
    bowlCream: hexToLin('#f7efe1'),
    chopstick: hexToLin('#3d2214'),
    mtnNear: hexToLin('#4d80bf'),
    mtnFar: hexToLin('#85b2de'),
    city: hexToLin('#294d82'),
    medalLock: hexToLin('#1b2230'),
  };

  function pushKart(opaque, trans, pos, yawZ, palette, topping, opts = {}) {
    const scale = opts.scale || 1.0;
    const roll = opts.roll || 0;
    const pitch = opts.pitch || 0;
    const model = m4TRS(pos, pitch, roll, yawZ, scale, scale, scale);
    const k = proto.kart;
    const pCol = hexToLin(palette.primary);
    const sCol = hexToLin(palette.secondary);
    const hCol = hexToLin(palette.helmet);
    const suitCol = hexToLin(palette.suit);

    opaque.push({ mesh: k.body, model, color: pCol, metal: 0.22, rough: 0.16, coat: 1.0, coatRough: 0.035, castShadow: true });
    opaque.push({ mesh: k.trim, model, color: sCol, metal: 0.12, rough: 0.20, coat: 0.95, coatRough: 0.04, castShadow: true });
    opaque.push({ mesh: k.spoiler, model, color: sCol, metal: 0.12, rough: 0.20, coat: 0.95, coatRough: 0.04, castShadow: true });
    opaque.push({ mesh: k.cockpit, model, color: MAT.darkTrim, metal: 0.2, rough: 0.44, castShadow: true });
    opaque.push({ mesh: k.headlights, model, mode: 11, color: MAT.headlight, emissive: MAT.headlight, emisStr: 2.2, castShadow: false });
    opaque.push({ mesh: k.driverSuit, model, color: suitCol, metal: 0.0, rough: 0.42, coat: 0.15, castShadow: true });
    opaque.push({ mesh: k.helmet, model, color: hCol, metal: 0.25, rough: 0.09, coat: 1.0, coatRough: 0.02, castShadow: true });
    opaque.push({ mesh: k.visor, model, color: opts.visorGold ? MAT.visorGold : MAT.visor, metal: opts.visorGold ? 0.92 : 0.55, rough: 0.05, coat: 1.0, coatRough: 0.02, castShadow: false });
    opaque.push({ mesh: k.chrome, model, color: MAT.chrome, metal: 1.0, rough: 0.09, coat: 0.5, castShadow: true });
    opaque.push({ mesh: k.tires, model, color: MAT.tire, metal: 0.0, rough: 0.72, castShadow: true });
    opaque.push({ mesh: k.rims, model, color: MAT.gold, metal: 0.96, rough: 0.14, coat: 0.5, castShadow: false });

    for (const tp of getTopping(topping || 'chili')) {
      opaque.push({
        mesh: tp.mesh,
        model: m4Multiply(model, tp.mat),
        color: tp.color,
        emissive: tp.color,
        emisStr: tp.emis,
        metal: tp.metal,
        rough: tp.rough,
        coat: tp.coat,
        castShadow: true,
      });
    }

    // Contact AO shadow oval grounded beneath the kart!
    trans.push({
      mesh: proto.shadowQuad,
      model: m4TRS([pos[0], pos[1], pos[2] + 0.032], 0, 0, yawZ, 2.35 * scale, 3.0 * scale, 1),
      mode: 11, color: [0, 0, 0], tex: textures.shadowOval, alpha: 0.72, recvShadow: false, cull: 'none',
    });

    if (opts.flameScale > 0.02) {
      const fs = opts.flameScale;
      const fm = m4Multiply(model, m4TRS([0, 0.12 * (fs - 1), 0], 0, 0, 0, 1, fs, 1));
      const fCol = opts.flameCool ? MAT.flameCool : MAT.flameHot;
      trans.push({ mesh: proto.flameOuter, model: fm, mode: 11, color: fCol, emissive: fCol, emisStr: 2.2, alpha: 0.88, cull: 'back' });
      opaque.push({ mesh: proto.flameInner, model: fm, mode: 11, color: MAT.flameCore, emissive: MAT.flameCore, emisStr: 3.4, castShadow: false });
    }
    if (opts.sparks) {
      opaque.push({ mesh: proto.sparksA, model, mode: 11, color: MAT.sparkCyan, emissive: MAT.sparkCyan, emisStr: 3.0, castShadow: false });
      opaque.push({ mesh: proto.sparksB, model, mode: 11, color: MAT.sparkGold, emissive: MAT.sparkGold, emisStr: 3.0, castShadow: false });
    }
    if (opts.stunStars) {
      const sm = m4Multiply(model, m4RotateZSafe(opts.time * 4.5));
      opaque.push({ mesh: proto.stunStars, model: sm, mode: 11, color: MAT.sparkGold, emissive: MAT.sparkGold, emisStr: 3.2, castShadow: false });
    }
    if (opts.shield) {
      const shM = m4Multiply(model, m4TRS([0, 0, 0.72], 0, 0, 0, 1.56, 1.62, 1.48));
      trans.push({ mesh: proto.sphereMd, model: shM, mode: 9, color: MAT.shield, emissive: MAT.shield, emisStr: 2.4, alpha: 0.92, cull: 'back' });
    }
  }

  function m4RotateZSafe(rad) {
    return m4TRS([0, 0, 0], 0, 0, rad);
  }

  function pushLanternArcs(opaque, arcs, lanternHalos, time) {
    for (const arc of arcs) {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        pts.push([
          arc.p0[0] + (arc.p1[0] - arc.p0[0]) * t,
          arc.p0[1] + (arc.p1[1] - arc.p0[1]) * t,
          arc.p0[2] + (arc.p1[2] - arc.p0[2]) * t - 4 * arc.sag * t * (1 - t),
        ]);
      }
      // Wire segments
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
        const d = v3Sub(b, a);
        const len = Math.hypot(d[0], d[1], d[2]) || 0.01;
        const yaw = Math.atan2(d[1], d[0]);
        const horiz = Math.hypot(d[0], d[1]);
        const pitch = Math.atan2(horiz, d[2]);
        const wm = m4TRS(mid, 0, pitch, yaw, 1, 1, len);
        opaque.push({ mesh: proto.wireSeg, model: wm, color: MAT.darkTrim, rough: 0.5, castShadow: false });
      }
      // Support poles
      for (const pEnd of [arc.p0, arc.p1]) {
        const ph = pEnd[2] + 2.2;
        opaque.push({ mesh: proto.pole, model: m4TRS([pEnd[0], pEnd[1], (pEnd[2] - 2.2) * 0.5], 0, 0, 0, 1, 1, ph), color: MAT.darkTrim, rough: 0.45, castShadow: false });
      }
      // Lanterns
      for (let i = 0; i < arc.count; i++) {
        const t = (i + 0.5) / arc.count;
        const sway = Math.sin(time * 1.4 + i * 1.1) * 0.04;
        const p = [
          arc.p0[0] + (arc.p1[0] - arc.p0[0]) * t,
          arc.p0[1] + (arc.p1[1] - arc.p0[1]) * t,
          arc.p0[2] + (arc.p1[2] - arc.p0[2]) * t - 4 * arc.sag * t * (1 - t) - 0.85,
        ];
        const lm = m4TRS(p, sway, 0, 0, 0.72, 0.72, 0.72);
        opaque.push({ mesh: proto.lanternBody, model: lm, mode: 6, castShadow: false, recvShadow: false });
        opaque.push({ mesh: proto.lanternTrim, model: lm, color: MAT.gold, metal: 0.96, rough: 0.14, coat: 0.4, castShadow: false });
        lanternHalos.push(p);
      }
    }
  }

  function pushStaticWorld(opaque, trans, assets, time, lanternHalos) {
    const I = m4Identity();
    opaque.push({ mesh: proto.skyDome, model: m4TRS([0, 0, 0]), mode: 8, castShadow: false, recvShadow: false, cull: 'front' });
    opaque.push({ mesh: assets.woodTable, model: I, mode: 5, rough: 0.34, coat: 0.45, recvShadow: true });
    opaque.push({ mesh: assets.sideBowls, model: I, color: MAT.bowlCream, rough: 0.18, coat: 0.9, castShadow: true });
    opaque.push({ mesh: assets.chopsticks, model: I, color: MAT.chopstick, rough: 0.32, coat: 0.5, castShadow: true });
    opaque.push({ mesh: assets.mountainFar, model: I, mode: 11, color: MAT.mtnFar, emissive: MAT.mtnFar, emisStr: 0.35, cull: 'none' });
    opaque.push({ mesh: assets.mountainNear, model: I, mode: 11, color: MAT.mtnNear, emissive: MAT.mtnNear, emisStr: 0.25, cull: 'none' });
    opaque.push({ mesh: assets.citySkyline, model: I, mode: 7, color: MAT.city, castShadow: false, recvShadow: false });

    // Giant cauldron & gleaming brass rim
    opaque.push({ mesh: assets.potBody, model: I, mode: 4, castShadow: true });
    opaque.push({ mesh: assets.rimTorus, model: I, color: MAT.brass, metal: 0.96, rough: 0.16, coat: 0.45, castShadow: true });
    opaque.push({ mesh: assets.brassDecor, model: I, color: MAT.brass, metal: 0.96, rough: 0.17, coat: 0.4, castShadow: true });

    // Dual broth pools + smooth brass divider
    opaque.push({ mesh: assets.redBroth, model: I, mode: 1, cull: 'none', recvShadow: true });
    opaque.push({ mesh: assets.clearBroth, model: I, mode: 2, cull: 'none', recvShadow: true });
    if (assets.divider) opaque.push({ mesh: assets.divider, model: I, color: MAT.brass, metal: 0.96, rough: 0.16, coat: 0.45, castShadow: true });
    if (assets.dividerCap) opaque.push({ mesh: assets.dividerCap, model: I, color: MAT.gold, metal: 1.0, rough: 0.12, coat: 0.55, castShadow: true });

    // Raised track, curbs, dashes, pylons, start arch & bamboo shortcut bridges
    opaque.push({ mesh: assets.asphalt, model: I, mode: 3, recvShadow: true });
    opaque.push({ mesh: assets.slab, model: I, color: MAT.trackSlab, metal: 0.55, rough: 0.42, castShadow: true });
    opaque.push({ mesh: assets.pylons, model: I, color: hexToLin('#2e2018'), metal: 0.85, rough: 0.34, castShadow: true });
    opaque.push({ mesh: assets.curbsRed, model: I, color: MAT.curbRed, rough: 0.28, coat: 0.55, castShadow: true });
    opaque.push({ mesh: assets.curbsWhite, model: I, color: MAT.curbWhite, rough: 0.30, coat: 0.45, castShadow: true });
    opaque.push({ mesh: assets.centerDashes, model: I, color: MAT.laneWhite, emissive: MAT.laneWhite, emisStr: 0.14, rough: 0.34 });
    opaque.push({ mesh: assets.chkWhite, model: I, color: MAT.curbWhite, rough: 0.30 });
    opaque.push({ mesh: assets.chkBlack, model: I, color: MAT.checkBlack, rough: 0.32 });
    opaque.push({ mesh: assets.archRed, model: I, color: MAT.lacquerRed, rough: 0.18, coat: 0.95, castShadow: true });
    opaque.push({ mesh: assets.archGold, model: I, color: MAT.gold, metal: 0.96, rough: 0.14, coat: 0.5, castShadow: true });
    opaque.push({ mesh: assets.archSignF, model: I, mode: 12, tex: textures.archBanner, emisStr: 0.22, rough: 0.22, cull: 'none' });
    opaque.push({ mesh: assets.archSignB, model: I, mode: 12, tex: textures.archBanner, emisStr: 0.22, rough: 0.22, cull: 'none' });
    if (assets.bridgePlanks) opaque.push({ mesh: assets.bridgePlanks, model: I, color: MAT.bamboo, rough: 0.42, coat: 0.3, castShadow: true });
    if (assets.bridgeRails) opaque.push({ mesh: assets.bridgeRails, model: I, color: MAT.bambooCord, rough: 0.72, castShadow: true });
    if (assets.bridgeGlow) opaque.push({ mesh: assets.bridgeGlow, model: I, mode: 11, color: MAT.boostGreen, emissive: MAT.boostGreen, emisStr: 2.0 });
    if (assets.boostPads) trans.push({ mesh: assets.boostPads, model: I, mode: 12, tex: textures.boostPad, emisStr: 0.75, alpha: 0.9, cull: 'none' });

    // Floating red-broth ingredients (chilies, scallions, peppercorns, orange carrot discs, oil bubbles)
    const ri = assets.redItems;
    for (const c of ri.chilies) {
      const m = m4TRS([c.x, c.y, 0.06], 0.08, -0.05, c.yaw, c.s, c.s, c.s);
      opaque.push({ mesh: proto.chiliBody, model: m, color: MAT.chili, emissive: MAT.chili, emisStr: 0.16, rough: 0.14, coat: 0.95, castShadow: true });
      opaque.push({ mesh: proto.chiliStem, model: m, color: MAT.chiliStem, rough: 0.42, coat: 0.2 });
    }
    for (const p of ri.peppers) {
      opaque.push({ mesh: proto.sphereLo, model: m4TRS([p.x, p.y, p.r * 0.48], 0, 0, 0, p.r, p.r, p.r), color: MAT.peppercorn, rough: 0.20, coat: 0.85 });
    }
    for (const sc of ri.scallions) {
      opaque.push({ mesh: proto.scallion, model: m4TRS([sc.x, sc.y, 0.04], 0.05, -0.04, sc.yaw, sc.s, sc.s, sc.s), color: MAT.scallion, rough: 0.26, coat: 0.55 });
    }
    for (const ca of ri.carrots) {
      opaque.push({ mesh: proto.carrotDisc, model: m4TRS([ca.x, ca.y, 0.04], 0.04, 0, 0, ca.r, ca.r, 1), color: MAT.carrot, emissive: MAT.carrot, emisStr: 0.12, rough: 0.24, coat: 0.72 });
    }
    for (const b of ri.bubbles) {
      const bob = 1 + 0.16 * Math.sin(time * 2.8 + b.phase);
      opaque.push({ mesh: proto.sphereLo, model: m4TRS([b.x, b.y, 0.01], 0, 0, 0, b.r * bob, b.r * bob, b.r * 0.48 * bob), color: MAT.oilRed, emissive: MAT.oilRed, emisStr: 0.45, rough: 0.05, coat: 1.0 });
    }

    // Floating clear-broth ingredients (lotus root slices, goji berries, jujubes, mushrooms, corn, bubbles)
    const ci = assets.clrItems;
    for (const lt of ci.lotus) {
      const m = m4TRS([lt.x, lt.y, 0.05], 0.04, -0.04, lt.yaw, lt.s, lt.s, lt.s);
      opaque.push({ mesh: proto.lotusBody, model: m, color: MAT.lotus, rough: 0.28, coat: 0.5 });
      opaque.push({ mesh: proto.lotusHoles, model: m, color: MAT.lotusHole, rough: 0.85 });
    }
    for (const gj of ci.goji) {
      opaque.push({ mesh: proto.sphereLo, model: m4TRS([gj.x, gj.y, 0.05], 0, 0, gj.yaw, gj.s * 1.65, gj.s * 0.85, gj.s * 0.8), color: MAT.goji, emissive: MAT.goji, emisStr: 0.16, rough: 0.18, coat: 0.85 });
    }
    for (const jj of ci.jujube) {
      opaque.push({ mesh: proto.sphereLo, model: m4TRS([jj.x, jj.y, 0.08], 0, 0, jj.yaw, jj.s * 1.45, jj.s * 0.92, jj.s * 0.85), color: MAT.jujube, rough: 0.18, coat: 0.9 });
    }
    for (const ms of ci.mushrooms) {
      opaque.push({ mesh: proto.mushroom, model: m4TRS([ms.x, ms.y, 0.05], 0.08, -0.05, ms.yaw, ms.s, ms.s, ms.s), color: MAT.mushroom, rough: 0.30, coat: 0.6 });
    }
    for (const cn of ci.corn) {
      opaque.push({ mesh: proto.cornSlice, model: m4TRS([cn.x, cn.y, 0.06], 0.08, 0.05, cn.yaw), color: MAT.corn, rough: 0.26, coat: 0.65 });
    }
    for (const b of ci.bubbles) {
      const bob = 1 + 0.14 * Math.sin(time * 2.4 + b.phase);
      opaque.push({ mesh: proto.sphereLo, model: m4TRS([b.x, b.y, 0.01], 0, 0, 0, b.r * bob, b.r * bob, b.r * 0.42 * bob), color: MAT.oilClr, emissive: MAT.oilClr, emisStr: 0.25, rough: 0.06, coat: 1.0 });
    }

    // Skewers angled dramatically around the rim
    for (const sk of assets.skewers) {
      const sm = m4TRS([sk.x, sk.y, 0.9], sk.rx, sk.ry, sk.rz);
      opaque.push({ mesh: proto.skewerStick, model: sm, color: MAT.bamboo, rough: 0.42, castShadow: true });
      opaque.push({ mesh: proto.skewerMB, model: sm, color: MAT.meatball, rough: 0.32, coat: 0.78, castShadow: true });
      opaque.push({ mesh: proto.skewerFC, model: sm, color: MAT.fishcake, rough: 0.30, coat: 0.55 });
      opaque.push({ mesh: proto.skewerSC, model: sm, color: MAT.scallion, rough: 0.28, coat: 0.5 });
    }

    // Giant rim red chilies
    for (const gc of assets.giantChilies) {
      const gm = m4TRS([gc.x, gc.y, 1.55], 0.35, -0.25, gc.yaw, 2.35, 2.35, 2.35);
      opaque.push({ mesh: proto.chiliBody, model: gm, color: MAT.chili, emissive: MAT.chili, emisStr: 0.16, rough: 0.14, coat: 0.95 });
      opaque.push({ mesh: proto.chiliStem, model: gm, color: MAT.chiliStem, rough: 0.42 });
    }

    // Overhead hanging red paper lantern strings
    pushLanternArcs(opaque, assets.lanternArcs, lanternHalos, time);

    // Rising wispy steam puffs above broth pools
    for (const st of assets.steamSpots) {
      for (let i = 0; i < 4; i++) {
        const rise = ((time * 0.45 + st.seed + i * 0.25) % 1.0);
        const r = 1.05 + rise * 1.1;
        const sm = m4TRS(
          [st.x + Math.sin(time * 0.6 + i) * 0.55, st.y + Math.cos(time * 0.5 + i * 1.7) * 0.45, 0.35 + rise * 2.2],
          0, 0, st.seed + i, r * 1.45, r * 1.15, r * 0.58
        );
        trans.push({
          mesh: proto.sphereMd, model: sm, mode: 10,
          color: st.cool ? MAT.steamCool : MAT.steamWarm,
          emissive: st.cool ? MAT.steamCool : MAT.steamWarm,
          alpha: (1 - rise * 0.72) * 0.34, cull: 'back',
        });
      }
    }
  }

  function renderQueues(opaque, trans, eye, target, fovDeg, rollDeg, width, height, theme, time, shadowCenter, shadowSpan, outCtx, lanternHalos, forceClassic = false) {
    const aspect = width / height;
    const view = m4LookAt(eye, target, [0, 0, 1], (rollDeg * Math.PI) / 180);
    const proj = m4Perspective((fovDeg * Math.PI) / 180, aspect, 0.25, 280);
    const vp = m4Multiply(proj, view);

    // Light orthographic frustum covering active scene area
    const sunDir = v3Norm([-0.46, -0.38, 0.80]);
    const lightEye = v3Add(shadowCenter, v3Scale(sunDir, 38));
    const lightView = m4LookAt(lightEye, shadowCenter, [0, 0, 1]);
    const lightProj = m4Ortho(-shadowSpan, shadowSpan, -shadowSpan, shadowSpan, 4, 82);
    const lightVP = m4Multiply(lightProj, lightView);

    // Pass 1: Soft shadow map depth render
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(shadowProg);
    gl.uniformMatrix4fv(uShad.uLightVP, false, lightVP);
    for (const item of opaque) execDraw(item, true);

    // Pass 2: Main PBR render
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.clearColor(0.24, 0.56, 0.90, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(mainProg);
    gl.uniformMatrix4fv(uMain.uVP, false, vp);
    gl.uniformMatrix4fv(uMain.uLightVP, false, lightVP);
    gl.uniform3fv(uMain.uCamPos, eye);
    applyThemeUniforms(theme, time, forceClassic);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.uniform1i(uMain.uShadowMap, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, textures.noiseTex);
    gl.uniform1i(uMain.uNoiseTex, 2);
    gl.uniform1i(uMain.uUseShadow, 1);

    // Draw opaque geometry
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    for (const item of opaque) execDraw(item, false);

    // Depth-sort translucent geometry back-to-front
    trans.sort((a, b) => {
      const da = (a.model[12] - eye[0]) ** 2 + (a.model[13] - eye[1]) ** 2 + (a.model[14] - eye[2]) ** 2;
      const db = (b.model[12] - eye[0]) ** 2 + (b.model[13] - eye[1]) ** 2 + (b.model[14] - eye[2]) ** 2;
      return db - da;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const item of trans) execDraw(item, false);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // Composite WebGL frame onto main 2D canvas
    outCtx.drawImage(glCanvas, 0, 0, width, height);

    // Subtle screen-space warm glow halos on overhead lanterns
    if (lanternHalos && lanternHalos.length) {
      const spr = getGlowSprite();
      outCtx.save();
      outCtx.globalCompositeOperation = 'screen';
      outCtx.globalAlpha = 0.28;
      for (const p of lanternHalos) {
        const cx = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12];
        const cy = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13];
        const cw = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
        if (cw <= 0.5) continue;
        const sx = (cx / cw * 0.5 + 0.5) * width;
        const sy = (1 - (cy / cw * 0.5 + 0.5)) * height;
        if (sx < -120 || sx > width + 120 || sy < -120 || sy > height + 120) continue;
        const r = clamp((1300 / cw), 32, 130);
        outCtx.drawImage(spr, sx - r, sy - r, r * 2, r * 2);
      }
      outCtx.restore();
    }
  }

  // ---------------------------------------------------------------- Public: renderWorld

  function renderWorld(ctx, width, height, world, cameraMode = 'follow') {
    ensureGL(width, height);
    const { track, karts, playerKart } = world;
    const assets = getTrackAssets(track);
    const time = world.raceTime || 0;
    const opaque = [], trans = [], lanternHalos = [];

    pushStaticWorld(opaque, trans, assets, time, lanternHalos);

    // Camera Framing (computed BEFORE pushing item crates so near-lens crates never block the camera!)
    const p = playerKart;
    const px = p.x * WORLD_SCALE, py = p.y * WORLD_SCALE;
    const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
    const rx = fy, ry = -fx; // forward x +Z

    let eye, target, fovDeg = 52, rollDeg = 0, shadowSpan = 16;
    if (cameraMode === 'cover') {
      // Hero chase angle behind-right showing FULL hero kart + rear tires + exhaust flames, rivals left, red broth & bridge left!
      eye = [px - fx * 4.95 + rx * 1.95, py - fy * 4.95 + ry * 1.95, ROAD_Z + 3.42];
      target = [px + fx * 6.8 - rx * 2.2, py + fy * 6.8 - ry * 2.2, ROAD_Z + 0.48];
      fovDeg = 53;
      rollDeg = -1.6;
      shadowSpan = 17;
    } else if (cameraMode === 'drift-hero') {
      // Front-right 3/4 tracking shot showcasing drifting kart, driver helmet & gold visor, white spoiler, egg topping, steam & red broth right!
      eye = [px + fx * 2.15 + rx * 3.15, py + fy * 2.15 + ry * 3.15, ROAD_Z + 2.52];
      target = [px - fx * 0.25 + rx * 0.15, py - fy * 0.25 + ry * 0.15, ROAD_Z + 0.85];
      fovDeg = 50;
      rollDeg = 2.0;
      shadowSpan = 13;
    } else if (cameraMode === 'items-wide') {
      // Dynamic close 3/4 shot framing shielded hero kart, glowing ? crates & rivals without clipping bridge rail!
      eye = [px - fx * 3.9 - rx * 3.8, py - fy * 3.9 - ry * 3.8, ROAD_Z + 2.85];
      target = [px + fx * 3.2 + rx * 0.4, py + fy * 3.2 + ry * 0.4, ROAD_Z + 0.82];
      fovDeg = 50;
      rollDeg = -1.5;
      shadowSpan = 15;
    } else {
      // Smooth live gameplay chase camera
      const speedRatio = clamp((p.speed || 0) / 450, 0, 1.2);
      const dist = 5.4 + speedRatio * 1.1;
      const lat = p.drifting ? (p.driftDir || 1) * 0.85 : 0;
      eye = [px - fx * dist + rx * lat, py - fy * dist + ry * lat, ROAD_Z + 3.35];
      target = [px + fx * 5.2, py + fy * 5.2, ROAD_Z + 0.85];
      fovDeg = 50 + speedRatio * 8;
      rollDeg = p.drifting ? (p.driftDir || 1) * -1.4 : 0;
      shadowSpan = 15;
    }

    // Dynamic glowing orange ? item crates with pink chamfered frames (skip crates right against the camera lens)
    for (const box of track.itemBoxes || []) {
      if (box.respawn > 0) continue;
      const bx = box.x * WORLD_SCALE, by = box.y * WORLD_SCALE;
      const camD = Math.hypot(bx - eye[0], by - eye[1]);
      if (camD < 3.6) continue;
      const bob = Math.sin(time * 2.8 + box.bobPhase) * 0.14;
      const bm = m4TRS([bx, by, ROAD_Z + 0.92 + bob], 0.25, -0.22, time * 1.35 + box.bobPhase, 0.96, 0.96, 0.96);
      opaque.push({ mesh: proto.crateBody, model: bm, color: hexToLin('#d84315'), emissive: hexToLin('#e65100'), emisStr: 0.22, metal: 0.15, rough: 0.18, coat: 0.8, castShadow: true });
      opaque.push({ mesh: proto.crateRim, model: bm, color: hexToLin('#e91e63'), emissive: hexToLin('#e91e63'), emisStr: 0.22, metal: 0.35, rough: 0.22, coat: 0.75, castShadow: false });
      opaque.push({ mesh: proto.crateFaces, model: bm, mode: 12, tex: textures.crateQ, emisStr: 0.24, rough: 0.16, castShadow: false, cull: 'none' });
    }

    // Hazards (star-anise mines, scallion oil patches, tofu barriers)
    for (const hz of world.hazards || []) {
      const hx = hz.x * WORLD_SCALE, hy = hz.y * WORLD_SCALE;
      if (hz.kind === 'anise-mine' || hz.kind === 'star-anise') {
        opaque.push({ mesh: proto.starMine, model: m4TRS([hx, hy, ROAD_Z + 0.05], 0, 0, time * 1.6, 1.18, 1.18, 1.18), mode: 11, color: MAT.stunPurple, emissive: MAT.stunPurple, emisStr: 1.9, castShadow: false });
      } else if (hz.kind === 'scallion') {
        opaque.push({ mesh: proto.scallion, model: m4TRS([hx, hy, ROAD_Z + 0.08], 0, 0, time, 2.2, 2.2, 1.6), color: MAT.scallion, rough: 0.25, coat: 0.6 });
      } else {
        opaque.push({ mesh: proto.crateBody, model: m4TRS([hx, hy, ROAD_Z + 0.36], 0, 0, hz.angle || 0, 0.85, 0.42, 0.72), color: hexToLin('#fffbeb'), rough: 0.35, coat: 0.4 });
      }
    }

    // Projectiles (streaking peppercorns, corn rollers, flames)
    for (const pr of world.projectiles || []) {
      const px = pr.x * WORLD_SCALE, py = pr.y * WORLD_SCALE;
      const pCol = hexToLin(pr.color || '#c43bff');
      opaque.push({ mesh: proto.sphereMd, model: m4TRS([px, py, ROAD_Z + 0.72], 0, 0, time * 4, 0.34, 0.34, 0.34), mode: 11, color: pCol, emissive: pCol, emisStr: 2.2, castShadow: false });
    }

    // All 12 Karts!
    for (const k of karts) {
      if (k.eliminated) continue;
      const kx = k.x * WORLD_SCALE, ky = k.y * WORLD_SCALE;
      const yawZ = (k.visualAngle != null ? k.visualAngle : k.angle) - Math.PI * 0.5;
      const roll = k.drifting ? (k.driftDir || 1) * 0.12 : 0;
      const pal = vividKartPalette(k);
      const isBoosting = k.boostTimer > 0 || k.isCoolingByDrift || k.rocketTimer > 0;
      const flameScale = k.rocketTimer > 0 ? 1.85 : k.boostTimer > 0 ? 1.32 : k.isCoolingByDrift ? 1.18 : (k.speed > 260 ? 0.58 : 0);
      pushKart(opaque, trans, [kx, ky, ROAD_Z], yawZ, pal, k.kartDef?.topping, {
        scale: k.isPlayer ? 1.16 : 1.02,
        roll,
        visorGold: k.isPlayer,
        flameScale,
        flameCool: k.isCoolingByDrift,
        sparks: k.drifting && k.speed > 180,
        shield: k.shieldTimer > 0,
        stunStars: k.stunTimer > 0 || k.boilOverTimer > 0,
        time,
      });
    }

    // Dynamic cooling drift steam & spark particles from world.particles!
    for (const pt of world.particles || []) {
      const lifeRatio = clamp(pt.life / (pt.maxLife || 0.65), 0, 1);
      if (lifeRatio <= 0.02) continue;
      const px = pt.x * WORLD_SCALE, py = pt.y * WORLD_SCALE;
      if (pt.kind === 'steam') {
        const r = clamp((pt.size || 14) * 0.032, 0.22, 0.78);
        const pz = ROAD_Z + 0.28 + (1 - lifeRatio) * 1.25;
        const isCool = pt.color && (pt.color.includes('e0f') || pt.color.includes('bae') || pt.color.includes('38b'));
        trans.push({
          mesh: proto.sphereMd,
          model: m4TRS([px, py, pz], 0, 0, px + py, r * 1.45, r * 1.15, r * 0.56),
          mode: 10,
          color: isCool ? MAT.steamCool : MAT.steamWarm,
          emissive: isCool ? MAT.steamCool : MAT.steamWarm,
          alpha: lifeRatio * 0.22,
          cull: 'back',
        });
      }
    }

    renderQueues(opaque, trans, eye, target, fovDeg, rollDeg, width, height, track.def.theme, time, [px, py, ROAD_Z], shadowSpan, ctx, lanternHalos, cameraMode === 'cover' || cameraMode === 'drift-hero' || cameraMode === 'items-wide');
  }

  // ---------------------------------------------------------------- Public: renderPodium

  function renderPodium(ctx, width, height, world, champ, uiState) {
    ensureGL(width, height);
    const assets = getTrackAssets(world.track);
    const unlockedCount = uiState?.unlockedMedals?.size ?? 18;
    const pod = getPodiumAssets(unlockedCount);
    const time = world.raceTime || 0;
    const opaque = [], trans = [], lanternHalos = [];

    pushStaticWorld(opaque, trans, assets, time, lanternHalos);

    const podCenter = [0, -21.0, TABLE_Z];
    const podMat = m4TRS(podCenter);
    opaque.push({ mesh: pod.stageDeck, model: podMat, mode: 4, castShadow: true });
    opaque.push({ mesh: pod.stageTrim, model: podMat, color: MAT.brass, metal: 0.96, rough: 0.16, coat: 0.45 });

    const capMats = [
      { color: MAT.gold, metal: 1.0, rough: 0.10, coat: 0.55 },
      { color: MAT.silver, metal: 0.96, rough: 0.14, coat: 0.45 },
      { color: MAT.bronze, metal: 0.94, rough: 0.18, coat: 0.4 },
    ];
    const numTexs = [textures.num1, textures.num2, textures.num3];
    for (let i = 0; i < 3; i++) {
      opaque.push({ mesh: pod.stepBlocks[i], model: podMat, color: MAT.lacquerRed, rough: 0.16, coat: 0.95, castShadow: true });
      opaque.push({ mesh: pod.stepCaps[i], model: podMat, ...capMats[i], castShadow: true });
      const nc = pod.numCoords[i];
      trans.push({ mesh: pod.numPlanes[i], model: m4TRS([podCenter[0] + nc[0], podCenter[1] + nc[1], podCenter[2] + nc[2]]), mode: 12, tex: numTexs[i], emisStr: 0.25, alpha: 1.0, cull: 'none' });
    }

    // Flanking red 27-medal wall boards (left 15 discs, right 12 discs)
    opaque.push({ mesh: pod.medalBoards, model: podMat, color: MAT.lacquerRed, rough: 0.18, coat: 0.92, castShadow: true });
    opaque.push({ mesh: pod.medalRims, model: podMat, color: MAT.brass, metal: 0.96, rough: 0.16, coat: 0.4 });
    if (pod.medalGold) opaque.push({ mesh: pod.medalGold, model: podMat, color: MAT.gold, metal: 1.0, rough: 0.11, coat: 0.55, castShadow: true });
    if (pod.medalLock) opaque.push({ mesh: pod.medalLock, model: podMat, color: MAT.medalLock, metal: 0.42, rough: 0.52 });

    // Top 3 podium karts (reflecting live championship order when available)
    const podiumKarts = [
      { pos: [podCenter[0] + pod.stepTops['1'][0], podCenter[1] + pod.stepTops['1'][1], podCenter[2] + pod.stepTops['1'][2]], yaw: Math.PI - 0.18, pal: { primary: '#ff2a24', secondary: '#ffd43b', helmet: '#ff3b30', suit: '#fff6ea' }, topping: 'chili', scale: 1.08, visorGold: true },
      { pos: [podCenter[0] + pod.stepTops['2'][0], podCenter[1] + pod.stepTops['2'][1], podCenter[2] + pod.stepTops['2'][2]], yaw: Math.PI - 0.42, pal: { primary: '#ffb300', secondary: '#fff4d6', helmet: '#ffd43b', suit: '#fff8ea' }, topping: 'pot', scale: 0.98 },
      { pos: [podCenter[0] + pod.stepTops['3'][0], podCenter[1] + pod.stepTops['3'][1], podCenter[2] + pod.stepTops['3'][2]], yaw: Math.PI + 0.38, pal: { primary: '#ff6f00', secondary: '#e0f7fa', helmet: '#00c2ff', suit: '#e8f7fb' }, topping: 'egg', scale: 0.98 },
    ];
    for (const pk of podiumKarts) {
      pushKart(opaque, trans, pk.pos, pk.yaw, pk.pal, pk.topping, { scale: pk.scale, visorGold: pk.visorGold, time });
    }

    // Hero lathed gold trophy cup front-center of step 1!
    const cupPos = [podCenter[0], podCenter[1] - 1.62, podCenter[2] + 0.5 + 2.25 + 0.12];
    const cupMat = m4TRS(cupPos);
    opaque.push({ mesh: proto.trophyPlinth, model: m4TRS([cupPos[0], cupPos[1], cupPos[2] + 0.18]), mode: 5, castShadow: true });
    opaque.push({ mesh: proto.trophyCup, model: cupMat, color: MAT.gold, metal: 1.0, rough: 0.09, coat: 0.55, castShadow: true });

    // Overhead celebratory lantern arc framing the top of podium view
    pushLanternArcs(opaque, [{ p0: [-12.5, -18.5, 8.6], p1: [12.5, -18.5, 8.6], count: 7, sag: 1.05 }], lanternHalos, time);

    // Tumbling colorful 3D confetti rectangles
    const confCols = [hexToLin('#ffd43b'), hexToLin('#ff2e3d'), hexToLin('#24d8ff'), hexToLin('#fffef2'), hexToLin('#ff4fc6'), hexToLin('#3bf28a')];
    const crng = seededRand(9001);
    for (let i = 0; i < 120; i++) {
      const cx = podCenter[0] + (crng() - 0.5) * 14.5;
      const cy = podCenter[1] + (crng() - 0.5) * 5.8 - 0.4;
      const czBase = podCenter[2] + 1.8 + crng() * 6.2;
      const cz = podCenter[2] + 1.2 + ((czBase - podCenter[2] - 1.2 - time * (0.4 + crng() * 0.5)) % 6.5 + 6.5) % 6.5;
      const cm = m4TRS([cx, cy, cz], time * 1.4 + i, time * 1.9 + i * 0.7, crng() * 6.28);
      const col = confCols[i % confCols.length];
      opaque.push({ mesh: proto.confetti, model: cm, mode: 11, color: col, emissive: col, emisStr: 0.55, castShadow: false, cull: 'none' });
    }

    const eye = [0.25, -34.2, 6.8];
    const target = [0.0, -17.5, -0.35];
    renderQueues(opaque, trans, eye, target, 45, 0, width, height, world.track.def.theme, time, [0, -21, -1], 15, ctx, lanternHalos, true);
  }

  return { renderWorld, renderPodium };
}
