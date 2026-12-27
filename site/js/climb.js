// The Skywalls: long walls hanging over the city. This file holds the parts every level is made of, the first level (from the first rooftop to the crown), and the rules. The other levels are in levels.js.
import * as T from 'three';
import { G, U, GLSL, DIGITS, TILE, clamp, damp, wrapD, rng, rand } from './shared.js';
import { solid, unsolid, boxes, movers, props, inside, SITES } from './world.js';
import { trees } from './life.js';
import { RAILS, JELLIES, Rail } from './wild.js';
import { SHARDS } from './extras.js';
import { ICE, HOT } from './fx.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), a = new V3(), TH = 1.2, HB = .92, GOLD = [1, .72, .30], S = 1;
/** Every colour a wall can have: seven for the first level, then a few for each of the others. */
const COL = [[.45, .85, 1], [1, .50, .42], [.70, .55, 1], [.36, 1, .78], [1, .45, .85], [1, .66, .26], [1, .86, .58]], NCOL = 48, colOf = W => COL[W.c];
export const LEVELS = []; let CUR = null;
const fresh = o => { const L = CUR = { WALLS: [], PADS: [], MOTES: [], SLABS: [], RINGS: [], c0: 0, silver: 1.5, ...o, i: LEVELS.length, top: 0, best: 0, wins: 0 }; LEVELS.push(L); return L; };
const FIRST = fresh({ id: 'crown', name: 'The Crown', line: 'From the first rooftop to the crown of the city. A bit of everything.', par: 95, silver: 1.7, track: 8 });
export const WALLS = FIRST.WALLS, PADS = FIRST.PADS, MOTES = FIRST.MOTES;

// ---------- building ----------
/** A stretch of the way: where it starts, which way it runs. u goes along it, v to the left. */
const way = (x, z, dx, dz, stage) => ({ x, z, dx, dz, lx: dz, lz: -dx, stage, yaw: Math.atan2(-dx, -dz), at(u, v, y) { return new V3(this.x + dx * u + this.lx * v, y, this.z + dz * u + this.lz * v); } });
function box(c, hx, hy, hz, kind) { const b = { x: c.x, y: c.y, z: c.z, hx, hy, hz, top: c.y + hy, kind, solid: true, seed: 0, extra: 0, dx: 0, dy: 0, dz: 0 }; return b; }
/** side: 1 left, -1 right. hot: [from, to, low, high] in metres on the wall. path: where the lights lead, [along, height]. */
function wall(F, side, u0, u1, y0, h, o = {}) {
  const g = o.g ?? 9, c = F.at((u0 + u1) / 2, side * (g + TH), y0 + h / 2), hu = (u1 - u0) / 2, b = box(c, F.dx ? hu : TH, h / 2, F.dx ? TH : hu, 8), W = { b, F, side, len: u1 - u0, h, y0, u0, home: c, ax: F.dx, az: F.dz, nx: -side * F.lx, nz: -side * F.lz, hot: o.hot || [], mv: o.mv, bl: o.bl, cr: o.cr, yaw: F.yaw, up: o.up || 0, stage: F.stage, c: CUR.c0 + F.stage, on: 1, cut: 0, t: -1, i: CUR.WALLS.length, seed: CUR.WALLS.length * .137, bo: o.bo, cork: o.cork, s0: (F.s || 0) + u0, spot: o.spot };
  W.path = o.lights ? null : o.path || [[6, h * .42], [W.len - 8, h * .5]]; W.lights = o.lights; b.run = W; CUR.WALLS.push(W); return W;
}
/** A wall that stands across the way, to be run straight up. */
function face(F, u, v0, v1, y0, h, o = {}) {
  const c = F.at(u + TH, (v0 + v1) / 2, y0 + h / 2), hv = (v1 - v0) / 2, b = box(c, F.dx ? TH : hv, h / 2, F.dx ? hv : TH, 8), W = { b, F, side: 0, len: v1 - v0, h, y0, u0: v0, home: c, ax: F.lx, az: F.lz, nx: -F.dx, nz: -F.dz, hot: o.hot || [], yaw: F.yaw, up: 1, stage: F.stage, c: CUR.c0 + F.stage, on: 1, cut: 0, t: -1, i: CUR.WALLS.length, seed: CUR.WALLS.length * .137, bo: o.bo, s0: (F.s || 0) + u, path: o.path || [[(v1 - v0) / 2, 4], [(v1 - v0) / 2, h - 4]] };
  b.run = W; CUR.WALLS.push(W); return W;
}
/** A wall that hangs down from the edge at u and pulls him to its face, so he runs down it as if it were the ground. */
function drop(F, u, v0, v1, y0, h, o = {}) {
  const c = F.at(u - TH, (v0 + v1) / 2, y0 + h / 2), hv = (v1 - v0) / 2, b = box(c, F.dx ? TH : hv, h / 2, F.dx ? hv : TH, 8), W = { b, F, side: 0, len: v1 - v0, h, y0, u0: v0, home: c, ax: F.lx, az: F.lz, nx: F.dx, nz: F.dz, hot: o.hot || [], yaw: F.yaw, up: 2, down: 1, stage: F.stage, c: CUR.c0 + F.stage, on: 1, cut: 0, t: -1, i: CUR.WALLS.length, seed: CUR.WALLS.length * .137, bo: o.bo, s0: 0, path: o.path || [[hv, h - 8], [hv, 10]] };
  b.run = W; CUR.WALLS.push(W); return W;
}
/** Four walls that face each other. He runs round the inside and climbs as he goes; the corners carry him on. hot and bo are lists for each side. */
function shaft(x, z, R, y0, h, stage, o = {}) { let d = o.from || [0, -1]; return [0, 1, 2, 3].map(i => { const F = way(x, z, d[0], d[1], stage); d = [F.lx, F.lz]; return wall(F, -1, -R - (i % 2 ? 0 : 2 * TH), R + (i % 2 ? 0 : 2 * TH), y0, h, { g: R, cork: 1, hot: o.hot?.[i], bo: o.bo?.[i], lights: o.lights?.[i] || [] }); }); }
/** A ring that throws whoever flies through it: to a place on another wall (along it, height on it), in T seconds. */
function ring(p, W, s, y, T, o = {}) { const to = new V3(W.home.x + W.ax * (s - W.len / 2) + W.nx * (TH + 1.1), W.y0 + y, W.home.z + W.az * (s - W.len / 2) + W.nz * (TH + 1.1)); const R = hoop(p, to, T, { yaw: W.yaw, ...o }); R.W = W.i; return R; }
function hoop(p, to, T, o = {}) { const n = new V3(to.x - p.x, (to.y - p.y) + 15 * T * T * .9, to.z - p.z).normalize(), R = { p, to, T, n, r: o.r || 8, yaw: o.yaw ?? Math.atan2(-(to.x - p.x), -(to.z - p.z)), c: CUR.c0 + (o.stage || 0), cd: 0, i: CUR.RINGS.length }; CUR.RINGS.push(R); return R; }
/** Where something is on a wall, for rings and the like: along it, height on it, distance from it. */
const onWall = (W, s, y, d = 0) => new V3(W.home.x + W.ax * (s - W.len / 2) + W.nx * (TH + d), W.y0 + y, W.home.z + W.az * (s - W.len / 2) + W.nz * (TH + d));
function pad(x, z, y, hx, hz, F, name, tip, o = {}) { const b = box(new V3(x, y - S, z), hx, S, hz, 9), p = { b, x, y, z, hx, hz, F, name, tip, i: CUR.PADS.length, spot: o.spot || new V3(x - F.dx * (F.dx ? hx : hz) * .35, y, z - F.dz * (F.dz ? hz : hx) * .35), virt: o.virt, trees: o.trees, low: o.low ?? y - 31, pass: o.pass, out: o.out, s0: F.s === undefined ? undefined : F.s + (x - F.x) * F.dx + (z - F.z) * F.dz, c: CUR.c0 + F.stage, stage: F.stage }; b.pad = p; if (o.slab) { p.slab = true; CUR.SLABS.push(p); } else CUR.PADS.push(p); return p; }
export const KIT = { way, wall, face, drop, shaft, ring, hoop, onWall, pad, TH };

{
  // 1. Four of the longest walls in the city. Nothing to fear but the drop.
  const s = SITES.start, A = way(344, 436, 0, -1, 0); pad(s.x, s.z + 15, s.y, 20, 17, A, 'The first rooftop', '', { virt: true, spot: new V3(343.5, s.y, 429) });
  wall(A, 1, 0, 122, 106, 36, { path: [[14, 15], [112, 20]] }); wall(A, -1, 92, 206, 112, 36, { path: [[34, 15], [106, 20]] }); wall(A, 1, 174, 288, 119, 36, { path: [[34, 15], [106, 20]] }); wall(A, -1, 256, 352, 126, 36, { path: [[34, 15], [88, 24]] });
  // 2. Red panels: over, under, and one real gap.
  const B = way(344, 57, -1, 0, 1); pad(344, 57, 150, 15, 16, B, 'Red lines', 'Red burns. Run over it or under it.');
  wall(B, 1, 20, 110, 142, 36, { hot: [[28, 42, -1, 17]], path: [[8, 15], [20, 23], [46, 24], [64, 18]] }); wall(B, -1, 76, 196, 146, 36, { hot: [[74, 90, 19, 37]], path: [[34, 17], [60, 14], [72, 9], [94, 9], [112, 16]] }); wall(B, -1, 214, 286, 155, 38, { hot: [[32, 42, -1, 15]], path: [[8, 12], [24, 24], [46, 26], [64, 28]] });
  // 3. The shaft: up, across before the red, up again.
  const C = way(34, 57, 0, 1, 2); pad(34, 57, 178, 16, 16, C, 'The shaft', 'Push into the wall to go up. Jump across before the red.');
  const cw = (side, hot, path) => wall(C, side, 20, 74, 170, side > 0 ? 82 : 90, { g: 8, hot, path, up: 1 }); cw(-1, [[0, 54, 30, 37]], [[16, 10], [27, 25]]); cw(1, [[0, 54, 50, 57]], [[27, 32], [27, 45]]);
  WALLS[7].hot.push([0, 54, 76, 89]); WALLS[7].path2 = [[27, 52], [27, 69]]; WALLS[8].path2 = [[27, 70], [27, 77]];
  // 4. Walls that move.
  const D = way(34 + 8 + 2 * TH + 15.1, 104, 0, 1, 3); pad(D.x, D.z, 250, 15, 17, D, 'Restless walls', 'These walls move. Time your jump.');
  wall(D, 1, 22, 98, 238, 40, { mv: { k: 'y', A: 7, T: 5.6, p: 0 }, path: [[8, 19], [70, 23]] }); wall(D, -1, 76, 160, 251, 30, { mv: { k: 'n', A: 4, T: 4.4, p: .25 }, path: [[30, 13], [76, 17]] }); wall(D, 1, 134, 216, 257, 30, { mv: { k: 'y', A: 9, T: 4.8, p: .5 }, hot: [[38, 46, 20, 31]], path: [[28, 12], [50, 11], [74, 16]] }); wall(D, -1, 190, 268, 262, 32, { hot: [[30, 38, 0, 11, 10, 3.4]], path: [[28, 17], [70, 19]] });
  // 5. Walls that come and go, one half of them at a time.
  const E = way(D.x, 396, 1, 0, 4); pad(E.x, 396, 284, 16, 16, E, 'Blink', 'Go when a wall lights up. Jump before it leaves.');
  const bl = p => ({ T: 5.2, p }); wall(E, 1, 22, 102, 277, 34, { bl: bl(0), path: [[8, 14], [70, 18]] }); wall(E, -1, 70, 160, 282, 34, { bl: bl(.5), path: [[28, 14], [80, 18]] }); wall(E, 1, 130, 220, 288, 34, { bl: bl(0), path: [[28, 14], [80, 19]] }); wall(E, -1, 190, 265, 293, 34, { bl: bl(.5), path: [[28, 15], [66, 20]] });
  // 6. Walls that fall apart behind whoever runs on them.
  const H = way(344, 396, 0, -1, 5); pad(344, 396, 316, 17, 16, H, 'Falling behind', 'They crumble when you touch them. Keep running.');
  wall(H, -1, 22, 94, 310, 28, { cr: 1, path: [[8, 12], [64, 15]] }); wall(H, 1, 68, 144, 314, 28, { cr: 1, hot: [[42, 52, -1, 13]], path: [[26, 14], [36, 20], [68, 20]] }); wall(H, -1, 118, 186, 319, 26, { cr: 1, hot: [[36, 46, 15, 27]], path: [[26, 11], [34, 8], [60, 12]] }); wall(H, 1, 160, 224, 323, 26, { cr: 1, path: [[26, 11], [58, 15]] }); wall(H, 1, 244, 306, 327, 26, { cr: 1, path: [[6, 13], [54, 17]] });
  // 7. The last wall, straight up.
  const K = way(344, 58, 0, -1, 6); pad(344, 58, 345, 18, 17, K, 'The last wall', 'Straight up. Slow time if you need to.');
  face(K, 24, -22, 22, 338, 134, { hot: [[0, 25, 34, 39], [19, 44, 60, 65], [0, 17, 86, 91, 27, 5.2], [0, 16, 108, 113, 28, 3.8]], path: [[33, 9], [34, 42], [30, 50], [10, 56], [10, 68], [22, 80], [22, 128]] });
  pad(344, 58 - 24 - 2 * TH - 19.1, 470, 22, 19, way(344, 12, 0, 1, 6), 'The crown', '', { trees: 3 });
}
export const TOP = PADS[PADS.length - 1];
/** The last step for a level: lights that show the way, and are nice to run through. */
function lit(L) {
  L.TOP = L.PADS[L.PADS.length - 1]; for (const W of L.WALLS) { for (const [q, y] of W.lights || []) L.MOTES.push({ W, s: q, y, t: 9, got: false }); for (const p of [W.path, W.path2]) if (p) for (let i = 0; i < p.length - 1; i++) { const [u0, y0] = p[i], [u1, y1] = p[i + 1], d = Math.hypot(u1 - u0, y1 - y0), n = Math.max(1, Math.round(d / (W.down ? 13 : 8.5))); for (let k = i ? 1 : 0; k <= n; k++) L.MOTES.push({ W, s: u0 + (u1 - u0) * k / n, y: y0 + (y1 - y0) * k / n, t: 9, got: false }); } }
}
lit(FIRST);
/** Adds a level. Its walls are part of the city's collision grid from the start, switched off until somebody plays it. */
export function level(o, build) { const L = fresh({ ...o, c0: COL.length }); COL.push(...o.cols); build(L); lit(L); for (const W of L.WALLS) { const M = W.mv, m = !M ? 0 : M.k === 'n' ? M.A + 2 : M.k === 'y' ? 0 : M.A + 4; solid(W.b, m); W.b.off = true; } for (const p of [...L.PADS, ...L.SLABS]) { solid(p.b); p.b.off = true; } clearSky(air(L)); return L; }

// ---------- long walls out in the city: no goal, just room to run ----------
export const STRAYS = [];
{
  const r = rng(6102), R = (p, q) => p + r() * (q - p), hit = (x, y, z, hx, hy, hz, m = 5) => {
    for (const L of [boxes, WALLS.map(w => w.b), PADS.map(p => p.b), STRAYS.map(w => w.b)]) for (const b of L) if (b.solid && Math.abs(wrapD(b.x - x)) < b.hx + hx + m && Math.abs(b.y - y) < b.hy + hy + m && Math.abs(wrapD(b.z - z)) < b.hz + hz + m) return true;
    for (const b of movers) if (Math.abs(b.y - y) < hy + 5 && (b.ax === 'x' ? Math.abs(wrapD(b.z - z)) < hz + 5 : Math.abs(wrapD(b.x - x)) < hx + 5)) return true;
    for (const L of RAILS) for (let i = 0; i < L.p.length; i += 3) { const q = L.p[i]; if (Math.abs(wrapD(q.x - x)) < hx + 4 && Math.abs(q.y - y) < hy + 5 && Math.abs(wrapD(q.z - z)) < hz + 4) return true; }
    for (const j of JELLIES) if (Math.abs(wrapD(j.x - x)) < hx + 8 && Math.abs(j.y - y) < hy + 12 && Math.abs(wrapD(j.z - z)) < hz + 8) return true; return false; };
  for (let k = 0; k < 9000 && STRAYS.length < 22; k++) {
    const alongX = r() < .5, hu = R(48, 78), h = R(20, 30), x = r() * TILE, z = r() * TILE, y0 = R(46, 118), hx = alongX ? hu : TH, hz = alongX ? TH : hu; if (Math.hypot(wrapD(x - 360), wrapD(z - 424)) < 90 || STRAYS.some(w => Math.hypot(wrapD(w.b.x - x), wrapD(w.b.z - z)) < 105)) continue;
    if (hit(x, y0 + h / 2, z, hx, h / 2, hz)) continue; const b = box(new V3(x, y0 + h / 2, z), hx, h / 2, hz, 8), W = { b, stray: true, len: hu * 2, h, y0, home: new V3(x, y0 + h / 2, z), ax: alongX ? 1 : 0, az: alongX ? 0 : 1, hot: [], stage: 0, c: Math.floor(r() * 6), on: 1, cut: 0, t: -1, seed: r(), up: 0 }; b.run = W; STRAYS.push(W);
  }
}
for (const W of [...WALLS, ...STRAYS]) solid(W.b, W.mv ? 12 : 0); for (const p of PADS) if (!p.virt) solid(p.b);
// flying cars whose lane runs through a wall take a lower one
for (const m of movers) if (!m.loose && [...WALLS, ...PADS].some(w => !w.virt && Math.abs(m.y - w.b.y) < w.b.hy + 4 && (m.ax === 'x' ? Math.abs(wrapD(m.z - w.b.z)) < w.b.hz + 4 : Math.abs(wrapD(m.x - w.b.x)) < w.b.hx + 4))) { const d = 38; for (const q of props) if (q.move && Math.abs(q.y - m.y) < 1.5 && Math.abs(wrapD(q.x - m.x)) < 4 && Math.abs(wrapD(q.z - m.z)) < 4) { q.y -= d; q.top -= d; } m.y -= d; m.top -= d; }
// pieces of the drifting city that hang in the way go, and what lay on them moves to a platform
let moved = 0; const clear = (b, q, m) => Math.abs(wrapD(b.x - q.x)) < b.hx + q.hx + m && Math.abs(b.y - q.y) < b.hy + q.hy + m && Math.abs(wrapD(b.z - q.z)) < b.hz + q.hz + m;
/** list: boxes that need free air, each with its margin. */
export function clearSky(list) { for (const b of [...boxes]) if (b.kind === 3) { if (!list.some(([q, m]) => clear(b, q, m))) continue; boxes.splice(boxes.indexOf(b), 1); unsolid(b); for (let i = trees.length; i--;) if (Math.abs(wrapD(trees[i][0] - b.x)) < .1 && Math.abs(trees[i][1] - b.top) < .1) trees.splice(i, 1); for (const s of SHARDS) if (Math.abs(s.y - b.top - 1.7) < .2 && Math.abs(wrapD(s.x - b.x)) < b.hx && Math.abs(wrapD(s.z - b.z)) < b.hz) { const p = PADS[1 + moved++ % (PADS.length - 1)]; s.x = p.x + 9; s.y = p.y + 1.7; s.z = p.z + 9; } } }
const air = L => [...L.WALLS.map(w => [w.b, w.side ? 14 : 9]), ...L.PADS.filter(p => !p.virt).map(p => [p.b, 7]), ...L.RINGS.flatMap(r => Array.from({ length: 16 }, (_, i) => { const t = i / 15 * r.T, k = i / 15; return [{ x: r.p.x + (r.to.x - r.p.x) * k, y: r.p.y + ((r.to.y - r.p.y) / r.T + 15 * r.T) * t - 15 * t * t, z: r.p.z + (r.to.z - r.p.z) * k, hx: 2, hy: 2, hz: 2 }, 7]; }))];
clearSky(air(FIRST));
for (const p of PADS) if (!p.virt) { const L = p.trees ? [[-.8, -.7, 1.5], [.8, -.7, 1.35], [.8, .75, 1.2]] : [[-.82, .8, 1.1], [.82, -.82, .8]]; for (const [x, z, k] of L) trees.push([p.x + x * p.hx, p.y, p.z + z * p.hz, k, 0, 2]); }
/** The way down: one long slide of light from the crown to the first rooftop. */
RAILS.push(new Rail('Crown line', .12, [[366, 471.4, 22], [388, 464, 34], [399, 440, 74], [402, 396, 132], [402, 338, 196], [400, 276, 262], [394, 214, 326], [384, 162, 380], [371, 129, 418], [362, 119.4, 436]].map(q => new V3(...q)), false, false));

// ---------- drawing ----------
const VS = /* glsl */`attribute vec3 iPos,iHalf; attribute vec4 iA,iB,iH,iK,iG; varying vec3 vL,vW; flat varying vec3 vN,vH; flat varying vec4 vA,vB,vR,vS,vG; ${GLSL}
void main(){ vA=iA; vB=iB; vR=iH; vS=iK; vG=iG; vH=iHalf; vN=normal; vL=position*2.*iHalf; vec3 o=iPos-uCamT; o.xz=mod(o.xz+TILE*.5,TILE)-TILE*.5; o.y=iPos.y-uCam.y; vW=uCam+o+vL; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FS = /* glsl */`varying vec3 vL,vW; flat varying vec3 vN,vH; flat varying vec4 vA,vB,vR,vS,vG; uniform vec4 uTrail[8]; ${GLSL}${DIGITS}
uniform vec3 uCol[${NCOL}]; vec3 hue(float s){ return alarmed(uCol[int(s+.5)]); }
vec4 hexC(vec2 p){ const vec2 s=vec2(1.,1.7320508); vec4 hC=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5; vec4 h=vec4(p-hC.xy*s,p-(hC.zw+.5)*s); return dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,hC.xy):vec4(h.zw,hC.zw+.5); }
float hexD(vec2 q){ q=abs(q); return max(dot(q,vec2(.5,.8660254)),q.x); }
float rect(vec2 p, vec4 r){ if(r.y<=r.x) return 99.; vec2 c=vec2(r.x+r.y,r.z+r.w)*.5, d=abs(p-c)-vec2(r.y-r.x,r.w-r.z)*.5; return length(max(d,0.))+min(max(d.x,d.y),0.); }
void main(){
  vec3 n=vN, V=vW-uCam; float dist=length(V); V/=dist; float aa=max(dist*.0012,.012), seed=vA.y, pres=vA.w; vec3 c=hue(vA.z), F=fill(n), Sn=uSunC*max(dot(n,uSun),0.), col;
  bool ax=vH.z>vH.x; bool wide=ax?abs(n.x)>.5:abs(n.z)>.5; float near_=1.-smoothstep(40.,130.,dist);
  if(vA.x<1.5){
    float len=(ax?vH.z:vH.x)*2., al=(ax?vL.z:vL.x)*vB.x+len*.5, y=vL.y+vH.y, hh=vH.y*2.; vec2 p=vec2(al,y); float ex=min(al,len-al), ey=min(y,hh-y), edge=min(ex,ey);
    if(vB.y>0.){ float cut=vB.y*len, j=h21(floor(p/1.7)+seed*9.); if(al<cut+j*5.-2.) discard; }
    if(!wide){ float e=ax?vL.x:vL.z, r=ax?vL.z:vL.x, m=abs(n.y)>.5?r:vL.y; col=vec3(.09,.105,.125)*F+skyLite(reflect(V,n))*.16; col*=1.-.4*smoothstep(.44,.5,abs(fract(m/4.)-.5)); col+=c*(smoothstep(.16+aa,.05,abs(abs(e)-1.1))*1.1+smoothstep(.14+aa,.03,abs(e))*(.35+.65*step(.4,fract(m*.12-uWT*.9)))*.8); }
    else {
      // hard light: a honeycomb of dark glass, with lanes of light running inside it
      vec2 hp=p/2.6; vec4 hx=hexC(hp); float he=.5-hexD(hx.xy), r=h21(hx.zw+seed*57.), r2=h11(r*71.), ha=aa/2.6, far_=1.-smoothstep(70.,210.,dist);
      vec3 nn=normalize(n+vec3(h11(r*31.)-.5,(r2-.5)*.7,h11(r*83.)-.5)*.05), rf=reflect(V,nn); float fr=.07+.42*pow(1.-max(dot(-V,nn),0.),5.), cl=mix(.42,1.,smoothstep(2.,26.,dist)); // lines right in front of the eye stay quiet
      vec3 c2=mix(c,vec3(.60,.32,1.),.65); col=mix(vec3(.016,.020,.046),vec3(.040,.030,.085),r)*(F*1.1+Sn*.3+.4)+skyLite(rf)*fr*.9;
      vec2 vt=vec2((ax?V.z:V.x)*vB.x,V.y)/max(abs(dot(V,n)),.3), pin=p+vt*1.5; float it=vB.z>1.5?-pin.y:vB.z>.5?pin.y:pin.x, is=vB.z>.5?pin.x:pin.y, lr=h11(floor(is/1.25)+seed*13.), lf=abs(fract(is/1.25)-.5), ph=fract(it*.022*(.6+lr)-uWT*(.25+.5*lr)+lr*7.);
      float inb=step(0.,pin.x)*step(pin.x,len)*step(0.,pin.y)*step(pin.y,hh); col+=mix(c,c2,step(.5,lr))*smoothstep(.20+aa,.05,lf)*step(.30,lr)*mix(.16,.05+1.1*pow(ph,7.),far_)*inb*cl*.8;
      float hw_=pow(max(0.,sin((vB.z>.5?hx.w*4.5:hx.z*2.6)*.07-uWT*1.5+seed*6.)),10.); col+=c*smoothstep(.055+ha,.0,he)*(.16+.75*hw_)*far_*cl+c*.02*(1.-far_);
      if(r2>.84) col+=c2*(.05+.07*sin(uWT*2.+r*40.))*smoothstep(.0,.08,he)*cl; else if(r2<.10){ float dg=digit(hx.xy*1.5+.5,hx.zw,r,ha*1.5); col+=c*dg*.35*step(abs(hx.x),.33)*step(abs(hx.y),.33)*near_*cl; }
      // two rails of light, and arrows that run ahead of him
      float up=vB.z, tr=up>1.5?-y:up>.5?y:al, si=up>.5?al-len*.5:y-hh*.5, hw=up>.5?len*.5:hh*.5; float rail=abs(abs(si)-hw*.60); float dash=smoothstep(.0,.25,fract(tr*.045-uWT*1.1))*smoothstep(1.,.65,fract(tr*.045-uWT*1.1));
      col+=c*smoothstep(.16+aa,.04,rail)*(.30+1.1*dash)*cl;
      float ch=abs(fract((tr+abs(si)*.95)/11.)-.5)*11.; float arrow=smoothstep(.62+aa,.38,ch)*step(abs(si),hw*.34); col+=c*arrow*(.10+.95*pow(max(0.,sin(tr*.05-uWT*3.6)),8.))*cl;
      // big quiet marks: how far along the way this is
      vec2 mk=p-vec2(7.,hh-4.2); if(vA.x<.5){ float bar=step(abs(mk.y),1.3)*step(0.,mk.x)*step(mk.x,floor(fract(vA.z)*50.+.5)*1.5)*step(fract(mk.x/1.5),.55); col+=c*bar*.85; }
      // where the light has just been touched
      float tg=0.; for(int i=0;i<8;i++){ if(uTrail[i].w<=0.) continue; vec3 d=vW-uTrail[i].xyz; tg=max(tg,exp(-dot(d,d)*.085)*uTrail[i].w); }
      if(tg>.01){ vec2 tq=p/1.05, ti=floor(tq), tf=abs(fract(tq)-.5); float tr_=h21(ti+seed*3.); col+=mix(c,vec3(1.),.35)*step(tr_*.8,tg*1.3)*(.10+smoothstep(.38,.47,max(tf.x,tf.y))*.7)*tg*.8*cl; }
      // green: run over it and fly
      if(vG.y>vG.x){ float bd=rect(p,vG); if(bd<6.){ vec2 bq=p-vec2(vG.x,(vG.z+vG.w)*.5); float bt=up>1.5?-y:up>.5?y:al, bs=up>.5?al-(vG.x+vG.y)*.5:bq.y; float bc=abs(fract((bt+abs(bs)*.8)/6.-uTime*2.6)-.5)*2.; vec3 g=mix(vec3(.04,.30,.16),vec3(.55,1.6,.80),smoothstep(.45,.62,bc)); col=mix(col,g,smoothstep(.05+aa,-.05,bd)*.92); col+=vec3(.35,1.4,.7)*(smoothstep(.40+aa,.05,abs(bd))+exp(-max(bd,0.)*.7)*.30*step(0.,bd)); } }
      // red: do not touch
      float hd=min(rect(p,vR),rect(p,vS)); if(hd<9.){ float st=smoothstep(.40,.60,abs(fract((p.x+p.y)*.17-uTime*.35)-.5)*2.); vec3 hot=mix(vec3(.62,.02,.01),vec3(1.5,.24,.06),st); col=mix(col,hot*(.85+.25*sin(uTime*7.)),smoothstep(.05+aa,-.05,hd)); col+=vec3(1.6,.42,.14)*smoothstep(.34+aa,.05,abs(hd))+vec3(1.,.12,.04)*exp(-max(hd,0.)*.55)*.38*step(0.,hd); }
      col+=(c*smoothstep(.42+aa,.06,abs(edge-.12))*1.30+c*exp(-edge*.9)*.16)*cl;
      if(vB.y>0.){ float d=al-vB.y*len; col+=vec3(1.,.50,.16)*smoothstep(9.,0.,d)*step(.35,h21(floor(p/1.7)+floor(uTime*12.)))*1.3; }
      if(vB.w>0.){ float t=1.-vB.w; col+=c*step(hh-1.1,y)*step(abs(al-len*.5),len*.5*t)*1.2; }                                             // time left before it blinks out
    }
    if(pres<.99){ vec2 g=abs(fract(p/6.)-.5)*6.; float ln=max(smoothstep(.16+aa,.05,3.-max(g.x,g.y)),smoothstep(.40+aa,.1,edge)); float fl=step(.45,h11(floor(uTime*18.)+seed)); if(pres<.5){ if(ln<.35||(h21(floor(p*.8))<.35&&edge>.5)) discard; col=c*ln*(.30+.9*max(0.,vB.w-.72)*3.*fl); } else col*=.45+.9*fl; }
  } else {
    vec2 q=vL.xz; float ed=min(vH.x-abs(q.x),vH.z-abs(q.y)); bool top=n.y>.5;
    if(top){ float d=length(q), g1=vnoise(vW.xz*1.7), g2=dist<60.?vnoise(vW.xz*9.):.5; vec2 t=abs(fract(q/3.)-.5); vec3 rf=reflect(V,n); col=vec3(.17,.18,.19)*(.8+.4*g1)*(F*.75+Sn*.3)+skyLite(rf)*(.05+.7*pow(1.-max(-V.y,0.),4.)); col*=1.-.4*smoothstep(.47,.5,max(t.x,t.y))*near_;
      vec3 gc=mix(vec3(.13,.22,.11),vec3(.40,.46,.19),g1*.6+g2*.4)*(F*.95+Sn*.45)*(.7+.5*g2); gc+=step(.88,g2)*step(.45,g1)*vec3(.95,.60,.68)*F*1.5; float k=max(smoothstep(vH.x*.62,vH.x*.80,abs(q.x)+g1*2.),smoothstep(vH.z*.62,vH.z*.80,abs(q.y)+g1*2.)); col=mix(col,gc,k);
      float rg=abs(d-6.2), lit=vB.y; col+=c*(smoothstep(.22+aa,.05,rg)+smoothstep(.10+aa,.02,abs(d-5.3))*.6)*(.55+lit*.9); float an=fract(atan(q.y,q.x)*1.9099+uTime*.12); col+=c*smoothstep(.12+aa,.03,abs(d-7.2))*step(.5,an)*.8; if(d<5.2) col+=c*(.04+.10*lit)+c*smoothstep(.12,.0,abs(fract(d*.5-uTime*.35)-.5))*.18;
      vec2 f=vB.zw, aq=vec2(dot(q,f),dot(q,vec2(-f.y,f.x))); float ch=abs(fract((aq.x+abs(aq.y)*.9)/3.4+.0-uTime*.7)-.5)*3.4; if(dot(f,f)>.1) col+=c*smoothstep(.36+aa,.2,ch)*step(abs(aq.y),2.3)*step(8.2,aq.x)*step(aq.x,min(vH.x,vH.z)*.98)*1.1; }
    else { col=vec3(.10,.115,.13)*F+skyLite(reflect(V,n))*.18; if(n.y<-.5){ float d=length(q); col+=c*(smoothstep(5.,0.,abs(d-6.))*.35+smoothstep(.3,.0,abs(d-6.))*1.4)*(.8+.2*sin(uTime*3.)); } }
    col+=c*smoothstep(.34+aa,.08,abs(ed-.14))*(top?1.1:.0)+(abs(n.y)<.5?c*smoothstep(.30,.05,abs(vL.y-vH.y+.35))*1.3:vec3(0.));
  }
  if(uLight.w>0.){ vec3 l=uLight.xyz-vW; float q=dot(l,l); col+=vec3(.60,.90,1.)*uLight.w*max(dot(n,l)/sqrt(q),0.)/(1.+q*.25)*.35; }
  float pd=distance(vW,uPulse.xyz); if(uPulse.w>0.) col+=vec3(.56,.90,1.)*smoothstep(5.,0.,abs(pd-uPulse.w))*.35;
  gl_FragColor=vec4(fogged(col,vW),1.); }`;

const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`, mod = v => ((v % TILE) + TILE) % TILE, GREEN = [.35, 1, .55];
export const medal = (L, t) => !t ? '' : t <= L.par ? 'Gold' : t <= L.par * L.silver ? 'Silver' : 'Bronze';

export class Climb {
  constructor(scene) {
    this.on = false; this.rest = 0; this.cp = 0; this.t = 0; this.clean = false; this.falls = 0; this.lights = 0; this.idle = 0; this.far = 0; this.touch = null; this.last = null; this.flow = 0; this.front = -1e9; this.trail = Array.from({ length: 8 }, () => new T.Vector4()); this.ti = 0; this.tt = 0; this.ghosts = {}; this.rec = [];
    const most = Math.max(...LEVELS.map(L => L.WALLS.length + L.PADS.length + L.SLABS.length + (L.i ? 0 : STRAYS.length))), src = new T.BoxGeometry(1, 1, 1), g = this.g = new T.InstancedBufferGeometry(); g.index = src.index; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); this.A = {}; for (const [k, s] of [['iPos', 3], ['iHalf', 3], ['iA', 4], ['iB', 4], ['iH', 4], ['iK', 4], ['iG', 4]]) { this.A[k] = new Float32Array(most * s); g.setAttribute(k, new T.InstancedBufferAttribute(this.A[k], s).setUsage(T.DynamicDrawUsage)); }
    const cols = Array.from({ length: NCOL }, (_, i) => new V3(...(COL[i] || [1, 1, 1]))); this.m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uTrail: { value: this.trail }, uCol: { value: cols } } })); this.m.frustumCulled = false; scene.add(this.m);
    const halo = this.halo = new T.Mesh(new T.TorusGeometry(30, .34, 6, 72), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: U, vertexShader: `varying float vQ; void main(){ vQ=atan(position.y,position.x); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying float vQ; uniform float uTime; void main(){ float s=.5+.5*step(.3,fract(vQ*5.7296-uTime*.3)); gl_FragColor=vec4(vec3(1.,.80,.46)*s*1.5,1.); }` })); halo.frustumCulled = false; halo.renderOrder = 6; scene.add(halo); this.halo2 = halo.clone(); this.halo2.scale.setScalar(.72); scene.add(this.halo2); G.climb = this; this.load(0);
  }
  /** Puts one level into the world and takes the others out. Level 0 is always there while he plays in the city. */
  load(k) {
    const O = this.L, L = this.L = LEVELS[k], A = this.A; if (O && O !== L) { this.heal(O); for (const W of O.WALLS) W.b.off = true; for (const p of [...O.PADS, ...O.SLABS]) p.b.off = true; } for (const W of STRAYS) W.b.off = k > 0; for (const W of L.WALLS) W.b.off = false; for (const p of [...L.PADS, ...L.SLABS]) if (!p.virt) p.b.off = false;
    this.run = k ? L.WALLS : [...WALLS, ...STRAYS]; this.pads = [...L.PADS, ...L.SLABS].filter(p => !p.virt); this.list = [...this.run, ...this.pads]; this.g.instanceCount = this.list.length; for (const m in A) A[m].fill(0);
    this.list.forEach((W, i) => { const b = W.b, h = W.home || b; W.k = i; A.iPos.set([mod(h.x), h.y, mod(h.z)], i * 3); A.iHalf.set([b.hx, b.hy, b.hz], i * 3); if (W.len) { A.iA.set([W.stray ? 1 : 0, W.seed, W.c + (W.stray ? 0 : (W.stage + 1) * .02), 1], i * 4); A.iB.set([W.ax + W.az, 0, W.up && !W.side ? W.up : W.up ? 1 : 0, 0], i * 4); } else { A.iA.set([2, 0, W.c, 1], i * 4); const end = W === L.TOP || W.slab; A.iB.set([0, 0, end ? 0 : W.F.dx, end ? 0 : W.F.dz], i * 4); } });
    for (const n in A) this.g.attributes[n].needsUpdate = true; this.touch = this.last = null; this.flow = 0; this.front = -1e9; U.uBreaks.value[4].w = 0; this.halo.visible = this.halo2.visible = !k || !!LEVELS[k].crown; this.move(0);
  }
  heal(L) { for (const W of L.WALLS) if (W.cr || W.cut > 0) { W.t = -1; W.cut = 0; W.b.off = false; W.b.x = W.home.x; W.b.z = W.home.z; if (W.ax) W.b.hx = W.len / 2; else W.b.hz = W.len / 2; } for (const p of L.PADS) if (p.gone) { p.gone = false; p.b.off = false; this.A.iHalf.set([p.b.hx, p.b.hy, p.b.hz], p.k * 3); this.g.attributes.iHalf.needsUpdate = true; } }
  get top() { return this.L.top; } set top(v) { this.L.top = v; }
  get best() { return this.L.best; } set best(v) { this.L.best = v; }
  get wins() { return this.L.wins; } set wins(v) { this.L.wins = v; }
  /** True while he is in a level that is not part of the city. */
  get away() { return this.L.i > 0; }
  /** Passing close along a wall is enough to catch it. */
  pull(P) { for (const W of this.run) { const b = W.b; if (W.down || b.off || P.p.y > b.top - 1.4 || P.p.y < b.y - b.hy - .5) continue; const x = wrapD(P.p.x - b.x), z = wrapD(P.p.z - b.z), al = W.ax ? Math.abs(x) - b.hx : Math.abs(z) - b.hz; if (al > -.4) { this.lead(P, W, x, z, al); continue; } const l = W.ax ? z : x, s = Math.sign(l), d = Math.abs(l) - TH - .35, v = (W.ax ? P.v.z : P.v.x) * s; if (d < 0 || d > 2.1 || v > 3 || P.wish.x * (W.ax ? 0 : s) + P.wish.z * (W.ax ? s : 0) > .5) continue; if (W.ax) P.v.z = Math.min(v, -7) * s; else P.v.x = Math.min(v, -7) * s; return; } }
  /** A fast jump can cross before the next wall has begun. Then he glides along in line with it until it's there. */
  lead(P, W, x, z, al) { if (!this.on || !W.side || W.cork || al > 62 || W === this.last || this.last?.side === W.side && this.last?.F === W.F) return; const k = -(x * W.ax + z * W.az) * (P.v.x * W.ax + P.v.z * W.az); if (k <= 0 || Math.abs(P.v.x * W.ax + P.v.z * W.az) < 14) return; const d = x * W.nx + z * W.nz - TH - .42, v = P.v.x * W.nx + P.v.z * W.nz; if (d > .15 || d < -4 || v > 0) return; const m = Math.min(.15 - d, 1.2); P.p.x += W.nx * m; P.p.z += W.nz * m; P.v.x -= W.nx * v; P.v.z -= W.nz * v; if (P.fling) P.fling = null; }
  /** The wall whose face is the ground for him right now, while he is in the air in front of it. */
  field(P) { if (!this.L.falls) return null; for (const W of this.run) { if (!W.down || W.b.off) continue; const b = W.b, x = wrapD(P.p.x - b.x), z = wrapD(P.p.z - b.z), d = x * W.nx + z * W.nz - TH, l = Math.abs(x * W.ax + z * W.az) - W.len / 2; if (d > -.6 && d < 40 && l < 7 && P.p.y < b.top + 5 && P.p.y > b.y - b.hy + 1) return W; } return null; }
  get busy() { return this.on || this.rest > 0; }
  get pad() { return this.L.PADS[this.cp]; }
  /** True while he stands among the guards of a platform: then time and his feet are those of the street. */
  get fight() { if (!this.hold) return false; const p = G.player.p; return (this.guards || []).some(e => e.alive && Math.hypot(e.center.x - p.x, e.center.y - p.y, e.center.z - p.z) < 11); }
  // ---------- guards: every platform is held by somebody, and it only becomes his when they are down ----------
  roster(p) { const L = this.L, n = L.PADS.length - 1; if (!p.i || p.virt || p.pass || this.noGuards || p.i <= n / 2) return []; /* the first half of every level is only for running */ const d = L.i * .8 + p.i / n * 2.5, small = Math.min(p.hx, p.hz) < 10, end = p === L.TOP, T_ = d < 1.6 ? ['ninja'] : d < 3.2 ? ['ninja', 'blade', 'ninja'] : d < 5 ? ['ninja', 'stalk', 'guard'] : d < 7 ? ['elite', 'stalk', 'guard'] : ['elite', 'guard', 'elite', 'stalk'];
    const boss = end || p.i % 3 === 0 && n > 3; if (boss) return [d > 6.5 && !small ? 'warlord' : 'captain', ...T_.slice(0, small ? 0 : d > 4 ? 2 : 1)]; return Array.from({ length: small ? 2 : d > 6 ? 4 : 3 }, (_, j) => T_[(j + p.i) % T_.length]); }
  left(p) { return p ? (p.ros || (p.ros = this.roster(p))).length - (p.gk || 0) : 0; }
  unpost() { for (const e of this.guards || []) if (e.post) { if (e.alive && e.K.big) e.post.keep = e.hp; /* a mini boss stays hurt */ e.post = null; if (e.alive) e.drop(); } this.guards = []; this.gp = this.hold = null; }
  guard(P) {
    if ((this.age = (this.age || 0) + 1) < 4) return; /* the city's own bots are sent away first */ let n = null, bd = 1e9; for (const p of [this.L.PADS[this.far + 1], this.L.PADS[this.far]]) { if (!p || p.i <= this.cp || this.left(p) <= 0) continue; const h = Math.hypot(wrapD(p.x - P.p.x), wrapD(p.z - P.p.z)), v = Math.abs(p.y - P.p.y); if (h < 130 && v < 110 && h + v < bd) { bd = h + v; n = p; } } if (!n) return; const dx = wrapD(n.x - P.p.x), dz = wrapD(n.z - P.p.z);
    if (this.gp !== n) { this.unpost(); this.gp = n; const R = n.ros.slice(n.gk || 0); R.forEach((k, j) => { const q = (j + .5) / R.length * 6.283 + n.i, r = R.length > 1 ? Math.min(n.hx, n.hz) * .5 : 0, e = G.foesMgr.spawn(k, P.p.x + dx + Math.cos(q) * r, n.y, P.p.z + dz + Math.sin(q) * r, null); if (e) { e.post = n; if (e.K.big && n.keep) e.hp = Math.min(e.max, n.keep + e.max * .2); this.guards.push(e); } else n.gk = (n.gk || 0) + 1; }); }
    n.hot = Math.abs(dx) < n.hx + 3 && Math.abs(dz) < n.hz + 3 && Math.abs(P.p.y - n.y) < 8;
    for (const e of this.guards) if (e.alive && e.post) { const c = e.center, ex = wrapD(c.x - n.x), ez = wrapD(c.z - n.z), mx = n.hx - .5, mz = n.hz - .5; if (Math.abs(ex) > mx) { c.x += Math.sign(ex) * (mx - Math.abs(ex)); if (e.v.x * ex > 0) e.v.x = 0; } if (Math.abs(ez) > mz) { c.z += Math.sign(ez) * (mz - Math.abs(ez)); if (e.v.z * ez > 0) e.v.z = 0; } } // nobody is pushed off his own platform
    for (const e of this.guards) if (e.alive && e.post && (e.center.y < n.y - 5 || Math.abs(wrapD(e.center.x - n.x)) > n.hx + 14 || Math.abs(wrapD(e.center.z - n.z)) > n.hz + 14)) e.kill(new V3(0, -1, 0), 'fall'); // knocked off his platform
  }
  /** One of them is down. The last one lights the platform. */
  killed(e) { const n = e.post; if (!n) return; e.post = null; n.gk = (n.gk || 0) + 1; const k = this.left(n); if (k > 0) return G.toast(k === 1 ? 'One left' : `${k} left`, 1.4); n.hot = false; this.guards = []; this.gp = this.hold = null; if (this.on && n.i > this.cp && n !== this.L.TOP) { G.snd.play?.('launch', .5); this.arrive(n); G.banner('Checkpoint saved', n.name || '', 2.6); } }

  // ---------- the walls themselves ----------
  /** Before the hero moves: everything that slides, blinks or crumbles takes its next place. */
  move(dt) {
    const t = G.wtime, A = this.A, L = this.L; this.m.visible = true;
    L.WALLS.forEach((W, i) => {
      const b = W.b, o = i * 4;
      if (W.mv) {
        const M = W.mv; let q = M.A * Math.sin((t / M.T + M.p) * 6.2832), f = 1; if (M.k === 'l') { const s = (((t / M.T + M.p) % 1) + 1) % 1; q = (s * 2 - 1) * M.A; f = clamp(Math.min(s, 1 - s) * 16, 0, 1); const off = f < .5; if (off !== !!W.gone) { W.gone = off; b.off = off; } A.iA[o + 3] = f < 1 ? .5 + f * .4 : 1; if (f < .5) { A.iA[o + 3] = 0; A.iB[o + 3] = 0; } } // a train: it comes, passes and starts again
        const u = M.k === 'u' || M.k === 'l' ? q : 0, n = M.k === 'n' ? -q : 0, x = W.home.x + W.ax * u + W.nx * n, y = W.home.y + (M.k === 'y' ? q : 0), z = W.home.z + W.az * u + W.nz * n; b.dx = x - b.x; b.dy = y - b.y; b.dz = z - b.z; if (!dt || Math.abs(b.dx) + Math.abs(b.dz) > 12) b.dx = b.dy = b.dz = 0; b.x = x; b.y = y; b.z = z; b.top = y + b.hy; b.mv = true; A.iPos[i * 3] = mod(x); A.iPos[i * 3 + 1] = y; A.iPos[i * 3 + 2] = mod(z);
      }
      if (W.bl) { const f = (((t / W.bl.T + W.bl.p) % 1) + 1) % 1, on = f < .62; W.on = on ? (f > .50 ? .7 : 1) : 0; b.off = !on; A.iA[o + 3] = W.on; A.iB[o + 3] = on ? f / .62 : (f - .62) / .38; }
      if (W.cr || L.chase) { const N = W.len; if (W.cr) { if (W.t >= 0) { W.t += dt; W.cut = clamp((W.t - .55) * 27 / N, 0, 1); if (W.cut >= 1 && W.t > N / 27 + 3.2) { W.t = -1; W.cut = 0; } } } else W.cut = this.front < -1e8 ? 0 : W.side ? clamp((this.front - W.s0) / N, 0, 1) : this.front > W.s0 ? 1 : 0; const k = W.cut * N, hu = Math.max(.01, (N - k) / 2), s = k / 2; b.x = W.home.x + W.ax * s; b.z = W.home.z + W.az * s; if (W.ax) b.hx = hu; else b.hz = hu; b.off = W.cut >= 1; A.iB[o + 1] = W.cut; }
      for (let k = 0; k < 2; k++) { const near = W.hot.length > 2 ? this.pick(W.hot, W, k) : W.hot[k], B = k ? A.iK : A.iH; if (near) { const [p, q] = this.span(near, t); B[o] = p; B[o + 1] = q; B[o + 2] = near[2]; B[o + 3] = near[3]; } }
      if (W.bo) { const q = W.bo.length > 1 ? this.pick(W.bo, W, 0) : W.bo[0]; for (let k = 0; k < 4; k++) A.iG[o + k] = q[k]; }
    });
    for (const p of this.pads) A.iB[p.k * 4 + 1] = this.on && p.i === this.cp && !p.slab ? 1 : 0; for (const k of ['iPos', 'iA', 'iB', 'iH', 'iK', 'iG']) this.g.attributes[k].needsUpdate = true;
  }
  /** Only two red panels fit into one wall's data, so a wall with more shows the ones that matter to him now: next along it, or next up or down. */
  pick(H, W, k) { const P = G.player; let f; if (W.side && !W.cork) { const s = P ? this.local(W, P.p)[0] : 0; f = h => (h[1] < s - 3 ? 1e3 : 0) + h[0]; } else { const y = (P ? P.p.y : 0) - W.y0; f = W.down ? h => (h[2] > y + 3 ? 1e3 : 0) - h[3] : h => (h[3] < y - 3 ? 1e3 : 0) + h[2]; } return [...H].sort((p, q) => f(p) - f(q))[k]; }
  span(h, t) { const s = h[4] ? h[4] * (.5 - .5 * Math.cos(t / h[5] * 6.2832)) : 0; return [h[0] + s, h[1] + s]; }

  // ---------- the climb ----------
  begin(cp, clean) { this.unpost(); this.age = 0; this.far = cp; for (const p of this.L.PADS) { p.gk = 0; p.ros = null; p.hot = false; p.keep = 0; } this.on = true; this.rest = 0; this.cp = cp; this.clean = clean; this.t = 0; this.falls = 0; this.lights = 0; this.idle = 0; this.flow = 0; this.rec = []; for (const m of this.L.MOTES) m.got = false; if (clean) { G.banner(this.away ? this.L.name : 'The Skywalls', this.away ? this.L.PADS[0].tip : 'Wall to wall, all the way up', 3.4); const k = this.L.track; if (G.snd.track !== k) G.snd.boss?.(k); } if (this.away && this.L.sky !== undefined) G.mood.jump?.(this.L.sky); }
  quit(s) { if (!this.on) return; this.unpost(); this.on = false; this.rest = 0; if (this.away) this.load(0); if (s) G.toast(s, 2.6); G.save(); }
  /** Back to the last platform. Nothing is lost but a few seconds. */
  back() { this.unpost(); this.far = this.cp; const P = G.player, q = this.pad, s = q.spot; this.falls++; this.idle = 0; this.flow = 0; this.last = null; P.turbo = 0; P.turn = null; P.setSlow(false); P.leaveWall(); P.ride = null; P.fling = null; P.slam = false; P.dodge = null; P.toss = null; P.sp && P.arts.end(); P.p.set(P.p.x + wrapD(s.x - P.p.x), s.y + HB + .1, P.p.z + wrapD(s.z - P.p.z)); P.v.set(0, 0, 0); P.st = 'ground'; P.jumps = G.air; P.yaw = q.F.yaw; P.pitch = .02; P.camI = false; P.inv = 1; P.wantFwd.set(q.F.dx, 0, q.F.dz); P.fwd.copy(P.wantFwd); G.glitch = .9; G.snd.blink(P.p); this.heal(this.L); for (const r of this.L.RINGS) r.cd = 0; if (this.L.chase) { this.front = (q.s0 ?? 0) - this.L.chase.gap; this.armedF = false; } G.fx.ring(P.p.clone(), UP, 5, ICE, .5); }
  /** From the menu: to the highest platform reached, or to the start. fresh: from the start, whatever was reached. */
  go(k = 0, fresh) { const P = G.player; if (this.L.i !== k) this.load(k); if (fresh) this.top = 0; this.begin(this.top, this.top === 0); this.back(); this.armed = 1; this.falls = 0; P.hp = G.maxHp(); if (this.top) G.banner(this.pad.name, this.pad.tip, 3.5); }
  spot() { return this.pad.spot.clone(); }
  local(W, p) { const c = W.mv ? W.b : W.home; return [(wrapD(p.x - c.x) * W.ax + wrapD(p.z - c.z) * W.az) + W.len / 2, p.y - (W.b.y - W.h / 2)]; }
  /** How far along the way he is, for the levels with something behind him. */
  along(P) { const F = this.last?.side || this.last?.F ? this.last.F : this.pad.F; const u = wrapD(P.p.x - F.x) * F.dx + wrapD(P.p.z - F.z) * F.dz; return (F.s || 0) + (u < -240 ? u + TILE : u); }
  /** After the hero moved: what he touches counts. */
  update(dt, blocked) {
    const P = G.player, L = this.L, W = P.st === 'wall' && P.box?.run && !P.box.run.stray ? P.box.run : null, any = P.st === 'wall' && P.box?.run; this.rest = Math.max(0, this.rest - G.rdt);
    for (const v of this.trail) v.w = Math.max(0, v.w - dt * 1.5); if (any && (this.tt -= dt * Math.max(P.speed, 4)) <= 0) { this.tt = 3.4; const v = this.trail[this.ti = (this.ti + 1) % 8], f = P.feet(); v.set(f.x, f.y, f.z, 1); }
    if (this.rest > 0 && !this.away) { const d = Math.hypot(wrapD(P.p.x - TOP.x), wrapD(P.p.z - TOP.z)); if (d < 60 && P.p.y > TOP.y - 40 || P.st === 'rail') this.rest = 2.5; } if (this.rest > 0 && this.away) this.rest = 2.5;
    if (!this.on && this.away && this.rest > 0 && !P.dead && !G.autoFall) { if (P.st === 'ground' && !this.under(P) && !P.floorBox?.run && !P.floorBox?.mv) { if ((this.cityT = (this.cityT || 0) + dt) > .45) { this.cityT = 0; G.onFell?.(); } } else this.cityT = 0; } // the level is done and he walked off its end
    if (W && W !== this.touch) { if (W.cr && W.t < 0) { W.t = 0; } G.fx.ring(P.feet(), P.wn, 3.2, colOf(W), .4); if (W !== this.last) { this.flow++; if (this.on && this.flow % 5 === 0) { G.callout(`Flow x${this.flow}`); G.fx.ring(P.p.clone(), P.v.clone().normalize(), 5, GOLD, .5); P.addFocus(12); } } this.last = W; } if (P.st === 'ground') this.flow = 0;
    if (!this.on) { this.touch = W; if (this.away || blocked || P.dead || P.st === 'fly' || this.rest) return; if (W?.i === 0 && !this.armed) { this.armed = 1; G.toast('Skywalls. Jump across to the next wall.', 3); } if (W && W.i > 0 && W.i < 4) this.begin(0, true); else { const p = this.under(P); if (p && p.i && p !== TOP) this.begin(p.i, false), this.arrive(p); } return; }
    if ((this.t || !this.away || P.speed > 2) && !this.hold) this.t += G.rdt * (G.pace || 1); this.guard(P); /* the clock starts with his first step */ this.touch = W; if (P.dead) return; if (P.st === 'fly') return this.quit('Flying ends the run. Your platform is saved.'); if (blocked) return this.quit(); if (this.clean && this.rec.length < 4200 && this.t * 10 > this.rec.length / 3) this.rec.push(...['x', 'y', 'z'].map(k => Math.round((k === 'y' ? P.p.y : L.PADS[0][k] + wrapD(P.p[k] - L.PADS[0][k])) * 10)));
    if (W) {
      const [s, y] = this.local(W, P.p); this.idle = 0; if (!(P.inv > 0)) for (const h of W.hot) { const [p, q] = this.span(h, G.wtime); if (s > p - .1 && s < q + .1 && y > h[2] - .3 && y < h[3] + .3) { this.burn(W); break; } } if (W.b.off && P.st === 'wall') { P.leaveWall(); }
      if (W.bo) for (const h of W.bo) if (s > h[0] - 1 && s < h[1] + 1 && y > h[2] - 1 && y < h[3] + 1) { if (!(P.turbo > .8)) { if (!(P.turbo > .4)) { G.snd.play('launch', .7); G.fx.ring(P.p.clone(), P.v.clone().normalize(), 6, GREEN, .5); G.fx.ghost(GREEN, .5); G.shake = Math.max(G.shake, .3); } P.turbo = 1; } break; }
    }
    for (const r of L.RINGS) { if ((r.cd -= dt) > 0) continue; const x = wrapD(P.p.x - r.p.x), y = P.p.y - r.p.y, z = wrapD(P.p.z - r.p.z), q = x * r.n.x + y * r.n.y + z * r.n.z; if (Math.abs(q) < 5 + P.speed * dt && Math.hypot(x - r.n.x * q, y - r.n.y * q, z - r.n.z * q) < r.r + .8) { this.launch(r); break; } }
    const near = P.p; for (const m of L.MOTES) { if (m.got || m.W.b.off) continue; if (Math.abs(m.W.y0 + m.y - near.y) > 30) continue; const q = this.mote(m, near); if (m.W.cork) q.y = near.y + (q.y - near.y) * .6; if (q.distanceToSquared(near) < 12) { m.got = true; this.lights++; this.chain = (this.chainT > 0 ? this.chain + 1 : 0); this.chainT = 1.2; P.addFocus(1.6); P.hp = Math.min(G.maxHp(), P.hp + .6); G.snd.pick(this.chain); G.fx.burst(q, 5, 5, colOf(m.W), { life: .45, s1: .08 }); } } this.chainT = Math.max(0, (this.chainT || 0) - dt);
    if (P.st === 'air' && !P.toss && this.last?.cork && P.v.y > 0 && P.p.y > this.last.b.top - 1) this.over(P); // out of a tower's top, however he left its wall
    if (L.chase) this.hunt(dt, P); const p = this.under(P); if (p) { this.idle += dt; if (p === L.TOP) this.arrive(p); else if (p.i > this.cp) { if (this.left(p) > 0) { if (p.i > this.far) { this.far = p.i; const b = /captain|warlord/.test(p.ros[0]); G.banner(b ? 'Mini boss' : 'Guards', b ? 'Beat him to save a checkpoint here. Or run on.' : 'Beat them to save a checkpoint here. Or run on.', 3); } } else this.arrive(p); } } else { const n = L.PADS[this.far + 1], at = L.PADS[this.far]; /* he falls from where he got to, and goes back to where he saved */ if (n?.pass && n.pass(P, n)) this.arrive(n); else if (P.st !== 'wall' && !P.toss && (P.p.y < at.low || G.autoFall && P.st === 'ground' && P.p.y - HB < at.low + 22) || at.out?.(P)) this.back(); else if (!G.autoFall && P.st === 'ground' && !P.floorBox?.run && !P.floorBox?.mv && (this.away || this.far > 0)) { if ((this.cityT = (this.cityT || 0) + dt) > .45) { this.cityT = 0; G.onFell?.(); } } else this.cityT = 0; } if (p) this.cityT = 0; this.hold = p && p !== L.TOP && p.i > this.cp && this.left(p) > 0 ? p : null;
    if (!this.on) return; if (this.cp === 0 && this.idle > 14 && !this.away) this.quit();
  }
  /** Something eats the way behind him. It never falls far back and never wins against somebody who keeps running. */
  hunt(dt, P) {
    const C = this.L.chase; if (!this.armedF) { if (this.idle > 0 && P.speed < 2 && this.idle < 2.5) return; this.armedF = true; } const s = this.along(P), gap = s - this.front; this.gap = gap; this.front += (C.v + Math.max(0, gap - C.gap) * .45) * dt * (this.cp === this.L.PADS.length - 1 || this.hold ? 0 : 1);
    const F = (this.last || this.pad).F, R = 200, d = this.front - (F.s || 0) - R, B = U.uBreaks.value[4]; B.set(F.x + F.dx * d, P.p.y, F.z + F.dz * d, R); G.shake = Math.max(G.shake, clamp((34 - gap) / 60, 0, .4)); if (gap < 22) G.glitch = Math.max(G.glitch, .2);
    for (const p of this.L.PADS) if (!p.gone && p !== this.L.TOP && p.s0 !== undefined && p.i !== this.cp && this.front > p.s0 + 26) { p.gone = true; p.b.off = true; for (let k = 0; k < 3; k++) this.A.iHalf[p.k * 3 + k] = 0; this.g.attributes.iHalf.needsUpdate = true; }
    if (Math.random() < dt * 26 * (G.q?.fx ?? 1)) { const u = this.front - (F.s || 0) + rand(-2, 4), v = rand(-13, 13); a.set(F.x + F.dx * u + F.lx * v, P.p.y + rand(-9, 12), F.z + F.dz * u + F.lz * v); a.x = P.p.x + wrapD(a.x - P.p.x); a.z = P.p.z + wrapD(a.z - P.p.z); G.fx.burst(a, 3, 9, [1, .3, .2], { vx: F.dx * 20, vz: F.dz * 20, life: .8, s0: .1, s1: .4, g: 2 }); }
    if (gap < 1.5) { G.toast('It caught you. Keep running.', 2); P.hurtT = 0; G.hurt = .8; this.back(); }
  }
  launch(r) {
    const P = G.player; r.cd = 2; if (P.st === 'wall') P.leaveWall(); P.st = 'air'; P.air = 0; P.dodge = null; P.atk = null; P.fling = null; P.jumps = G.air; const to = new V3(P.p.x + wrapD(r.to.x - P.p.x), r.to.y, P.p.z + wrapD(r.to.z - P.p.z)); P.toss = { to, T: r.T, t: 0, ring: true }; P.swing(r.yaw, r.T > 1.6 ? 3.2 : 6, .02); G.snd.play('launch', 1); for (let i = 0; i < 3; i++) G.fx.ring(r.p.clone().addScaledVector(r.n, i * 3).set(P.p.x + wrapD(r.p.x + r.n.x * i * 3 - P.p.x), r.p.y + r.n.y * i * 3, P.p.z + wrapD(r.p.z + r.n.z * i * 3 - P.p.z)), r.n, r.r - i, COL[r.c], .5 + i * .1); G.fx.ghost(COL[r.c], .6); G.shake = Math.max(G.shake, .5); P.mo.flip(false, { delay: .05 }); this.flow++;
  }
  /** Out of the top of a square tower: it throws him onto the platform in the middle. */
  over(P) { const p = this.L.PADS[this.far + 1]; if (!p || Math.hypot(wrapD(p.x - P.p.x), wrapD(p.z - P.p.z)) > 26 || Math.abs(p.y - P.p.y) > 9) return; P.toss = { to: new V3(P.p.x + wrapD(p.x - P.p.x), p.y + HB + .15, P.p.z + wrapD(p.z - P.p.z)), T: .8, t: 0 }; P.swing(p.F.yaw, 5, .03); G.snd.play('launch', .6); }
  under(P) { if (P.st !== 'ground') return null; for (const p of [...this.L.PADS, ...this.L.SLABS]) if (!p.gone && Math.abs(P.p.y - HB - p.y) < .6 && Math.abs(wrapD(P.p.x - p.x)) < p.hx + .6 && Math.abs(wrapD(P.p.z - p.z)) < p.hz + .6) return p.slab ? this.L.TOP : p; return null; }
  burn(W) { const P = G.player; P.inv = .7; P.hp = Math.max(1, P.hp - 12 * G.diff.dmg); P.hurtT = 0; P.combo = 0; this.flow = 0; P.turbo = 0; G.hurt = .7; G.shake = Math.max(G.shake, .5); G.snd.zap(P.p); G.fx.burst(P.feet(), 26, 12, HOT, { life: .6 }); if (W.down) { P.v.y *= .4; return; } const n = P.wn.clone(); P.leaveWall(); P.wallCd = .3; P.v.multiplyScalar(.45).addScaledVector(n, 13); P.v.y = 9; P.jumps = G.air; this.touch = null; }
  arrive(p) {
    const P = G.player, L = this.L, end = p === L.TOP; if (end && !this.on) return; this.cp = p.i; this.far = Math.max(this.far || 0, p.i); this.idle = 0; if (L.chase && p.s0 !== undefined) this.front = Math.min(this.front, p.s0 - 50); const q = new V3(P.p.x, Math.min(P.p.y, p.y + .1), P.p.z); G.fx.ring(q, UP, 14, COL[p.c], .8); G.fx.ring(q, UP, 7, ICE, .5); G.fx.burst(P.p, 30, 9, COL[p.c], { life: 1, g: 3 }); P.hp = G.maxHp(); P.addFocus(60); if (end) return this.finish(); G.snd.gate(p.i / L.PADS.length); this.top = Math.max(this.top, p.i); if (p.name) G.banner(p.name, p.tip, 4); G.save(); }
  finish() {
    const P = G.player, L = this.L, t = this.t, first = !this.wins, b = this.best, full = this.clean, N = L.TOP; this.on = false; this.rest = 3; this.wins++; this.top = 0; this.front = -1e9; U.uBreaks.value[4].w = 0; const rec = full && (!b || t < b); if (rec) { this.best = +t.toFixed(1); G.keepGhost?.(L, this.rec); } const c = new V3(P.p.x, N.y + 1, P.p.z), C = [GOLD, ...COL.slice(L.c0, L.c0 + 4)];
    for (let i = 0; i < 5; i++) setTimeout(() => { if (G.state !== 'play') return; const q = rand(6.283); G.fx.burst(a.set(c.x + Math.cos(q) * 14, c.y + rand(6, 16), c.z + Math.sin(q) * 14).clone(), 60, 18, C[i % C.length] || GOLD, { life: 1.7, g: 6, s1: .2 }); G.fx.ring(c.clone(), UP, 26, GOLD, 1); }, i * 420); G.snd.win(); const won = first && !L.i; if (won) G.air = 3;
    const m = full ? medal(L, t) : ''; G.banner(L.i ? L.name : 'The crown', won ? 'New power: a third jump in the air' : `${m ? m + '. ' : ''}${fmt(t)}${rec && b ? ', a new best' : this.best ? `, best ${fmt(this.best)}` : ''}`, 5); G.save(); G.onLevel?.(L, { t, medal: m, full, first, rec, falls: this.falls, lights: this.lights });
  }
  restore(d) { if (!d) return; LEVELS.forEach((L, i) => { const q = i ? d[3]?.[L.id] : d; if (q) [L.top, L.best, L.wins] = [clamp(q[0] | 0, 0, L.PADS.length - 2), +q[1] || 0, q[2] | 0]; }); if (FIRST.wins) G.air = 3; }
  save() { const f = L => [L.top, L.best, L.wins]; return [...f(FIRST), Object.fromEntries(LEVELS.slice(1).filter(L => L.top || L.wins).map(L => [L.id, f(L)]))]; }

  // ---------- what the player sees and what helps his thumbs ----------
  mote(m, p) { const W = m.W, s = m.s - W.len / 2, H = W.b.mv ? W.b : W.home; return a.set(p.x + wrapD(H.x + W.ax * s + W.nx * (TH + 1.1) - p.x), H.y - W.h / 2 + m.y, p.z + wrapD(H.z + W.az * s + W.nz * (TH + 1.1) - p.z)); }
  draw(C) {
    const N = this.L.TOP, cp = G.camPos, X = cp.x + wrapD(N.x - cp.x), Z = cp.z + wrapD(N.z - cp.z); const near = Math.hypot(X - cp.x, Z - cp.z); if (near > 26) C.put(X, N.y + 150, Z, .5, 0, 1, 0, 620, GOLD, .34 * clamp((near - 26) / 60, 0, 1)); if (this.halo.visible) { this.halo.position.set(X, N.y + 26, Z); this.halo.rotation.set(1.25 + Math.sin(G.time * .2) * .08, G.time * .11, 0); this.halo2.position.copy(this.halo.position); this.halo2.rotation.set(1.75, -G.time * .16, 0); }
    for (const m of this.L.MOTES) { if (m.got || m.W.b.off) continue; const y = m.W.y0 + m.y - cp.y; if (y > 215 || y < -215) continue; const p = this.mote(m, cp), d = p.distanceTo(cp); if (d > 210) continue; const k = clamp(d * .012, .17, .5), r = G.time * 2 + m.s; C.put(p.x, p.y, p.z, k, Math.cos(r), .7, Math.sin(r), 1.5, colOf(m.W), 1.9 * clamp((230 - d) / 90, 0, 1)); }
    for (const r of this.L.RINGS) { // two circles of bars that turn against each other, and a line of lights that shows the flight
      const x = cp.x + wrapD(r.p.x - cp.x), z = cp.z + wrapD(r.p.z - cp.z), d = Math.hypot(x - cp.x, r.p.y - cp.y, z - cp.z); if (d > 330) continue; const n = r.n, e = a.set(n.z, 0, -n.x).normalize(), fx = n.y * e.z, fy = n.z * e.x - n.x * e.z, fz = -n.y * e.x, c = COL[r.c], k = 1.6 * clamp((330 - d) / 80, 0, 1), th = Math.max(.16, d * .0022);
      for (let q = 0; q < 2; q++) for (let i = 0; i < 14; i++) { const w = i / 14 * 6.2832 + G.time * (q ? -.7 : .5), co = Math.cos(w), si = Math.sin(w), R = r.r * (q ? .78 : 1), tx = -si * e.x + co * fx, ty = co * fy, tz = -si * e.z + co * fz; C.put(x + (co * e.x + si * fx) * R + n.x * q * 1.5, r.p.y + si * fy * R + n.y * q * 1.5, z + (co * e.z + si * fz) * R + n.z * q * 1.5, th, tx, ty, tz, R * .36 / th * (q ? .7 : 1), q ? GOLD : c, k * (r.cd > 0 ? 2 : 1)); }
      if (d < 200) for (let i = 1; i < 12; i++) { const t = ((i + (G.time * 1.4) % 1) / 12) * r.T, g = wrapD(r.to.x - r.p.x) / r.T, h = wrapD(r.to.z - r.p.z) / r.T, vy = (r.to.y - r.p.y) / r.T + 15 * r.T; C.put(x + g * t, r.p.y + vy * t - 15 * t * t, z + h * t, .16 + d * .001, g, vy - 30 * t, h, 7, c, .8 * k); } }
    if (this.on && this.clean && this.t > 0) this.drawGhost(C, cp);
  }
  /** His best run comes along as a golden comet. */
  drawGhost(C, cp) { const g = this.ghosts[this.L.id] ??= G.ghostOf?.(this.L) || []; if (g.length < 9) return; for (let i = 0; i < 12; i++) { const q = (this.t - i * .045) * 10, k = Math.floor(q), f = q - k; if (k < 0 || (k + 2) * 3 > g.length) continue; const at = j => (g[k * 3 + j] * (1 - f) + g[k * 3 + 3 + j] * f) / 10, x = cp.x + wrapD(at(0) - cp.x), z = cp.z + wrapD(at(2) - cp.z), dx = g[k * 3 + 3] - g[k * 3], dy = g[k * 3 + 4] - g[k * 3 + 1], dz = g[k * 3 + 5] - g[k * 3 + 2], d = Math.hypot(x - cp.x, z - cp.z), s = (i ? .30 - i * .02 : .5) * clamp(d / 14, .3, 2.2); C.put(x, at(1), z, s, dx, dy, dz, i ? 4 : 1.2, GOLD, (i ? .9 : 2) * (1 - i / 13) * clamp(d / 9, 0, 1)); } }
  /** Where a thumb player should be looking: along the wall, up it, or down it. */
  aim(P) { const W = P.st === 'wall' && P.box?.run; if (W) { if (W.stray) return null; if (W.down) return [Math.atan2(-W.nx, -W.nz), -1.12]; if (W.cork) { if (!W.line) return [W.yaw, .27]; const [s, y] = this.local(W, P.p), [b, m, per] = W.line, l = b + m * s; return [W.yaw, .27 + clamp((l + Math.round((y - l) / per) * per - y) * .03, -.2, .24)]; } /* along the lights that wind up the tower */ return [W.yaw, W.side ? (W.up ? .42 : .06) : .95]; } if (!this.on) return null; if (P.st === 'ground') { const p = this.under(P); return p && p !== this.L.TOP ? [p.F.yaw, .06] : null; } if (P.toss?.ring) return null; if (this.away && this.last && P.st === 'air') return this.last.down ? [Math.atan2(-this.last.nx, -this.last.nz), -1.12] : [this.last.yaw, -.02]; return null; }
  goal() { const s = this.t, L = this.L; return this.on ? `${L.i ? L.name : 'Skywalls'}${L.PADS.length > 2 ? ` ${this.cp + 1} of ${L.PADS.length - 1}` : ''}${this.clean ? `, ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : ''}${this.hold ? `, guards left: ${this.left(this.hold)}` : ''}${L.chase && this.gap && this.armedF ? `, ${Math.max(0, Math.round(this.gap))} m behind you` : ''}` : ''; }
  markers() { const P = G.player.p, at = (x, y, z) => new V3(P.x + wrapD(x - P.x), y, P.z + wrapD(z - P.z)); if (this.on) { const p = this.L.PADS[this.far + 1]; return p ? [{ p: at(p.x, p.y, p.z), run: true, force: true, name: p === this.L.TOP ? (this.away ? 'The end' : 'The crown') : '' }] : []; } return []; }
  gate() { const P = G.player.p, x = 339, y = 122, z = 420, p = new V3(P.x + wrapD(x - P.x), y, P.z + wrapD(z - P.z)); return p.distanceTo(P) < 420 ? [{ p, run: true, name: 'Skywalls' }] : []; }
}
export const PAR = FIRST.par;
