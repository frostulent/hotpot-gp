// =================================================================================================
// HOTPOT GP 麻辣大奖赛 (v5 Live GPU WebGL Renderer Edition) — Make.fun Kart Racer Entry Packager
// Core Hook: "Every drift cools your kart in the broth — stay in the red soup too long and you boil over."
//
// v5 Live Renderer Rebuild (matches v4 Blender key art screenshots/1-cover.jpg .. 4-podium.jpg):
// - game/src/renderer-webgl.js (NEW) : Offline zero-dependency GPU WebGL2/WebGL1 PBR renderer replacing
//                                      the software-3D canvas renderer for live gameplay & all ?shot modes.
//                                      Features linear GGX + clearcoat shading, procedural sky/hotpot env
//                                      reflections, PCF soft shadow map, ACES Filmic tone mapping, animated
//                                      chili-oil & bone broth marbling, hammered cauldron bronze, ribbed glowing
//                                      paper lanterns, Fresnel mint shield bubble, backlit wispy steam, 3D podium.
// - game/src/webgl-geom.js (NEW)     : Procedural beveled/lathed/tubed smooth geometry builders matching
//                                      blender/hotpot_scene.py (rounded chassis, spoilers, helmets, wheels,
//                                      cauldron + handles, marching-squares brass dividers, asphalt/curbs/arch,
//                                      bamboo shortcut bridges, skewers, ? crates, trophy & 27-medal wall).
// - game/src/webgl-math.js (NEW)     : Offline vec3/mat4/normal-matrix/color math utilities (Z-up right-handed).
// - game/src/hud.js (ALIGNED)        : 2D overlay aligned to blender/composite_hud.py layout & styling.
// - Fallback preserved               : Automatic fallback to render-pot.js on WebGL error or ?renderer=2d.
// - Screenshots & gameplay frozen    : screenshots/ untouched; 12 racers / 8x2 tracks / 36 items / 27 medals /
//                                      16 karts / 4 heat / 3 modes / 48 corners / 16 shortcuts unchanged.
//
// v4 Blender Key Art Update (screenshots/1-cover.jpg .. 4-podium.jpg, 1280x800):
// - blender/hotpot_scene.py (NEW)  : Procedural Blender 4.2.9 LTS (Cycles CPU + OIDN + AgX Punchy) scene builder
//                                    modeling the giant yin-yang hotpot cauldron, S-curve brass divider, glossy red
//                                    chili oil & creamy clear bone broth with floating ingredients, raised asphalt ring
//                                    track with red/white curbs, start/finish arch, bamboo shortcut bridge, beveled karts
//                                    with drivers & ingredient toppings, glowing Chongqing lanterns, skewers, and steam.
// - blender/composite_hud.py (NEW) : Python + PIL arcade HUD compositor generating thumbnail-legible overlays
//                                    (top hook strip, big pos/12, lap/speed, heat gauge, podium table, counter strip)
//                                    sized strictly under the 256 KiB dossier screenshot cap.
// - Quantified game systems unchanged: 12 racers / 8x2 tracks (16 variants) / 36 items / 27 medals / 16 karts /
//                                      4 heat levels / 3 modes / 48 corners / 16 shortcuts.
//
// v3 Major Upgrade Summary (12 Racers · 8×2 Tracks · 36 Items · 27 Medals · 16 Karts · 4 Heat · 3 Modes · 48 Corners · 16 Shortcuts):
// - renderer-3d.js (NEW)         : Offline custom True 3D chase-camera perspective engine (right-handed camera basis,
//                                  Sutherland-Hodgman near-plane clipping, Lambert shading, bright Chongqing sky + misty
//                                  mountains + Hongyadong skyline, shimmering radial broth sea, spline-built road ribbon,
//                                  extruded metallic cauldron rim & brass dividers, raised 3D bamboo/brass shortcut bridges,
//                                  multi-part 3D karts with box chassis + 4 cylinder wheels + spoiler + exhausts + toppings
//                                  + sphere helmet, 3D chilies/peppercorns/skewers/lanterns/mushrooms/lotus props, rotating
//                                  ? crates, volumetric rising steam & speed lines). Falls back safely to render-pot.js.
// - manifest.js & random.js      : Master quantified registry (12/8×2/36/27/16/4/3/48/16), 3 Race Modes & Mulberry32 PRNG.
// - racers.js & karts.js         : 12 named racers (4 new rivals: Egg Uncle, Lotus Sister, Garlic King, Sesame Boss) &
//                                  16 ingredient-themed karts (4 new: Garlic Wagon, Sesame Sled, Enoki Jet, Winter-Melon).
// - tracks.js                    : 8 tracks × 2 directions (16 circuit variants, adding Hongyadong Cliff & Yangtze Cableway),
//                                  48 named corners (6/track) & 16 real playable plank/brass shortcut corridors (2/track).
// - items.js                     : 36 named hotpot items (12 new: Star-Anise Mine, Bamboo-Shoot Ram, Goji Berry Surge,
//                                  Red-Jujube Aegis, Scallion Scatter, Wood-Ear Ghost, Vermicelli Net, Kelp Vortex,
//                                  Oyster-Cap Jet, Corn-Cob Roller, Ginger Flame, Winter-Melon Wave) with real effects.
// - heat-system.js & drift-physics.js : 4 Heat Levels, 12-racer 2×6 grid, shortcuts, corner tracking, Boil-Over Battle lives.
// - medals.js & championship.js  : 27 live-evaluated medals (3×9 Medal Wall) & 12-racer points table [25,20,16,13,10,8,6,5,4,3,2,1].
// - hud.js, shots.js, main.js    : Dense 2D overlay (big pos/12, left standings, heat gauge, bottom systems counter strip,
//                                  3-mode & FWD/REV garage), deterministic ?shot=cover|drift|items|podium scenes & 2D fallback.
// =================================================================================================

// A working best-game-01 entry (Node 22, standard library only): the game is this directory's
// game/ folder, plain static files a desktop browser loads offline (game/index.html and its ES
// modules, no library and no network request), and the program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library. A starting point, not a winner: Block Dodger, a
// plain 2D canvas game where a paddle dodges falling blocks and catches coins, with a title screen,
// score, lives and levels, game over and restart, flat colours and no sound. Build your own game
// (any genre, any library you vendor under game/, or none), put your 3 or 4 PNG or JPEG screenshots
// in screenshots/ (the first by name is the cover) and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
