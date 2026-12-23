// Bullets and enemies.
import * as T from 'three';
import { G, U, clamp, lerp, damp, rand, wrapD } from './shared.js';
import { moveBody, raycast, floorAt, inside } from './world.js';
import { Rig, charMat, merged, finish, katana } from './rig.js';
import { ICE, RED, HOT } from './fx.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), a = new V3(), b = new V3(), c = new V3(), m4 = new T.Matrix4();
const BLUE = [.5, .85, 1];

// ---------- bullets ----------
export const bullets = []; let wipes = 0;
/** Safe to call from inside updateBullets (a reflected bullet can end the fight mid-loop). */
export function wipeBullets() { bullets.length = 0; wipes++; }
export function fire(from, dir, speed, o = {}) { if (bullets.length > 260) bullets.shift(); bullets.push({ p: from.clone(), v: dir.clone().normalize().multiplyScalar(speed), t: 0, life: o.life || 4, mine: false, dmg: o.dmg || 8, by: o.by, s: o.s || .05, near: false }); }
function turn(bl, tg, dir) { bl.mine = true; bl.t = 0; bl.life = 2.2; bl.tg = tg; const d = tg?.alive ? a.copy(tg.center).sub(bl.p).normalize() : dir; bl.v.copy(d).multiplyScalar(115);
  if (G.has(4) && !bl.split) { bl.split = true; let k = 0; for (const e of G.foes) { if (!e.alive || e === tg || k > 1 || e.center.distanceTo(bl.p) > 60) continue; k++; extra.push({ p: bl.p.clone(), v: b.copy(e.center).sub(bl.p).normalize().multiplyScalar(115).clone(), t: 0, life: 2.2, mine: true, dmg: 8, s: .05, tg: e, trail: true, split: true }); } } }
const extra = []; // split bullets wait here so the list never grows while it is being walked
G.reflectNear = (p, r, fwd, minDot) => { let n = 0; for (const q of bullets) { if (q.mine) continue; a.copy(q.p).sub(p); const d = a.length(); if (d > r || a.normalize().dot(fwd) < minDot) continue; turn(q, q.by?.alive ? q.by : G.player.pick(70), G.player.aimDir()); n++; } return n; };
G.nearMiss = (p, r) => { for (const q of bullets) if (!q.mine) { a.copy(p).sub(q.p); const d = a.length(); if (d < r && a.dot(q.v) > 0) return true; } for (const e of G.foes) if (e.alive && e.st === 'swing' && e.center.distanceTo(p) < 5) return true; return false; };
G.clearBullets = (p, r) => { for (let i = bullets.length - 1; i >= 0; i--) if (!bullets[i].mine && bullets[i].p.distanceTo(p) < r) bullets.splice(i, 1); };
G.drawBullets = C => { const cp = G.camPos; for (const q of bullets) { const d = q.p.distanceTo(cp), s = Math.max(q.s, d * .0024), v = q.v.length(), len = clamp(v * .022, .5, 2.4), k = len / s; a.copy(q.v).multiplyScalar(1 / v); const col = q.mine ? BLUE : RED; C.put(q.p.x, q.p.y, q.p.z, s, a.x, a.y, a.z, 7, q.mine ? ICE : HOT, 4.2); C.put(q.p.x - a.x * len * .6, q.p.y - a.y * len * .6, q.p.z - a.z * len * .6, s * .6, a.x, a.y, a.z, k * 1.4, col, 2.6); if (q.trail) for (let i = 1; i < 4; i++) C.put(q.p.x - a.x * i * .7, q.p.y - a.y * i * .7, q.p.z - a.z * i * .7, s * .5, a.x, a.y, a.z, 1, col, 1.4); } for (const e of G.foes) if (e.alive && e.laser > 0) { a.copy(e.aimAt).sub(e.muz); const l = Math.min(a.length(), 90); a.normalize(); C.put(e.muz.x + a.x * l / 2, e.muz.y + a.y * l / 2, e.muz.z + a.z * l / 2, .012 + .02 * e.laser, a.x, a.y, a.z, l / (.012 + .02 * e.laser), RED, .5 + e.laser * 2.4); } };
export function updateBullets(dt) {
  if (extra.length) bullets.push(...extra.splice(0));
  const P = G.player, fx = G.fx, gen = wipes; let j = 0;
  for (let i = 0; i < bullets.length; i++) {
    const q = bullets[i]; q.t += dt; if (q.t > q.life) continue; let dead = false;
    if (q.mine && q.tg?.alive) { const s = q.v.length(); a.copy(q.tg.center).sub(q.p).normalize(); q.v.lerp(a.multiplyScalar(s), 1 - Math.exp(-14 * dt)).setLength(s); }
    const L = q.v.length() * dt, n = Math.max(1, Math.ceil(L / .9));
    for (let k = 0; k < n && !dead; k++) {
      q.p.addScaledVector(q.v, dt / n);
      if (q.mine) { for (const e of G.targets(true)) if (e.center.distanceTo(q.p) < (e.rad || .5) + .55) { e.hurt(e.boss ? 3 : 4, a.copy(q.v).normalize().clone(), 'bullet'); fx.star(q.p, 1.3, ICE); fx.sparks(q.p, a.copy(q.v).normalize().negate(), 8, ICE); dead = true; break; } }
      else { // body is a vertical capsule around the hero's centre
        b.copy(q.p).sub(P.p); const h = P.st === 'wall' ? 0 : clamp(b.y, -.55, .55); b.y -= h; const d = b.length();
        if (d < (P.guard ? 1.15 : .52)) { const r = P.bullet(q); if (r === 'reflect') { turn(q, q.by?.alive ? q.by : P.pick(70), P.aimDir()); q.trail = true; P.parry(1, false, q.p); } else if (r === 'hit') { dead = true; } }
        else if (!q.near && d < 1.9) { q.near = true; G.snd.whiz(); if (G.player.slow) P.addFocus(1.5); }
      }
      if (!dead && inside(q.p.x, q.p.y, q.p.z)) { a.copy(q.v).normalize().negate(); fx.sparks(q.p, a, 5, q.mine ? ICE : HOT); dead = true; }
    }
    if (wipes !== gen) return; if (!dead) bullets[j++] = q;
  } bullets.length = j;
}

// ---------- people ----------
const KIND = {
  gun: { hp: 4, scale: 1, speed: 6, acc: [1, .07, .04], base: [.42, .39, .38] },
  blade: { hp: 5, scale: 1.02, speed: 12, acc: [1, .16, .03], base: [.30, .27, .27] },
  heavy: { hp: 15, scale: 1.28, speed: 3.6, acc: [1, .05, .05], base: [.22, .20, .21] },
};
class Foe {
  constructor(scene, boss) {
    this.scene = scene; this.boss = !!boss; const rig = this.rig = new Rig(charMat(5)); this.alive = false; this.b = { p: new V3(), v: new V3(), hx: .4, hy: .92, step: 1.4 }; this.center = this.b.p; this.v = this.b.v; this.rad = .5; this.muz = new V3(); this.aimAt = new V3(); this.laser = 0; this.fwd = new V3(0, 0, 1);
    const hr = rig.bindPos('handR'), hl = rig.bindPos('handL'), slab = o => charMat(6, o);
    const gunG = () => merged([new T.BoxGeometry(.25, .034, .05).translate(-.13, 0, .055), new T.BoxGeometry(.04, .03, .12).translate(-.05, 0, -.01), finish(new T.BoxGeometry(.16, .037, .008), [1, 0]).translate(-.12, 0, .055)]);
    this.gun = rig.attach('handR', new T.Mesh(gunG(), slab()), new V3(hr.x - .05, hr.y - .03, hr.z + .02));
    this.big = rig.attach('handR', new T.Mesh(merged([new T.BoxGeometry(.62, .09, .12).translate(-.2, 0, .06), new T.CylinderGeometry(.05, .05, .2, 6).rotateZ(Math.PI / 2).translate(-.55, 0, .06), finish(new T.BoxGeometry(.4, .094, .012), [1, 0]).translate(-.2, 0, .06)]), slab()), new V3(hr.x - .05, hr.y - .03, hr.z + .02));
    this.sw = rig.attach('handR', katana({ value: 1 }, [1, .10, .04]), new V3(hr.x - .085, hr.y - .03, hr.z + .03));
    this.arm = rig.attach('spine003', new T.Mesh(merged([new T.BoxGeometry(.30, .30, .06).rotateX(.10).translate(0, 1.33, .165), new T.BoxGeometry(.34, .40, .07).translate(0, 1.32, -.16), finish(new T.BoxGeometry(.03, .26, .01), [1, 0]).translate(0, 1.33, .20)]), slab()));
    this.sho = [-1, 1].map(s => rig.attach(s < 0 ? 'upper_armR' : 'upper_armL', new T.Mesh(merged([new T.BoxGeometry(.18, .06, .20).rotateZ(-s * .2).translate(s * .25, 1.53, 0)]), slab())));
    this.root = rig.root; this.root.visible = false; scene.add(this.root); this.t = 0;
  }
  spawn(type, x, y, z, home) {
    const K = this.K = KIND[type]; this.type = type; this.hp = this.max = K.hp * G.diff.hp; this.b.hy = .92 * K.scale; this.b.hx = .4 * K.scale; this.b.p.set(x, y + this.b.hy + .02, z); this.v.set(0, 0, 0); this.rig.root.scale.setScalar(K.scale); this.alive = true; this.st = 'in'; this.t = 0; this.cd = rand(.5, 1.8); this.hit = 0; this.warn = 0; this.laser = 0; this.home = home; this.root.visible = true; this.rad = .5 * K.scale; this.blind = 0; this.strafe = rand() < .5 ? -1 : 1; this.gl = 1;
    this.gun.visible = type === 'gun'; this.big.visible = type === 'heavy'; this.sw.visible = type === 'blade'; this.arm.visible = type !== 'gun'; this.sho.forEach((s, i) => s.visible = type === 'heavy' || (type === 'blade' && i === 0));
    const R = this.rig; R.body.material.uniforms.uBase.value.setRGB(...K.base); R.mats.forEach(m => { if (m.uniforms.uStyle.value !== 3) m.uniforms.uAccent.value.setRGB(...K.acc); }); R.set('uDis', 1); R.set('uGl', 1); R.play('both', type === 'gun' ? 'Pistol_Idle_Loop' : 'Sword_Idle', { fade: .01, restart: true });
    this.face(G.player.p, 99); G.fx.burst(this.center, 14, 5, RED, { g: -2, life: .7, up: 0 });
  }
  face(p, k) { a.copy(p).sub(this.center); a.y = 0; if (a.lengthSq() < .01) return; a.normalize(); this.fwd.lerp(a, clamp(k, 0, 1)); if (this.fwd.lengthSq() < .01) this.fwd.copy(a); this.fwd.normalize(); }
  hurt(d, dir, src) {
    if (!this.alive || this.st === 'dead') return; this.hp -= d; this.hit = 1; const fx = G.fx, p = this.center; fx.burst(p, 12, 9, RED, { vx: dir.x * 7, vy: dir.y * 5, vz: dir.z * 7, s1: .08 }); fx.star(p, src === 'blade' ? 1.9 : 1.1, HOT, .13); if (src === 'blade') fx.sparks(p, dir, 12);
    if (this.hp <= 0) return this.kill(dir, src); if (this.type === 'heavy' && src !== 'slam' && this.hp > this.max * .35 && Math.random() < .6) return;
    this.st = 'stun'; this.t = 0; this.laser = 0; this.warn = 0; this.v.set(dir.x * 7, Math.max(2.5, dir.y * 6), dir.z * 7); this.rig.play('both', Math.random() < .5 ? 'Hit_Chest' : 'Hit_Head', { hold: true, fade: .04, restart: true });
  }
  kill(dir, src) {
    this.st = 'dead'; this.t = 0; this.alive = false; this.laser = 0; const p = this.center; this.v.set(dir.x * 11, Math.max(4.5, dir.y * 9 + 3), dir.z * 11); this.rig.play('both', 'Death01', { from: .45, to: 1.5, hold: true, fade: .08, restart: true, speed: 1.3 });
    G.fx.burst(p, 34, 11, RED, { vx: dir.x * 9, vz: dir.z * 9, life: 1.2, s1: .13, mix: .2 }); G.fx.light(p, 7, .2); G.snd.kill(); G.onKill(this, src);
  }
  muzzle() { const h = this.rig.bones.handR; this.muz.setFromMatrixPosition(h.matrixWorld).addScaledVector(this.fwd, .32 * this.K.scale); this.muz.y += .04; }
  edgeAhead(d) { return this.center.y - this.b.hy - floorAt(this.center.x + d.x * 1.6, this.center.z + d.z * 1.6, this.center.y) > 2.2; }
  update(dt) {
    const R = this.rig, P = G.player, p = this.center, v = this.v, K = this.K; this.t += dt; this.hit = Math.max(0, this.hit - dt * 7); R.set('uHit', this.hit);
    if (this.st === 'dead') { v.y -= 22 * dt; moveBody(this.b, dt); v.x *= 1 - 2 * dt; v.z *= 1 - 2 * dt; R.set('uDis', clamp((this.t - .15) / .75, 0, 1)); R.set('uGl', clamp(this.t, 0, .6)); if (this.t > .95) { this.root.visible = false; this.st = 'off'; return; } return this.pose(dt); }
    const dx = P.p.x - p.x, dy = P.p.y - p.y, dz = P.p.z - p.z, dist = Math.hypot(dx, dy, dz), hd = Math.hypot(dx, dz); const dir = b.set(dx, 0, dz).normalize().clone();
    this.cd -= dt; let gx = 0, gz = 0, clip = null, spd = 1; const grounded = this.b.hit?.y === 1; this.gl = damp(this.gl, 0, 5, dt); if (Math.random() < dt * .35) this.gl = .5;
    if (this.st === 'in') { R.set('uDis', clamp(1 - this.t / .55, 0, 1)); if (this.t > .6) { this.st = 'move'; R.set('uDis', 0); } }
    else if (this.st === 'stun') { v.x = damp(v.x, 0, 3, dt); v.z = damp(v.z, 0, 3, dt); if (this.t > .42) { this.st = 'move'; this.cd = Math.max(this.cd, .5); } }
    else if (P.dead) { clip = 'Idle_Loop'; }
    else if (this.type === 'blade') this.blade(dt, dir, dist, hd, dy, grounded, o => { gx = o.x; gz = o.z; });
    else this.shooter(dt, dir, dist, hd, dy, o => { gx = o.x; gz = o.z; });
    if (this.st === 'move') for (const o of G.foes) { if (o === this || !o.alive || o.type === 'drone' || !o.b) continue; const ox = p.x - o.center.x, oz = p.z - o.center.z, od = Math.hypot(ox, oz); if (od < 1.7 && Math.abs(p.y - o.center.y) < 2) { const k = (1.7 - od) * 4.5, an = this.ph0 ??= Math.random() * 6.283; gx += od > .05 ? ox / od * k : Math.cos(an) * k; gz += od > .05 ? oz / od * k : Math.sin(an) * k; } } // nobody stands inside anybody else
    if (this.st === 'move' || this.st === 'aim' || this.st === 'fire') { v.x = damp(v.x, gx, 8, dt); v.z = damp(v.z, gz, 8, dt); }
    v.y -= 26 * dt; moveBody(this.b, dt); if (p.y < -5 || Math.abs(p.y - P.p.y) > 260) this.drop();
    if (this.b.hit.wall && this.st === 'move' && grounded && (gx || gz)) { this.strafe *= -1; if (this.b.hit.wall.top - p.y < 4) v.y = 11; }
    const hs = Math.hypot(v.x, v.z); if (this.st === 'move') { const n = !grounded && Math.abs(v.y) > 3 ? 'Jump_Loop' : hs > 8 ? 'Sprint_Loop' : hs > 3 ? 'Jog_Fwd_Loop' : hs > .7 ? 'Walk_Loop' : clip || (this.type === 'blade' ? 'Sword_Idle' : 'Pistol_Idle_Loop'); const rev = v.x * this.fwd.x + v.z * this.fwd.z < -.5 ? -1 : 1; R.play('L', n, { speed: rev * (hs > 8 ? hs / 9 : hs > 3 ? hs / 5.5 : hs > .7 ? hs / 1.6 : 1) }); if (this.type === 'blade') R.play('U', n, {}); else R.play('U', dist < 60 ? 'Pistol_Aim_Neutral' : n, {}); }
    else if (this.st === 'aim' || this.st === 'fire') { const n = hs > .7 ? 'Walk_Loop' : 'Pistol_Idle_Loop'; R.play('L', n, {}); }
    this.pose(dt); this.muzzle();
  }
  shooter(dt, dir, dist, hd, dy, go) {
    const P = G.player, p = this.center, K = this.K, heavy = this.type === 'heavy'; this.face(P.p, dt * (this.st === 'fire' && heavy ? 2.2 : 8)); const eye = a.set(p.x, p.y + .5, p.z).clone();
    if ((this.lookT = (this.lookT || 0) - dt) <= 0) { this.lookT = .25; const d = c.copy(P.p).sub(eye); const l = d.length(); d.normalize(); this.sees = raycast(eye, d, l).t >= l - .8; } this.blind = this.sees ? 0 : this.blind + dt;
    if (this.st === 'move') {
      const want = heavy ? 16 : 17; let mv = dy > 14 ? (hd < want - 2 ? -1 : hd > want + 6 ? 1 : 0) /* he is up on a roof: step back from the wall to get a view of him */ : hd > want + 6 || this.blind > .8 ? 1 : hd < want - 7 ? -.8 : 0; const side = c.set(-dir.z, 0, dir.x).multiplyScalar(this.strafe * .55); const d = c.addScaledVector(dir, mv).normalize().clone(); if (Math.random() < dt * .4) this.strafe *= -1;
      if (this.edgeAhead(d)) { this.strafe *= -1; } else go(d.multiplyScalar(K.speed)); 
      if (this.cd <= 0 && this.sees && dist < 75 && G.tokens < G.diff.tokens) { this.st = 'aim'; this.t = 0; G.tokens++; G.snd.warn(p); this.rig.play('U', 'Pistol_Aim_Neutral', { fade: .1 }); }
    } else if (this.st === 'aim') {
      const T_ = (heavy ? .85 : .62) * G.diff.aim; this.warn = clamp(this.t / T_, 0, 1); this.laser = this.warn; c.copy(P.p).addScaledVector(P.v, heavy ? 0 : clamp(dist / 54, 0, .6) * G.diff.lead); if (this.t < T_ - .12) this.aimAt.lerp(c, this.t < .05 ? 1 : 1 - Math.exp(-12 * dt)); if (this.t >= T_) { this.st = 'fire'; this.t = 0; this.shots = heavy ? 14 : 1 + Math.floor(rand(3)); this.next = 0; this.laser = 0; }
    } else if (this.st === 'fire') {
      if (heavy) this.aimAt.lerp(P.p, 1 - Math.exp(-2.6 * dt)); this.next -= dt;
      if (this.next <= 0 && this.shots > 0) { this.shots--; this.next = heavy ? .085 : .15; const d = c.copy(this.aimAt).sub(this.muz).normalize().clone(); const sp = heavy ? .055 : .014; d.x += rand(-sp, sp); d.y += rand(-sp, sp) * .6; d.z += rand(-sp, sp); fire(this.muz, d, heavy ? 44 : 54, { by: this, dmg: heavy ? 6 : 8 }); G.snd.shot(p); G.fx.star(this.muz, .55, HOT, .07); G.fx.light(this.muz, 1.5, .08); this.rig.play('U', 'Pistol_Shoot', { key: 'sh', speed: 2.4, hold: true, to: .45, fade: .02, restart: true }); }
      if (this.shots <= 0 && this.t > .25) { this.st = 'move'; this.t = 0; this.cd = rand(1.3, 2.9) + (heavy ? .9 : 0); this.warn = 0; G.tokens--; }
    }
  }
  blade(dt, dir, dist, hd, dy, grounded, go) {
    const P = G.player, p = this.center, R = this.rig;
    if (this.st === 'move') {
      this.face(P.p, dt * 9); if (dist < 3.1 && this.cd <= 0) { this.st = 'swing'; this.t = 0; this.did = false; G.snd.warn(p); this.v.set(0, this.v.y, 0); R.play('both', 'Sword_Attack', { key: 'wind', from: .05, to: .27, speed: .55, hold: true, fade: .08, restart: true }); return; }
      if (grounded && this.cd <= 0 && (dy > 2.2 || hd > 13) && dist < 46) { const T_ = clamp(dist / 26, .55, 1.25); this.st = 'leap'; this.t = 0; this.v.set((P.p.x + P.v.x * .25 - p.x) / T_, (dy + 1) / T_ + 13 * T_, (P.p.z + P.v.z * .25 - p.z) / T_); this.T = T_; this.cd = 2.2; R.play('both', 'Jump_Start', { from: .3, to: 1.2, speed: 1.4, hold: true, fade: .08, restart: true }); G.fx.ring(c.set(p.x, p.y - .9, p.z), UP, 2.2, RED, .35); G.snd.jump(.7); return; }
      if (dy > 14 && dist > 44) { if (hd < 11) { const d = c.copy(dir).negate().clone(); if (!this.edgeAhead(d)) go(d.multiplyScalar(this.K.speed * .5)); } else if (hd > 19 && !this.edgeAhead(dir)) go(c.copy(dir).multiplyScalar(this.K.speed * .8)); }
      else if (dist > 2.4) { if (this.edgeAhead(dir)) go(c.set(0, 0, 0)); else go(c.copy(dir).multiplyScalar(this.K.speed * (dist > 8 ? 1 : .8))); } 
    } else if (this.st === 'leap') { if (this.t > .2 && (grounded || this.t > this.T + .6 || dist < 2.6)) { this.st = 'move'; this.cd = Math.min(this.cd, .08); this.v.x *= .3; this.v.z *= .3; } }
    else if (this.st === 'swing') {
      this.warn = this.t < .44 ? clamp(this.t / .3, 0, 1) : 0; if (this.t < .36) this.face(P.p, dt * 10);
      if (!this.did && this.t > .46) { this.did = true; this.v.copy(this.fwd).multiplyScalar(9); R.play('both', 'Sword_Attack', { key: 'cut', from: .27, to: .62, speed: 1.6, hold: true, fade: .03, restart: true }); G.snd.swing(.75); m4.lookAt(c.set(0, 0, 0), this.fwd, UP); const q = new T.Quaternion().setFromRotationMatrix(m4).multiply(new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0))); G.fx.arc(c.copy(p).addScaledVector(this.fwd, .5).setY(p.y + .3), q, 2.4, [1, .14, .05]); }
      if (this.did && !this.done && this.t > .52) { this.done = true; if (dist < 3.2 && a.set(P.p.x - p.x, 0, P.p.z - p.z).normalize().dot(this.fwd) > 0) { if (P.guard) { P.parry(1); this.hurt(1, a.copy(this.fwd).negate().clone(), 'parry'); this.t = -.5; return; } if (!P.dodge) P.hurt(13, this.fwd); } }
      if (this.t > .95) { this.st = 'move'; this.t = 0; this.done = false; this.cd = rand(.4, 1.3) * G.diff.aim; }
    }
    if (this.st !== 'swing') this.done = false;
  }
  pose(dt) { const R = this.rig, p = this.center; this.root.position.set(p.x, p.y - this.b.hy, p.z); this.root.rotation.y = Math.atan2(this.fwd.x, this.fwd.z); R.update(dt); if (this.st === 'aim' || this.st === 'fire') { const h = Math.hypot(this.aimAt.x - p.x, this.aimAt.z - p.z), t = Math.atan2(this.aimAt.y - p.y - .4, h); R.bend('spine002', -t * .5); R.bend('spine003', -t * .5); } R.set('uWarn', this.warn || 0); if (this.st !== 'dead') R.set('uGl', this.gl * .7); this.root.updateMatrixWorld(true); }
  drop() { if (this.st === 'aim' || this.st === 'fire') G.tokens--; this.alive = false; this.st = 'off'; this.root.visible = false; }
}

// ---------- drones ----------
let droneGeo, droneCore;
class Drone {
  constructor(scene) {
    droneGeo ||= (() => { const g = []; for (let i = 0; i < 6; i++) { const s = new T.BoxGeometry(.10, .52, .26).translate(.44, 0, 0).rotateZ(.35).rotateY(i / 6 * 6.283); g.push(s); } g.push(new T.OctahedronGeometry(.27)); return merged(g); })(); droneCore ||= finish(new T.OctahedronGeometry(.19));
    this.type = 'drone'; this.root = new T.Group(); this.mat = charMat(6, { accent: RED }); this.coreM = charMat(3, { accent: RED }); this.shell = new T.Mesh(droneGeo, this.mat); this.core = new T.Mesh(droneCore, this.coreM); this.core.scale.setScalar(1.6); this.root.add(this.shell, this.core); this.root.traverse(o => o.frustumCulled = false); scene.add(this.root); this.root.visible = false; this.center = this.root.position; this.v = new V3(); this.rad = .6; this.alive = false; this.laser = 0; this.muz = new V3(); this.aimAt = new V3(); this.st = 'off';
  }
  spawn(type, x, y, z, home) { this.center.set(x, y, z); this.v.set(0, 0, 0); this.hp = 2; this.alive = true; this.st = 'move'; this.t = 0; this.cd = rand(1, 2.6); this.root.visible = true; this.hit = 0; this.laser = 0; this.ph = rand(6.28); this.orb = rand() < .5 ? 1 : -1; this.home = home; this.mat.uniforms.uDis.value = this.coreM.uniforms.uDis.value = 0; G.fx.burst(this.center, 12, 5, RED, { g: 0 }); }
  hurt(d, dir, src) { if (!this.alive) return; this.hp -= d; this.hit = 1; this.v.addScaledVector(dir, 9); if (this.hp > 0) return; this.alive = false; this.st = 'off'; this.root.visible = false; this.laser = 0; G.fx.burst(this.center, 30, 12, RED, { life: 1.1, s1: .14 }); G.fx.ring(this.center, a.copy(dir).lengthSq() > 0 ? a.clone().normalize() : UP, 3, HOT, .35); G.fx.light(this.center, 6, .2); G.snd.kill(); G.onKill(this, src); if (this.tok) { this.tok = false; G.tokens--; } }
  update(dt) {
    const P = G.player, p = this.center; this.t += dt; this.cd -= dt; this.hit = Math.max(0, this.hit - dt * 6); const k = this.t * .5 * this.orb + this.ph, r = 13 + 3 * Math.sin(this.t * .7 + this.ph); a.set(P.p.x + Math.cos(k) * r, Math.max(P.p.y + 3.5 + 2.4 * Math.sin(this.t * 1.1 + this.ph), 3), P.p.z + Math.sin(k) * r).addScaledVector(P.v, .35).sub(p); const d = a.length(); a.multiplyScalar(clamp(d * 1.6, 0, 58) / Math.max(d, .01)); this.v.lerp(a, 1 - Math.exp(-2.6 * dt));
    const l = this.v.length(); if (l > 3) { b.copy(this.v).normalize(); const h = raycast(p, b, 7); if (h.t < 6) this.v.add(c.set(h.nx, h.ny + .8, h.nz).multiplyScalar((7 - h.t) * 14 * dt)); } p.addScaledVector(this.v, dt); if (inside(p.x, p.y, p.z)) { p.y = floorAt(p.x, p.z) + 3; }
    const dist = p.distanceTo(P.p); this.muz.copy(p);
    if (this.st === 'move') { if (this.cd <= 0 && dist < 45 && G.tokens < G.diff.tokens && !P.dead) { this.st = 'aim'; this.t2 = 0; this.tok = true; G.tokens++; G.snd.warn(p); this.aimAt.copy(P.p); } }
    else { this.t2 += dt; this.laser = clamp(this.t2 / .6, 0, 1); this.aimAt.lerp(c.copy(P.p).addScaledVector(P.v, clamp(dist / 60, 0, .5) * .6), 1 - Math.exp(-10 * dt)); if (this.t2 > .7) { for (let i = -1; i < 2; i++) { c.copy(this.aimAt).sub(p).normalize(); c.x += i * .05 * -c.z; c.z += i * .05 * c.x; fire(p, c, 50, { by: this, dmg: 6 }); } G.snd.shot(p); G.fx.star(p, .9, RED, .08); this.v.addScaledVector(c, -8); this.st = 'move'; this.laser = 0; this.cd = rand(2, 3.6); this.tok = false; G.tokens--; } }
    this.shell.rotation.y += dt * (2 + this.laser * 14); this.shell.rotation.x = Math.sin(this.t) * .3; const s = 1 - this.laser * .22; this.shell.scale.set(s, 1 + this.laser * .3, s); this.mat.uniforms.uHit.value = this.coreM.uniforms.uHit.value = this.hit; this.coreM.uniforms.uGlow.value = this.laser; if (dist > 230) this.drop();
  }
  drop() { if (this.tok) { this.tok = false; G.tokens--; } this.alive = false; this.st = 'off'; this.root.visible = false; this.laser = 0; }
}

// ---------- the Warden ----------
class Warden extends Foe {
  constructor(scene) {
    super(scene, true); this.K = { hp: 180, scale: 3.3, speed: 7 }; this.slabs = new T.Group(); this.sm = charMat(6, { accent: RED }); const g = merged([new T.BoxGeometry(.9, 3.2, .32), finish(new T.BoxGeometry(.08, 2.6, .36), [1, 0])]); for (let i = 0; i < 7; i++) { const m = new T.Mesh(g, this.sm); m.frustumCulled = false; this.slabs.add(m); } scene.add(this.slabs); this.slabs.visible = false; this.sw.scale.setScalar(1.25);
  }
  arrive(x, y, z) {
    this.type = 'warden'; this.hp = this.max = this.K.hp * G.diff.hp; this.b.hy = .92 * 3.3; this.b.hx = 1.2; this.b.p.set(x, y + 90, z); this.v.set(0, -60, 0); this.root.scale.setScalar(3.3); this.rad = 2.3; this.alive = true; this.st = 'drop'; this.t = 0; this.hit = 0; this.warn = 0; this.cd = 2; this.gl = 0; this.phase = 0; this.root.visible = this.slabs.visible = true; this.gun.visible = this.big.visible = false; this.sw.visible = this.arm.visible = true; this.sho.forEach(s => s.visible = true); this.n = 0;
    this.rig.body.material.uniforms.uBase.value.setRGB(.10, .09, .10); this.rig.set('uDis', 0); this.rig.play('both', 'Crouch_Idle_Loop', { restart: true }); this.homeP = new V3(x, y, z);
  }
  hurt(d, dir, src) { if (!this.alive) return; this.hp -= d; this.hit = .7; G.fx.burst(c.copy(G.player.p).lerp(this.center, .5), 10, 9, RED); if (src === 'blade') G.fx.sparks(c, dir, 14); if (this.hp <= 0) { this.alive = false; this.st = 'dead'; this.t = 0; this.laser = 0; this.rig.play('both', 'Death01', { hold: true, restart: true, speed: .7 }); G.snd.breakUp(); G.onKill(this, src); G.onWin(); return; } const f = this.hp / this.max; if ((f < .66 && this.phase === 0) || (f < .33 && this.phase === 1)) { this.phase++; this.st = 'roar'; this.t = 0; G.shake = 1; G.snd.boom(1); G.fx.ring(this.center, UP, 26, RED, .8); G.spawnDrones(2 + this.phase); this.rig.play('both', 'Hit_Chest', { hold: true, restart: true, speed: .5 }); } }
  update(dt) {
    const P = G.player, p = this.center, R = this.rig, v = this.v; this.t += dt; this.hit = Math.max(0, this.hit - dt * 6); R.set('uHit', this.hit * .7); const dx = P.p.x - p.x, dz = P.p.z - p.z, hd = Math.hypot(dx, dz), dir = b.set(dx, 0, dz).normalize().clone(); this.cd -= dt; let gx = 0, gz = 0; const rage = 1 + this.phase * .22;
    if (this.st === 'dead') { R.set('uDis', clamp((this.t - 1) / 2.6, 0, 1)); R.set('uGl', clamp(this.t * .4, 0, .9)); if (Math.random() < dt * 30) G.fx.burst(c.set(p.x + rand(-2, 2), p.y + rand(-2, 3), p.z + rand(-2, 2)), 8, 10, Math.random() < .5 ? ICE : RED, { life: 1.4, g: -3, s1: .2 }); if (this.t > 3.8) { this.root.visible = this.slabs.visible = false; this.st = 'off'; } }
    else if (this.st === 'drop') { if (this.b.hit?.y === 1 && this.t > .3) { this.st = 'roar'; this.t = 0; this.slamFx(16, false); } }
    else if (this.st === 'roar') { if (this.t > 1.1) { this.st = 'move'; this.cd = .3; } }
    else if (this.st === 'move') { this.face(P.p, dt * 4); if (hd > 9) { gx = dir.x * this.K.speed * rage; gz = dir.z * this.K.speed * rage; } if (this.cd <= 0 && !P.dead) { const high = P.p.y - p.y > 9; const opts = high ? ['spray', 'rings', 'leap'] : hd < 8 ? ['cut', 'cut', 'rings'] : ['spray', 'leap', 'rings']; this.act(opts[this.n++ % 3]); } }
    else if (this.st === 'spray') { this.face(P.p, dt * 5); this.warn = clamp(this.t / .7, 0, 1); this.next -= dt; if (this.t > .8 && this.next <= 0 && this.shots > 0) { this.shots--; this.next = .075; const s = this.slabs.children[this.shots % 7].position; c.copy(P.p).addScaledVector(P.v, .12).sub(s).normalize(); c.x += rand(-.03, .03); c.y += rand(-.02, .02); c.z += rand(-.03, .03); fire(s, c, 58, { by: this, dmg: 6, s: .07 }); G.snd.shot(p); G.fx.star(s, 1, RED, .07); } if (this.shots <= 0) this.end(); }
    else if (this.st === 'rings') { this.warn = clamp(this.t / .8, 0, 1); this.next -= dt; if (this.t > .8 && this.next <= 0 && this.shots > 0) { this.shots--; this.next = .55; const n = 26; for (let i = 0; i < n; i++) { const q = i / n * 6.283 + this.shots * .12; const from = c.set(p.x + Math.cos(q) * 1.6, clamp(P.p.y, p.y - 2.2, p.y + 6), p.z + Math.sin(q) * 1.6).clone(); fire(from, a.set(Math.cos(q), 0, Math.sin(q)), 25, { by: this, dmg: 8, s: .08 }); } G.snd.boom(.35); G.fx.ring(c.set(p.x, P.p.y, p.z), UP, 7, RED, .4); R.play('both', 'Sword_Attack', { key: 'rg' + this.shots, from: .22, to: .6, hold: true, speed: 1.2, restart: true }); } if (this.shots <= 0 && this.next < 0) this.end(); }
    else if (this.st === 'leap') { if (this.t < .7) { this.warn = this.t / .7; this.face(P.p, dt * 8); this.land = (this.land || new V3()).copy(P.p); if ((this.rT = (this.rT || 0) - dt) < 0) { this.rT = .22; G.fx.ring(c.set(this.land.x, floorAt(this.land.x, this.land.z, this.land.y), this.land.z), UP, 9, RED, .3); } } else if (!this.up) { this.up = true; const T_ = 1; this.land.y = floorAt(this.land.x, this.land.z, this.land.y); v.set((this.land.x - p.x) / T_, (this.land.y - (p.y - this.b.hy)) / T_ + 13 * T_, (this.land.z - p.z) / T_); R.play('both', 'Jump_Loop', { fade: .15 }); G.snd.jump(.5); } else if (this.t > 1 && this.b.hit.y === 1) { v.set(0, 0, 0); this.slamFx(13, true); this.end(1.1); } }
    else if (this.st === 'cut') { this.warn = this.t < .6 ? this.t / .6 : 0; if (this.t < .5) this.face(P.p, dt * 6); if (!this.did && this.t > .62) { this.did = true; R.play('both', 'Sword_Attack', { key: 'cut', from: .27, to: .62, speed: 1.3, hold: true, fade: .04, restart: true }); G.snd.swing(.45); m4.lookAt(c.set(0, 0, 0), this.fwd, UP); G.fx.arc(c.copy(p).setY(p.y - .9), new T.Quaternion().setFromRotationMatrix(m4).multiply(new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0))), 8.5, [1, .12, .05], .3); } if (this.did && !this.done && this.t > .72) { this.done = true; if (hd < 9 && Math.abs(P.p.y - p.y) < 4.5 && dir.dot(this.fwd) > -.1) { if (P.guard) { P.parry(1); P.v.addScaledVector(dir, 16); this.hurt(2, this.fwd, 'parry'); } else if (!P.dodge) P.hurt(20, dir); } } if (this.t > 1.25) this.end(); }
    if (this.st !== 'leap' && this.st !== 'drop' && this.st !== 'dead') { v.x = damp(v.x, gx, 5, dt); v.z = damp(v.z, gz, 5, dt); } v.y -= 26 * dt; moveBody(this.b, dt); const hs = Math.hypot(v.x, v.z); if (this.st === 'move') R.play('both', hs > 1.5 ? 'Jog_Fwd_Loop' : 'Sword_Idle', { speed: hs > 1.5 ? hs / 14 : .7 });
    // shockwave from a landing
    if (this.wave) { const w = this.wave; w.r += dt * 22; if (w.r > w.max) this.wave = null; else { const q = Math.hypot(P.p.x - w.x, P.p.z - w.z); if (Math.abs(q - w.r) < 1.2 && P.p.y - w.y < 1.9 && P.p.y > w.y - .5 && !P.dodge) P.hurt(16, a.set(P.p.x - w.x, 6, P.p.z - w.z).normalize()); for (let i = 0; i < 5; i++) { const q2 = rand(6.283); G.fx.part(c.set(w.x + Math.cos(q2) * w.r, w.y + .2, w.z + Math.sin(q2) * w.r), 0, rand(3, 8), 0, rand(.08, .2), .5, RED); } } }
    this.pose(dt); this.slabs.children.forEach((s, i) => { const q = this.t * .0 + G.wtime * .5 + i / 7 * 6.283, r = 4.6 - this.warn * 1.2; s.position.lerp(c.set(p.x + Math.cos(q) * r - this.fwd.x * 1.5, p.y + 1.6 + Math.sin(G.wtime * 1.3 + i) * .6 + this.warn, p.z + Math.sin(q) * r - this.fwd.z * 1.5), 1 - Math.exp(-6 * dt)); s.rotation.set(0, -q + Math.PI / 2, Math.sin(G.wtime + i) * .15); }); this.sm.uniforms.uWarn.value = this.warn; this.sm.uniforms.uDis.value = R.body.material.uniforms.uDis.value;
    if (this.alive && hd > 190) { this.b.p.set(this.homeP.x, this.homeP.y + 4, this.homeP.z); v.set(0, 0, 0); }
  }
  act(n) { this.st = n; this.t = 0; this.did = this.done = this.up = false; this.next = 0; this.shots = n === 'spray' ? 22 + this.phase * 8 : 2 + this.phase; G.snd.warn(G.player.p); if (n === 'cut') this.rig.play('both', 'Sword_Attack', { key: 'wind', from: .05, to: .27, speed: .4, hold: true, fade: .15, restart: true }); else if (n === 'leap') this.rig.play('both', 'Crouch_Idle_Loop', { fade: .2 }); else this.rig.play('both', 'Spell_Simple_Idle_Loop', { fade: .2 }); }
  end(cd = .9) { this.st = 'move'; this.t = 0; this.warn = 0; this.cd = cd / (1 + this.phase * .3); }
  slamFx(r, hurt) { const p = this.center, f = c.set(p.x, p.y - this.b.hy, p.z).clone(); G.shake = 1; G.snd.boom(1); G.fx.ring(f, UP, r, RED, .7); G.fx.burst(f, 60, 18, RED, { up: 8, s1: .25, life: 1.3 }); this.wave = hurt ? { x: f.x, y: f.y, z: f.z, r: 1, max: 24 } : null; }
}

export class Foes {
  constructor(scene) { this.people = []; this.drones = []; this.scene = scene; G.foes = this.all = []; G.tokens = 0; this.maxP = 9; for (let i = 0; i < this.maxP; i++) this.people.push(new Foe(scene)); for (let i = 0; i < 7; i++) this.drones.push(new Drone(scene)); this.warden = new Warden(scene); this.all.push(...this.people, ...this.drones, this.warden); }
  spawn(type, x, y, z, home) { const list = type === 'drone' ? this.drones : this.people, e = list.find(e => e.st === 'off' || e.st === undefined); if (!e) return null; e.spawn(type, x, y, z, home); return e; }
  get active() { let n = 0; for (const e of this.all) if (e.alive) n++; return n; }
  /** Keeps the hero out of enemy bodies. */
  separate(e) { const P = G.player.p, c = e.center, dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), r = (e.boss ? 1.9 : .5) + .4; if (d < r && d > .001 && Math.abs(P.y - c.y) < e.b.hy + .7) { const k = Math.min(r - d, .25) / d; if (!inside(P.x + dx * k, P.y, P.z + dz * k)) { P.x += dx * k; P.z += dz * k; } } }
  clear() { for (const e of this.all) if (e.alive || e.st === 'dead') { e.alive = false; e.st = 'off'; e.root.visible = false; e.laser = 0; if (e.slabs) e.slabs.visible = false; e.tok = false; } G.tokens = 0; wipeBullets(); }
  update(dt) { let k = 0; for (const e of this.all) { if (!e.root.visible) continue; if (e.st === 'aim' || e.st === 'fire') k++; e.update(dt); if (e.alive && e.type !== 'drone' && !G.player.dodge) this.separate(e); if (e.alive && !e.boss && e.type !== 'drone' && Math.hypot(e.center.x - G.player.p.x, e.center.z - G.player.p.z) > 170) e.drop(); } G.tokens = k; }
}
