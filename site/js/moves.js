// Body language: arms and legs placed on top of the clips, and shuffled pools of moves so he rarely repeats himself.
import * as T from 'three';
import { clamp, lerp, rand } from './shared.js';
import { clips } from './rig.js';
const V3 = T.Vector3, Q = T.Quaternion, AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1), ARM = .547, LEG = .83;
const m4 = new T.Matrix4(), e1 = new T.Euler(), qa = new Q(), qb = new Q(), qc = new Q(), qd = new Q();
const ease = k => k * k * (3 - 2 * k), step = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));

/** Deals every option once before any repeats, and never the same one twice running. */
export class Bag {
  constructor(list) { this.list = list; this.left = []; this.last = null; }
  next(ok) { let c = this.left.filter(x => !ok || ok(x)); if (!c.length) { this.left = [...this.list]; c = this.left.filter(x => (!ok || ok(x)) && x !== this.last); if (!c.length) c = this.left.filter(x => !ok || ok(x)); } const x = c[Math.floor(Math.random() * c.length)]; this.left.splice(this.left.indexOf(x), 1); this.last = x; return x; }
}

// Limb targets: hands in arm lengths from the shoulder (chest frame), feet in leg lengths from the hip (pelvis frame).
// +x is his left, +y up, +z forward. spine/hipR/head are pitch, yaw, roll.
export const POSE = {
  tuck: { spine: [.75, 0, 0], head: [.35, 0, 0], LF: [.04, -.26, .42], RF: [-.04, -.32, .36], LH: [-.12, -.62, .55], RH: [.12, -.56, .6] },
  layout: { spine: [-.40, 0, 0], head: [-.40, 0, 0], LF: [.03, -.98, -.12], RF: [-.03, -.98, -.12], LH: [.78, .40, -.25], RH: [-.78, .40, -.25] },
  pike: { spine: [.80, 0, 0], head: [.1, 0, 0], LF: [.05, -.12, .97], RF: [-.05, -.18, .96], LH: [.10, -.30, .92], RH: [-.10, -.30, .92] },
  split: { spine: [-.10, .3, 0], head: [-.1, 0, 0], LF: [.05, -.42, .88], RF: [-.05, -.52, -.82], LH: [.72, .20, -.55], RH: [-.55, .35, .65] },
  stag: { spine: [-.15, 0, .1], head: [0, 0, 0], LF: [.05, -.42, .30], RF: [-.06, -.93, -.28], LH: [.80, .42, .1], RH: [-.60, -.45, -.55] },
  star: { spine: [-.12, 0, 0], head: [-.1, 0, 0], LF: [.62, -.76, 0], RF: [-.62, -.76, 0], LH: [.92, .30, .05], RH: [-.92, .30, .05] },
  scorpion: { spine: [-.70, 0, 0], head: [-.55, 0, 0], LF: [.08, -.45, -.52], RF: [-.08, -.62, -.60], LH: [.62, .72, -.1], RH: [-.62, .72, -.1], LK: [0, -1, .3], RK: [0, -1, .3] },
  wrap: { spine: [.05, 0, 0], head: [.1, 0, 0], LF: [-.05, -.97, 0], RF: [.03, -.97, .1], LH: [-.45, -.42, .42], RH: [.45, -.30, .45] },
  kneeUp: { spine: [.10, 0, 0], head: [0, 0, 0], LF: [.04, -.38, .36], RF: [-.04, -.98, -.06], LH: [.55, .55, .3], RH: [-.7, -.35, -.4] },
  dive: { spine: [-.20, 0, 0], head: [-.65, 0, 0], LF: [.06, -.98, -.1], RF: [-.04, -.86, -.25], LH: [.34, -.72, -.55], RH: [-.34, -.72, -.55] },
  sky: { spine: [-.45, 0, 0], head: [-.55, 0, 0], LF: [.32, -.72, -.42], RF: [-.32, -.72, -.42], LH: [.80, .35, .30], RH: [-.80, .35, .30] },
  slide: { hip: [0, -.60, -.05], hipR: [-.55, .25, 0], spine: [.20, -.1, 0], head: [.25, 0, 0], LF: [.05, -.35, .92], RF: [-.12, -.12, .38], LH: [.55, -.55, -.60], RH: [-.62, .30, .35] },
  // landings
  three: { hip: [0, -.52, 0], hipR: [.35, 0, 0], spine: [.62, .15, .05], head: [-.75, 0, 0], LF: [.20, -.52, .30], RF: [-.16, -.62, -.42], RH: [-.72, .55, -.42], LP: [.6, 0, -.5], RK: [-.2, -.6, .8] },
  wide: { hip: [0, -.46, 0], hipR: [.25, 0, 0], spine: [.45, -.35, 0], head: [-.4, .3, 0], LF: [.62, -.48, .20], RF: [-.55, -.50, -.10], LH: [.35, -.70, .55], RH: [-.80, .10, -.55], LK: [.7, 0, .7], RK: [-.7, 0, .7] },
  plunge: { hip: [0, -.50, .02], hipR: [.30, 0, 0], spine: [.55, 0, 0], head: [-.2, 0, 0], LF: [.16, -.54, .34], RF: [-.16, -.60, -.38], LH: [-.32, -.45, .72], RH: [.32, -.42, .74] },
  skid: { hip: [0, -.50, 0], hipR: [.10, 0, .25], spine: [.35, .2, .3], head: [-.2, -.6, 0], LF: [.90, -.30, .10], RF: [-.12, -.52, .22], RH: [-.55, .75, -.2], LK: [.2, .8, .6] },
};
const mirror = P => { const o = {}; for (const k in P) { const v = P[k], n = k === 'spine' || k === 'hipR' || k === 'head' ? k : k[0] === 'L' ? 'R' + k.slice(1) : k[0] === 'R' ? 'L' + k.slice(1) : k; o[n] = k === 'spine' || k === 'hipR' || k === 'head' ? [v[0], -v[1], -v[2]] : [-v[0], v[1], v[2]]; } return o; };
export const flipSide = P => mirror(P);

// Tricks: whole turns about each axis (x forward, y twist, z cartwheel), a lean held through the middle, and a body shape.
export const FLIPS = [
  { n: 'front tuck', x: 1, d: .52, p: 'tuck' }, { n: 'layout back', x: -1, d: .66, p: 'layout' }, { n: 'pike', x: 1, d: .60, p: 'pike' }, { n: 'webster', x: 1, d: .62, p: 'split' },
  { n: 'gainer', x: -1, d: .62, p: 'stag' }, { n: 'corkscrew', x: 1, y: 1, d: .68, p: 'wrap' }, { n: 'side aerial', z: 1, d: .60, p: 'star' }, { n: 'flash kick', x: -1, d: .60, p: 'scorpion' },
  { n: 'butterfly', y: 1, lean: [1.25, 0, 0], d: .64, p: 'split' }, { n: 'double tuck', x: 2, d: .80, p: 'tuck' }, { n: 'knee spin', y: 2, d: .62, p: 'kneeUp' }, { n: 'twisting back', x: -1, y: 1, d: .70, p: 'layout' },
  { n: 'helicopter', y: 2, lean: [1.4, 0, 0], d: .76, p: 'star' }, { n: 'cork star', x: 1, z: 1, d: .72, p: 'star' }, { n: 'late split', x: -1, d: .76, p: 'split' }, { n: 'cannonball', x: 2, y: 1, d: .84, p: 'tuck' },
];
export const DODGES = {
  f: [{ n: 'dive roll', clip: 1, d: .44 }, { n: 'knee slide', d: .42, p: 'slide', stay: 1 }, { n: 'butterfly', y: 1, lean: [1.2, 0, 0], d: .46, p: 'split' }, { n: 'spin', y: 1, lean: [0, 0, .5], d: .34, p: 'wrap' }, { n: 'webster', x: 1, d: .46, p: 'split' }],
  b: [{ n: 'back tuck', x: -1, d: .44, p: 'tuck' }, { n: 'flash kick', x: -1, d: .48, p: 'scorpion' }, { n: 'spin away', y: -1, lean: [-.35, 0, 0], d: .36, p: 'kneeUp' }, { n: 'back layout', x: -1, d: .50, p: 'layout' }],
  s: [{ n: 'cartwheel', z: 1, d: .46, p: 'star' }, { n: 'spin', y: 1, lean: [0, 0, .6], d: .34, p: 'wrap' }, { n: 'side twist', y: 1, lean: [1.1, 0, 0], d: .46, p: 'stag' }, { n: 'side flip', z: 1, d: .44, p: 'tuck' }],
};
// Sword cuts. roll tilts the plane of the cut (negative falls, positive rises); dir 1 goes right to left.
export const CUTS = [
  [{ n: 'level', roll: -.20, dir: 1 }, { n: 'falling', roll: -.80, dir: 1 }, { n: 'rising', roll: .75, dir: 1 }, { n: 'overhead', roll: -1.45, dir: 1, two: 1 }],
  [{ n: 'back level', roll: .15, dir: -1 }, { n: 'back falling', roll: .85, dir: -1 }, { n: 'back rising', roll: -.75, dir: -1 }, { n: 'thrust', thrust: 1, roll: 0, dir: 1 }, { n: 'heel kick', kick: 1, roll: .1, dir: -1, y: -1 }],
  [{ n: 'full spin', roll: 0, dir: 1, y: 1 }, { n: 'front flip chop', roll: -1.5, dir: 1, x: 1, two: 1, p: 'tuck', lift: 5 }, { n: 'cartwheel cut', roll: -.5, dir: 1, z: -1, p: 'star', lift: 4 }, { n: 'butterfly cut', roll: -.25, dir: 1, y: 1, lean: [1.1, 0, 0], p: 'split', lift: 4 }, { n: 'rising spin', roll: .7, dir: 1, y: 1, p: 'kneeUp', lift: 6 }, { n: 'low sweep', roll: .05, dir: 1, y: 1, p: 'wide' }, { n: 'back flip cut', roll: 1.35, dir: 1, x: -1, p: 'layout', lift: 5 }, { n: 'tilted spin', roll: -.6, dir: 1, y: 1, lean: [0, 0, .8], p: 'stag', lift: 3 }],
].map((l, s) => l.map(c => ({ dur: s === 2 ? .42 : .30, hit: s === 2 ? .19 : .145, spin: s === 2 ? 1 : 0, ...c })));
export const GUARDS = [{ RH: [.30, .05, .80], B: [.85, .45, .28], E: [0, .3, 1] }, { RH: [.10, -.38, .80], B: [.25, .95, .20], E: [0, 0, 1] }, { RH: [-.05, .52, .72], B: [.90, -.38, .2], E: [0, .4, 1] }, { RH: [-.35, -.45, .60], LH: [.60, .10, .72], B: [.35, .55, .75], E: [.3, -.5, .8] }];
export const RUNS = ['clip', 'ninja', 'drag', 'ready', 'low', 'plane'], SOARS = ['fist', 'dart', 'blade', 'swan'], FALLS = ['clip', 'sky', 'stag', 'kneeUp', 'dive'], HOVERS = ['clip', 'lotus', 'stag', 'lean', 'lounge'];
export const IDLES = [{ n: 'shoulder', d: 5 }, { n: 'twirl', d: 1.5 }, { n: 'perch', d: 5 }, { n: 'neck', d: 2.4 }, { n: 'look', d: 3 }, { n: 'rest', d: 5.5 }, { n: 'glitch', d: .7 }, { n: 'inspect', d: 3.2 }, { n: 'flick', d: .9 }];

const ADDITIVE = ['hip', 'hipR', 'spine', 'head'], LIMB = ['LH', 'RH', 'LF', 'RF'], POLE = { LH: 'LP', RH: 'RP', LF: 'LK', RF: 'RK' };
const REST = { LP: [.45, -.65, -.6], RP: [-.45, -.65, -.6], LK: [.12, .1, 1], RK: [-.12, .1, 1] };
const CHAIN = { LH: ['upper_armL', 'forearmL', 'handL'], RH: ['upper_armR', 'forearmR', 'handR'], LF: ['thighL', 'shinL', 'footL'], RF: ['thighR', 'shinR', 'footR'] };

/** Places limbs after the clips have played. Every channel is a critically damped spring, so moves flow into each other. */
export class Poser {
  constructor(rig) {
    this.rig = rig; this.c = {}; this.w = {}; this.bindQ = {}; const mk = () => ({ x: [0, 0, 0], v: [0, 0, 0], t: [0, 0, 0], k: 14 });
    for (const n of [...ADDITIVE, ...LIMB, ...Object.values(POLE), 'B', 'E']) this.c[n] = mk(); for (const n of [...LIMB, 'B', 'plant']) this.w[n] = { x: 0, t: 0, k: 14 };
    for (const n in REST) this.c[n].x = [...REST[n]];
    rig.skel.bones.forEach((b, i) => { this.bindQ[b.name.replace('DEF-', '')] = new Q().setFromRotationMatrix(m4.copy(rig.skel.boneInverses[i]).invert()); });
    this.fingers = { L: [], R: [] }; for (const n in rig.bones) if (/^(f_|thumb)/.test(n)) this.fingers[n.slice(-1)].push([rig.bones[n], rig.bones[n].quaternion.clone()]); this.touch = { L: 0, R: 0 }; this.hold = { L: null, R: null };
    // a closed fist from the sword clip, mirrored for the left hand, so whichever hand has the katana really holds it
    this.grip = { L: [], R: [] }; for (const t of clips.Sword_Idle.U.tracks) { const m = /(?:DEF-)?((?:f_|thumb)\w*)R\.quaternion$/.exec(t.name); if (!m) continue; const v = t.values, r = rig.bones[m[1] + 'R'], l = rig.bones[m[1] + 'L']; if (r) this.grip.R.push([r, new Q(v[0], v[1], v[2], v[3])]); if (l) this.grip.L.push([l, new Q(v[0], -v[1], -v[2], v[3])]); }
  }
  begin() { for (const n of ADDITIVE) { this.c[n].t = [0, 0, 0]; this.c[n].k = 12; } for (const n in this.w) { this.w[n].t = 0; this.w[n].k = 12; } for (const n in REST) { this.c[n].t = REST[n]; this.c[n].k = 14; } this.hold.L = this.hold.R = null; }
  /** Asks for a pose this frame. k is how hard it is pulled there, w how much of it to use. */
  want(P, k = 14, w = 1) {
    for (const n in P) { const c = this.c[n]; if (!c) continue; if (ADDITIVE.includes(n)) c.t = c.t.map((v, i) => v + P[n][i] * w); else c.t = P[n]; c.k = k; const W = this.w[n]; if (W) { if (W.x < .02) { c.x = [...P[n]]; c.v = [0, 0, 0]; } W.t = Math.max(W.t, w); W.k = k; } }
  }
  /** Pins a hand to a world point with the palm facing -normal. */
  pin(side, point, normal, fingers) { this.hold[side] = { p: point, n: normal, f: fingers }; }
  kick(n, x, y, z) { const v = this.c[n].v; v[0] += x; v[1] += y; v[2] += z; }
  spring(dt) {
    for (const n in this.c) { const c = this.c[n], k = c.k, e = Math.exp(-k * dt); for (let i = 0; i < 3; i++) { const d = c.x[i] - c.t[i], t = (c.v[i] + k * d) * dt; c.x[i] = c.t[i] + (d + t) * e; c.v[i] = (c.v[i] - k * t) * e; } }
    for (const n in this.w) { const w = this.w[n]; w.x = lerp(w.x, w.t, 1 - Math.exp(-w.k * 1.3 * dt)); if (w.x < .003 && !w.t) w.x = 0; }
    for (const s of ['L', 'R']) this.touch[s] = lerp(this.touch[s], this.hold[s] ? 1 : 0, 1 - Math.exp(-(this.hold[s] ? 16 : 20) * dt));
  }
  wq(b, o) { return o.setFromRotationMatrix(b.matrixWorld); } wp(b, o = new V3()) { return o.setFromMatrixPosition(b.matrixWorld); }
  turn(b, q) { const p = this.wq(b.parent, qc); qd.copy(p).invert().multiply(q).multiply(p); this.rig.touch(b); b.quaternion.premultiply(qd); b.updateWorldMatrix(false, false); }
  /** pitch/yaw/roll in his own frame */
  bend(b, r, k) { if (Math.abs(r[0]) + Math.abs(r[1]) + Math.abs(r[2]) < .0015) { b.updateWorldMatrix(false, false); return; } qa.setFromEuler(e1.set(r[0] * k, r[1] * k, r[2] * k, 'YXZ')); qb.copy(this.M).multiply(qa).multiply(qa.copy(this.M).invert()); this.turn(b, qb); }
  frame(n) { return this.wq(this.rig.bones[n], new Q()).multiply(qa.copy(this.bindQ[n]).invert()); }
  ik(n, T_, pole, w) {
    const [a, b, c] = CHAIN[n].map(x => this.rig.bones[x]); this.rig.touch(a); this.rig.touch(b); const q0 = a.quaternion.clone(), q1 = b.quaternion.clone(); const A = this.wp(a), Bp = this.wp(b), C = this.wp(c), la = A.distanceTo(Bp), lb = Bp.distanceTo(C), D = T_.clone().sub(A), d = clamp(D.length(), Math.abs(la - lb) + .02, la + lb - .003); D.normalize();
    const ca = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), P = pole.clone().addScaledVector(D, -pole.dot(D)); if (P.lengthSq() < 1e-5) P.set(D.y, -D.x, .01); P.normalize(); const E = A.clone().addScaledVector(D, la * ca).addScaledVector(P, la * Math.sqrt(1 - ca * ca)), goal = A.clone().addScaledVector(D, d);
    this.turn(a, new Q().setFromUnitVectors(Bp.sub(A).normalize(), E.clone().sub(A).normalize())); b.updateWorldMatrix(false, false); c.updateWorldMatrix(false, false);
    this.turn(b, new Q().setFromUnitVectors(this.wp(c).sub(this.wp(b)).normalize(), goal.sub(this.wp(b)).normalize())); if (w < .999) { a.quaternion.slerpQuaternions(q0, a.quaternion.clone(), w); b.quaternion.slerpQuaternions(q1, b.quaternion.clone(), w); } a.updateWorldMatrix(false, false); b.updateWorldMatrix(false, false); c.updateWorldMatrix(false, false);
  }
  /** Turns a hand so its bind-pose axes land on the given world basis. */
  hand(n, X, Y, w) { const b = this.rig.bones[n], Z = new V3().crossVectors(X, Y).normalize(); m4.makeBasis(X, Y, Z); qa.setFromRotationMatrix(m4).multiply(this.bindQ[n]); qb.copy(this.wq(b.parent, qc)).invert().multiply(qa); this.rig.touch(b); b.quaternion.slerp(qb, w); b.updateWorldMatrix(false, true); }
  apply(dt) {
    this.spring(dt); const R = this.rig, B = R.bones, c = this.c, w = this.w; R.root.updateMatrixWorld(true); this.M = this.wq(R.model, new Q()); const v = a => new V3(a[0], a[1], a[2]);
    // feet stay where the clip put them while the hips drop and lean
    const plant = w.plant.x, f0 = plant > .01 ? [this.wp(B.footL), this.wp(B.footR)] : null;
    const h = c.hip.x; if (Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) > .002) { R.touch(B.hips); const o = v(h).applyQuaternion(this.M).applyQuaternion(this.wq(B.hips.parent, new Q()).invert()); B.hips.position.add(o); }
    this.bend(B.hips, c.hipR.x, 1); for (const n of ['spine001', 'spine002', 'spine003']) this.bend(B[n], c.spine.x, 1 / 3); B.neck.updateWorldMatrix(false, false); this.bend(B.head, c.head.x, 1); B.hips.updateWorldMatrix(false, true);
    const pel = this.frame('hips'), che = this.frame('spine003');
    if (f0) for (const [i, n] of [[0, 'LF'], [1, 'RF']]) this.ik(n, f0[i], v(c[POLE[n]].x).applyQuaternion(pel), plant);
    for (const n of ['LF', 'RF']) if (w[n].x > .01) { const t = v(c[n].x).multiplyScalar(LEG).applyQuaternion(pel).add(this.wp(B[CHAIN[n][0]])); this.ik(n, t, v(c[POLE[n]].x).applyQuaternion(pel), w[n].x); }
    for (const n of ['LH', 'RH']) if (w[n].x > .01) { const t = v(c[n].x).multiplyScalar(ARM).applyQuaternion(che).add(this.wp(B[CHAIN[n][0]])); this.ik(n, t, v(c[POLE[n]].x).applyQuaternion(che), w[n].x); }
    if (w.B.x > .01) { const z = v(c.B.x).normalize().applyQuaternion(che), y = v(c.E.x).applyQuaternion(che).multiplyScalar(-1); y.addScaledVector(z, -y.dot(z)); if (y.lengthSq() < 1e-4) y.set(0, 1, .01).addScaledVector(z, -z.y); y.normalize(); this.hand('handR', new V3().crossVectors(y, z).normalize(), y, w.B.x); }
    for (const s of ['L', 'R']) { const H = this.hold[s], t = this.touch[s], sh = this.wp(B['upper_arm' + s]); this.sh = this.sh || {}; this.sh[s] = sh; this.last = this.last || {}; if (H) this.last[s] = { ...H, p: H.p.clone(), o: H.p.clone().sub(sh) }; const q = this.last[s]; if (t < .02 || !q) continue; if (!H) q.p.copy(sh).add(q.o); // let go gently
      this.ik(s + 'H', q.p, v(REST[s + 'P']).applyQuaternion(che).addScaledVector(q.n, .7), t); this.hand('hand' + s, q.f.clone().multiplyScalar(s === 'L' ? 1 : -1), q.n, t); for (const [b, r] of this.fingers[s]) { R.touch(b); b.quaternion.slerp(r, t * .85); } }
    const G_ = rig => rig.swordL?.visible ? 'L' : 'R'; for (const [b, q] of this.grip[G_(R)]) { R.touch(b); b.quaternion.copy(q); }
    this.che = che;
  }
}

/** Picks moves and turns them into poses. Owned by the player. */
export class Motion {
  constructor(rig) {
    this.rig = rig; this.pose = new Poser(rig); this.trickNow = null; this.rot = [0, 0, 0]; this.bags = { flip: new Bag(FLIPS), f: new Bag(DODGES.f), b: new Bag(DODGES.b), s: new Bag(DODGES.s), cut: CUTS.map(c => new Bag(c)), guard: new Bag(GUARDS), run: new Bag(RUNS), soar: new Bag(SOARS), fall: new Bag(FALLS), hover: new Bag(HOVERS), idle: new Bag(IDLES), hard: new Bag(['three', 'wide']), roll: new Bag(['roll', 'skid', 'spring']) };
    this.runS = 'clip'; this.soarS = 'fist'; this.fallS = 'clip'; this.hovS = 'clip'; this.T = { run: 0, soar: 0, fall: 0, hover: 0, idle: 5, hand: 0 }; this.idle = null; this.handS = 'R'; this.land = null; this.lead = 1; this.log = [];
  }
  note(n) { this.log.push(n); if (this.log.length > 400) this.log.shift(); }
  trick(D, o = {}) { const s = Math.random() < .5 ? 1 : -1; this.trickNow = { D, t: -(o.delay || 0), d: o.d || D.d, s: o.side || s, P: D.p ? (s < 0 ? mirror(POSE[D.p]) : POSE[D.p]) : null }; this.note(D.n); return this.trickNow; }
  flip(back, o) { return this.trick(this.bags.flip.next(D => back === undefined || (back ? (D.x || 0) <= 0 : (D.x || 0) >= 0)), o); }
  cut(stage) { const c = this.bags.cut[stage].next(); this.note(c.n); return c; }
  settle(name, d, k = 26) { const P = POSE[name]; this.land = { n: name, P: name !== 'plunge' && name !== 'three' && Math.random() < .5 ? mirror(P) : P, t: 0, d, k }; this.note(name); }
  stop() { if (this.trickNow) this.trickNow.rush = 3; }
  /** Body turn of the running trick, as pivot angles. */
  turn(dt) {
    const K = this.trickNow; this.rot[0] = this.rot[1] = this.rot[2] = 0; this.hop = 0; if (!K) return this.rot; K.t += dt * (K.rush || 1); if (K.t < 0) return this.rot; const p = clamp(K.t / K.d, 0, 1), e = ease(p) * .75 + p * .25, D = K.D, b = Math.sin(p * Math.PI) ** .8, L = D.lean || [0, 0, 0];
    this.rot[0] = (D.x || 0) * e * 6.28319 + L[0] * b; this.rot[1] = (D.y || 0) * e * 6.28319 * (D.dir ? 1 : K.s) + L[1] * b; this.rot[2] = (D.z || 0) * e * 6.28319 * K.s + L[2] * b * K.s; this.hop = (D.hop ?? .34) * b * (D.x || D.z || D.lean ? 1 : .15); if (p >= 1) { this.trickNow = null; this.hop = 0; } return this.rot;
  }
  /** Right arm, blade and torso along the plane of a cut. */
  swing(A) {
    const S = A.S, P = this.pose, p = clamp(A.t / Math.max(S.dur, .01), 0, 1), e = step(.16, .74, p), cr = Math.cos(S.roll), sr = Math.sin(S.roll), k = 70;
    if (S.thrust) { const x = step(.30, .52, p) - .35 * step(.8, 1, p); P.want({ RH: [lerp(-.25, .30, x), lerp(-.35, -.02, x), lerp(-.35, .98, x)], B: [lerp(.1, .05, x), .02, 1], E: [0, -1, 0], RP: [-.8, -.3, -.4], LH: [lerp(.2, .5, x), lerp(.1, -.35, x), lerp(.85, -.55, x)] }, k); P.want({ spine: [.22 * x, lerp(-.75, .55, x), 0], hip: [0, -.20 * x, .12 * x] }, 40); P.w.plant.t = A.air ? 0 : 1; return; }
    if (S.kick) { const x = step(.12, .45, p) - step(.72, 1, p); P.want({ RF: [-.25 * x, lerp(-.9, .12, x), lerp(.1, .96, x)], LF: [.05, -.96, -.08], LH: [.75, .1, -.35], RH: [-.75, .2, -.3] }, 45); P.want({ spine: [-.30 * x, 0, .25 * x], hipR: [-.3 * x, 0, 0] }, 40); return; }
    const a0 = S.dir > 0 ? -2.15 : 2.0, a1 = S.dir > 0 ? 1.75 : -1.85, th = lerp(a0, a1, e), dir = t => [Math.sin(t) * cr, Math.sin(t) * sr, Math.cos(t)], hh = dir(clamp(th, -1.45, 1.10)), lag = S.dir * lerp(-.75, .55, e), bl = dir(th + lag), eg = [Math.cos(th + lag) * cr * S.dir, Math.cos(th + lag) * sr * S.dir, -Math.sin(th + lag) * S.dir];
    P.want({ RH: [.34 + hh[0] * .80, -.08 + hh[1] * .85, .16 + hh[2] * .78], B: bl, E: eg, RP: [-.7, -.5, -.3] }, k); const sy = Math.sin(th) * sr; P.want({ spine: [-sy * .45 + .12, Math.sin(th) * cr * .75, -Math.sin(th) * sr * .12], head: [sy * .2, -Math.sin(th) * cr * .5, 0] }, 45);
    if (S.two) P.want({ LH: [-.34 + hh[0] * .72, -.16 + hh[1] * .78, .16 + hh[2] * .72] }, k); else P.want({ LH: [.62, -.25 - hh[1] * .25, -.30 - hh[2] * .25] }, 30);
    if (S.p && this.trickNow) { const { LF, RF, LK, RK } = this.trickNow.P || {}; if (LF) P.want({ LF, RF, ...(LK ? { LK, RK } : {}) }, 26); } else if (!A.air) { const f = S.dir > 0 ? 1 : 0; P.want({ hip: [0, -.13 * Math.sin(p * Math.PI), .05] }, 30); P.w.plant.t = 1; P.w.plant.k = 30; this.lead = f; }
  }

  down(P) { const d = new V3(0, -1, 0); if (this.pose.che) d.applyQuaternion(this.pose.che.clone().invert()); return { ...P, B: [d.x, d.y, d.z] }; }
  /** Rolls a new style every few seconds while the hero keeps doing the same thing. */
  style(key, dt, lo, hi) { if ((this.T[key] -= dt) <= 0) { this.T[key] = rand(lo, hi); this[{ run: 'runS', soar: 'soarS', fall: 'fallS', hover: 'hovS' }[key]] = this.bags[key].next(); this.note(key + ' ' + this[{ run: 'runS', soar: 'soarS', fall: 'fallS', hover: 'hovS' }[key]]); } return this[{ run: 'runS', soar: 'soarS', fall: 'fallS', hover: 'hovS' }[key]]; }
  running(dt) {
    const P = this.pose, s = this.style('run', dt, 4, 8);
    if (s === 'ninja') P.want({ spine: [.24, 0, 0], head: [-.24, 0, 0], LH: [.22, -.80, -.53], RH: [-.22, -.80, -.53], B: [-.05, -.70, -.72], E: [0, -.7, .7] }, 12, .92);
    else if (s === 'drag') P.want({ spine: [.12, -.25, 0], head: [-.05, .2, 0], RH: [-.50, -.74, .49], B: [-.15, -.98, -.11], E: [0, -.1, .9] }, 12, .97);
    else if (s === 'ready') P.want({ spine: [.10, .20, 0], RH: [.32, -.42, .62], B: [.50, .72, .48], E: [.2, -.4, .9] }, 12, .88);
    else if (s === 'low') { P.want({ hip: [0, -.12, 0], spine: [.42, 0, 0], head: [-.42, 0, 0], RH: [-.85, -.47, -.07], B: [-.60, -.62, -.51], E: [0, -.6, .7], LH: [.55, -.45, .60] }, 12, .85); P.w.plant.t = 1; }
    else if (s === 'plane') { const w = .28 * Math.sin((this.pt = (this.pt || 0) + dt) * 2.2); P.want({ LH: [.93, .10 + w, -.10], RH: [-.93, .10 - w, -.10], B: [-.95, -.25, -.25], E: [0, 0, 1], spine: [.18, 0, -w * .8], head: [-.18, 0, w * .4] }, 11, .92); }
    return s;
  }
  soaring(dt) {
    const P = this.pose, s = this.style('soar', dt, 4, 8), legs = { LF: [.05, -.98, .02], RF: [-.06, -.62, .34] };
    if (s === 'fist') P.want({ ...legs, LH: [-.02, .98, .16], RH: [-.30, -.86, -.30], B: [-.05, -1, -.10], E: [0, 0, -1], spine: [0, -.25, 0] }, 9); else if (s === 'dart') P.want({ LF: [.05, -.98, 0], RF: [-.05, -.97, .08], LH: [.32, -.90, -.24], RH: [-.32, -.90, -.24], B: [-.08, -1, -.12], E: [0, 0, -1] }, 9);
    else if (s === 'blade') P.want({ ...mirror(legs), RH: [.10, .97, .18], B: [.02, 1, .06], E: [0, 0, 1], LH: [.34, -.84, -.34], spine: [0, .25, 0] }, 9); else P.want({ LF: [.10, -.96, -.1], RF: [-.10, -.96, -.1], LH: [.94, .22, -.22], RH: [-.94, .22, -.22], B: [-.80, -.55, -.15], E: [0, 0, 1], spine: [-.15, 0, 0] }, 9);
    return s;
  }
  hovering(dt) {
    const P = this.pose, s = this.style('hover', dt, 5, 9);
    if (s === 'lotus') P.want({ LF: [-.30, -.34, .30], RF: [.30, -.26, .34], LK: [1, .15, .5], RK: [-1, .15, .5], LH: [.42, -.76, .38], RH: [-.42, -.76, .38], B: [.95, .12, .3], E: [0, 0, 1], spine: [.05, 0, 0] }, 6); else if (s === 'stag') P.want({ LF: POSE.stag.LF, RF: POSE.stag.RF, RH: [-.62, -.62, -.2] }, 6); else if (s === 'lean') P.want({ hipR: [-.28, 0, .08], head: [.2, 0, 0], LF: [.06, -.90, .22], RF: [-.10, -.60, .10], LH: [.50, -.72, .12] }, 6);
    else if (s === 'lounge') P.want({ hipR: [-1.05, 0, 0], spine: [.15, 0, 0], head: [.40, 0, 0], LH: [.06, .42, -.38], LP: [1, .3, 0], RH: [-.60, -.55, .1], B: [-.4, -.8, .2], E: [0, 0, 1], LF: [-.16, -.90, .26], RF: [.02, -.66, .50] }, 6);
    return s;
  }
  /** Things he does when nobody asks him to do anything. */
  idling(dt, foe) {
    const P = this.pose; if (!this.idle) { if ((this.T.idle -= dt) > 0) return; const I = this.next_ || this.bags.idle.next(I => !foe || I.d < 3); this.next_ = null; this.idle = { I, t: 0 }; this.note('idle ' + I.n); }
    const D = this.idle, n = D.I.n, k = clamp((D.t += dt) / D.I.d, 0, 1), on = step(0, .12, k) * (1 - step(.88, 1, k)); if (k >= 1) { this.idle = null; this.T.idle = rand(2.5, 6); this.rig.gl = 0; return; } if (on < .3 && !['flick', 'twirl', 'neck', 'glitch'].includes(n)) return;
    if (n === 'shoulder') P.want({ RH: [.02, -.34, .40], RP: [-.8, -.6, .2], B: [-.18, .42, -.88], E: [0, 1, .3], LH: [.32, -.88, .05], hipR: [0, 0, .06], spine: [-.05, .12, -.08], head: [-.05, -.15, .10] }, 9);
    else if (n === 'twirl') { const a = ease(k) * 12.566 + .4; P.want({ RH: [-.22, -.60, .56], B: [-.12, Math.sin(a), Math.cos(a)], E: [0, -Math.cos(a), Math.sin(a)], spine: [0, .15, 0] }, 40); }
    else if (n === 'perch') { P.want({ hip: [0, -.50, -.04], hipR: [.18, 0, 0], spine: [.42, .1, 0], head: [-.40, .35 * Math.sin(D.t * .9), 0], LH: [.02, -.52, .62], RH: [-.42, -.74, .30], B: [.10, -.42, .90], E: [0, -1, -.3], LK: [.6, .3, 1], RK: [-.6, .3, 1] }, 9); P.w.plant.t = 1; }
    else if (n === 'neck') { const a = Math.sin(k * 6.283); P.want({ head: [.10, 0, .48 * a], spine: [0, 0, -.10 * a], LH: [.38, -.82, .12] }, 9); }
    else if (n === 'look') { const a = Math.sin(k * 6.283); P.want({ head: [-.05, 1.05 * a, 0], spine: [0, .40 * a, 0] }, 7); }
    else if (n === 'rest') P.want(this.down({ RH: [.34, -.80, .46], LH: [-.34, -.78, .48], E: [0, 0, 1], spine: [.04, 0, 0], head: [-.05, .12 * Math.sin(D.t), 0] }), 8);
    else if (n === 'glitch') { this.rig.gl = Math.random() < .55 ? rand(.25, .8) : 0; P.want({ head: [0, rand(-.5, .5), rand(-.3, .3)], spine: [0, rand(-.3, .3), 0] }, 60); }
    else if (n === 'inspect') P.want({ RH: [.16, .06, .74], B: [.92, .22, .16], E: [0, .25, 1], LH: [-.40, .24, .82], head: [.12, -.25 + .5 * k, .06] }, 9);
    else if (n === 'flick') { const x = step(.25, .5, k), d = a => [lerp(.30, -.62, a), lerp(.85, -.62, a), .42]; P.want({ RH: [lerp(.15, -.78, x), lerp(.12, -.55, x), lerp(.74, .28, x)], B: d(x), E: [-.7, -.6, .1], spine: [.1 * x, lerp(.35, -.35, x), 0] }, 45); }
  }
}
