// The story: the living room and the headset, the hunters' entrances, the flight along a level, and the morning after.
import * as T from 'three';
import { G, U, clamp, lerp, rand, wrapD } from './shared.js';
import { SITES, floorAt, inside, raycast } from './world.js';
import { ICE } from './fx.js';
import { addClips } from './rig.js';
import { Room, R } from './room.js';
import { TRACKS } from './audio.js';
const V3 = T.Vector3, a = new V3(), b = new V3(), UP = new V3(0, 1, 0), $ = id => document.getElementById(id), ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, soft = k => 1 - (1 - clamp(k, 0, 1)) ** 3, HIGH = 560;

/** What Juno says while he plays. Each once. */
const RADIO = {
  start: ["You made it! Thank you for coming.", "Look around first. When you want a fight, start the hunt from the menu."],
  kuroha: ["That was one of our three guards. We built them, remember?", "Something changed them. Be careful."],
  tetsu: ["I found it. The cleaner we wrote took over our guards.", "It was made for old files. Now it deletes everything."],
  warden: ["That was the last guard. The cleaner has nobody left!", "The way out is open. Take off your headset. I'll find you."],
  ashmaw: ["He's breaking! I can see the way out.", "Take off your headset. I'll find you."],
};
/** The names that come up when a hunter arrives. */
const NAMES = { kuroha: ['Kuroha', 'The first guard'], tetsu: ['Tetsu', 'The second guard'], warden: ['The Warden', 'The last guard'], ashmaw: ['Ashmaw', 'He deletes what he looks at'] };

export class Scenes {
  /** o: scene, cam, post, step (one step of the game), start (hero to the first rooftop), back (play goes on), store */
  constructor(o) { Object.assign(this, o); this.cur = null; this.blend = 0; this.p = new V3(); this.q = new T.Quaternion(); this.seen = new Set((this.store.get('seen') || '').split(',').filter(Boolean)); this.talk = []; this.talkT = 0; $('cutb').onclick = e => { e.stopPropagation(); this.skip(); }; }
  /** True while Juno is talking: hints wait. */
  get busy() { return this.talkT > 0 || this.talk.length > 0; }
  mark(id) { this.seen.add(id); this.store.set('seen', [...this.seen].join(',')); }
  /** The parts only the story needs. They load while the menu is up. */
  load() { G.snd.roomGet().catch(() => { }); return this.ready ||= Promise.all([fetch('assets/scenes.json').then(r => { if (!r.ok) throw new Error('scenes ' + r.status); return r.json(); }).then(addClips), document.fonts?.load?.('600 30px Archivo').catch(() => { })]).then(() => { this.room = new Room(); this.room.at(SITES.start.x, HIGH, SITES.start.z); this.r.compile(this.room.scene, this.cam); }).catch(e => { console.warn('story', e); this.ready = null; }); }

  // ---------- running a scene ----------
  begin(shots, done, o = {}) {
    if (this.cur) this.end(true); this.cur = { shots, i: -1, t: 0, all: 0, done, ...o }; this.view = null; this.fade = 1; this.speed = 0; this.blend = 0; G.state = 'scene'; document.body.classList.remove('playing'); document.body.classList.add('cine'); const I = G.inp; I.active = false; I.p = {}; I.mx = I.my = 0; if (!o.live) { I.src = {}; I.h = {}; I.drop?.(); } I.hold(); document.querySelectorAll('.panel').forEach(e => { e.hidden = true; }); $('hud').hidden = false; $('scene').hidden = false; $('cutb').hidden = !!o.noskip; this.sub(); this.card(); $('boot').hidden = true; $('cutb').lastElementChild.textContent = I.thumbs ? '' : I.pad ? I.label('start') : 'Enter'; this.next();
  }
  next() { const C = this.cur; if (!C) return; C.shots[C.i]?.off?.(); C.i++; C.t = 0; C.n = 0; const S = C.shots[C.i]; if (!S) return this.end(false); S.on?.(); }
  /** Over, or cut short: either way the game goes on from the same place. */
  end(cut) { const C = this.cur; if (!C) return; if (cut) C.cut?.(); this.cur = null; this.view = null; this.sub(); this.card(); $('boot').hidden = true; $('scene').hidden = true; document.body.classList.remove('cine'); G.inp.clear(); G.inp.hold(); G.player.inv = Math.max(G.player.inv, 1); C.done?.(cut); }
  skip() { if (this.cur && !this.cur.noskip && this.cur.all > .35) { this.end(true); } }
  sub(who, s) { const e = $('sub'); e.hidden = !s; if (s) { e.firstElementChild.textContent = who; e.lastElementChild.textContent = s; } }
  card(h, s = '') { const e = $('card'); e.hidden = !h; if (h) { e.firstElementChild.textContent = h; e.lastElementChild.textContent = s; } }
  look(p, t, fov, roll = 0) { const c = this.cam; c.position.copy(p); c.up.set(Math.sin(roll), Math.cos(roll), 0); c.lookAt(t); c.fov = fov * (c.aspect < 1.5 ? 1.18 : 1); }
  /** One frame. Returns how much time passed in the world, and for the hero. */
  tick(dt) {
    const C = this.cur; if (!C) return [0, 0]; dt = Math.min(dt, .05); C.t += dt; C.all += dt; const I = G.inp; I.p = {}; I.mx = I.my = 0; I.dx = I.dy = 0; if (!C.live) { I.src = {}; I.h = {}; } let S = C.shots[C.i]; if (C.t >= S.T) { const over = C.t - S.T; this.next(); if (this.cur !== C) return [0, 0]; C.t = Math.min(over, .05); S = C.shots[C.i]; }
    while (S.at && C.n < S.at.length && C.t >= S.at[C.n][0]) S.at[C.n++][1](); const r = S.go?.(C.t, clamp(C.t / S.T, 0, 1), dt) || [0, 0]; if (this.view === this.room?.scene && this.view) this.room.update(dt); this.motion(); return r;
  }
  /** The camera breathes a little, like in a hand. */
  motion() { const t = G.time, k = this.hand ?? 1, c = this.cam; if (!k) return; c.position.x += Math.sin(t * .9) * .006 * k; c.position.y += Math.sin(t * 1.3 + 1) * .005 * k; c.rotateZ(Math.sin(t * .7) * .0016 * k); }
  /** After a scene the picture glides over to the camera of the game. */
  glide(cam, dt) { if (this.blend <= 0) return; this.blend = Math.max(0, this.blend - dt / .9); const k = ease(this.blend); a.copy(this.p).sub(this.at0).add(G.player.p); cam.position.lerp(a, k); cam.quaternion.slerp(this.q, k); cam.fov = lerp(cam.fov, this.f, k); }
  hold() { this.p.copy(this.cam.position); this.q.copy(this.cam.quaternion); this.f = this.cam.fov; this.at0 = G.player.p.clone(); this.blend = 1; }

  // ---------- radio ----------
  /** Short lines from Juno while the game goes on. */
  radio(id, wait = .8) { if (!RADIO[id] || this.seen.has('r.' + id)) return; this.mark('r.' + id); this.talk.push(...RADIO[id]); if (this.talkT <= 0) this.talkT = -wait; this.gap = wait; }
  hush() { this.talk = []; this.talkT = 0; this.gap = 0; $('radio').classList.remove('on'); }
  live(dt) { const e = $('radio'); if (this.gap > 0) { this.gap -= dt; return; } if (this.talkT > 0) { if ((this.talkT -= dt) <= 0) { e.classList.remove('on'); this.gap = .35; } return; } const s = this.talk.shift(); if (!s) return; e.lastElementChild.textContent = s; e.classList.add('on'); this.talkT = 1.9 + s.length * .042; G.snd.play('msg', .35); }

  // ---------- 1. The living room ----------
  /** full: with the drop onto the first rooftop. Otherwise it ends when the headset is on. */
  intro(done, full = true) {
    const K = this.room, P = G.player, me = this, s = G.snd; if (!K) return done(); K.reset(); K.scr.draw('11:47', 'Juno', []); s.room(true); const cam = (p0, p1, t0, t1, f0, f1 = f0) => k => { const e = ease(k); me.look(a.set(...p0).lerp(b.set(...p1), e).add(K.g.position), b.set(...t0).lerp(new V3(...t1), e).add(K.g.position), lerp(f0, f1, e)); };
    const LINES = ['Our city is ready!', "But something in there is deleting it.", "And I can't get out. Please come in."], msg = n => () => { K.scr.draw('11:47', 'Juno', LINES.slice(0, n)); R.uPh.value.w = 1.25; me.sub('Juno', LINES[n - 1]); s.play('msg', .8); };
    const c1 = cam([.66, 1.62, 2.95], [.34, 1.42, 2.55], [.02, 1.04, -1.5], [-.06, .98, -1.5], 44, 41), c2 = cam([-2.05, .98, -.80], [-1.85, .98, -.72], [-.14, .79, .22], [-.16, .80, .22], 48, 46), c3 = cam([.10, .92, .20], [.10, .82, .13], [.10, .40, -.108], [.10, .40, -.125], 23, 21.5), c4 = cam([-1.42, .84, -.86], [-1.34, .96, -.74], [-.32, .72, .10], [-.40, .92, .25], 47, 44), c5 = cam([.66, 1.28, 1.30], [.48, 1.24, 1.12], [-.38, 1.08, .1], [-.40, 1.08, .1], 37, 35), c6 = cam([-1.00, 1.16, -.66], [-.60, 1.20, -.46], [-.42, 1.13, .4], [-.42, 1.21, .4], 38, 32);
    const shots = [
      { T: 4.0, on: () => { me.view = K.scene; }, go: (t, k) => { me.fade = clamp(t / 1.5, 0, 1); c1(k); } },
      { T: 3.0, at: [[.5, () => { s.play('buzz', .9); R.uPh.value.w = .9; K.scr.draw('11:47', 'Juno', LINES.slice(0, 1)); }], [1.2, () => s.play('buzz', .9)]], go: (t, k) => { c2(k); K.look = ease((t - .8) / .7); const q = t > .5 && t < .84 || t > 1.2 && t < 1.54 ? 1 : 0; K.phone.rotation.y = -.25 + q * Math.sin(t * 160) * .02; K.lean = ease((t - 1.3) / 1.5) * .7; } },
      { T: 7.4, on: () => { msg(1)(); }, at: [[2.1, msg(2)], [4.7, msg(3)]], go: (t, k) => { c3(k); K.look = 1; K.lean = .7; }, off: () => me.sub() },
      { T: 2.9, on: () => { R.uPh.value.w = .5; }, at: [[1.15, () => s.play('strap', .5)]], go: (t, k) => { c4(k); K.look = 1 - ease((t - 1.3) / .8) * .8; K.lean = .7 + ease(t / 1.1) * 1.4 - ease((t - 1.4) / 1.3) * 1.5; K.grab = ease(t / 1.05); K.hs = ease((t - 1.35) / 1.7) * .42; R.uPh.value.w = .5 * (1 - k); } },
      { T: 2.3, at: [[1.35, () => s.play('strap', .9)]], go: (t, k) => { c5(k); K.look = .2 * (1 - k); K.lean = lerp(.6, .05, ease(k * 1.4)); K.grab = 1; K.hs = .42 + .58 * ease(t / 1.5); } },
      { T: 2.7, at: [[.9, () => { s.play('boot', .8); s.room(false, 1.6, true); }]], go: (t, k) => { c6(k); K.lean = .05; K.hs = 1; K.let = ease((t - .25) / .7); K.grab = 1 - ease((t - .5) / 1.0); R.uHs.value = ease((t - .9) / .5); me.fade = 1 - ease((t - 2.2) / .5); }, off: () => { K.let = 0; } },
      { T: 2.1, on: () => { $('boot').hidden = false; me.fade = 0; }, go: (t, k) => { c6(1); }, off: () => { $('boot').hidden = true; } },
    ];
    if (full) shots.push(...this.drop());
    this.begin(shots, cut => { s.room(false, .5); K.reset(); K.g.removeFromParent(); K.scene.add(K.g); done(cut); }, { cut: () => { if (full) { this.start(); P.rig.root.visible = true; P.rig.set('uDis', 0); P.rig.set('uGl', 0); G.glitch = .8; } } });
  }
  /** The room unrenders round him, and he falls into the city. */
  drop() {
    const me = this, K = this.room, P = G.player, s = G.snd, O = K.g.position; let hero = false; const fall = dt => { const r = me.step(dt); P.focus = 100; return r; };
    return [
      { T: 4.5, on: () => { K.grab = 0; K.lean = 0; K.hs = 1; me.start(); me.scene.add(K.g); me.view = null; me.fade = 0; G.glitch = 1; s.quiet = false; const i = s.first ?? 6; s.go(i, Math.max(0, TRACKS[i][1] - 9.1), .1); P.p.set(O.x - .42, O.y + 1.02, O.z + .35); P.v.set(0, 0, 0); P.st = 'air'; P.rig.set('uDis', 1); P.rig.root.visible = false; hero = false; }, at: [[.55, () => { s.play('boot', .5, 1.4); s.blink(P.p); }], [2.9, () => { s.play('shatter', .8); }]],
        go: (t, k, dt) => {
          me.fade = clamp(t / .35, 0, 1); R.uHs.value = 1; const w = Math.max(0, t - .6); R.uCut.value.set(-.42, 1.1, .3, w > 0 ? .15 + w * .7 + w * w * .55 : -9); K.update(dt); if (w > 0 && Math.random() < dt * 60) { const r = R.uCut.value.w, q = rand(6.283), y = rand(-.8, .9); a.set(O.x - .42 + Math.cos(q) * r, O.y + 1.1 + y * r, O.z + .3 + Math.sin(q) * r); if (a.y > O.y && a.y < O.y + 2.9 && Math.abs(a.x - O.x) < 3.3) G.fx.burst(a, 3, 2, ICE, { life: .9, g: -1, s1: .07 }); }
          const m = clamp((t - 3.0) / .55, 0, 1); K.rig.set('uDis', m); K.headset.visible = m < .5; P.rig.set('uDis', 1 - m); P.rig.set('uGl', m > 0 && m < 1 ? .7 : 0); if (m > 0 && !hero) { hero = P.rig.root.visible = true; G.glitch = .9; G.fx.ring(P.p.clone(), UP, 6, ICE, .8); G.fx.burst(P.p, 60, 7, ICE, { life: 1, g: 0, s1: .1 }); }
          if (m >= 1) K.rig.root.visible = false; P.p.set(O.x - .42, O.y + 1.02 + Math.sin(t * 2) * .02, O.z + .35); P.v.set(0, -7 * m, 0); P.wish ||= new V3(); P.animate(dt, false, false);
          const e = ease(k); const f = ease((t - 2.45) / 2.05); me.look(a.set(O.x + lerp(.42, .52, e) + f * .45, O.y + lerp(1.44, 1.62, e) + f * .15, O.z + 2.55 + .30 * ease(t / 2.4) + f * 1.35), b.set(O.x - .15, O.y + lerp(1.05, .9, e), O.z - 1.5), lerp(43, 52, e)); return [dt, dt];
        }, off: () => { K.g.removeFromParent(); K.scene.add(K.g); P.rig.set('uDis', 0); P.rig.set('uGl', 0); } },
      { T: 2.5, on: () => { P.p.set(SITES.start.x, HIGH - 20, SITES.start.z); P.v.set(0, -26, 0); P.st = 'air'; me.sub('Juno', "You're here! Hold on, it's a long way down."); s.play('msg', .5); s.dash(); }, go: (t, k, dt) => { const r = fall(dt); const e = ease(k); me.speed = .5; me.look(a.set(P.p.x + lerp(2.4, 1.2, e), P.p.y + lerp(1.2, 4.6, e), P.p.z + lerp(3.4, 4.4, e)), b.set(P.p.x - .4, P.p.y - lerp(.2, 5.5, e), P.p.z - lerp(1.5, 3, e)), lerp(58, 74, e), Math.sin(t) * .05); return r; }, off: () => me.sub() },
      { T: 3.6, on: () => { const S = SITES.start; P.p.set(S.x, S.y + 50, S.z); P.v.set(0, -50, 0); P.st = 'air'; P.slam = true; me.speed = 0; me.landed = 0; }, go: (t, k, dt) => {
          const S = SITES.start, r = fall(dt); if (P.st === 'ground' && !me.landed) { me.landed = t; G.shake = 1.1; G.fx.ring(P.feet(), UP, 16, ICE, .9); } const l = me.landed ? t - me.landed : 0, e = ease((l - .35) / 1.45), an = lerp(2.55, 0, e), d = lerp(3.7, 4.4, e), up = lerp(-.55, .62, e); me.look(a.set(S.x + Math.sin(an) * d + G.shake * rand(-.06, .06), S.y + 1 + up + G.shake * rand(-.06, .06), S.z + Math.cos(an) * d), b.set(P.p.x, lerp(Math.max(P.p.y, S.y + .9), P.p.y + .55, e), P.p.z), lerp(56, 62, e)); G.shake = Math.max(0, G.shake - dt * 2.2); if (l > 2.0) me.cur.t = 99; return r; } },
    ];
  }

  // ---------- 2. Somebody arrives ----------
  arrival(id, e, done) {
    const P = G.player, me = this, big = id === 'warden', N = NAMES[id]; this.mark('m.' + id); let c = null;
    const y0 = () => e.center.y; const aim = () => { const s = e.K.scale, d = a.copy(P.p).sub(e.center).setY(0); if (d.lengthSq() < 4) d.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); d.normalize(); const g = floorAt(e.center.x, e.center.z, (big ? e.homeP.y + 3 : e.center.y + 1)); let best = null; for (const q of [.55, -.55, .1, 1.2, -1.2, 2.2]) { const x = d.x * Math.cos(q) - d.z * Math.sin(q), z = d.x * Math.sin(q) + d.z * Math.cos(q), o = new V3(e.center.x, g + s * 1.1, e.center.z), l = 3.3 * s, h = raycast(o, new V3(x, 0, z), l + .6), f = h ? Math.min(l, h.t - .6) : l; if (!best || f > best.f + .3) best = { f, x, z, o }; if (f > l * .95) break; } c = { ...best, g, s }; };
    this.begin([{ T: big ? 3.1 : 2.5, on: () => { aim(); this.card(...N); }, go: (t, k, dt) => {
      const w = dt * (big ? 1 : .42), s = c.s; me.world(w); const q = ease(k), f = c.f * lerp(1.06, .80, q), an = lerp(-.22, .16, q), x = c.x * Math.cos(an) - c.z * Math.sin(an), z = c.x * Math.sin(an) + c.z * Math.cos(an); me.look(a.set(c.o.x + x * f + G.shake * rand(-.05, .05), c.g + s * lerp(.42, .66, q), c.o.z + z * f), b.set(c.o.x, big ? lerp(Math.min(e.center.y, c.g + 24), c.g + s * 1.02, clamp(k * 2, 0, 1)) : c.g + s * 1.12, c.o.z), 48); G.shake = Math.max(0, G.shake - dt * 2); return [w, w]; } }], cut => { this.hold(); if (cut) this.blend = 0; done(); }, { live: true });
  }
  giant(sun, done) {
    const P = G.player, me = this; this.mark('m.ashmaw'); let x = 0, z = 0; this.begin([{ T: 4.4, on: () => { a.copy(sun.C).sub(P.p).setY(0).normalize(); x = a.x; z = a.z; this.card(...NAMES.ashmaw); }, go: (t, k, dt) => { me.world(dt); sun.update(dt); const e = ease(k), C = sun.C; me.look(a.set(P.p.x + z * 5 - x * lerp(7, 4, e), P.p.y + lerp(.2, 1.5, e), P.p.z - x * 5 - z * lerp(7, 4, e)), b.set(C.x, Math.max(P.p.y - 14, sun.eye.y - 7), C.z), lerp(60, 54, e)); a.set(G.shake * rand(-.3, .3), G.shake * rand(-.3, .3), 0); me.cam.position.add(a); G.shake = Math.max(0, G.shake - dt * 2); return [dt, dt]; } }], cut => { this.hold(); if (cut) this.blend = 0; done(); }, { live: true });
  }

  // ---------- 3. Along a level, before it starts ----------
  fly(L, done) {
    const P = G.player, me = this, pts = []; let q = P.p.clone(); for (const p of L.PADS) { q = new V3(q.x + wrapD(p.x - q.x), p.y, q.z + wrapD(p.z - q.z)); if (pts.length && pts[pts.length - 1].distanceTo(q) < 30) continue; pts.push(q.clone()); }
    if (pts.length < 2) return done(); const line = new T.CatmullRomCurve3(pts, false, 'centripetal'), len = line.getLength(), F = L.PADS[0].F, T_ = clamp(len / 260, 2.8, 4.4), e0 = new V3(), e1 = new V3(), N = 96;
    // the camera flies beside the line, and over whatever stands in the way
    const way = [], top = []; for (let i = 0; i <= N; i++) { const u = i / N, c = line.getPointAt(u), g = line.getTangentAt(u), h = Math.hypot(g.x, g.z) || 1, v = 26 * ease(u * len / 70), y = lerp(1.2, 15, ease(u * len / 70)), q = new V3(c.x - g.z / h * v - F.dx * 6 * (1 - v / 26), c.y + y, c.z + g.x / h * v - F.dz * 6 * (1 - v / 26)); let n = 0; const hit = () => [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].some(([x, z]) => inside(q.x + x, q.y, q.z + z) || inside(q.x + x, q.y - 3, q.z + z)); if (i > 3) while (n < 40 && hit()) { q.y += 5; n++; } way.push(q); }
    for (let i = 0; i <= N; i++) { let m = 0; for (let k = -8; k <= 8; k++) m = Math.max(m, way[clamp(i + k, 0, N)].y); top.push(i > 3 ? m : way[i].y); } for (let i = 1; i < N; i++) { let m = 0, w = 0; for (let k = -8; k <= 8; k++) { const g = 9 - Math.abs(k); m += top[clamp(i + k, 0, N)] * g; w += g; } way[i].y = m / w; }
    const path = new T.CatmullRomCurve3(way, false, 'centripetal');
    this.begin([{ T: T_, on: () => { this.card(L.name, L.line); G.snd.dash(); }, go: (t, k, dt) => {
      me.world(dt, true); P.wish ||= new V3(); P.animate(dt, false, false); const u = clamp(1 - ease(k), 0, 1), out = ease(u * len / 80); path.getPoint(u, e0); line.getPointAt(Math.min(1, u + .16), e1); e1.y += 9; if (u > .84) { const g = line.getTangentAt(1); e1.addScaledVector(g, (u - .84) * len); } me.speed = .55 * Math.sin(Math.PI * k);
      b.set(lerp(P.p.x + F.dx * 20, e1.x, out), lerp(P.p.y + 1, e1.y, out), lerp(P.p.z + F.dz * 20, e1.z, out)); me.look(e0, b, lerp(62, 72, Math.sin(Math.PI * k))); return [dt, dt]; } }], cut => { this.hold(); if (cut) this.blend = 0; this.speed = 0; done(); });
  }

  // ---------- 4. The morning after ----------
  ending(done) {
    const K = this.room, me = this, s = G.snd, W = G.arms; if (!K) return done(); K.reset(); K.hs = 1; K.scr.draw('6:58', 'Juno', []); const u = W.mat, blade = new T.Mesh(W.geo, u); blade.frustumCulled = false; blade.scale.setScalar(.86); blade.rotation.set(0, Math.PI / 2 - .12, Math.PI / 2); blade.position.set(-.42, .43, -.40); K.g.add(blade); blade.visible = false; R.uK.value.set(0, 1, .35, 1); R.uHs.value = 1; s.room(true);
    const cam = (p0, p1, t0, t1, f0, f1 = f0) => k => { const e = ease(k); me.look(a.set(...p0).lerp(b.set(...p1), e).add(K.g.position), b.set(...t0).lerp(new V3(...t1), e).add(K.g.position), lerp(f0, f1, e)); }, L1 = ["I'm out! You did it."], L2 = [...L1, "I'm at your door."], L3 = [...L2, 'One question. Did you bring something back with you?'], say = l => () => { K.scr.draw('6:58', 'Juno', l); R.uPh.value.w = 1.2; me.sub('Juno', l[l.length - 1]); s.play('msg', .8); };
    const c1 = cam([.34, 1.42, 2.60], [.62, 1.60, 2.95], [-.06, 1.0, -1.5], [.02, 1.05, -1.5], 41, 44), c2 = cam([-.84, 1.18, -.78], [-1.02, 1.12, -1.05], [-.42, 1.17, .4], [-.42, .98, .4], 38, 42), c3 = cam([.10, .92, .20], [.10, .82, .13], [.10, .40, -.108], [.10, .40, -.125], 23, 21.5), c4 = cam([-1.55, .72, -.15], [-1.05, .60, -.82], [-.10, .45, -.30], [-.05, .43, -.32], 40, 33);
    this.begin([
      { T: 4.2, on: () => { me.view = K.scene; }, go: (t, k) => { me.fade = clamp(t / 1.6, 0, 1); c1(k); R.uHs.value = 1 - ease((t - 2.4) / .8); } },
      { T: 3.4, at: [[.7, () => s.play('strap', .8)]], go: (t, k) => { c2(k); R.uHs.value = 0; K.grab = ease(t / .8) * (1 - ease((t - 2.9) / .5)); K.hs = 1 - ease((t - .8) / 2.0) * .62; K.lean = ease((t - .8) / 1.6) * .6; } },
      { T: 7.6, on: () => { K.grab = 0; K.hs = 0; K.lean = .6; K.look = 1; say(L1)(); }, at: [[2.1, say(L2)], [2.5, () => s.play('bell', .5, 1.5)], [4.3, say(L3)]], go: (t, k) => { c3(k); }, off: () => me.sub() },
      { T: 5.2, on: () => { blade.visible = true; K.headset.position.y = 0; K.lean = .2; K.look = .6; s.weapon(W.now.id, .8); }, go: (t, k) => { K.headset.visible = false; c4(k); me.fade = 1 - ease((t - 4.4) / .8); } },
    ], cut => { blade.removeFromParent(); s.room(false, 1.2); K.reset(); done(cut); });
  }
}
