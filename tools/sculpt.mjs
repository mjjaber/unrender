// Sculpting kit: smooth solids as distance functions, turned into one clean skin (surface nets) with baked soft shadows.
import * as T from '../site/vendor/three.module.js';
export { T };
export const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
const rot = (ax, ay, az) => { const e = new T.Matrix4().makeRotationFromEuler(new T.Euler(ax, ay, az)).invert().elements; return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]]; };
export const E = (cx, cy, cz, rx, ry, rz, ax = 0, ay = 0, az = 0) => { const m = ax || ay || az ? rot(ax, ay, az) : null; return (x, y, z) => { x -= cx; y -= cy; z -= cz; if (m) { const a = m[0] * x + m[1] * y + m[2] * z, b = m[3] * x + m[4] * y + m[5] * z; z = m[6] * x + m[7] * y + m[8] * z; x = a; y = b; } const a = x / rx, b = y / ry, c = z / rz, k0 = Math.sqrt(a * a + b * b + c * c), d = a / rx, e = b / ry, f = c / rz, k1 = Math.sqrt(d * d + e * e + f * f); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; }; };
/** A limb between two points with a radius at each end; sx squashes it sideways. */
export const C = (a, b, r0, r1, sx = 1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz; return (x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; const t = clamp((x * bx + y * by + z * bz) / L, 0, 1), dx = (x - bx * t) / sx, dy = y - by * t, dz = z - bz * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - lerp(r0, r1, t); }; };
export const chain = (P, sx = 1) => { const L = P.slice(1).map((q, i) => C(P[i], q, P[i][3], q[3], sx)); return (x, y, z) => { let d = 1e9; for (const f of L) d = smin(d, f(x, y, z), 1.5); return d; }; };
export const blend = (k, ...L) => (x, y, z) => { let d = L[0](x, y, z); for (let i = 1; i < L.length; i++) d = smin(d, L[i](x, y, z), k); return d; };
export const mirror = f => (x, y, z) => f(Math.abs(x), y, z);
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k); let r = 0; for (let a = 0; a < 8; a++) r += hash(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2)) * (a & 1 ? u : 1 - u) * (a >> 1 & 1 ? v : 1 - v) * (a >> 2 ? w : 1 - w); return r; };

/** Turns a solid into a mesh. box: [[min],[max]], h: cell size. attr(x,y,z,n) gives the four paint values. */
export function skin(f, box, h, attr, scene = f, aoS = 1) {
  const [A, B] = box, n = [0, 1, 2].map(i => Math.ceil((B[i] - A[i]) / h) + 1), id = (i, j, k) => i + n[0] * (j + n[1] * k), D = new Float32Array(n[0] * n[1] * n[2]).fill(1e3), S = 4;
  for (let k = 0; k < n[2]; k += S) for (let j = 0; j < n[1]; j += S) for (let i = 0; i < n[0]; i += S) { // skip blocks far from the surface
    const c = f(A[0] + (i + S / 2) * h, A[1] + (j + S / 2) * h, A[2] + (k + S / 2) * h); if (Math.abs(c) > h * S * 1.7 + 2) { if (c < 0) for (let c_ = k; c_ < Math.min(k + S, n[2]); c_++) for (let b = j; b < Math.min(j + S, n[1]); b++) for (let a = i; a < Math.min(i + S, n[0]); a++) D[id(a, b, c_)] = -1e3; continue; }
    for (let c_ = k; c_ < Math.min(k + S, n[2]); c_++) for (let b = j; b < Math.min(j + S, n[1]); b++) for (let a = i; a < Math.min(i + S, n[0]); a++) D[id(a, b, c_)] = f(A[0] + a * h, A[1] + b * h, A[2] + c_ * h); }
  const vi = new Int32Array(D.length).fill(-1), P = [], idx = [], ed = []; for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) if (!(a >> b & 1)) ed.push([a, a | 1 << b]);
  const grad = (x, y, z, e = h * .35) => { const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]; };
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = []; let m = 0; for (let a = 0; a < 8; a++) { v[a] = D[id(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))]; if (v[a] < 0) m |= 1 << a; } if (!m || m === 255) continue; let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of ed) if ((m >> a & 1) !== (m >> b & 1)) { const t = v[a] / (v[a] - v[b]); x += lerp(a & 1, b & 1, t); y += lerp(a >> 1 & 1, b >> 1 & 1, t); z += lerp(a >> 2, b >> 2, t); c++; }
    let q = [A[0] + (i + x / c) * h, A[1] + (j + y / c) * h, A[2] + (k + z / c) * h]; for (let r = 0; r < 2; r++) { const g = grad(...q), d = clamp(f(...q) / Math.max(g[3], .4), -h * .5, h * .5); q = [q[0] - g[0] * d, q[1] - g[1] * d, q[2] - g[2] * d]; } vi[id(i, j, k)] = P.length / 3; P.push(...q); }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const d0 = D[id(i, j, k)] < 0;
    for (const [o, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) { const d1 = D[id(i + o[0], j + o[1], k + o[2])] < 0; if (d0 === d1) continue; const g = (a, b) => vi[id(i - a * u[0] - b * w[0], j - a * u[1] - b * w[1], k - a * u[2] - b * w[2])], q = [g(0, 0), g(1, 0), g(1, 1), g(0, 1)]; if (q.some(v => v < 0)) continue; d0 ? idx.push(q[0], q[1], q[2], q[0], q[2], q[3]) : idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const N = [], AT = []; for (let i = 0; i < P.length; i += 3) { const p = [P[i], P[i + 1], P[i + 2]], g = grad(...p); N.push(g[0], g[1], g[2]); AT.push(...attr(...p, g, occ(scene, p, g, aoS))); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(AT, 4)); g.setIndex(idx); return g;
}
/** How much open sky a point sees: 1 open, 0 buried. */
export function occ(f, p, n, s = 1) { let o = 0, w = 1, W = 0; for (const h of [1.2, 3, 6, 11, 18]) { const H = h * s, d = f(p[0] + n[0] * H, p[1] + n[1] * H, p[2] + n[2] * H); o += clamp((H - d) / H, 0, 1) * w; W += w; w *= .82; } return clamp(1.08 - o / W * 1.25, .06, 1); }

// ---------- hard shapes: horns, claws, teeth ----------
export const paint = (g, m, w = 0, scene, s = 1) => { const n = g.attributes.position.count, a = new Float32Array(n * 4), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < n; i++) { a[i * 4] = m; a[i * 4 + 1] = scene ? occ(scene, [P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], s) : 1; a[i * 4 + 2] = typeof w === 'function' ? w(P.getX(i), P.getY(i), P.getZ(i), i) : w; } g.setAttribute('aT', new T.BufferAttribute(a, 4)); g.deleteAttribute('uv'); return g; };
/** A tapering tube through points. ridge: rings around a horn. flat squashes the section. */
export const horn = (pts, r0, r1, { n = 22, rad = 10, pw = 1, ridge = 0, rings = 14, flat = 1 } = {}) => {
  const cv = new T.CatmullRomCurve3(pts.map(p => V(...p))), fr = cv.computeFrenetFrames(n), P = [], idx = [], W = []; for (let i = 0; i <= n; i++) { const u = i / n, o = cv.getPointAt(u), r = lerp(r0, r1, u ** pw) * (1 + ridge * Math.max(0, Math.sin(u * rings * 6.283)) * (1 - u)); for (let j = 0; j <= rad; j++) { const q = j / rad * 6.2832, v = V(0, 0, 0).addScaledVector(fr.normals[i], Math.cos(q) * r).addScaledVector(fr.binormals[i], Math.sin(q) * r * flat).add(o); P.push(v.x, v.y, v.z); W.push(u); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); { const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * (rad + 1), b = a + rad, v = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } // outward?
    const o = cv.getPointAt(0), t = V(P[0], P[1], P[2]).sub(o); if (t.dot(V(N.getX(0), N.getY(0), N.getZ(0))) < 0) { for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; } g.setIndex(idx); } } g.W = W; return g; };
export const flip = g => { const q = g.clone(), P = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); } const I = [...q.index.array]; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } q.setIndex(I); return q; };
export const both = g => [g, flip(g)];
export const merge = L => { const P = [], N = [], A = [], I = []; let o = 0; for (const g of L.flat(3)) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); A.push(...g.attributes.aT.array); for (const i of g.index.array) I.push(i + o); o += g.attributes.position.count; } return { P, N, A, I }; };
/** Packs meshes small: 16-bit positions, 8-bit normals and paint. */
export function pack(parts) {
  const meta = {}, bufs = []; let off = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, at = off; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return at; };
  for (const [k, { P, N, A, I }] of Object.entries(parts)) { let s = 0; for (const v of P) s = Math.max(s, Math.abs(v)); const n = P.length / 3, p = new Int16Array(n * 4), q = new Int8Array(n * 4), a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { p[i * 4 + c] = Math.round(P[i * 3 + c] / s * 32767); q[i * 4 + c] = Math.round(clamp(N[i * 3 + c], -1, 1) * 127); } a[i * 4] = A[i * 4]; for (let c = 1; c < 4; c++) a[i * 4 + c] = Math.round(clamp(A[i * 4 + c], 0, 1) * 255); } meta[k] = { s, n, p: put(p), q: put(q), a: put(a), i: put(n > 65535 ? new Uint32Array(I) : new Uint16Array(I)), c: I.length, w: n > 65535 ? 4 : 2 }; }
  return JSON.stringify([meta, Buffer.concat(bufs).toString('base64')]);
}
