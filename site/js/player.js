// The player: ground, air, wall and flight movement, sword, guard, dodge, slow motion, camera.
import * as T from 'three';
import { G, U, clamp, lerp, damp, rand, wrapD } from './shared.js';
import { moveBody, raycast, floorAt } from './world.js';
import { buildHero } from './rig.js';
import { TINT as ICE, TINT2 as PETAL, HOT, Ribbon } from './fx.js';
import { Motion, Bag, DODGES, GUARDS, POSE, IDLES } from './moves.js';
import { Arts, RAILTRICKS, STANCES } from './arts.js';
import { catchRail } from './wild.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), HX = .38, HY = .92;
const tmp = new V3(), t2 = new V3(), t3 = new V3(), mat = new T.Matrix4(), qA = new T.Quaternion(), qB = new T.Quaternion();
export const TUNE = { run: 7.5, sprint: 30, wall: 9.75, wallSprint: 28.5, fly: 26, flySprint: 92, jump: 12, superJump: 25, gravity: 27, slow: .16, reach: 17 };

/** In a level the whole run is slowed by a quarter instead (see step in main.js), so its jumps keep their length. */
const LV = () => G.climb?.on && !G.climb.fight ? 4 / 3 : 1;
export class Player {
  constructor(scene, fx, snd) {
    this.fx = fx; this.snd = snd; this.rig = buildHero(scene); fx.setupGhosts(this.rig); this.mo = new Motion(this.rig); this.arts = new Arts(this, scene); this.railBag = new Bag(RAILTRICKS); this.stanceBag = new Bag(STANCES); this.stance = 'board'; this.stanceR = [0, 0, 0]; this.scrape = new Ribbon(scene, [.30, .62, .80], .75, 1, 60, .5);
    this.b = { p: new V3(), v: new V3(), hx: HX, hy: HY, step: .6, ride: true }; this.p = this.b.p; this.v = this.b.v;
    this.up = new V3(0, 1, 0); this.fwd = new V3(0, 0, -1); this.wantFwd = new V3(0, 0, -1); this.wn = new V3(); this.off = new V3(0, -HY, 0);
    this.yaw = 0; this.pitch = -.05; this.camP = new V3(); this.look = new V3(); this.dist = 5; this.roll = 0; this.fov = 66; this.camV = new V3(); this.dNow = 5;
    this.reset();
  }
  reset() { this.toss = null; this.turn = null; this.turbo = 0; this.hop = 0; if (G.cars?.ride) G.cars.leave(); if (this.sp) this.arts.end(); this.sp = null; this.rail = null; this.hold = null; this.st = 'air'; this.hp = G.maxHp?.() || 100; this.waves = []; this.sonic = false; this.focus = 100; this.slow = false; this.jumps = G.air; this.wallCd = 0; this.atk = null; this.combo = 0; this.comboT = 0; this.stage = 0; this.guardT = 0; this.dodge = null; this.mo?.stop(); this.inv = 0; this.leanX = 0; this.hurtT = 9; this.v.set(0, 0, 0); this.dead = 0; this.stepT = 0; this.landT = 0; this.air = 0; this.slam = false; this.deflectT = 0; this.bonus = 0; this.streakT = 0; this.trail = 0; }
  get speed() { return this.v.length(); }
  get center() { return this.p; }
  say(k) { G.onHint?.(k); }

  // ---------- slow motion ----------
  setSlow(on) { if (this.slow === on) return; this.slow = on; this.snd.focus(on); if (on) { U.uPulse.value.set(this.p.x, this.p.y, this.p.z, .1); this.fx.ghost(ICE, .6); this.say('focus'); } }
  addFocus(v) { this.focus = clamp(this.focus + v, 0, 100); }

  // ---------- combat ----------
  aimDir() { return tmp.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)).clone(); }
  pick(range) {
    const a = this.aimDir(); let best = null, bs = 1e9; const wx = this.wish.lengthSq() > .01 ? this.wish.clone().normalize() : null;
    for (const e of G.targets()) { t2.copy(e.center).sub(this.p); const d = t2.length() - (e.rad || .5); if (d > range) continue; t2.normalize(); const f = t2.dot(a), w = wx ? t2.dot(wx) : 0; if (f < .15 && w < .4 && d > 4) continue; const s = d * (1.6 - f * .8 - Math.max(0, w) * .4) + (e.prio || 0); if (s < bs) { bs = s; best = e; } }
    return best;
  }
  /** Nobody flies on a phone, so when the giant opens up, Attack leaps all the way to him. */
  leapTo() { if (G.inp?.thumbs) for (const e of G.targets(true)) if (e.leap && e.center.distanceTo(this.p) < 260) return e; return null; }
  slash() {
    if (this.dead || this.sp || this.toss) return; if (this.atk && this.atk.t < this.atk.S.dur * .62) { this.queue = .25; return; } this.queue = 0;
    const lp = this.leapTo(), tg = lp || this.pick(this.slow ? TUNE.reach * 1.9 : TUNE.reach), S = this.mo.cut(this.stage); this.stage = (this.stage + 1) % 3; this.stageT = .75; const inAir = this.st !== 'ground';
    const dist = tg ? Math.max(0, tg.center.distanceTo(this.p) - (tg.rad || .5) - 1.35) : 0;
    this.atk = { t: 0, S, tg, air: inAir, hit: false, dash: dist > .3, from: this.p.clone(), dist, dT: clamp(.06 + dist * .009, .07, lp ? Math.max(.2, dist / 135) : .20) };
    if (tg) { this.wantFwd.copy(tg.center).sub(this.p); if (this.st !== 'fly') this.wantFwd.y = 0; this.wantFwd.normalize(); this.fwd.copy(this.wantFwd); if (this.st === 'wall') this.leaveWall(); }
    else { const a = this.aimDir(); if (this.st !== 'wall') { this.wantFwd.set(a.x, 0, a.z).normalize(); this.fwd.copy(this.wantFwd); } if (this.st === 'ground') this.v.addScaledVector(this.wantFwd, 5); }
    if (inAir) this.rig.play('both', 'Jump_Loop', { fade: .06 }); else { const [a, b] = S.dir > 0 ? [.20, .62] : [.68, 1.02]; this.rig.play('L', 'Sword_Attack', { key: 'step' + S.dir, from: a, to: b, speed: (b - a) / S.dur, hold: true, fade: .045, restart: true }); this.rig.play('U', 'Sword_Idle', { fade: .06 }); }
    if (S.x || S.y || S.z || S.lean) this.mo.trick({ ...S, dir: 1 }, { d: S.dur * .96, side: 1 }); this.snd.swing(rand(.9, 1.15) + (S.spin ? .1 : 0)); if (dist > 5) { this.fx.ghost(this.slow ? ICE : PETAL, .5); this.snd.dash(); }
    this.rig.glow.value = 1;
  }
  strike() {
    const A = this.atk, S = A.S, c = this.p.clone().addScaledVector(this.fwd, .5); c.y += .25;
    // the arc lies in the plane of the cut
    const lf = new V3().crossVectors(this.up, this.fwd).normalize(), e2 = lf.multiplyScalar(Math.cos(S.roll)).addScaledVector(this.up, Math.sin(S.roll)).multiplyScalar(-S.dir), q = new T.Quaternion().setFromRotationMatrix(mat.makeBasis(e2, this.fwd, new V3().crossVectors(e2, this.fwd)));
    if (S.thrust) { const tip = this.p.clone().addScaledVector(this.fwd, 1.9); tip.y += .3; this.fx.ring(tip, this.fwd, 1.6, ICE, .22); this.fx.star(tip, 1.5, ICE, .14); } else this.fx.arc(c, q, S.spin ? 3.1 : 2.5, ICE, .24);
    if (S.spin && G.has(1)) { const m = this.fx.crescent(c, q, 3.4, ICE, .62); this.waves.push({ m, dir: A.tg?.alive ? t3.copy(A.tg.center).sub(this.p).normalize().clone() : this.st === 'ground' ? this.fwd.clone() : this.aimDir(), hit: new Set() }); this.snd.dash(); }
    G.arms.cut(this, S); let n = 0; const dmg = (S.spin ? 3 : 2) * (this.slow ? 1.5 : 1);
    for (const e of G.targets()) { t2.copy(e.center).sub(this.p); const d = t2.length() - (e.rad || .5); if (e !== A.tg && (d > (S.spin ? 3.4 : 2.7) || (!S.spin && t2.normalize().dot(this.fwd) < .1))) continue; if (e === A.tg && d > 4.5) continue; const dir = t3.copy(e.center).sub(this.p).normalize().clone(); e.hurt(dmg, dir, 'blade'); n++; }
    if (n && S.spin && A.tg && !A.tg.alive && !A.tg.site && !G.inp?.thumbs && Math.random() < .45) { G.slowT = Math.max(G.slowT, .42); this.orb = (Math.random() < .5 ? -1 : 1) * .8; this.fx.burst(A.tg.center, 24, 8, PETAL, { g: 2, drag: 2, life: 1.5, st: 1.6 }); } // now and then the last cut gets a closer look
    if (n) { G.hitstop = S.spin ? .075 : .05; G.shake = Math.max(G.shake, S.spin ? .5 : .32); this.snd.hit(); if (A.tg) G.arms.hit(A.tg, this.fwd); this.addCombo(n); this.addFocus(5); if (this.st === 'air') this.v.y = Math.max(this.v.y, 3.5); }
    const r = G.reflectNear(this.p, S.spin ? 3.6 : 3.1, this.fwd, S.spin ? -1 : -.1, true); if (r) this.parry(r, true);
  }
  addCombo(n) { this.combo += n; this.comboT = 3.2; G.stats.best = Math.max(G.stats.best, this.combo); }
  /** Turns the view by itself, on top of whatever the hand does: round a corner, over an edge, along a flight. */
  swing(yaw, k = 9, pitch) { const d = yaw - this.yaw; this.turn = { y: Math.atan2(Math.sin(d), Math.cos(d)), p: pitch === undefined ? 0 : pitch - this.pitch, k }; }
  /** Bullets call this. Returns 'hit' | 'reflect' | 'miss'. */
  bullet(b) {
    if (this.dead) return 'miss'; if (this.inv > 0 || this.dodge) return 'miss';
    const inc = t2.copy(b.v).normalize(), facing = -inc.dot(this.aimDir());
    if (this.guard && facing > (G.inp?.thumbs ? -.85 : -.35)) return 'reflect'; // a thumb on Defense cannot aim as well
    this.hurt(b.dmg || 8, inc); return 'hit';
  }
  parry(n, swing, at) {
    const perfect = swing || this.guardT < .26 || this.slow || this.bonus > 0; this.deflectT = .22; this.snd.clang(perfect ? 1 : 0); const pt = at ? at.clone().sub(this.p).setLength(.95).add(this.p) : this.p.clone().addScaledVector(this.fwd, 1).addScaledVector(UP, .35); this.fx.star(pt, perfect ? 2.3 : 1.4, perfect ? ICE : HOT, .18); this.fx.sparks(pt, this.fwd, perfect ? 22 : 12); this.fx.light(pt, perfect ? 9 : 5, .16);
    G.shake = Math.max(G.shake, .2); this.addFocus(perfect ? 8 * n : -G.diff.guard * n); if (!perfect && G.diff.guard && this.focus <= 0) { this.gbT = 1.3; this.guard = false; this.snd.hurt(); G.glitch = Math.max(G.glitch, .3); G.toast('Guard broken', 1.2); } this.addCombo(n); G.stats.reflected += n; if (perfect) G.hitstop = Math.max(G.hitstop, .03);
    if (!swing) { // meet each bullet where it actually comes in
      const f = this.fwd, l = t2.crossVectors(this.up, f).normalize(), o = pt.clone().sub(this.p), x = clamp(o.dot(l) + rand(-.25, .25), -.6, .7), y = clamp(o.y - .45 + rand(-.25, .35), -.5, .6), a = rand(6.28); this.defl = { RH: [x + .25, y, .78], B: [Math.cos(a) * .9, Math.abs(Math.sin(a)) * .9 + .1, .30], E: [rand(-.3, .3), rand(-.3, .3), 1], spine: [0, x * .5, 0] }; this.mo.pose.kick('spine', rand(-2, 1), rand(-4, 4), rand(-3, 3)); }
    this.say('reflect');
  }
  hurt(d, dir) {
    if (this.dead || this.inv > 0 || G.god) return false; d *= G.diff.dmg * (G.cars?.ride ? .5 : 1); this.hp -= d; this.hurtT = 0; this.inv = .28; G.hurt = Math.min(1, G.hurt + d / 28); G.glitch = Math.max(G.glitch, .35); G.shake = Math.max(G.shake, .4); this.snd.hurt(); if (dir) this.v.addScaledVector(dir, 4); this.combo = 0; this.mo.pose.kick('spine', rand(-9, -4), rand(-8, 8), rand(-5, 5)); this.mo.pose.kick('head', rand(-9, 4), rand(-9, 9), 0);
    this.fx.burst(this.p, 10, 6, ICE, { life: .5 }); if (this.hp <= 0) this.die(); return true;
  }
  die() { if (G.cars?.ride) G.cars.leave(true); if (this.sp) this.arts.end(); if (this.st === 'rail') this.leaveRail(0); this.hp = 0; this.dead = .001; this.setSlow(false); this.rig.play('both', 'Death01', { hold: true, fade: .1, restart: true, speed: 1.2 }); this.st = this.st === 'fly' || this.st === 'wall' ? 'air' : this.st; G.glitch = 1; this.snd.breakUp(); this.fx.burst(this.p, 60, 10, ICE, { life: 1.4, g: 4 }); G.onDeath(); }
  tip(k = 1) { const [z0, z1, y0, y1] = G.arms.hold; return (this.rig.swordL.visible ? this.rig.swordL : this.rig.sword).blade.localToWorld(new V3(0, lerp(y0, y1, k), lerp(z0, z1, k))); }

  // ---------- moves ----------
  jump(superJ) {
    if (this.st === 'rail') return this.leaveRail(1);
    const D = this.st === 'wall' && this.box?.run?.down ? this.box.run : this.st === 'air' && this.jumps > 0 && this.downW; if (D) { if (this.st === 'wall') { this.leaveWall(); this.wallCd = .12; this.jumps = G.air; } else this.jumps--; const n = t3.set(D.nx, 0, D.nz); this.v.addScaledVector(n, 14 - this.v.dot(n)); this.mo.flip(Math.random() < .5); this.snd.jump(1.2); this.fx.ring(this.p.clone(), n.clone(), 2.6, ICE, .35); return; } // off the wall that is his floor, and back to it
    if (this.st === 'wall') { const n = this.wn, tan = this.v.clone().addScaledVector(n, -this.v.dot(n)); this.leaveWall(); const run = !!this.box?.run; this.v.copy(tan.multiplyScalar(run ? .97 : .85)).addScaledVector(n, run ? 16 : 12); this.v.y = Math.max(this.v.y * (run ? .3 : .7), 0) + 12; this.fling = run ? { n: n.clone(), t: 1.3, f: tan.clone().setY(0).normalize(), s: Math.hypot(tan.x, tan.z) * .95 } : null; this.jumps = G.air; this.mo.flip(Math.random() < .6); this.wantFwd.set(this.v.x, 0, this.v.z).normalize(); this.snd.jump(1.3); this.fx.ring(this.p.clone().addScaledVector(n, -HX), n, 2.2, ICE, .35); return; }
    if (this.st === 'ground') { this.v.y = superJ ? TUNE.superJump : TUNE.jump; this.st = 'air'; this.air = 0; this.slide = 0; this.rig.play('both', 'Jump_Start', { from: .22, to: 1.1, speed: 1.6, hold: true, fade: .08, restart: true }); this.snd.jump(superJ ? .8 : 1); if (superJ) { this.fx.ring(this.feet(), UP, 4.5, ICE, .4); G.shake = Math.max(G.shake, .25); this.mo.flip(false, { delay: .10 }); } this.mo.T.fall = 0; return; }
    if (this.st === 'air' && this.jumps > 0) { this.jumps--; this.v.y = Math.max(this.v.y, 0) * .3 + 13.5; if (this.wish.lengthSq() > .02) { const s = Math.hypot(this.v.x, this.v.z), w = this.wish.clone().normalize(), k = Math.max(s, 9); this.v.x = lerp(this.v.x, w.x * k, .75); this.v.z = lerp(this.v.z, w.z * k, .75); } this.mo.flip(this.wish.lengthSq() < .02 ? undefined : this.wish.dot(this.fwd) < -.3); this.snd.jump(1.45); this.fx.ring(this.feet(), UP, 1.8, ICE, .3); }
  }
  feet() { return this.p.clone().add(this.st === 'wall' ? t3.copy(this.wn).multiplyScalar(-HX) : t3.set(0, -HY, 0)); }
  attach(box, nx, nz) { this.st = 'wall'; this.wn.set(nx, 0, nz); this.box = box; this.jumps = G.air; this.mo.stop(); this.slam = false; this.wallT = 0; this.mo.handS = Math.random() < .5 ? 'L' : 'R'; this.mo.T.hand = rand(1.2, 2.6); this.trailHand = Math.random() < .5; const s = Math.hypot(this.v.x, this.v.z) * .55 + Math.max(this.v.y, 0); this.fling = null; const W = box.run; if (!W?.cork) this.turbo = Math.min(this.turbo || 0, .25); if (W?.down) { if (this.pitch > -.8) this.swing(Math.atan2(-nx, -nz), 6, -1.12); } else if (W?.cork) { const sp = Math.hypot(this.v.x, this.v.z), al = this.v.x * W.ax + this.v.z * W.az; if (al < sp * .7) { this.v.x = W.ax * Math.max(24, sp * .8); this.v.z = W.az * Math.max(24, sp * .8); } this.v.y = clamp(this.v.y, 0, 12); this.swing(W.yaw, 7); } else if (W) this.v.y = clamp(this.v.y, -3, W.side || W.stray ? 7 : 30); else if (this.v.y < s) this.v.y = Math.min(s, 30); this.snd.land(.2); this.fx.ring(this.feet(), this.wn, 1.3, PETAL, .3); this.say('wall'); }
  leaveWall() { this.st = 'air'; this.wallCd = .22; this.air = .2; }
  land(vy) {
    this.st = 'ground'; this.jumps = G.air; this.mo.stop(); this.air = 0; const f = this.feet(), hs = Math.hypot(this.v.x, this.v.z);
    if (this.slam) { this.slam = false; this.landT = .40; this.mo.settle('plunge', .55, 40); this.rig.play('both', 'Sword_Idle', { fade: .04, restart: true }); this.snd.boom(.8); G.shake = 1; G.hitstop = .05; this.fx.ring(f, UP, 11, ICE, .55); this.fx.ring(f, UP, 6, HOT, .4); this.fx.burst(f, 46, 15, ICE, { up: 6, life: 1.1, s1: .16 }); this.fx.light(f.clone().add(UP), 16, .4); this.v.x = this.v.z = 0; let n = 0; for (const e of G.targets()) { const d = e.center.distanceTo(f) - (e.rad || .5); if (d < 9) { e.hurt(d < 4 ? 6 : 3, t2.copy(e.center).sub(f).setY(3).normalize().clone(), 'slam'); n++; } } if (n) this.addCombo(n); G.clearBullets(f, 10); return; }
    if (vy < -20) { const k = clamp((-vy - 14) / 40, .2, 1); this.snd.land(k); G.shake = Math.max(G.shake, k * .6); this.fx.ring(f, UP, 2 + k * 4, PETAL, .4); this.fx.burst(f, 14, 7, PETAL, { up: 3 }); if (hs > 6) { const how = this.mo.bags.roll.next(); this.landT = .42; this.rolling = true; if (how === 'roll') { this.mo.note('roll'); this.rig.play('both', 'Roll', { from: .22, to: 1.0, speed: 1.75, hold: true, fade: .06, restart: true }); } else if (how === 'skid') { this.rig.play('both', 'Sword_Idle', { fade: .05, restart: true }); this.mo.settle('skid', .46, 30); } else this.mo.trick({ n: 'handspring', x: 1, d: .46, p: 'layout', hop: .2 }); } else { this.rig.play('both', 'Sword_Idle', { fade: .05, restart: true }); this.landT = .28; this.mo.settle(this.mo.bags.hard.next(), k > .5 ? .8 : .5, 30); } }
    else if (vy < -9) { this.snd.foot(1.4); this.mo.pose.kick('hip', 0, -3.2, 0); this.mo.pose.kick('spine', 5, 0, 0); }
    else this.snd.foot(1.4);
  }
  startDodge() {
    if (this.dodge || this.dead || this.dodgeCd > 0) return; if (this.st === 'rail') this.leaveRail(.4); const d = this.wish.lengthSq() > .02 ? this.wish.clone().normalize() : this.fwd.clone().multiplyScalar(-1); if (this.st === 'wall') { d.addScaledVector(this.wn, 1).normalize(); this.leaveWall(); }
    this.dodge = { t: 0, d: .30, dir: d, side: d.dot(t2.crossVectors(this.fwd, UP)) > 0 ? 1 : -1 }; this.dodgeCd = .42; this.atk = null; this.snd.dash(); this.fx.ghost(ICE, .5); this.arts.petals(this.p, 7, 4); const f = d.dot(this.fwd), g = f > .5 ? 'f' : f < -.5 ? 'b' : 's', gr = this.st === 'ground', D = this.mo.bags[g].next(D => gr || !(D.clip || D.stay)); this.mo.land = null;
    if (g === 'f') { this.wantFwd.copy(d); if (this.st !== 'fly') this.wantFwd.y = 0; this.wantFwd.normalize(); this.fwd.copy(this.wantFwd); } if (D.clip) { this.mo.note(D.n); this.rig.play('both', 'Roll', { key: 'dive', from: .20, to: 1.0, speed: .8 / D.d, hold: true, fade: .05, restart: true }); } else { this.rig.play('both', 'Jump_Loop', { fade: .06, from: .4 }); if (D.stay) { this.mo.note(D.n); this.mo.land = { n: 'slide', P: Math.random() < .5 ? POSE.slide : { ...POSE.slide, LF: POSE.slide.RF.map((v, i) => i ? v : -v), RF: POSE.slide.LF.map((v, i) => i ? v : -v) }, t: 0, d: D.d, k: 34 }; } else this.mo.trick(D, { side: this.dodge.side }); } this.poseT = D.d;
    if (G.nearMiss(this.p, 7)) { if (G.inp?.thumbs) { this.addFocus(18); return; } this.bonus = 1.1; this.addFocus(18); this.snd.focus(true); U.uPulse.value.set(this.p.x, this.p.y, this.p.z, .1); this.say('perfect'); G.onPerfect?.(); }
  }

  /** What a second hand would do on a keyboard: turn the camera along and keep swinging. Slowing time and blocking stay his own choice. */
  assist(dt, inp, mx, my, moving) {
    const idle = inp.idle, turn = (w, k) => { this.yaw += Math.atan2(Math.sin(w - this.yaw), Math.cos(w - this.yaw)) * (1 - Math.exp(-k * dt)); }, tg = this.atk?.tg?.alive ? this.atk.tg : null;
    if (tg && idle > .25) { const x = tg.center.x - this.p.x, z = tg.center.z - this.p.z; turn(Math.atan2(-x, -z), 3.2); if (this.st !== 'ground' || tg.center.y - this.p.y > 3) this.pitch = damp(this.pitch, clamp(Math.atan2(tg.center.y - this.p.y, Math.hypot(x, z)), -1, 1), 2.6, dt); }
    else if (moving && idle > .3 && G.climb?.aim(this)) { const [w, q] = G.climb.aim(this); turn(w, 3.4); this.pitch = damp(this.pitch, q, 2.6, dt); }
    else if (moving && idle > .45) { if (this.st === 'wall') { if (this.v.y > 6) this.pitch = damp(this.pitch, .62, 1.3, dt); } else { this.yaw -= mx * (my > -.35 ? 1.55 : .5) * dt; if (this.st !== 'fly') this.pitch = damp(this.pitch, -.07, idle > 1.2 ? 1.1 : 0, dt); } }
    if (inp.h.slash && !inp.h.guard && !this.atk && !this.dodge && !this.sp && !this.toss && (this.again = (this.again || 0) - dt) <= 0) { this.again = this.leapTo() ? 0 : .16; this.slash(); }
    if (this.hurtT > .3 && G.nearMiss(this.p, 16)) G.onHint?.('defend');
  }
  update(dt, inp) {
    const rig = this.rig, v = this.v, p = this.p; for (const k of ['wallCd', 'dodgeCd', 'inv', 'landT', 'deflectT', 'stageT', 'gbT', 'ramT', 'poseT', 'railCd']) this[k] = Math.max(0, (this[k] || 0) - dt);
    this.hurtT += dt; if (this.hurtT > 4.5 && !this.dead) this.hp = Math.min(G.maxHp(), this.hp + 9 * dt); if (this.stageT <= 0) this.stage = 0; if ((this.comboT -= dt) <= 0) this.combo = 0;
    if (G.cars?.ride) return G.cars.drive(dt, inp);
    // camera angles
    const [lx, ly] = inp.look(); this.yaw -= lx * .0023; this.pitch = clamp(this.pitch - ly * .0021 * (this.invY ? -1 : 1), -1.35, 1.3);
    if (this.turn) { const q = this.turn, k = 1 - Math.exp(-q.k * dt); this.yaw += q.y * k; this.pitch = clamp(this.pitch + q.p * k, -1.35, 1.3); q.y *= 1 - k; q.p *= 1 - k; if (Math.abs(q.y) + Math.abs(q.p) < .004) this.turn = null; }
    const cf = t2.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).clone(), cr = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const mx = this.dead ? 0 : inp.mx, my = this.dead ? 0 : inp.my;
    this.wish = this.wish || new V3(); this.wish.set(0, 0, 0).addScaledVector(cf, my).addScaledVector(cr, mx); const moving = Math.hypot(mx, my) > .12, fast = !!inp.h.speed && !this.dead; this.fast = fast && moving;
    if (inp.thumbs && !this.dead) this.assist(dt, inp, mx, my, moving);
    if (!this.dead) {
      const S = this.sp; if (S?.D.show && (moving && S.t > .15 || ['jump', 'dodge', 'slash', 'fly', 'special'].some(k => inp.p[k]) || inp.h.guard || this.hurtT < .1 || this.st !== 'ground')) this.arts.end(); if (this.sp) for (const k of ['fly', 'dodge', 'slash', 'jump', 'slam', 'special', 'show']) inp.hit(k); if (inp.hit('special')) this.arts.special(); if (inp.hit('show')) this.arts.show();
      if (inp.hit('focus')) this.setSlow(!this.slow && this.focus > 12); if (inp.hit('swap')) G.arms.swap(1); if (inp.hit('swapL')) G.arms.swap(-1); if ((inp.p.take || inp.p.fly && !inp.thumbs) && G.arms.near && !this.sp) { inp.hit('take'); inp.hit('fly'); G.arms.take(G.arms.near); } if ((inp.p.take || inp.p.fly && !inp.thumbs) && G.cars?.near && this.st === 'ground' && !this.sp) { inp.hit('take'); inp.hit('fly'); G.cars.enter(G.cars.near); return; } if (inp.hit('fly')) { if (this.st === 'fly') { this.st = 'air'; this.air = .3; } else { if (this.st === 'wall') this.leaveWall(); if (this.st === 'rail') this.leaveRail(0); this.st = 'fly'; this.slam = false; this.mo.flip(); if (v.y < 8) v.y = 10; this.snd.jump(.7); this.fx.ring(this.feet(), UP, 4, ICE, .45); this.say('fly'); } }
      if (inp.hit('dodge')) this.startDodge(); if (inp.hit('slash')) this.slash(); if (this.queue > 0) { this.queue -= dt; if (!this.atk || this.atk.t >= this.atk.S.dur * .62) this.slash(); }
      const g = !!inp.h.guard && !this.dodge && !this.sp && !this.atk && !(this.gbT > 0); if (g && !this.guard) { this.guardT = 0; this.gp = this.mo.bags.guard.next(); } this.guard = g; if (g) this.guardT += dt;
      if (inp.hit('jump') && this.st !== 'fly') this.jump(fast && moving); if (inp.hit('slam') && (this.st === 'air' || this.st === 'fly') && (p.y - HY - floorAt(p.x, p.z, p.y) > 2.5 || inp.thumbs)) { this.slam = true; this.st = 'air'; this.atk = null; v.set(v.x * .15, -78, v.z * .15); this.rig.play('both', 'Crouch_Idle_Loop', { fade: .08 }); this.snd.dash(); this.mo.trick({ n: 'slam turn', x: 1, d: .34, p: 'tuck' }); this.say('slam'); }
    } else { this.guard = false; inp.clear(); }
    this.powers(dt); this.arts.update(dt); if (inp.thumbs && this.st === 'fly' && !this.sp) { this.st = 'air'; this.air = 0; this.jumps = G.air; } // no flying on a phone
    // slow motion meter (drains in real time)
    if (this.slow && G.extras?.boost > 0) this.focus = 100; else if (this.slow) { this.focus -= (G.has(2) ? 7.5 : 13) * G.rdt; if (this.focus <= 0) { this.focus = 0; this.setSlow(false); } } else this.focus = Math.min(100, this.focus + 4.5 * dt); this.bonus = Math.max(0, this.bonus - G.rdt);

    if (this.st === 'rail') { if (!this.sp) { this.railMove(dt, fast, inp); this.animate(dt, moving, fast); return; } this.leaveRail(0); }
    // ---- velocity by state ----
    const A = this.atk; let free = true; if (this.sp) { this.arts.step(dt); free = false; }
    if (this.dodge) { const D = this.dodge; D.t += dt; const s = 36 * (1 - (D.t / D.d) ** 2 * .7); v.x = D.dir.x * s; v.z = D.dir.z * s; if (this.st !== 'ground') v.y *= .8; this.inv = Math.max(this.inv, .06); free = false; if (D.t >= D.d) { this.dodge = null; const k = this.fast ? .8 : .3; v.x *= k; v.z *= k; } }
    if (A) { A.t += dt; if (A.dash && A.t < A.dT && A.tg?.alive) { t2.copy(A.tg.center).sub(p); const d = t2.length() - (A.tg.rad || .5) - 1.35; t2.normalize(); if (this.st === 'ground' && Math.abs(t2.y) < .35) t2.y = 0; const s = clamp(d / Math.max(.016, A.dT - A.t), 0, 150); v.copy(t2).multiplyScalar(s); free = false; this.inv = Math.max(this.inv, .05); if (t2.y > .1 && this.st === 'ground') this.st = 'air'; }
      else if (A.dash && !A.stop) { A.stop = true; v.multiplyScalar(.08); }
      const hitAt = Math.max(A.S.hit, A.dash ? A.dT : 0); if (!A.hit && A.t >= hitAt) { A.hit = true; this.strike(); } if (this.st === 'air' && !this.slam) v.y = Math.max(v.y, -1.5); if (A.t >= Math.max(A.S.dur, hitAt + .1)) { this.atk = null; } }
    if (this.toss) { const J = this.toss, r = J.T - (J.t += dt); if (r < .04 || this.dead || this.dodge || this.sp || this.st === 'wall' || (this.st === 'ground' && J.t > .2)) this.toss = null; else { this.st = 'air'; v.set((J.to.x - p.x) / r, (J.to.y - p.y) / r + 15 * r, (J.to.z - p.z) / r); if (J.ring) this.thrown = .35; if (v.length() > 170) this.toss = null; else { free = false; this.inv = Math.max(this.inv, .1); } } } // thrown in an arc that ends exactly there
    this.thrown = Math.max(0, (this.thrown || 0) - dt); if (free) {
      const spdMul = this.guard && !fast ? .55 : A ? .35 : 1;
      if (this.st === 'ground') {
        const s = (fast ? TUNE.sprint : TUNE.run) * spdMul * LV(), has = moving && this.landT <= .1 || (moving && this.rolling); const cur = Math.hypot(v.x, v.z), k = !has ? 9 : fast ? (cur < 12 ? 6 : 2.6) : cur > s + 2 ? 4 : 13;
        v.x = damp(v.x, has ? this.wish.x * s : 0, k, dt); v.z = damp(v.z, has ? this.wish.z * s : 0, k, dt); v.y -= TUNE.gravity * dt;
      } else if (this.st === 'air' && (this.downW = G.climb?.field(this))) this.fallAlong(dt, this.downW);
      else if (this.st === 'air') {
        this.air += dt; if (!this.slam) { const cur = Math.hypot(v.x, v.z), s = Math.max((fast ? TUNE.sprint : TUNE.run) * LV(), Math.min(cur, this.turbo > 0 ? 80 : 60)); if (moving) { v.x = damp(v.x, this.wish.x * s, 2.4, dt); v.z = damp(v.z, this.wish.z * s, 2.4, dt); } else { v.x = damp(v.x, 0, .7, dt); v.z = damp(v.z, 0, .7, dt); } const L = this.fling; if (L) { if ((L.t -= dt) <= 0 || this.wish.dot(L.n) < -.4) this.fling = null; else { const q = 15 - v.dot(L.n), w = L.s - v.dot(L.f); if (q > 0) v.addScaledVector(L.n, q); if (w > 0 && this.wish.dot(L.f) > .3) v.addScaledVector(L.f, w); } } if (this.wallCd <= 0) G.climb?.pull(this); v.y = Math.max(v.y - TUNE.gravity * dt * (inp.h.jump && v.y > 0 ? .8 : 1.12), -70); }
      } else if (this.st === 'fly') {
        const s = (fast ? TUNE.flySprint : TUNE.fly) * spdMul, d = t2.copy(this.aimDir()).multiplyScalar(my).addScaledVector(cr, mx); if (inp.h.jump) d.y += 1; if (d.lengthSq() > 1) d.normalize(); const k = fast ? 2.4 : 4; v.x = damp(v.x, d.x * s, k, dt); v.y = damp(v.y, d.y * s + (moving ? 0 : Math.sin(G.time * 1.7) * .35), k, dt); v.z = damp(v.z, d.z * s, k, dt);
      } else if (this.st === 'wall') this.wallMove(dt, moving, fast, mx, my, cf);
    }
    if (this.st === 'wall') v.addScaledVector(this.wn, -2 - v.dot(this.wn));   // hug the wall

    // ---- move and react to contacts ----
    // trains and flying cars carry him, and he keeps their speed when he jumps
    const rd = this.ride; if (rd) { if (this.st === 'ground' || (this.st === 'wall' && this.box === rd)) { p.x += rd.dx; p.z += rd.dz; if (rd.dy) p.y += rd.dy; } else { v.x += rd.dx / Math.max(dt, .001) * (G.ts > .6 ? 1 : 0); v.z += rd.dz / Math.max(dt, .001) * (G.ts > .6 ? 1 : 0); this.ride = null; } }
    const vy = v.y, pre = t3.copy(v).clone(); this.b.step = this.st === 'ground' ? (fast ? 1.5 : .7) : .35; const h = moveBody(this.b, dt); this.floorBox = h.floor || null; if (h.stepped > .2) this.off.y -= h.stepped; if (h.floor?.mv) this.ride = h.floor; else if (h.floor || (this.st === 'wall' && !this.box?.mv)) this.ride = null; else if (this.st === 'wall') this.ride = this.box;
    if (this.st === 'wall') {
      const n = this.wn, b = this.box, d = Math.abs(n.x) > .5 ? wrapD(p.x - b.x) * n.x - b.hx : wrapD(p.z - b.z) * n.z - b.hz, along = Math.abs(n.x) > .5 ? Math.abs(wrapD(p.z - b.z)) - b.hz : Math.abs(wrapD(p.x - b.x)) - b.hx;
      const nx = n.x, nz = n.z; if (b.run?.cork && (p.y - .3 > b.top || p.y > b.top - 2.5 && along > -1.5)) { /* out of the top of a tower, also from its last corner */ this.leaveWall(); this.wallCd = .5; v.set(nx * 11 + pre.x * .12, 13, nz * 11 + pre.z * .12); this.turbo = 0; G.climb.over(this); this.mo.flip(false); this.snd.jump(1.2); }
      else if ((h.x && Math.abs(nx) < .5) || (h.z && Math.abs(nz) < .5)) { const s = pre.length(), old = n.clone(), hw = Math.abs(nx) < .5 ? h.wx : h.wz; /* at a corner he touches two walls at once, and only the new one counts */ if (hw && hw.top > p.y + .5) { this.attach(hw, h.x && Math.abs(nx) < .5 ? h.x : 0, h.z && Math.abs(nz) < .5 ? h.z : 0); if (hw.run?.cork) { v.copy(old).multiplyScalar(Math.hypot(pre.x, pre.z) * .985); v.y = pre.y; } else { v.copy(old).multiplyScalar(s * .5); v.y = Math.max(pre.y, s * .5); } } }
      else if (b.run && p.y + .6 < b.y - b.hy) { this.leaveWall(); v.copy(pre); if (b.run.down) v.addScaledVector(n, 6); }
      else if (b.run?.down && (along > .25 || p.y > b.top + 1)) { this.leaveWall(); v.copy(pre); }
      else if (p.y - .3 > b.top) { this.leaveWall(); this.wallCd = .35; const s = clamp(pre.y, 8, G.climb?.L.falls && b.run ? 26 : 99); if (b.run) this.turbo = 0; v.set(-nx * Math.max(7, s * .55), Math.min(s * .55 + 6, 26), -nz * Math.max(7, s * .55)); this.mo.flip(false); this.snd.jump(1.2); }
      else if (along > .25 || d > 1.2) { const s = pre.length(); this.leaveWall(); v.copy(pre).addScaledVector(n, b.run ? 2 : 3); v.y = Math.max(v.y, 0) + 5 + s * .1; if (s > 16) this.mo.flip(); }
      else if (h.y === 1 && pre.y <= 0) { if (b.run?.down) { v.copy(n).multiplyScalar(22); this.wallCd = .4; this.land(-34); this.swing(Math.atan2(-nx, -nz), 7, -.04); } else { this.st = 'ground'; this.jumps = G.air; } }
    } else if (this.st !== 'fly' && h.y === 1) { if (this.st === 'air') { if (this.sp) { this.st = 'ground'; this.jumps = G.air; } else this.land(vy); } }
    else if (this.st === 'ground' && !h.y && floorAt(p.x, p.z, p.y - HY + .1) < p.y - HY - .25) { this.st = 'air'; this.air = 0; }
    else if (this.st === 'fly' && h.y === 1 && !fast && this.pitch < -.1 && moving) { this.st = 'ground'; this.land(-8); }
    if ((h.x || h.z) && !this.dead && this.wallCd <= 0 && h.wall && !this.sp && !this.dodge && !this.slam && (this.st === 'air' || (this.st === 'ground' && fast))) {
      const into = -(this.wish.x * h.x + this.wish.z * h.z), run = h.wall.run; if (run?.side && (h.x ? run.ax : run.az)) { const b = h.wall, w = (run.nx ? b.hx : b.hz) + HX + .02 - wrapD(p.x - b.x) * run.nx - wrapD(p.z - b.z) * run.nz; p.x += run.nx * w - h.x * .7; p.z += run.nz * w - h.z * .7; v.copy(pre); this.attach(b, run.nx, run.nz); } /* the narrow end of a wall: he slips round to its face */ else if (run?.down) { if (this.st === 'air' && h.x * run.nx + h.z * run.nz > .5) { v.copy(pre); this.attach(h.wall, h.x, h.x ? 0 : h.z); } } else if ((into > .25 || run && into > -.5 && this.st === 'air' || run?.cork || run && this.thrown > 0) && h.wall.top > p.y + 1.2 && h.wall.hy > 1.6) { v.x = pre.x * (h.x ? 0 : 1); v.z = pre.z * (h.z ? 0 : 1); this.v.y = Math.max(this.v.y, 0); this.attach(h.wall, h.x, h.x ? 0 : h.z); if (!run || !run.side && !run.stray) this.v.y = Math.max(this.v.y, Math.hypot(pre.x, pre.z) * .6); }
    }
    if (!this.sp && !this.dead && !this.slam && !(this.railCd > 0) && !G.climb?.away && (this.st === 'air' && this.v.y < 6 || this.st === 'ground' && fast)) { const R = catchRail(this.p, this.p.y - HY, this.v); if (R) this.catchOn(R); }
    if (this.st === 'air') G.wild?.bounce(this);
    this.animate(dt, moving, fast);
  }

  // ---------- light rails ----------
  catchOn(R) { this.rail = R; this.st = 'rail'; this.air = 0; this.jumps = G.air; this.mo.stop(); this.mo.land = null; this.dodge = null; this.atk = null; const o = this.p.clone(); R.sp = Math.max(20, Math.hypot(this.v.x, this.v.z), this.speed * .8); R.L.at(R.s, this.p, this.p, t2); this.p.y += HY + .06; this.off.add(o.sub(this.p)); this.stance = this.stanceBag.next(s => s !== 'handstand'); this.stanceT = rand(1.6, 3); this.snd.rail(); this.fx.ring(this.feet(), UP, 3, ICE, .35); this.fx.sparks(this.feet(), UP, 14, ICE); this.say('rail'); }
  leaveRail(k) { const R = this.rail; this.rail = null; this.st = 'air'; this.air = .1; this.railCd = .45; if (!R) return; R.L.at(R.s, this.p, tmp, t2); this.v.copy(t2).multiplyScalar(R.sp * R.dir); if (k) { this.v.y = Math.max(this.v.y, 0) * .6 + 14 * k; if (k >= 1) this.mo.flip(); this.snd.jump(1.2); this.fx.ring(this.feet(), UP, 2.4, ICE, .35); } }
  railTrick() { if (this.mo.trickNow) return false; const D = this.railBag.next(); this.mo.trick(D); G.callout?.(D.n); this.addFocus(9); this.rail.sp = Math.min(this.rail.sp + 7, 62); this.snd.swing(1.3); this.fx.sparks(this.feet(), UP, 16, HOT); this.stance = this.stanceBag.next(); this.stanceT = rand(1.6, 3); this.addCombo(1); return true; }
  railMove(dt, fast, inp) {
    const R = this.rail, A = this.atk; R.L.at(R.s, this.p, tmp, t2); const slope = t2.y * R.dir, my = inp.my; const want = fast ? 52 : my < -.3 ? 14 : 30; R.sp = damp(R.sp, want, fast ? 1.6 : .9, dt); R.sp = clamp(R.sp - slope * 16 * dt, 12, 66); R.s += R.sp * R.dir * dt;
    if (!R.L.closed && (R.s <= 0 || R.s >= R.L.len - 1)) { R.s = clamp(R.s, 0, R.L.len - 1); R.L.at(R.s, this.p, tmp, t2); this.leaveRail(0); this.v.copy(t2).multiplyScalar(R.sp * R.dir); this.v.y = Math.max(this.v.y, 0) + 16; this.railCd = 1; this.mo.flip(); this.snd.jump(.9); this.fx.ring(this.p, t2.clone(), 6, ICE, .5); return; } const n = R.L.p.length * R.L.step; if (R.L.closed) R.s = ((R.s % n) + n) % n;
    R.L.at(R.s, this.p, this.p, t2); this.p.y += HY + .06; this.v.copy(t2).multiplyScalar(R.sp * R.dir); this.ride = null; if (A) { A.t += dt; if (A.tg?.alive && A.dash && A.dist > 3) { this.leaveRail(.4); return; } if (!A.hit && A.t >= A.S.hit) { A.hit = true; this.strike(); } if (A.t >= A.S.dur) this.atk = null; }
    if (this.dead) { this.leaveRail(0); return; } this.addFocus(3 * dt); if ((this.stanceT -= dt) <= 0) { this.stanceT = rand(2, 4); this.stance = this.stanceBag.next(); this.mo.note('grind ' + this.stance); }
    if ((this.tipT = (this.tipT || 0) - dt) <= 0) { this.tipT = .028; const f = this.feet(); f.y -= .02; this.fx.sparks(f, t3.copy(t2).multiplyScalar(-.5 * R.dir).setY(.35), 2, Math.random() < .5 ? ICE : HOT); this.snd.grind(R.sp); }
  }
  /** Body language on a rail: [pitch, yaw, lift] of the whole body, then the limbs. */
  railPose(Z) {
    const s = this.stance, w = Math.sin(G.time * 3.1) * .08, lean = clamp(this.bank, -.4, .4); if (s === 'board' || s === 'low') Z.want({ hip: [0, s === 'low' ? -.44 : -.26, 0], spine: [s === 'low' ? .55 : .22, .35, lean], head: [-.10, .85, 0], LF: [.46, s === 'low' ? -.52 : -.71, .04], RF: [-.44, s === 'low' ? -.54 : -.72, 0], LK: [.5, .1, 1], RK: [-.5, .1, 1], LH: s === 'low' ? [.55, -.70, .25] : [.84, .28 + w, .12], RH: [-.80, .34 - w, -.10], B: [-.75, .5, -.2], E: [0, 0, 1] }, 13);
    else if (s === 'switch') Z.want({ hip: [0, -.24, 0], spine: [.16, -.35, -lean], head: [-.05, -.85, 0], LF: [.44, -.74, 0], RF: [-.46, -.72, .04], LK: [.5, .1, 1], RK: [-.5, .1, 1], LH: [.80, .36 - w, -.1], RH: [-.70, .05 + w, .45], B: [-.6, .7, .2], E: [0, 0, 1] }, 13);
    else if (s === 'stork') Z.want({ LF: [.02, -.985, .02], RF: [-.20, -.55, .12], RK: [-1, 0, .5], LH: [.92, .22 + w, 0], RH: [-.92, .22 - w, 0], B: [-.95, .25, 0], E: [0, 0, 1], spine: [0, 0, lean + w], head: [0, 0, -w] }, 12);
    else if (s === 'blade') Z.want(this.mo.down({ hip: [0, -.40, 0], spine: [.62, -.2, 0], head: [-.55, 0, 0], LF: [.06, -.52, .48], RF: [-.08, -.66, -.34], RH: [-.18, -.88, .25], E: [0, 0, 1], LH: [.70, .42 + w, -.35] }), 13);
    else Z.want({ LH: [.10, .97, .06], RH: [-.12, .97, .06], LP: [.8, 0, -.5], RP: [-.8, 0, -.5], spine: [-.12, 0, 0], head: [-.4, 0, 0], LF: [.40 + w, -.82, .32], RF: [-.40 + w, -.82, -.32] }, 13);
  }
  powers(dt) {
    for (const w of this.waves) { w.m.position.addScaledVector(w.dir, (w.sp || 52) * dt); w.done = !w.m.visible || w.m.t > w.m.life * .95; for (const e of G.targets()) if (!w.hit.has(e) && e.center.distanceTo(w.m.position) < (e.rad || .5) + (w.r || 2.6)) { w.hit.add(e); e.hurt(w.dmg || 3, w.dir, 'blade'); this.addCombo(1); this.snd.hit(); } const r = G.reflectNear(w.m.position, w.r || 3, w.dir, -1); if (r) { this.addCombo(r); G.stats.reflected += r; this.snd.clang(1); } }
    this.waves = this.waves.filter(w => !w.done); const s = this.speed;
    if (G.has(3) && s > 30 && !this.atk && this.ramT <= 0) for (const e of G.foes) if (e.alive && e.center.distanceTo(this.p) < (e.rad || .5) + 1.7) { const d = t3.copy(this.v).normalize().clone(); d.y = Math.max(d.y, .25); e.hurt(e.boss ? 2 : 4, d, 'ram'); this.ramT = e.boss ? .6 : .06; this.fx.ring(e.center, d, 4.5, ICE, .35); this.snd.hit(); this.addCombo(1); G.shake = Math.max(G.shake, .45); }
    if (s > 76 && !this.sonic) { this.sonic = true; const d = t3.copy(this.v).normalize().clone(); this.fx.ring(this.p, d, 9, ICE, .5); this.fx.ring(this.p, d, 5, HOT, .35); this.snd.boom(.45); G.shake = Math.max(G.shake, .45); } else if (s < 45) this.sonic = false;
  }
  /** In the air in front of a wall that pulls: he keeps falling along it and comes back to its face. */
  fallAlong(dt, W) { const v = this.v, n = t3.set(W.nx, 0, W.nz), q = v.dot(n), l = this.wish.x * W.ax + this.wish.z * W.az, c = v.x * W.ax + v.z * W.az; this.air += dt; const vn = q > 15 ? damp(q, -14, 4.5, dt) : Math.max(q - 30 * dt, -15), vl = damp(c, l * 24, 5, dt); v.set(n.x * vn + W.ax * vl, damp(v.y, this.turbo > 0 ? -92 : -66, 1.8, dt), n.z * vn + W.az * vl); this.slam = false; }
  wallMove(dt, moving, fast, mx, my, cf) {
    const D = this.box?.run; this.turbo = Math.max(0, (this.turbo || 0) - dt);
    if (D?.down) { const v = this.v, l = this.wish.x * D.ax + this.wish.z * D.az, c = v.x * D.ax + v.z * D.az, vl = damp(c, l * 26, 7, dt), f = this.wish.x * D.nx + this.wish.z * D.nz; this.wallT += dt; v.set(D.ax * vl, damp(v.y, this.turbo > 0 ? -92 : f < -.4 ? -44 : -66, this.turbo > 0 ? 5 : 2.4, dt), D.az * vl); return; }
    const n = this.wn, v = this.v; this.wallT += dt; const s = this.box?.run ? (this.turbo > 0 ? 78 : fast ? 43 + Math.min(G.climb.flow, 10) * .6 : 17) : fast ? TUNE.wallSprint : TUNE.wall; // pushing into the wall means "up"
    const into = -(this.wish.x * n.x + this.wish.z * n.z), tx = this.wish.x + n.x * into, tz = this.wish.z + n.z * into; const look = this.pitch * my * .9; let ux = into * 1.15 + look; const d = t2.set(tx, ux, tz); if (d.lengthSq() > 1) d.normalize(); if (this.box?.run) d.y *= .76; if (this.turbo > 0) d.y *= .6;
    const k = this.turbo > 0 ? 6 : fast ? 4 : 8; if (moving) { v.x = damp(v.x, d.x * s, k, dt); v.y = damp(v.y, d.y * s, k, dt); v.z = damp(v.z, d.z * s, k, dt); if (into < -.75 && this.wallT > .2) { this.leaveWall(); v.addScaledVector(n, 5); } } else { v.x = damp(v.x, 0, 7, dt); v.z = damp(v.z, 0, 7, dt); v.y = damp(v.y, this.wallT > .5 ? -3 : 0, 6, dt); }
  }
  animate(dt, moving, fast) {
    const rig = this.rig, v = this.v, p = this.p, hs = Math.hypot(v.x, v.z), busy = this.atk || this.dead || this.sp; let up = t2.set(0, 1, 0).clone(), foot = new V3(0, -HY, 0), pitchX = 0;
    // facing
    if (!busy) { if (this.st === 'wall') { const s = v.clone().addScaledVector(this.wn, -v.dot(this.wn)); if (s.length() > 1.5) this.wantFwd.copy(s).normalize(); } else if (this.guard && !fast) { this.wantFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); } else if (this.st === 'fly' && this.speed > 8) this.wantFwd.copy(v).normalize(); else if (hs > 1.2 && !this.dodge && (moving || (this.st !== 'ground' && this.hurtT > .5))) this.wantFwd.set(v.x, 0, v.z).normalize(); else if (Math.abs(this.wantFwd.y) > .01) { this.wantFwd.y = 0; this.wantFwd.normalize(); } }
    if (this.st === 'wall') { const s = Math.max(4, this.speed), clim = this.speed < 2 ? .9 : clamp(Math.abs(v.y) / s, 0, 1), k = lerp(.35, 1, clim ** 4); this.clim = clim; up.set(this.wn.x * k, 1 - k, this.wn.z * k); if (Math.abs(this.wantFwd.y) > .8 || this.box?.run?.down) up.copy(this.wn); up.normalize(); foot.copy(this.wn).multiplyScalar(-HX + .02); foot.y = -.55 * (1 - clim); }
    else if (this.st === 'fly' && this.speed > 8) { up.copy(this.wantFwd).multiplyScalar(-this.wantFwd.y).add(UP); if (up.lengthSq() < .01) up.copy(this.up); up.normalize(); }
    const turn = this.fwd.x * this.wantFwd.z - this.fwd.z * this.wantFwd.x; this.bank = damp(this.bank || 0, clamp(turn * clamp(hs / 14, 0, 1.4), -.6, .6), 8, dt);
    this.fwd.lerp(this.wantFwd, 1 - Math.exp(-(this.atk ? 40 : 14) * dt)); if (this.fwd.lengthSq() < .02) this.fwd.copy(this.wantFwd); this.fwd.normalize(); this.up.lerp(up, 1 - Math.exp(-13 * dt)).normalize(); this.off.lerp(foot, 1 - Math.exp(-15 * dt));
    // root orientation: +Z forward, +Y up
    const z = this.fwd.clone().addScaledVector(this.up, -this.fwd.dot(this.up)); if (z.lengthSq() < 1e-3) z.copy(this.wantFwd).addScaledVector(this.up, -this.wantFwd.dot(this.up)); z.normalize(); const x = t3.crossVectors(this.up, z).normalize(); mat.makeBasis(x, this.up, z); rig.root.quaternion.setFromRotationMatrix(mat); rig.root.position.copy(p).add(this.off);
    // body rotation for flips, spins, leans
    let rx = 0, ry = 0, rz = this.bank * .7; if (this.st === 'ground' && !busy) rx = clamp(hs * .0045, 0, .2);
    const mo = this.mo, Z = mo.pose, tr = mo.turn(dt); Z.begin(); rx += tr[0]; ry += tr[1]; rz += tr[2]; if (mo.hop) rig.root.position.addScaledVector(this.up, mo.hop * (this.st === 'ground' || this.st === 'rail' ? 1 : 0));
    // headfirst or belly-down on long falls, upright again before the ground arrives
    let ln = 0; if (this.st === 'air' && !busy && !this.slam && !mo.trickNow && !this.guard && v.y < -14 && this.air > .5) { const h = p.y - HY - floorAt(p.x, p.z, p.y); if (h > -v.y * .42 + 3) ln = mo.fallS === 'dive' ? 2.35 : mo.fallS === 'sky' ? 1.25 : 0; } this.leanX = damp(this.leanX, ln, 7, dt); rx += this.leanX;
    { const q = this.stanceR, on = this.st === 'rail', s = this.stance, H = s === 'handstand', yw = !on || H || s === 'stork' || s === 'blade' ? 0 : s === 'switch' ? 1.25 : -1.25; q[0] = damp(q[0], on && H ? Math.PI : 0, 9, dt); q[1] = damp(q[1], yw, 10, dt); q[2] = damp(q[2], on && H ? -.13 : 0, 9, dt); if (q[0] > .003 || Math.abs(q[1]) > .003) { rx += q[0]; ry += q[1]; rig.root.position.addScaledVector(this.up, q[2]); } }
    if (this.sp) { [rx, ry, rz] = this.sp.rot; if (this.sp.lift) rig.root.position.y += this.sp.lift; }
    if (this.slam) rx += .35; rig.pivot.rotation.set(rx, ry, rz, 'YXZ');
    // clips
    const both = (n, o) => rig.play('both', n, o), T_ = mo.trickNow, fight = G.foes?.some?.(e => e.alive && e.center.distanceTo(p) < 40); let still = false, wallHand = null;
    if (!busy) {
      if (T_ && T_.t > 0) { if (!this.rolling || this.st !== 'ground') both('Jump_Loop', { fade: .08 }); }
      else if (this.st === 'rail') both('Sword_Idle', { fade: .14 });
      else if (this.dodge || this.slam || (this.poseT > 0 && this.st === 'ground')) { }
      else if (this.st === 'wall') { both(this.speed > 2 ? 'Sprint_Loop' : 'Crouch_Idle_Loop', { speed: clamp(this.speed / 11, .8, 2.3), fade: .10 }); wallHand = !this.box?.run?.down; }
      else if (this.st === 'fly') this.speed > 14 ? both('Swim_Fwd_Loop', { key: 'dart', from: .44, to: .62, speed: .25, fade: .25 }) : both('Swim_Idle_Loop', { fade: .25, speed: .7 });
      else if (this.st === 'air') { if (this.air > .16 && (v.y < 6 || this.air > .5) || this.guard) both('Jump_Loop', { fade: .22 }); }
      else if (this.landT <= 0 || (moving && !this.rolling && this.landT < .2)) { this.rolling = false; const sp = hs; if (sp > 13) both('Sprint_Loop', { speed: clamp(sp / 9.5, 1, 2.6), fade: .16 }); else if (sp > 1) { const back = this.guard && v.x * this.fwd.x + v.z * this.fwd.z < -1 ? -1 : 1; both('Jog_Fwd_Loop', { speed: back * clamp(sp / 6.2, .5, 1.7), fade: .16 }); } else { still = !this.guard; both(G.state === 'menu' ? 'Idle_Loop' : 'Sword_Idle', { fade: .22 }); } }
    }
    rig.update(dt); rig.gl = 0;
    // everything below is laid over the clips
    let drag = false; if (mo.land && (mo.land.t += dt) > mo.land.d + (still ? .25 : 0) || (mo.land && (this.st !== 'ground' || this.atk || (moving && !this.rolling && mo.land.n !== 'slide' && mo.land.t > .22)))) mo.land = null;
    if (!this.dead) {
      if (T_?.P && T_.t > -.02 && T_.t < T_.d * .82 && !this.atk && !this.sp) Z.want(T_.P, 24);
      if (this.sp) this.arts.pose(dt, Z);
      else if (this.atk) mo.swing(this.atk);
      else if (this.deflectT > 0 && this.defl) Z.want(this.defl, 75);
      else if (this.guard && this.gp) { Z.want(this.gp, 24); Z.want({ spine: [clamp(-this.pitch * .5, -.5, .5), 0, 0] }, 14); }
      else if (mo.land) { const A = mo.land; Z.want(A.n === 'plunge' ? mo.down({ ...A.P, E: [0, 0, 1] }) : A.n === 'three' ? { ...A.P, B: [-.55, .30, -.78], E: [0, 1, 0] } : A.P, A.k); if (A.n === 'three' && Z.sh) { const q = new V3().copy(this.landS || p).addScaledVector(this.fwd, .42); q.y = p.y - HY + .06; Z.pin('L', q, UP, this.fwd.clone()); } if (A.n === 'slide' || A.n === 'skid') drag = hs > 4; }
      else if (T_ && T_.t > 0) { }
      else if (this.st === 'rail') this.railPose(Z);
      else if (wallHand) this.wallPose(dt, Z);
      else if (this.st === 'fly') { if (this.speed > 14) { mo.soaring(dt); if ((mo.T.barrel = (mo.T.barrel ?? 3) - dt) <= 0) { mo.T.barrel = rand(4, 9); if (this.speed > 40 && !this.guard) mo.trick({ n: 'barrel roll', z: 1, d: .75, hop: 0 }); } } else mo.hovering(dt); }
      else if (this.st === 'air' && this.air > .2 && !this.slam) { const f = mo.style('fall', dt, 3, 6); if (f !== 'clip' && (f !== 'dive' || this.leanX > .4)) Z.want(POSE[f], 9); }
      else if (this.st === 'ground' && hs > 13 || this.box?.run?.down && this.st === 'wall') { if (mo.running(dt) === 'drag') { const t = this.tip(1); if (this.st === 'ground' && t.y < p.y - HY + .45 && (this.tipT = (this.tipT || 0) - dt) <= 0) { this.tipT = .03; t.y = p.y - HY + .03; this.fx.sparks(t, t3.copy(v).multiplyScalar(-.02).setY(.25), 2); } } }
      if (still && G.wild?.sit) { mo.idle = null; mo.T.idle = 3; Z.want({ hip: [0, -.46, 0], LF: [-.30, -.34, .36], RF: [.30, -.28, .40], LK: [1, .15, .5], RK: [-1, .15, .5], LH: [.42, -.72, .40], RH: [-.42, -.72, .40], B: [.95, .05, .3], E: [0, 0, 1], spine: [.06 + .03 * Math.sin(G.time * 1.2), 0, 0], head: [.18, 0, 0] }, 6); }
      else if (still && !mo.land && !this.atk && this.deflectT <= 0 && !T_ && G.state !== 'pause') mo.idling(dt, fight); else if (mo.idle) { mo.idle = null; mo.T.idle = rand(2, 5); rig.gl = 0; }
    }
    if (!wallHand || this.atk || this.guard || this.deflectT > 0) { this.scrape.on = false; if (rig.swordL.visible) { rig.swordL.visible = false; rig.sword.visible = true; } }
    rig.root.updateMatrixWorld(true); Z.apply(dt); this.prevP = (this.prevP || new V3()).copy(p); if (!this.wallTouch) this.scrape.on = false; this.scrape.update(dt); this.wallTouch = false; rig.set('uGl', rig.gl || 0);
    if (drag && (this.tipT = (this.tipT || 0) - dt) <= 0) { this.tipT = .025; const f = this.feet(); f.y += .04; this.fx.sparks(f, t3.copy(v).multiplyScalar(-.015).setY(.3), 3); }
    rig.glow.value = damp(rig.glow.value, this.slow || this.bonus > 0 ? 1 : this.atk ? 1 : this.guard ? .55 : .08, 7, dt); const w = tmp.copy(v).multiplyScalar(-1); if (this.st === 'ground' || this.st === 'wall') w.multiplyScalar(.85); rig.wind.value.copy(w).multiplyScalar(.0062).clampLength(0, .20); rig.wind.value.y += Math.sin(G.time * 5) * .012;
    if (mo.trickNow) w.addScaledVector(this.up, 14); w.addScaledVector(t2.set(.6, .15, .8), 2.2); rig.tails.update(rig, dt, w.clampLength(0, 19));
    // blade ribbon
    if (this.atk?.dash && this.atk.t < this.atk.dT) this.fx.blade.pts.length = 0; else if (this.atk || this.deflectT > .05 || (this.sp?.D.trail && rig.sword.visible)) this.fx.blade.push(this.tip(.30), this.tip(1)); else if (this.fx.blade.pts.length) { }
    // speed streaks
    const s = this.speed; if (s > 22) { const b = rig.bones, P = [['handL', .022], ['handR', .022], ['footL', .022]]; const sd = new V3().crossVectors(v, t2.copy(G.camPos).sub(p)).normalize(); P.forEach(([n, w], i) => { const q = new V3().setFromMatrixPosition(b[n].matrixWorld); this.fx.streaks[i].push(q.clone().addScaledVector(sd, w), q.addScaledVector(sd, -w)); }); if ((this.streakT -= dt) <= 0) { this.streakT = s > 60 ? .10 : .13; this.fx.ghost(this.slow ? ICE : PETAL, .34); } }
    // steps
    if ((this.st === 'ground' && hs > 2) || (this.st === 'wall' && s > 2)) { if ((this.stepT -= dt * clamp(s, 5, 30)) <= 0) { this.stepT = 2.9; this.snd.foot(clamp(s / 30, .35, 1)); if (s > 15) { const f = this.feet(); this.fx.burst(f, 3, 4, PETAL, { up: 1.5, life: .4, s1: .06 }); } } }
  }
  /** One hand always finds the building: the near arm when running along it, either arm when going up. */
  wallPose(dt, Z) {
    const mo = this.mo, n = this.wn, left = t3.crossVectors(this.up, this.fwd).normalize(), near = -left.dot(n), up = this.clim > .75, slow = this.speed < 2; if (!up && Math.abs(near) > .25) mo.handS = near > 0 ? 'L' : 'R'; else if ((mo.T.hand -= dt) <= 0) { mo.T.hand = rand(1.4, 3); mo.handS = mo.handS === 'L' ? 'R' : 'L'; mo.note('climb hand ' + mo.handS); }
    const S = mo.handS, sg = S === 'L' ? 1 : -1, k = clamp((this.clim - .30) / .45, 0, 1), far = S === 'L' ? 'R' : 'L';
    const gap = Z.touch[S] > .2 || this.wallT > .2 ? this.handGap || .5 : .5; this.low = clamp((this.low || 0) + (gap - .47) * 9 * dt, 0, 1); const low = this.low;
    // going up he drops low, almost on all fours, so the hand can reach the glass
    Z.want({ hip: [0, lerp(-.03, slow ? -.40 : -.28, k) - .16 * low, 0], hipR: [lerp(.02, .50, k), 0, sg * -.28 * low * (1 - k)], spine: [lerp(.10, .55, k) + .35 * low * k, -sg * .18 * k, -sg * (lerp(.06, .16, k) + .45 * low * (1 - k))], head: [lerp(-.05, -.85, k), 0, 0] }, 14); Z.w.plant.t = 1;
    const Lh = far === 'R' ? 'RH' : 'LH'; Z.want({ [Lh]: [-sg * lerp(.52, .40, k), lerp(-.55, -.25, k), lerp(-.55, -.86, k)] }, 12, .75); if (Z.touch[S] > .5 && this.speed > 24 && this.trailHand) Z.want({ spine: [.08, sg * .25, 0] }, 10);
    if (S === 'R' && !this.guard && !this.atk) { this.rig.swordL.visible = true; this.rig.sword.visible = false; } else if (S === 'L') { this.rig.swordL.visible = false; this.rig.sword.visible = true; }
    if (!Z.sh || !this.prevP || this.wallT < .06) return; const sh = Z.sh[S].clone().sub(this.prevP).add(this.p), face = this.p.clone().addScaledVector(n, -HX), d = sh.clone().sub(face).dot(n), run = t2.copy(this.v).addScaledVector(n, -this.v.dot(n)); run.lengthSq() > 1 ? run.normalize() : run.set(0, 1, 0);
    const reach = Math.sqrt(Math.max(.0025, .535 ** 2 - Math.max(0, d - .05) ** 2)), bob = Math.sin(G.time * 13) * .05, a = up ? (this.trailHand ? .75 : .9) : this.trailHand ? -.55 : .70, off = run.clone().multiplyScalar(a + bob).addScaledVector(UP, up ? 0 : .42 + bob); if (up) off.addScaledVector(t3.crossVectors(this.up, this.fwd).normalize(), sg * .35); off.setLength(Math.min(reach, .40));
    const q = sh.addScaledVector(n, -(d - .035)).add(off), fing = (up ? run.clone() : run.clone().multiplyScalar(this.trailHand ? .35 : .6).addScaledVector(UP, .8)).normalize(); Z.pin(S, q, n, fing); this.wallTouch = true; this.handGap = d;
    // his touch leaves a cold scratch in the building
    const e = q.clone().addScaledVector(fing, .10).addScaledVector(n, -.018); if (!this.scrape.on || this.scrape.side !== S) { this.scrape.pts.length = 0; this.scrape.on = true; this.scrape.side = S; } if (this.speed > 3) { const w = t3.crossVectors(n, run).normalize(); this.scrape.push(e.clone().addScaledVector(w, .035), e.clone().addScaledVector(w, -.035)); if ((this.tipT = (this.tipT || 0) - dt) <= 0) { this.tipT = .035; this.fx.sparks(e, run.clone().multiplyScalar(-.35).addScaledVector(n, .22), 1, ICE); } }
  }
  /** Runs on real time so the view stays smooth in slow motion. */
  camera(cam, dt, aspect) {
    if (G.cars?.ride) return G.cars.camera(cam, dt, aspect);
    const C_ = this.sp?.cam, yaw0 = this.yaw; if (this.orb) { this.orb = G.slowT > 0 ? this.orb : 0; } this.camO = damp(this.camO || 0, (C_?.o || 0) + (this.orb || 0), 4.5, dt); this.camX = damp(this.camX || 0, C_?.d || 0, 4.5, dt); this.holdK = damp(this.holdK || 0, this.hold ? .85 : 0, this.hold ? 10 : 6, dt); if (this.hold) this.holdP = (this.holdP || new V3()).copy(this.hold); this.yaw += this.camO;
    const s = this.speed, k = clamp((s - 10) / 60, 0, 1), wall = this.st === 'wall', fly = this.st === 'fly'; const dir = this.aimDir();
    const B = G.director?.boss; this.big = damp(this.big || 0, B?.alive && B.center.distanceTo(this.p) < 20 ? (B.K.scale - 1) : 0, 2.5, dt); // room for a tall enemy
    const near = G.inp?.thumbs ? .88 : 1, wantD = near * lerp(4.4, 5.9, k) + (fly ? .5 : 0) + (wall ? .5 : 0) + this.camX + this.big * 1.25; this.dist = damp(this.dist, wantD, 5, dt); const right = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const tgt = this.p.clone().addScaledVector(UP, (wall ? .35 : .72) + this.big * .34).addScaledVector(right, .55 * (1 - k)).addScaledVector(wall ? this.wn : UP, wall ? 1.2 : 0); { const D = wall && this.box?.run?.down ? this.box.run : this.st === 'air' && this.downW; this.camD = damp(this.camD || 0, D ? 1 : 0, 5, dt); if (D) (this.camN ||= new V3()).set(D.nx, 0, D.nz); if (this.camD > .01) tgt.addScaledVector(this.camN, this.camD * (wall ? 2.6 : 3.4)).addScaledVector(UP, -this.camD * 2.2); } if (!this.camI) { this.look.copy(tgt); this.camI = true; this.holdK = 0; } if (this.holdK > .01 && this.holdP) tgt.lerp(tmp.copy(this.holdP).addScaledVector(UP, .6), this.holdK);
    // the look point trails the hero a touch, never far
    const lag = 1 - Math.exp(-(22 + s * .5) * dt); this.look.lerp(tgt, lag); const off = this.look.clone().sub(tgt); if (off.length() > 1.6 && this.holdK < .05) this.look.copy(tgt).add(off.setLength(1.6));
    const back = dir.clone().multiplyScalar(-1); let d = this.dist; const hit = raycast(this.look, back, d + .3, .28); if (hit.t < d + .3) d = Math.max(.9, hit.t - .15); this.dNow = damp(this.dNow, d, d < this.dNow ? 30 : 5, dt);
    const old = this.camP.clone(); this.camP.copy(this.look).addScaledVector(back, this.dNow); if (this.camP.y < .35) this.camP.y = .35; this.camV.copy(this.camP).sub(old).divideScalar(Math.max(dt, .001)).clampLength(0, 120);
    const side = wall ? right.dot(this.wn) : 0; this.roll = damp(this.roll, wall ? -side * (this.box?.run?.cork ? .26 : .16) : -this.bank * .12, 5, dt); const sh = G.shake * G.shake, t = G.time * 38;
    cam.position.copy(this.camP).addScaledVector(right, (Math.sin(t * 1.3) + Math.sin(t * 2.1)) * .10 * sh); cam.position.y += Math.sin(t * 1.7) * .12 * sh; cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + dir.x, cam.position.y + dir.y, cam.position.z + dir.z); cam.rotateZ(this.roll + Math.sin(t) * .02 * sh);
    const portrait = aspect < 1 ? 14 : 0; this.fov = damp(this.fov, lerp(66, 98, k) * near + portrait - (this.slow ? 6 : 0), 5, dt); cam.fov = this.fov; this.yaw = yaw0;
  }
}
