// The city: layout, collision, and one instanced shader that draws every building.
import * as T from 'three';
import { G, U, GLSL, ART, DIGITS, GONE, TILE, rng, wrapD, district, CANAL } from './shared.js';

const PITCH = 80, N = 12;
export const props = [];           // small things: same collision, drawn separately and only near the camera
export const movers = [];          // trains and flying cars: solid, and they carry whoever stands on them
export const boxes = [];           // {x,y,z,hx,hy,hz,kind,seed,solid,top}
const CELL = 40, CN = TILE / CELL; // spatial hash
const grid = Array.from({ length: CN * CN }, () => []);

// Places the game director needs, in tile coordinates.
export const SITES = {
  start: null,
  anchors: [],
  boss: { x: 440, y: 0, z: 480 },
};

// kind: 0 facade, 1 concrete, 2 sign, 3 fragment, 4 deck, 5 spire, 6 car, 7 traffic light streak
export function add(x, y0, z, w, h, d, kind = 0, seed = 0, solid = true, extra = 0, prop = null) {
  const b = { x: ((x % TILE) + TILE) % TILE, y: y0 + h / 2, z: ((z % TILE) + TILE) % TILE, hx: w / 2, hy: h / 2, hz: d / 2, kind, seed, solid, extra };
  b.top = y0 + h; if (prop) { b.mat = prop[0]; b.col = prop[1] || 0; b.move = 0; b.rank = prop[2] || 0; props.push(b); } else boxes.push(b);
  if (solid) {
    for (let i = Math.floor((x - w / 2) / CELL); i <= Math.floor((x + w / 2) / CELL); i++)
      for (let j = Math.floor((z - d / 2) / CELL); j <= Math.floor((z + d / 2) / CELL); j++)
        grid[((i % CN) + CN) % CN * CN + ((j % CN) + CN) % CN].push(b);
  }
  return b;
}

function generate() {
  const r = rng(20261), R = (a, b) => a + r() * (b - a), pick = a => a[Math.floor(r() * a.length)];
  const roof = (b, dense = 1) => {
    // clutter on a roof: plant rooms, tanks, masts
    if (b.hx < 6 || b.hz < 6) return;
    const n = Math.floor(R(1, 4) * dense);
    for (let i = 0; i < n; i++) {
      const w = R(2.5, 6), d = R(2.5, 6), h = R(1.2, 3.6);
      add(b.x + R(-1, 1) * (b.hx - w), b.top, b.z + R(-1, 1) * (b.hz - d), w, h, d, 1, r());
    }
    if (r() < .55) { const m = R(8, 26); add(b.x + R(-.6, .6) * b.hx, b.top, b.z + R(-.6, .6) * b.hz, .35, m, .35, 1, r(), false, 1); }
  };
  const sign = (b, minH = 14) => {
    if (b.hy * 2 < minH) return;
    const h = Math.min(b.hy * 1.1, R(9, 30)), w = R(3, 7), y = R(5, Math.max(6, b.hy * 2 - h - 3)), s = r() < .5 ? 1 : -1;
    if (r() < .5) add(b.x + s * (b.hx + .25), b.top - b.hy * 2 + y, b.z + R(-.6, .6) * (b.hz - w / 2), .4, h, w, 2, r(), false);
    else add(b.x + R(-.6, .6) * (b.hx - w / 2), b.top - b.hy * 2 + y, b.z + s * (b.hz + .25), w, h, .4, 2, r(), false);
  };
  const tower = (x, z, w, d, h, y0 = 0) => {
    const seed = r(); let b = add(x, y0, z, w, h, d, 0, seed); sign(b);
    if (h > 60 && r() < .7) { const k = R(.55, .8), h2 = h * R(.15, .4); b = add(x, y0 + h, z, w * k, h2, d * k, 0, seed); if (r() < .5) b = add(x, b.top, z, w * k * .5, h2 * .5, d * k * .5, 0, seed); }
    roof(b); return b;
  };

  const special = {
    '3,3': 'plazaA', '8,2': 'roofA', '9,8': 'court', '2,8': 'roofB', '8,10': 'plazaA',
    '5,5': 'open', '5,6': 'open', '6,5': 'spire', '6,6': 'open', '4,5': 'start',
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = (i + .5) * PITCH, z = (j + .5) * PITCH, sp = special[i + ',' + j];
    const dc = Math.hypot(wrapD(x - 480), wrapD(z - 440)) / 480;       // taller near the spire
    let tall = Math.max(.34, 1.7 - dc * 1.35) * R(.7, 1.35); if (i === 4 && j < 5) tall *= .30; // keep the eclipse in view from the first rooftop
    if (sp === 'plazaA') {
      add(x, 0, z, 58, .5, 58, 4, r());
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(x + a * 24, .5, z + b * 24, 5, R(8, 22), 5, 5, r());
      SITES.anchors.push({ x, y: .5, z, r: 26 }); continue;
    }
    if (sp === 'roofA' || sp === 'roofB') {
      const h = sp === 'roofA' ? 44 : 92; const b = add(x, 0, z, 56, h, 56, 0, r()); sign(b); sign(b); sign(b);
      for (const s of [-1, 1]) { add(x + s * 22, h, z - 20, 6, 3, 5, 1, r()); add(x - s * 21, h, z + 21, 5, 2, 6, 1, r()); }
      SITES.anchors.push({ x, y: h, z, r: 24 }); continue;
    }
    if (sp === 'court') {
      const h = 74; add(x, 0, z - 23, 58, h, 12, 0, r()); add(x, 0, z + 23, 58, h * .8, 12, 0, r());
      add(x - 23, 0, z, 12, h * 1.15, 22, 0, r()); add(x + 23, 14, z, 12, h * .7, 34, 0, r());
      add(x, 0, z, 33, .4, 33, 4, r());
      SITES.anchors.push({ x, y: .4, z, r: 15 }); continue;
    }
    if (sp === 'open') { add(x, 0, z, 58, .4, 58, 4, r()); if (i === 5) for (const s of [-1, 1]) add(x - 26, .4, z + s * 22, 4, R(14, 26), 4, 5, r()); continue; }
    if (sp === 'spire') {
      let y = 0, w = 56; const s = r();
      for (const [h, k] of [[26, 1], [70, .72], [80, .55], [70, .4], [60, .26], [70, .1]]) { add(x, y, z, w * k, h, w * k, 5, s); y += h; }
      continue;
    }
    if (sp === 'start') {
      const b = add(x, 0, z, 40, 118, 34, 0, .31); sign(b);
      add(x + 12, 118, z + 9, 8, 3.2, 7, 1, .4); add(x - 13, 118, z + 11, 5, 2, 5, 1, .7); add(x + 15, 118, z - 1, .3, 18, .3, 1, .2, false, 1);
      add(x - 24, 0, z, 8, 40, 50, 0, .77); add(x + 25, 0, z, 8, 62, 52, 0, .12);
      SITES.start = { x, y: 118, z: z - 15.6 }; continue;
    }
    const t = r();
    if (t < .34) {                                   // podium + tower
      const h = R(8, 18), p = add(x, 0, z, 58, h, 58, 0, r()); sign(p, 8);
      tower(x + R(-8, 8), z + R(-8, 8), R(24, 38), R(24, 38), R(55, 190) * tall, h);
    } else if (t < .66) {                            // four corner buildings with alleys
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const w = R(22, 26), d = R(22, 26); tower(x + a * (29 - w / 2), z + b * (29 - d / 2), w, d, R(16, 95) * tall + 8); }
    } else if (t < .86) {                            // two slabs
      const along = r() < .5, h1 = R(35, 130) * tall, h2 = R(25, 110) * tall;
      if (along) { tower(x - 17, z, 22, 58, h1); tower(x + 17, z, 22, 58, h2); if (r() < .6) add(x, Math.min(h1, h2) * .6, z, 14, 3, 6, 4, r()); }
      else { tower(x, z - 17, 58, 22, h1); tower(x, z + 17, 58, 22, h2); if (r() < .6) add(x, Math.min(h1, h2) * .6, z, 6, 3, 14, 4, r()); }
    } else {                                         // ring around a yard
      const h = R(30, 80) * tall + 10;
      tower(x, z - 23, 58, 12, h); tower(x, z + 23, 58, 12, h * R(.6, 1)); tower(x - 23, z, 12, 34, h * R(.7, 1.2)); tower(x + 23, z, 12, 34, h * R(.7, 1.2));
    }
  }
  // Two elevated roads crossing the whole tile (they loop with it)
  for (let k = 0; k < N; k++) {
    const c = (k + .5) * PITCH;
    add(c, 13, 160, PITCH, 1.6, 13, 4, .3); add(k * PITCH, 0, 160, 3, 13, 5, 1, r());
    add(800, 21, c, 13, 1.6, PITCH, 4, .6); add(800, 0, k * PITCH + 30, 5, 21, 3, 1, r());
  }
  // Sky bridges over the streets
  for (let k = 0; k < 16; k++) {
    const i = Math.floor(r() * N) * PITCH, j = (Math.floor(r() * N) + .5) * PITCH + R(-15, 15), y = R(24, 62);
    if (r() < .5) add(i, y, j, 24, 4, 6, 4, r()); else add(j, y, i, 6, 4, 24, 4, r());
  }
  // Pieces of the city that broke loose and hang over the spire
  for (let k = 0; k < 46; k++) {
    const a = r() * 6.283, d = 60 + r() * 190, y = R(95, 330), s = R(5, 20);
    const fx = 520 + Math.cos(a) * d, fz = 440 + Math.sin(a) * d; if (fx > 300 && fx < 430 && fz < 440 && y < 230) continue; // clear view from the start
    add(520 + Math.cos(a) * d, y, 440 + Math.sin(a) * d, s * R(.6, 1.4), s * R(.6, 2.2), s * R(.6, 1.4), 3, r());
  }
  // Parked cars
  for (let k = 0; k < 170; k++) {
    const along = r() < .5, lane = Math.floor(r() * N) * PITCH + (r() < .5 ? -1 : 1) * 5.8, p = r() * TILE;
    if (Math.abs(((p % PITCH) + PITCH) % PITCH - 0) < 14) continue;
    const s = r(); if (Math.abs(lane - (along ? CANAL.x : CANAL.z)) < 7) continue;
    if (along) { add(lane, .25, p, 1.9, .85, 4.5, 6, s); add(lane, 1.1, p + .2, 1.6, .4, 2.2, 6, s, true, 1); }
    else { add(p, .25, lane, 4.5, .85, 1.9, 6, s); add(p + .2, 1.1, lane, 2.2, .4, 1.6, 6, s, true, 1); }
  }
  // Moving light streaks: traffic, drawn only in the shader
  for (let k = 0; k < 150; k++) {
    const dir = r() < .5 ? 1 : -1, sp = R(14, 30) * dir, lane = Math.floor(r() * N) * PITCH + dir * R(1.2, 3.6);
    const ns = r() < .5, at = r() * TILE, len = R(3, 9), s = r(); if (Math.abs(lane - (ns ? CANAL.x : CANAL.z)) < 7) continue;
    if (ns) add(lane, .5, at, .16, .16, len, 7, s, false, sp); else add(at, .5, lane, len, .16, .16, 7, s, false, sp);
  }
}
generate();

/** Makes a box solid without drawing it here. pad: how far it will move. */
export function solid(b, pad = 0) { for (let i = Math.floor((b.x - b.hx - pad) / CELL); i <= Math.floor((b.x + b.hx + pad) / CELL); i++) for (let j = Math.floor((b.z - b.hz - pad) / CELL); j <= Math.floor((b.z + b.hz + pad) / CELL); j++) grid[((i % CN) + CN) % CN * CN + ((j % CN) + CN) % CN].push(b); }
export function unsolid(b) { for (const c of grid) { const i = c.indexOf(b); if (i >= 0) c.splice(i, 1); } }

// ---------- collision ----------
let stamp = 1; const near = []; let nearN = 0;
export function query(x, z, r) {
  nearN = 0; stamp++;
  const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const c = grid[((i % CN) + CN) % CN * CN + ((j % CN) + CN) % CN];
    for (let k = 0; k < c.length; k++) { const b = c[k]; if (b.stamp !== stamp && !b.off) { b.stamp = stamp; near[nearN++] = b; } }
  }
  return nearN;
}
export const nearBox = i => near[i];
export function stepMovers(wt) { for (const m of movers) { if (m.loose) { m.dx = m.dz = 0; continue; } const q = ((m.p0 + m.sp * wt - (m.lag ? Math.sign(m.sp) * m.lag : 0)) % TILE + TILE) % TILE; if (m.ax === 'x') { m.dx = wrapD(q - m.x); m.x = q; } else { m.dz = wrapD(q - m.z); m.z = q; } } }
const over = (b, p, hx, hy) => Math.abs(wrapD(p.x - b.x)) < b.hx + hx && Math.abs(p.y - b.y) < b.hy + hy && Math.abs(wrapD(p.z - b.z)) < b.hz + hx;

/** Moves a box-shaped body {p (centre), v, hx, hy, step} and slides it along walls. Fills body.hit. */
export function moveBody(B, dt) {
  const { p, v } = B, h = B.hit || (B.hit = { x: 0, z: 0, y: 0, wall: null, floor: null, stepped: 0 });
  h.x = h.y = h.z = 0; h.wall = h.floor = h.wx = h.wz = null; h.stepped = 0;
  const dist = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt, n = Math.max(1, Math.ceil(dist / .35)), s = dt / n;
  query(p.x, p.z, B.hx + dist + 2); if (B.ride) for (const m of movers) if (!m.off && Math.abs(wrapD(p.x - m.x)) < m.hx + dist + 2 && Math.abs(wrapD(p.z - m.z)) < m.hz + dist + 2 && Math.abs(p.y - m.y) < m.hy + dist + 3) near[nearN++] = m;
  for (let k = 0; k < n; k++) {
    for (let a = 0; a < 3; a++) {
      const ax = a === 0 ? 'x' : a === 1 ? 'z' : 'y'; const mv = v[ax] * s; p[ax] += mv;
      for (let i = 0; i < nearN; i++) {
        const b = near[i]; if (!over(b, p, B.hx, B.hy)) continue;
        if (ax === 'y') {
          if (mv <= 0 && p.y > b.y) { p.y = b.top + B.hy + 1e-3; h.y = 1; h.floor = b; } else { p.y = b.y - b.hy - B.hy - 1e-3; h.y = -1; }
          v.y = 0;
        } else {
          const up = b.top - (p.y - B.hy);
          if (up > 0 && up <= (B.step || .5)) { // step or vault onto low things
            const oy = p.y; p.y = b.top + B.hy + 1e-3; let blocked = false;
            for (let q = 0; q < nearN; q++) if (over(near[q], p, B.hx, B.hy)) { blocked = true; break; }
            if (!blocked) { h.stepped += p.y - oy; continue; } p.y = oy;
          }
          const d = wrapD(p[ax] - b[ax]), half = (ax === 'x' ? b.hx : b.hz) + B.hx + 1e-3, side = mv !== 0 ? -Math.sign(mv) : Math.sign(d) || 1;
          if (Math.abs(half - side * d) > 3 + Math.abs(mv)) { p[ax] += Math.sign(d) * half - d; } else p[ax] += side * half - d;
          h[ax] = side; h.wall = b; if (ax === 'x') h.wx = b; else h.wz = b; v[ax] = 0;
        }
      }
    }
    if (p.y - B.hy < 0) { p.y = B.hy; if (v.y < 0) v.y = 0; h.y = 1; }
  }
  return h;
}
export function inside(x, y, z) {
  if (y < 0) return true;
  const c = grid[((Math.floor(x / CELL) % CN) + CN) % CN * CN + ((Math.floor(z / CELL) % CN) + CN) % CN];
  for (let k = 0; k < c.length; k++) { const b = c[k]; if (!b.off && Math.abs(y - b.y) < b.hy && Math.abs(wrapD(x - b.x)) < b.hx && Math.abs(wrapD(z - b.z)) < b.hz) return true; }
  return false;
}
/** Highest surface at or under y. */
export function floorAt(x, z, y = 1e4) {
  let f = 0; const c = grid[((Math.floor(x / CELL) % CN) + CN) % CN * CN + ((Math.floor(z / CELL) % CN) + CN) % CN];
  for (let k = 0; k < c.length; k++) { const b = c[k]; if (!b.off && b.top <= y + .3 && b.top > f && Math.abs(wrapD(x - b.x)) < b.hx && Math.abs(wrapD(z - b.z)) < b.hz) f = b.top; }
  return f;
}
const rayOut = { t: 0, nx: 0, ny: 0, nz: 0, box: null };
/** Distance along a unit ray to the first solid, or max. */
export function raycast(o, d, max, pad = 0) {
  let best = max; rayOut.box = null; rayOut.nx = rayOut.ny = rayOut.nz = 0;
  if (d.y < 0) { const t = (pad - o.y) / d.y; if (t > 0 && t < best) { best = t; rayOut.ny = 1; } }
  const seg = 40;
  for (let t0 = 0; t0 < best; t0 += seg) {
    const len = Math.min(seg, max - t0), m = t0 + len / 2; query(o.x + d.x * m, o.z + d.z * m, len / 2 * Math.max(Math.abs(d.x), Math.abs(d.z)) + 1 + pad);
    for (let i = 0; i < nearN; i++) {
      const b = near[i], rx = wrapD(o.x + d.x * m - b.x) - d.x * m, rz = wrapD(o.z + d.z * m - b.z) - d.z * m, ry = o.y - b.y;
      let a = -1e9, z = 1e9, nx = 0, ny = 0, nz = 0, ok = true;
      for (let k = 0; k < 3; k++) {
        const r = k === 0 ? rx : k === 1 ? ry : rz, dd = k === 0 ? d.x : k === 1 ? d.y : d.z, h = (k === 0 ? b.hx : k === 1 ? b.hy : b.hz) + pad;
        if (Math.abs(dd) < 1e-7) { if (Math.abs(r) > h) { ok = false; break; } continue; }
        const t1 = (-h - r) / dd, t2 = (h - r) / dd, lo = Math.min(t1, t2), hi = Math.max(t1, t2);
        if (lo > a) { a = lo; nx = ny = nz = 0; if (k === 0) nx = -Math.sign(dd); else if (k === 1) ny = -Math.sign(dd); else nz = -Math.sign(dd); }
        if (hi < z) z = hi; if (a > z) { ok = false; break; }
      }
      if (ok && z > 0 && a < best && a > -1e8) { best = Math.max(0, a); rayOut.nx = nx; rayOut.ny = ny; rayOut.nz = nz; rayOut.box = b; }
    }
  }
  rayOut.t = best; return rayOut;
}

// ---------- drawing ----------
const BOX_VS = /* glsl */`
attribute vec3 iPos, iHalf; attribute vec4 iData; uniform float uMir;
varying vec3 vL, vW; flat varying vec3 vN, vH; flat varying vec4 vD; flat varying float vGrow;
${GLSL}${GONE}
void main(){
  vD = iData; vGrow = gone(iPos, iData.y > 2.5 && iData.y < 3.5 ? 1. : 0.); if(vGrow < 0. || (iData.y > 5.5 && iData.y < 6.5)){ gl_Position = vec4(2.,2.,2.,1.); return; } // cars have a better body, see cars.js
  vH = iHalf; vN = normal; vL = position*2.*iHalf;
  vec3 c = iPos;
  if(iData.y > 6.5){ if(iHalf.z > iHalf.x) c.z += uWT*iData.z; else c.x += uWT*iData.z; }
  if(iData.y > 2.5 && iData.y < 3.5) c.y += sin(uWT*.25+iData.x*40.)*.0;
  vec3 o = c-uCamT; o.xz = mod(o.xz+TILE*.5, TILE)-TILE*.5; o.y = c.y-uCam.y;
  if(iData.y > 6.5 && iPos.y < 20. && length(o.xz) < mix(178.,116.,uEco)){ gl_Position = vec4(2.,2.,2.,1.); return; } // real cars take over from streaks of light up close
  vec3 w = uCam+o+vL; w.y *= uMir; vW = w;
  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.);
}`;
export const BOX_FS = /* glsl */`
varying vec3 vL, vW; flat varying vec3 vN, vH; flat varying vec4 vD;
#ifdef CHUNK
flat varying vec3 vWN; varying float vOut, vAge;
#else
flat varying float vGrow;
#endif
 uniform float uMir; uniform vec4 uBossA[8], uBossB[8];
${GLSL}${ART}${DIGITS}
float band(float x, float a, float b, float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
void main(){
  vec3 n = vN, wn = n, wp = vW, V = wp-uCam; float dist = length(V); V /= dist;
#ifdef CHUNK
  wn = normalize(vWN); if(!gl_FrontFacing) wn = -wn;
#else
  if(wp.y*uMir > vGrow) discard;
#endif
  float seed = vD.x, kind = vD.y; vec3 col = vec3(0.);
  vec3 L = vL;
  if(uMir < 0.){ // ripple the mirrored city as if seen through wet asphalt
    float t = uCam.y/(uCam.y-wp.y); vec2 g = (uCam+(wp-uCam)*t).xz;
    float r = vnoise(g*vec2(2.3,.8)+vec2(0.,uWT*.7))-.5; L += r*vec3(.9,3.4,.9)*min(1.,-wp.y*.08+.15);
    V.y = -V.y;
  }
  float h0 = L.y+vH.y;                       // metres above this box's base
  bool side = abs(n.y) < .5;
  vec2 uv = side ? vec2(abs(n.x)>.5 ? L.z : L.x, h0) : L.xz;
  vec2 hf = side ? vec2(abs(n.x)>.5 ? vH.z : vH.x, vH.y*2.) : vH.xz;
  float aa = max(dist*.0011, .012);
  float sun = max(dot(wn, uSun), 0.); vec3 F = fill(wn), S = uSunC*sun;
  // distance to this face's outline
  float ex = hf.x-abs(uv.x), ey = side ? min(uv.y, hf.y-uv.y) : hf.y-abs(uv.y), edge = min(ex, ey);

#ifdef CHUNK
  if(vOut < .5){ // torn inside: floor slabs, dark rooms, and heat in the cracks
    float fl = fract(vL.y/3.5+.5*seed), slab = smoothstep(.13,.09,fl)+smoothstep(.95,.99,fl), g = vnoise(vL.xz*1.3+vL.y*.9)*.6+vnoise(vL.xy*4.1+vL.z*3.)*.4; vec2 rm = floor(vec2(vL.x+vL.z*.7,vL.y)/3.5); col = mix(vec3(.050,.046,.044),vec3(.36,.34,.315),max(slab,.18+.34*g))*(.5+.6*g)*(F*1.25+S*.5+.03); col += vec3(1.,.62,.30)*step(.86,h21(rm+seed*9.))*(1.-slab)*.22; col += vec3(1.,.30,.07)*smoothstep(.022,.0,abs(vnoise(vL.xy*.55+vL.z*.5)-.5))*exp(-floor(vAge)*.05)*.8*(1.-slab); } else
#endif
  if(kind < .5 || (kind > 2.5 && kind < 3.5)){
    if(side){
      float st = floor(fract(seed*7.31)*4.);
      vec2 cell = st<1. ? vec2(3.1,3.5) : st<2. ? vec2(6.4,3.5) : st<3. ? vec2(1.7,4.1) : vec2(4.4,7.);
      vec2 q = uv/cell; vec2 id = floor(q), f = fract(q); vec2 w = aa/cell*1.6;
      vec4 wb = st<1. ? vec4(.16,.84,.22,.86) : st<2. ? vec4(.02,.98,.30,.86) : st<3. ? vec4(.22,.80,.06,.95) : vec4(.10,.90,.08,.92);
      float win = band(f.x,wb.x,wb.y,w.x)*band(f.y,wb.z,wb.w,w.y); vec2 wq = (f-wb.xz)/(wb.yw-wb.xz); float near_ = 1.-smoothstep(45.,110.,dist);
      // how the front is put together: a pier every few bays, floors for machines, and a crown
      float big = step(9.,vH.y), pier = big*step(mod(id.x+floor(seed*90.),floor(3.+fract(seed*3.17)*4.)),.5), mech = big*step(mod(id.y+floor(seed*50.),floor(8.+fract(seed*11.3)*7.)),.5)*step(12.,h0), crown = big*step(hf.y-uv.y,3.3);
      float far = smoothstep(.25,1.1,max(w.x,w.y)); win = mix(win, .5, far)*(1.-max(pier,max(mech,crown)));
      float r = h21(id+seed*91.+(abs(n.x)>.5?17.:0.)+n.x+n.z*3.);
      float litP = mix(.05,.20,h11(seed*13.7)); litP *= mix(1.,1.8,exp(-h0*.05));
      float lit = step(1.-litP, r)*step(1.2,uv.y);
      lit *= step(.03, h11(r*77.+floor(uTime*3.+r*9.)*step(.985,r)));  // a few flicker
      lit = mix(lit, litP, far);
      // slate, sage, sandstone, clay, lime plaster: weathered, and streaked by rain
      float mt = h11(seed*5.1)*5.; vec3 alb = mt<1.?vec3(.25,.31,.34):mt<2.?vec3(.29,.35,.28):mt<3.?vec3(.46,.38,.28):mt<4.?vec3(.42,.26,.20):vec3(.43,.43,.39);
      alb *= .72+.45*vnoise(uv*vec2(.42,.09)+seed*40.);
      vec3 wall = alb*(F*.74+S*.34*(1.-.4*win)), dc = dcol(vD.w);
      wall *= mix(1., 1.16-.42*step(.42,abs(f.x-.5)), pier*(1.-far)); if(mech > .5) wall *= mix(.50, .28+.5*step(.5,fract(uv.y*2.1)), 1.-smoothstep(60.,170.,dist));
      if(crown > .5){ float fin = abs(fract(uv.x/1.6)-.5), cy = hf.y-uv.y; wall = wall*mix(.8,.55+.75*smoothstep(.12,.2,fin),1.-smoothstep(70.,190.,dist))+neon(seed*3.7)*exp(-abs(cy-3.1)*1.6)*.34; }
      wall += dc*mech*smoothstep(.10+aa,.03,abs(f.y*cell.y-.18))*.55;
      if(near_ > .01 && win < .99){ // sills catch the light, rain runs down below them, and small machines hang here and there
        float un = wb.z*cell.y-f.y*cell.y, in_x = step(wb.x-.03,f.x)*step(f.x,wb.y+.03); wall *= 1.+near_*in_x*(.55*smoothstep(.10,.06,abs(un-.06))-.28*step(.12,un)*smoothstep(1.1,.12,un)*vnoise(uv*vec2(5.,.6)+seed*9.));
        if(st < 1. && h21(id*1.7+seed*23.) > .80 && dist < 90.){ vec2 b = (f-vec2(.5,.115))*cell; if(abs(b.x) < .62 && abs(b.y) < .34){ float fan = length(b-vec2(-.18,0.)); wall = vec3(.34,.35,.34)*(F*.8+S*.3)*(.55+.45*smoothstep(.30,.27,abs(b.y)))*(fan<.25 ? .30+.25*step(.5,fract(atan(b.y,b.x+.18)*1.273+uTime*1.5)) : 1.); } else if(abs(b.x) < .62 && b.y < 0. && b.y > -.7) wall *= .62; }
      }
      // each pane leans a little differently, so the eclipse shatters across the glass
      vec3 pn = normalize(wn+vec3(h11(r*31.)-.5, (h11(r*57.)-.5)*.6, h11(r*83.)-.5)*.055*(1.-far));
      vec3 rf = reflect(V, pn); float fr = mix(.24,.10,uAlarm)+.76*pow(1.-max(dot(-V,pn),0.),4.);
      vec3 glass = skyLite(rf)*fr*1.35;
      vec3 lamp = alarmed(h11(r*19.) < .4 ? vec3(.36,.72,1.) : h11(r*19.) < .75 ? vec3(.72,.44,1.) : h11(r*19.) < .9 ? vec3(1.,.40,.84) : vec3(1.,.82,.62))*(.30+.75*h11(r*41.));
      lamp = mix(lamp, dcol(vD.w)*(.35+.8*h11(r*47.)), step(h11(r*29.), .20));
      lamp *= mix(.35,1.,f.y);
      float room = h11(r*63.);           // blinds, half-drawn shades, clutter on the sill
      lamp *= mix(1., mix(.30,1.,step(fract(f.y*9.),.62)), step(.62,room)*near_);
      lamp *= mix(1., step(f.y, .35+.6*h11(r*7.))*.85+.15, step(room,.30));
      lamp *= mix(1., .12, step(f.y, .30+.16*h21(vec2(floor(f.x*7.),r*50.)))*near_);
      glass *= mix(1., (.40+.60*smoothstep(0.,.16,1.-wq.y))*(.65+.35*smoothstep(0.,.09,wq.x)), near_); // the glass sits deep in the wall
      if(lit > .5 && near_ > .02 && win > .5){ // a room behind it, with depth
        vec3 tx = abs(n.x)>.5 ? vec3(0.,0.,1.) : vec3(1.,0.,0.), dv = vec3(dot(V,tx),V.y,max(-dot(V,n),.02)), sz = vec3(cell.x,cell.y,3.2+2.*room), p = vec3(f*cell,0.); vec3 tt = (mix(vec3(0.),sz,step(0.,dv))-p)/(dv+sign(dv)*1e-4+1e-5); float tm = min(tt.x,min(tt.y,tt.z)); vec3 h = p+dv*tm;
        float s = tm==tt.y ? (dv.y>0. ? 1.25-.5*step(.18,abs(h.x/sz.x-.5)) : .26) : tm==tt.z ? .62+.25*h.y/sz.y : .46; if(tm==tt.z){ vec2 b = h.xy/sz.xy; float k = h11(r*91.); s *= b.y < .16+.30*h21(vec2(floor(b.x*6.),r*37.)) ? .30 : 1.; s *= 1.-.55*step(abs(b.x-k),.10)*step(abs(b.y-.60),.13); s *= 1.-.9*step(.55,k)*step(length((b-vec2(.25+.5*k,.36))*vec2(1.,.55)*sz.x*.32),.12); }
        lamp *= mix(1., s*1.5*(1.-.09*h.z), near_); }
      win *= 1.-near_*(1.-lit*.4)*(st<1. ? smoothstep(.026,.014,abs(wq.x-.5)) : st>2.5 ? max(smoothstep(.018,.010,abs(fract(wq.x*3.)-.5)*.333-.0),smoothstep(.016,.009,abs(wq.y-.62))) : st<2. ? smoothstep(.05,.03,abs(fract(wq.x*3.)-.5)) : 0.);
      col = mix(wall, glass, win) + lamp*lit*win*.85;
      if(vH.y > 13. && kind < .5 && h11(seed*19.) > .66){ float run = .45+.9*pow(max(0.,sin(uv.y*.06-uTime*1.3+seed*40.)),12.); col += neon(seed*3.7+.2)*smoothstep(.10+aa,.02,abs(ex-.42))*run*.8; } // a tube of light up the corner
      col += dcol(vD.w)*alb*exp(-h0*.16)*.13;                          // street glow climbing the walls
      if(vH.y>5.) col += neon(seed*3.7)*smoothstep(.20+aa,.05,hf.y-uv.y)*.60*step(.45,h11(seed*3.3));
      // green things take the walls back: hanging from the roof line, creeping up from the pavement
      float gr = kind>2.5 ? 1. : step(h11(seed*8.7), vD.w>.5&&vD.w<1.5 ? .85 : .30);
      float ivyD = mix(270.,120.,uEco); if(gr>.5 && dist<ivyD && (uv.y>hf.y-26. || h0<9.)){ vec2 iv = uv+seed*70.+n.xz*31.; float a = vnoise(iv*vec2(.42,.07)), dT = hf.y-uv.y, reach = kind>2.5 ? 5. : 9.+16.*h11(seed*3.9);
        float g = max(a*1.45-dT/reach, a*1.35-h0/7.-.25); float lf = vnoise(iv*vec2(3.1,3.7)), l2 = near_>.01 ? vnoise(iv*13.) : .5; float m = smoothstep(.40-.12*far-aa,.46+.12*far+aa, g+(lf-.5)*.55);
        vec3 leaf = mix(vec3(.10,.19,.10), vec3(.30,.40,.15), l2*.7+lf*.3)*(F*.85+S*.45)*(.55+.6*l2); leaf += step(.80,l2)*step(.62,lf)*near_*vec3(.55,.38,.42)*F*1.5; col = mix(col, leaf, m*smoothstep(ivyD,ivyD*.8,dist)); }
    } else {
      float p = vnoise(L.xz*.22+seed*50.); float wet = smoothstep(.45,.62,p);
      vec3 rf = reflect(V, vec3(0.,n.y,0.)); float fr = mix(.06,.75,wet)*(.12+.88*pow(1.-max(-V.y*n.y,0.),3.));
      col = vec3(.20,.205,.20)*(.7+.6*p)*(F*.7+S*.3)+skyLite(rf)*fr*(.5+.5*uRainK);
      bool grass = n.y>.5 && (kind>2.5 || h11(seed*6.1) < (vD.w>.5&&vD.w<1.5 ? .75 : .34));
      if(grass){ float g1 = dist<mix(260.,130.,uEco) ? vnoise(L.xz*1.7+seed*9.) : .5, g2 = dist<mix(70.,30.,uEco) ? vnoise(L.xz*11.) : .5; vec3 gc = mix(vec3(.13,.22,.10), vec3(.40,.46,.18), g1*.6+g2*.4)*(F*.9+S*.45)*(.7+.5*g2); gc += step(.86,g2)*step(.45,g1)*mix(vec3(.9,.85,.7),vec3(.95,.55,.65),h11(floor(L.x*2.)+seed))*F*1.4; col = mix(col, gc, smoothstep(.45,.75,edge+(g1-.5)*.8)); }
      col += neon(seed*3.7)*smoothstep(.16+aa,.04,abs(edge-.22))*.26;
      if(!grass && n.y > .5 && min(hf.x,hf.y) > 9. && h11(seed*4.7) > .55){ float d = length(L.xz), pa = smoothstep(.22+aa,.08,abs(d-6.4))+step(abs(abs(L.x)-1.7),.32)*step(abs(L.z),2.8)+step(abs(L.z),.32)*step(abs(L.x),1.7); col = mix(col, vec3(.62,.60,.54)*(F*.8+S*.3), min(pa,1.)*.7*(.6+.4*p)); col += vec3(1.,.55,.25)*smoothstep(.3,.1,abs(d-7.4))*step(.86,fract(atan(L.z,L.x)*1.9099))*(.5+.5*sin(uTime*3.)); } // a landing circle
      if(!grass){ vec2 g = abs(fract(L.xz/5.)-.5); col *= 1.-.5*smoothstep(.485,.5,max(g.x,g.y))*(1.-smoothstep(40.,120.,dist)); }
    }
    if(kind > 2.5) col += vec3(.62,.93,1.)*smoothstep(.10+aa,.02,edge)*.55;
  } else if(kind < 1.5){
    col = mix(vec3(.24,.26,.27),vec3(.36,.32,.27),h11(seed*9.))*(F*.62+S*.30)+skyLite(reflect(V,n))*.06;
    if(side) col *= .75+.25*step(.5,fract(uv.y*2.2));
    if(vD.z > .5) col += vec3(1.,.25,.16)*step(vH.y*2.-.9, h0)*(2.2*smoothstep(.4,.6,abs(fract(uTime*.35+seed)*2.-1.)));
  } else if(kind < 2.5){
    // signs: an invented glyph script, never real text
    float s = 1.15; vec2 q = vec2(uv.x+hf.x, uv.y)/s; vec2 id = floor(q); vec2 sub = floor(fract(q)*5.);
    float on = step(.42, h21(sub+id*13.+seed*37.))*step(.5,sub.x)*step(.5,sub.y);
    on *= step(.22, h21(id*3.+seed*11.));
    float scan = .75+.25*sin(uv.y*22.-uTime*6.), slip = step(.96, h11(floor(uTime*8.)+floor(uv.y*1.5)+seed*99.));
    float fd = smoothstep(150.,40.,dist); on = mix(.42, on, fd);
    vec3 c = neon(seed*7.3);
    if(h11(seed*23.) < .58 && hf.x > 1.4){ vec2 a = vec2(q.x*s/(hf.x*2.), uv.y/(hf.x*2.)); col = art(a, hf.y/(hf.x*2.), seed, c, uTime+seed*50.)*(.80+.10*scan)*step(.22,edge)*(1.-slip*.4); }
    else col = c*(on*1.15*scan+.035)*(1.-slip*.8);
    col += c*smoothstep(.14,.05,abs(edge-.12))*.8;
    if(!side || (vH.x<vH.z ? abs(n.x)<.5 : abs(n.z)<.5)) col = vec3(.01);
  } else if(kind < 4.5){
    vec3 rf = reflect(V, n); float p = side ? .5 : vnoise(wp.xz*.35);
    col = vec3(.21,.22,.22)*(.8+.4*p)*(F*.62+S*.3) + skyLite(rf)*mix(.06,.5,smoothstep(.4,.65,p))*(.12+.88*pow(1.-abs(dot(V,n)),3.));
    if(side) col += neon(seed*2.3+.1)*smoothstep(.10+aa,.02,abs(hf.y-uv.y-.3))*(.55+.5*smoothstep(.80,1.,sin(uv.x*.12-uTime*1.1)));
    else { vec2 g = abs(fract(L.xz/4.)-.5); col += dcol(vD.w)*smoothstep(.5-aa*.6-.006,.5,max(g.x,g.y))*.07*(1.-smoothstep(50.,140.,dist)); }
  } else if(kind < 5.5){
    // the spire and its pylons: polished black with a slow red pulse running upward
    vec3 rf = reflect(V, n); col = skyLite(rf)*(.10+.9*pow(1.-abs(dot(V,n)),3.))*.9+vec3(.030,.034,.040)*F*4.;
    if(side){ float f = abs(fract(uv.x/3.5+.5)-.5); float pulse = .25+1.4*pow(max(0.,sin(wp.y*.045-uTime*1.4)),10.);
      col += alarmed(vec3(.70,.62,1.))*smoothstep(.035+aa*.4,.0,f)*pulse*(1.-smoothstep(200.,420.,dist)*.5); }
    col += alarmed(vec3(.70,.62,1.))*smoothstep(.12+aa,.02,edge)*.6;
  } else if(kind < 6.5){
    vec3 rf = reflect(V, n); float pc = h11(seed*31.)*4.; col = (pc<1.?vec3(.10,.14,.15):pc<2.?vec3(.34,.33,.30):pc<3.?vec3(.13,.20,.17):vec3(.30,.17,.13))*(F*.7+S*.3)+skyLite(rf)*(.12+.88*pow(1.-abs(dot(V,n)),3.))*.8;
    if(side && vD.z<.5 && min(vH.x,vH.z)>hf.x-.05 && uv.y>.40 && uv.y<.58) col += (n.x+n.z>0. ? vec3(1.,.05,.03)*1.6 : vec3(1.,.8,.66)*.5)*step(.35,seed);
  } else col = vD.z>0. ? vec3(1.9,.34,.24) : vec3(1.5,1.22,.92);

  // the blade / explosion light
  if(uLight.w > 0.){ vec3 l = uLight.xyz-wp; float q = dot(l,l); col += vec3(.60,.90,1.)*uLight.w*max(dot(n,l)/sqrt(q),0.)/(1.+q*.25)*.35; }

  // unrendered city: bare wireframe
  float rim, b = broken(vec3(wp.x, abs(wp.y), wp.z), rim);
  float pd = distance(wp, uPulse.xyz), pw = uPulse.w; // the reveal wave of slow motion
  float wave = pw>0. ? smoothstep(5.,0.,abs(pd-pw)) : 0.; float in_ = uFocus*step(pd,pw)*exp(-pd*.012);
  if(b+wave+in_+rim > .002){
    vec2 g = abs(fract(uv/4.+(side?vec2(0.):vec2(.0)))-.5); float ln = smoothstep(.5-aa*.35-.010,.5,max(g.x,g.y));
    float wf = max(ln*.42, smoothstep(.10+aa,.0,edge)*1.1);
    vec3 ice = vec3(.56,.90,1.);
    if(b>.5) col = col*.10 + ice*wf*(.55+.45*sin(wp.y*.2-uTime*2.)*.5);
    col += ice*(wf*(in_*.55+wave*2.2)+wave*.05) + mix(vec3(1.,.2,.1),ice,b)*rim*.9;
  }
  col = fogged(col, wp);
#ifdef CHUNK
  { float e = fract(vAge); if(vAge < 0.) e = 1.; } 
#else
  if(vGrow < 1e5){ float gk = smoothstep(16.,0.,vGrow-wp.y*uMir); if(gk > .001){ vec2 cq = uv/vec2(1.6,2.25), ci = floor(cq); float r = h21(ci+seed*31.); if(step(r,gk*1.5) > .5){ float dg = digit(cq,ci,r,aa*.55); if(dg < .3 && gk > .55+.4*r) discard; vec3 dc = mix(vec3(.62,.90,1.),vec3(1.,.90,.70),step(.7,r)); col = col*.15+dc*dg*(.4+1.2*gk); } col += vec3(.62,.90,1.)*smoothstep(.9,.0,vGrow-wp.y*uMir)*1.6; } }
#endif
  // where the giant pushes through a wall, the wall turns into numbers too
  if(uBossA[0].w > 0.){ vec2 bq = wp.xz-uBossA[0].xz; if(dot(bq,bq) < 30000.){ float bd = 99.; for(int i=0;i<8;i++){ vec3 A = uBossA[i].xyz, D = uBossB[i].xyz-A, q = wp-A; float t = clamp(dot(q,D)/max(dot(D,D),.01),0.,1.); bd = min(bd, length(q-D*t)-uBossB[i].w); }
    float k = smoothstep(10.,0.,bd); if(k > .001){ vec2 cq = uv/vec2(1.6,2.25), ci = floor(cq); float r = h21(ci+seed*31.), on = step(r,k*1.2), dg = digit(cq,ci,r,aa*.55); vec3 dc = numCol(r,0.); col = mix(col, col*.22+dc*dg*(.5+1.5*k), on)+dc*smoothstep(1.4,.0,abs(bd))*.9; } } }
  gl_FragColor = vec4(col, 1.);
}`;

const SKY_FS = /* glsl */`
varying vec3 vDir;
${GLSL}
void main(){
  vec3 d = normalize(vDir); vec3 c = skyLite(d);
  float ang = acos(clamp(dot(d,uSun),-1.,1.)), R = .135;
  vec3 rgt = normalize(cross(uSun,vec3(0,1,0))), up = cross(rgt,uSun); float th = atan(dot(d,up),dot(d,rgt));
  // clouds: long torn bands
  if(d.y > 0.){
    vec2 p = d.xz/(d.y+.16); float n = vnoise(p*vec2(1.1,3.4)+uTime*.012)*.62+vnoise(p*vec2(2.7,8.)-uTime*.02)*.38;
    float k = smoothstep(.46,.86,n)*smoothstep(.0,.12,d.y); float near = exp(-max(ang-R,0.)*3.2);
    vec3 calm = mix(uHaz*1.30+uGlo*.10, uSunC*.62+uHaz*.4, near*.9)*(1.-uFocus*.5);
    c = mix(c, mix(calm, c*.25+uSunC*near*.42*(1.-uFocus*.7), uAlarm), k*mix(.55,.85,uAlarm));
    vec2 sg = vec2(atan(d.x,-d.z)*60., d.y*70.), si = floor(sg), sf = fract(sg)-.5; float st = h21(si); c += vec3(.75,.85,1.)*step(.965,st)*smoothstep(.16,.02,length(sf-(vec2(h11(st*91.),h11(st*53.))-.5)*.6))*smoothstep(.22,.60,d.y)*(1.-k)*(.35+.25*sin(uTime*1.5+st*200.));
  }
  // the eclipse
  float ray = .62+.38*vnoise(vec2(th*5.,uTime*.10))*1.3; vec3 hot = mix(uSunC*.75+vec3(.28), vec3(.75,.95,1.), uFocus);
  float o = ang-R; float cor = exp(-max(o,0.)*60.)*1.5+exp(-max(o,0.)*10.)*.20*ray;
  c += hot*cor*step(0.,o); c += hot*exp(-abs(o)*420.)*2.6*(.45+.55*ray); c = mix(c, uZen*.30*(1.-uAlarm), 1.-smoothstep(-.004,.0005,o));
  // squares of sky that failed to load
  vec2 g = vec2(atan(d.x,-d.z)*9., d.y*13.), id = floor(g), f = fract(g);
  float miss = step(.986-uFocus*.05, h21(id+floor(uTime*.12)*7.))*step(.09,d.y)*step(R+.06,ang);
  if(miss>.5){ float ln = step(.965,max(abs(f.x-.5),abs(f.y-.5))*2.); vec2 s = abs(fract(f*4.)-.5); c = c*.12+vec3(.56,.90,1.)*(ln*.75+smoothstep(.46,.5,max(s.x,s.y))*.10); }
  gl_FragColor = vec4(c,1.);
}`;

const GROUND_FS = /* glsl */`
varying vec3 vW; uniform float uRefl;
${GLSL}
void main(){
  vec3 wp = vW, V = wp-uCam; float dist = length(V); V /= dist;
  vec2 t = wp.xz-uCam.xz+uCamT.xz;                              // tile space
  vec2 c = mod(t+40.,80.)-40.;                                  // 0 = middle of a street
  float aa = dist*.0012+.01, cx = abs(c.x), cz = abs(c.y);
  float road = 1.-step(11.,min(cx,cz));
  float n = vnoise(wp.xz*.16)*.6+vnoise(wp.xz*.71)*.4, wet = smoothstep(.36,.60,n);
  vec3 F = fill(vec3(0.,1.,0.)); vec3 col = vec3(.115,.120,.125)*(.6+.8*vnoise(wp.xz*2.4))*F; float D = district(t); bool green = D>.5&&D<1.5;
  float dash = step(.5,fract((cx<cz?t.y:t.x)/7.)), mid = min(cx,cz);
  float cross_ = step(cx,11.)*step(cz,11.);
  col += vec3(.75,.68,.50)*F*smoothstep(.09+aa,.05,abs(mid-.0))*dash*road*(1.-cross_);
  float side_ = step(7.12,mid)*step(mid,11.2)*(1.-step(7.12,cx)*step(cx,11.2)*0.); vec2 pv = abs(fract(t/1.25)-.5); float near_ = 1.-smoothstep(30.,80.,dist);
  float wt = canal(t,c), byWater = 1.-step(11.,min(abs(mod(t.x-240.+TILE*.5,TILE)-TILE*.5),abs(mod(t.y-640.+TILE*.5,TILE)-TILE*.5)));
  float joint = smoothstep(.44,.49,max(pv.x,pv.y))*near_; vec3 pave = mix(vec3(.26,.27,.27),vec3(.38,.34,.28),h21(floor(t/1.25)+3.))*(.8+.4*h21(floor(t/1.25)))*F;
  pave = mix(pave*(1.-.5*joint), vec3(.13,.21,.09)*F, (green||byWater>.5 ? 1. : .0)*max(joint*.8, step(mid,8.35)*step(.25,vnoise(t*.5))*(1.-step(cx,11.)*step(cz,11.))));
  if(side_*(green||byWater>.5?1.:0.)*step(mid,8.4)>.5 && dist<60.) pave *= .6+.9*vnoise(t*9.);
  col = mix(col, pave, side_);
  // street lamps stand on a regular grid, so their pools of light can be painted here for free
  vec3 lc = dcol(D); vec2 l1 = vec2(6.1,24.), l2 = vec2(-6.1,-24.); vec2 e1 = c-l1, e2 = c-l2, e3 = c.yx-l1, e4 = c.yx-l2;
  float pool = exp(-dot(e1,e1)*.045)+exp(-dot(e2,e2)*.045)+exp(-dot(e3,e3)*.045)+exp(-dot(e4,e4)*.045);
  col += lc*pool*(.035+.055*vnoise(wp.xz*3.1))*(.55+wet)*(1.-wt);
  float run_ = cx<cz ? t.y : t.x; col += lc*(.10+1.1*pow(max(0.,1.-fract(run_/60.-uTime*.22*(c.x+c.y>0.?1.:-1.))*7.),2.))*smoothstep(.08+aa,.04,abs(mid-7.06))*(1.-step(cx,7.)*step(cz,7.))*step(7.,max(cx,cz));
  float zebra = step(.5,fract((cx<cz?t.x:t.y)/1.6))*step(12.,max(cx,cz))*step(max(cx,cz),15.)*step(mid,6.8);
  col += vec3(.50,.50,.46)*F*zebra*(1.-smoothstep(60.,160.,dist))*(1.-wt);
  wet *= .55+.45*uRainK; float fr = .16+.84*pow(1.-max(-V.y,0.),4.);
  float mir = clamp(fr*mix(.35,1.,wet),0.,1.);
  if(wt > .5){ // the canals: slow green water, lily pads, koi underneath
    float w1 = vnoise(t*vec2(.55,.55)+vec2(uWT*.22,uWT*.13)), w2 = vnoise(t*2.3-vec2(uWT*.5,-uWT*.35)); col = mix(vec3(.035,.15,.15),vec3(.10,.30,.25),w1*.7+w2*.3)*F*1.15; col += vec3(.5,.75,.7)*F*smoothstep(.12,.0,abs(w1*.6+w2*.4-.5)-.012)*.22*(1.-smoothstep(40.,130.,dist));
    if(dist < 75.){ vec2 fq = t/6.5+vec2(uWT*.020,0.), fi = floor(fq); float fh = h21(fi+5.); if(fh > .30){ float fa = fh*40.+uWT*.35*(fh>.65?1.:-1.); vec2 fp = (fract(fq)-.5)*6.5-vec2(cos(fa),sin(fa))*1.25; vec2 dr = vec2(-sin(fa),cos(fa))*(fh>.65?1.:-1.); vec2 lp = vec2(dot(fp,dr),dot(fp,vec2(-dr.y,dr.x)))*.85; lp.y += sin(lp.x*4.-uWT*5.)*.07; float body = smoothstep(.04,-.04,length(lp*vec2(1.,2.9))-.62)+smoothstep(.04,-.04,abs(lp.y)-max(0.,(-lp.x-.45)*.75))*step(-1.05,lp.x)*step(lp.x,-.45); col = mix(col, mix(vec3(.95,.40,.16),vec3(.92,.88,.80),step(.5,vnoise(lp*3.5+fh*50.)))*(F*1.9+.05), clamp(body,0.,1.)*.80); }
      vec2 lq = t/2.1, li = floor(lq); float lh = h21(li+17.); vec2 lp2 = fract(lq)-.5-(vec2(h11(lh*31.),h11(lh*57.))-.5)*.4; float lr = length(lp2), la = atan(lp2.y,lp2.x); float pad = step(.62,lh)*step(2.6,mid)*step(lr,.16+.12*h11(lh*9.))*step(.28,abs(la-lh*5.+2.)); if(pad>.5){ col = mix(vec3(.20,.36,.17),vec3(.34,.47,.20),smoothstep(.0,.25,lr))*(F*1.1); if(lh>.86 && lr<.075) col = vec3(1.,.62,.70)*(F*2.2+.05); mir = -1.; } }
    mir = mir < 0. ? .06 : clamp(.22+.70*pow(1.-max(-V.y,0.),3.)+(w2-.5)*.16,0.,.92); wet = 1.;
  }
  { vec2 kk = abs(mod(t-vec2(240.,640.)+TILE*.5,TILE)-TILE*.5); float lip = min(kk.x,kk.y); if(byWater>.5 && wt<.5 && lip<7. && lip>6.4) col = vec3(.44,.40,.34)*F*(.8+.3*vnoise(t*3.)); }
  vec3 rf = vec3(V.x,-V.y,V.z);
  if(uRefl < .5) col += skyLite(rf)*mir*.75;                    // low quality: reflect only the sky
  // rain rings
  vec2 rp = wp.xz*3.4, ri = floor(rp), rq = fract(rp)-.5; float ph = fract(uWT*1.3+h21(ri)); float rr = length(rq);
  if(uRainK > .02) col += (uHaz*1.6+uGlo*.5)*smoothstep(.07,.0,abs(rr-ph*.42))*(1.-ph)*wet*step(1.-.55*uRainK,h21(ri+7.))*(1.-smoothstep(9.,24.,dist))*.6;
  if(uLight.w > 0.){ vec3 l = uLight.xyz-wp; float q = dot(l,l); col += vec3(.60,.90,1.)*uLight.w*(l.y/sqrt(q))/(1.+q*.25)*(.25+wet*.5); }
  float rim, b = broken(wp, rim); float pd = distance(wp,uPulse.xyz), pw = uPulse.w;
  float wave = pw>0. ? smoothstep(5.,0.,abs(pd-pw)) : 0., in_ = uFocus*step(pd,pw)*exp(-pd*.012);
  vec2 g = abs(fract(t/4.)-.5); float ln = smoothstep(.5-aa*.3-.010,.5,max(g.x,g.y)); vec3 ice = vec3(.56,.90,1.);
  if(b>.5) col = col*.1+ice*ln*.42;
  col += ice*(ln*(in_*.32+wave*1.6)+wave*.05)+ice*rim*.8;
  float a = uRefl > .5 ? 1.-mir*.80*(1.-b*.6) : 1.;
  float fd = 1.-exp(-pow(dist*.0052,1.45)); a = max(a, smoothstep(.55,.98,max(fd,smoothstep(320.,440.,dist))));
  gl_FragColor = vec4(fogged(col,wp), a);
}`;

export const world = {};
export function buildWorld(scene) {
  const geo = new T.InstancedBufferGeometry(), src = new T.BoxGeometry(1, 1, 1);
  geo.index = src.index; geo.setAttribute('position', src.attributes.position); geo.setAttribute('normal', src.attributes.normal);
  const n = boxes.length, p = new Float32Array(n * 3), h = new Float32Array(n * 3), d = new Float32Array(n * 4);
  boxes.forEach((b, i) => { p.set([b.x, b.y, b.z], i * 3); h.set([b.hx, b.hy, b.hz], i * 3); d.set([b.seed, b.kind, b.extra || 0, district(b.x, b.z)], i * 4); });
  geo.setAttribute('iPos', new T.InstancedBufferAttribute(p, 3)); geo.setAttribute('iHalf', new T.InstancedBufferAttribute(h, 3)); geo.setAttribute('iData', new T.InstancedBufferAttribute(d, 4));
  geo.instanceCount = n;
  const mk = (mir) => { const m = new T.Mesh(geo, new T.ShaderMaterial({ vertexShader: BOX_VS, fragmentShader: BOX_FS, uniforms: { ...U, uMir: { value: mir } }, side: mir < 0 ? T.BackSide : T.FrontSide })); m.frustumCulled = false; scene.add(m); return m; };
  world.city = mk(1); world.city.renderOrder = 0;
  world.mirror = mk(-1); world.mirror.renderOrder = 2;

  const g = new T.PlaneGeometry(960, 960); g.rotateX(-Math.PI / 2);
  world.ground = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, uniforms: { ...U, uRefl: { value: 1 } }, fragmentShader: GROUND_FS,
    vertexShader: `varying vec3 vW; uniform vec3 uCam; void main(){ vW=position+vec3(uCam.x,0.,uCam.z); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
  })); world.ground.frustumCulled = false; world.ground.renderOrder = 4; scene.add(world.ground);

  world.sky = new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthFunc: T.LessEqualDepth, uniforms: { ...U }, fragmentShader: SKY_FS,
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
  })); world.sky.frustumCulled = false; world.sky.renderOrder = 3; scene.add(world.sky);
  G.world = world; return world;
}
export function setReflections(on) { world.mirror.visible = on; G.life?.reflect(on); world.ground.material.uniforms.uRefl.value = on ? 1 : 0; }
