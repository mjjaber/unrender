// Special moves and show-offs. A move owns the hero while it runs: where he flies, how his body turns, what the blade does.
import * as T from 'three';
import { G, U, GLSL, clamp, lerp, damp, rand } from './shared.js';
import { floorAt, inside, raycast } from './world.js';
import { TINT as ICE, HOT, TINT2 as PETAL, Ribbon } from './fx.js';
import { katana } from './rig.js';
import { Bag, POSE } from './moves.js';
import { koiGeometry } from './wild.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), HY = .92, TAU = 6.28319, ease = k => k * k * (3 - 2 * k), st = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const TEAL = [.35, 1, .82], MOON = [1, .88, .62], a = new V3(), b = new V3(), m4 = new T.Matrix4();
export const COST = 34;
export const ARTS = { ground: ['petal', 'koi', 'cyclone', 'boomerang', 'moon'], air: ['comet', 'halo', 'moon', 'boomerang', 'petal'], wall: ['ricochet', 'moon', 'halo'], fly: ['helix', 'halo', 'koi', 'comet'] };
export const SHOWS = ['windmill', 'juggle', 'moonwalk', 'solo', 'lotus'];
const CROSS = { LH: [-.42, -.36, .46], RH: [.42, -.27, .50], spine: [-.06, 0, 0] };

export class Arts {
  constructor(P, scene) {
    this.P = P; this.fx = P.fx; this.snd = P.snd; this.bags = {}; for (const k in ARTS) this.bags[k] = new Bag(ARTS[k]); this.showBag = new Bag(SHOWS);
    this.koi = [0, 1].map(() => { const m = new T.Mesh(koiGeometry(), new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...U, uPh: { value: 0 }, uA: { value: 0 } },
      vertexShader: `uniform float uPh; varying vec3 vN,vW,vO; void main(){ vO=position; vec3 p=position; p.x+=sin(uPh+p.z*2.7)*.20*(.30+max(0.,-p.z)); vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vN,vW,vO; uniform float uA; ${GLSL} void main(){ if(h21(floor(vO.zy*22.)+floor(vO.x*22.)*3.)>uA) discard; vec3 V=normalize(uCam-vW); float nv=abs(dot(normalize(vN),V)); float pt=vnoise(vO.zy*vec2(3.4,4.2)+7.); vec3 k=mix(vec3(.80,.92,.95),vec3(1.,.42,.18),smoothstep(.46,.54,pt)); vec2 s=vec2(vO.z*15.,vO.y*15.); s.x+=mod(floor(s.y),2.)*.5; float sc=smoothstep(.36,.5,length(fract(s)-vec2(.5,.5))); gl_FragColor=vec4(fogged(k*(.42+.30*sc)+vec3(.40,1.,.86)*pow(1.-nv,1.7)*1.5,vW),1.); }` })); m.frustumCulled = false; m.visible = false; m.scale.setScalar(3.3); scene.add(m); return { m, on: false }; });
    this.disc = katana({ value: 1 }); this.disc.visible = false; this.disc.scale.setScalar(1.25); this.disc.traverse(o => o.frustumCulled = false); scene.add(this.disc);
    this.rb = [TEAL, PETAL].map(c => new Ribbon(scene, c, .85, 3, 40, .6)); this.darts = [];
  }
  get cost() { return G.wild?.peace ? COST / 2 : COST; }
  get where() { const s = this.P.st; return s === 'ground' && this.P.p.y - HY - floorAt(this.P.p.x, this.P.p.z, this.P.p.y) > 2 ? 'air' : s; }
  targets(n, r) { const p = this.P.p; return G.targets().map(e => [e.center.distanceTo(p), e]).filter(q => q[0] < r).sort((x, y) => x[0] - y[0]).slice(0, n).map(q => q[1]); }
  cut(e, dmg, dir, col = ICE) { if (!e.alive) return false; e.hurt(dmg * (this.P.slow ? 1.4 : 1), (dir || a.copy(e.center).sub(this.P.p)).clone().normalize(), 'blade'); this.fx.star(e.center, 2, col, .16); this.P.addCombo(1); this.snd.hit(); return true; }
  flat(p, r, ang, col, life = .3) { m4.makeBasis(a.set(Math.cos(ang), 0, Math.sin(ang)), b.set(Math.sin(ang), 0, -Math.cos(ang)), UP); return this.fx.arc(p, new T.Quaternion().setFromRotationMatrix(m4), r, col, life); }
  free(x, y, z) { return !inside(x, y, z) && !inside(x + .4, y, z) && !inside(x - .4, y, z) && !inside(x, y, z + .4) && !inside(x, y, z - .4) && !inside(x, y + .8, z) && !inside(x, y - .7, z); }
  petals(p, n, v = 5) { this.fx.burst(p, n, v, PETAL, { g: 2.5, drag: 2.2, life: 1.5, s0: .04, s1: .10, st: 1.6, up: 1, mix: .35 }); }

  /** Starts a move if he can pay for it. */
  special(name) {
    const P = this.P; if (P.sp && !P.sp.D.show || P.dead) return false; const w = this.where; if (w === 'rail') return P.railTrick();
    if (!name && P.focus < this.cost) { G.toast('Not enough focus for a special', 1.4); return false; } if (!name) P.focus -= this.cost; const D = MOVES[name || this.bags[w].next()]; this.begin(D); G.callout?.(D.n); P.inv = .2; G.stats.arts = (G.stats.arts || 0) + 1; return true;
  }
  show(name) { const P = this.P; if (P.sp || P.dead || P.atk || P.st !== 'ground' || P.speed > 14) return false; const D = MOVES[name || this.showBag.next()]; this.begin(D); G.callout?.(D.n); return true; }
  begin(D) {
    const P = this.P; if (P.sp) this.end(); if (P.st === 'wall') { const n = P.wn.clone(); P.leaveWall(); P.p.addScaledVector(n, .1); P.offWall = n; } else P.offWall = null; P.atk = P.dodge = null; P.guard = P.slam = false; P.queue = 0; P.landT = 0; P.rolling = false; P.mo.trickNow = null; P.mo.land = null; P.mo.idle = null; P.mo.note(D.n);
    const S = P.sp = { D, t: 0, d: D.d, rot: [0, 0, 0], lift: 0, cam: { d: 0, o: 0 }, k: 0, next: 0, from: P.st }; P.rig.play('both', D.clip || 'Jump_Loop', { fade: .08, restart: true }); if (!D.show) { this.fx.ghost(ICE, .5); P.rig.glow.value = 1; } D.init?.call(this, S, P); return S;
  }
  end() { const P = this.P, S = P.sp; if (!S) return; P.sp = null; P.hold = null; P.artCd = .15; if (S.blade) { this.disc.visible = false; this.rb[0].pts.length = 0; } P.rig.sword.visible = true; P.rig.swordL.visible = false; this.darts = this.darts.filter(q => q.go); P.mo.T.idle = rand(2, 4); P.dodgeCd = 0; }
  /** Runs before the hero is moved, so a move only has to set his speed. */
  step(dt) { const P = this.P, S = P.sp; S.t += dt; if (!S.D.show) P.inv = Math.max(P.inv, .08); S.D.run.call(this, S, P, dt); if (P.sp === S && S.t >= S.d) { S.D.done?.call(this, S, P); this.end(); } }
  pose(dt, Z) { const S = this.P.sp; S.D.pose?.call(this, S, this.P, Z, dt); }
  hover(P, dt, y = 0) { P.v.x = damp(P.v.x, 0, 6, dt); P.v.z = damp(P.v.z, 0, 6, dt); P.v.y = damp(P.v.y, y, 7, dt); }

  /** Things a move has let go of: koi, light blades. */
  update(dt) {
    const P = this.P, fx = this.fx; P.artCd = Math.max(0, (P.artCd || 0) - dt); for (const r of this.rb) r.update(dt);
    for (const K of this.koi) { if (!K.on) continue; K.t += dt; const u = K.m.material.uniforms; u.uPh.value -= dt * 13; u.uA.value = Math.min(st(0, .3, K.t), 1 - st(K.life - .4, K.life, K.t)) * 1.02; let tg = null, td = 1e9; for (const e of G.targets()) { const d = e.center.distanceTo(K.p); if (d < 48 && (K.hit.get(e) || 0) < K.t && d < td) { td = d; tg = e; } }
      const w = tg ? a.copy(tg.center).sub(K.p) : a.copy(P.p).sub(K.p).cross(UP).normalize().multiplyScalar(6).add(b.copy(P.p).sub(K.p).multiplyScalar(K.p.distanceTo(P.p) > 8 ? .8 : -.2)).setY((P.p.y + 3 - K.p.y) * 1.5 + Math.sin(K.t * 4) * 4); w.normalize(); K.d.lerp(w, 1 - Math.exp(-(tg ? 7 : 3.2) * dt)).normalize(); K.p.addScaledVector(K.d, (tg ? 33 : 17) * dt); const f = floorAt(K.p.x, K.p.z, K.p.y + 1) + 1; if (K.p.y < f && K.t > .35) K.p.y = damp(K.p.y, f, 12, dt);
      for (const e of G.targets()) if ((K.hit.get(e) || 0) < K.t && e.center.distanceTo(K.p) < (e.rad || .5) + 2.1) { K.hit.set(e, K.t + .75); if (this.cut(e, 3, K.d, TEAL)) { fx.ring(e.center, K.d, 5, TEAL, .4); this.petals(e.center, 18, 9); G.hitstop = .035; } } G.clearBullets(K.p, 3.4); K.m.position.copy(K.p); K.m.lookAt(a.copy(K.p).add(K.d)); if (Math.random() < dt * 60) this.petals(K.p, 1, 2); if (K.t > K.life) { K.on = K.m.visible = false; this.petals(K.p, 26, 7); } }
    let j = 0; for (const q of this.darts) { if (!q.go) { this.darts[j++] = q; continue; } q.t += dt; if (q.tg?.alive) { a.copy(q.tg.center).sub(q.p).normalize(); q.d.lerp(a, 1 - Math.exp(-13 * dt)).normalize(); } q.p.addScaledVector(q.d, 88 * dt); let dead = q.t > 1.3; for (const e of G.targets()) if (!dead && e.center.distanceTo(q.p) < (e.rad || .5) + 1) { dead = true; this.cut(e, 1.6, q.d); fx.sparks(q.p, a.copy(q.d).negate(), 6, ICE); } if (!dead && q.t > .05 && inside(q.p.x, q.p.y, q.p.z)) { dead = true; fx.star(q.p, 1.2, ICE); fx.sparks(q.p, a.copy(q.d).negate(), 5, ICE); } if (!dead) this.darts[j++] = q; } this.darts.length = j;
  }
  draw(C) { for (const q of this.darts) { const k = q.s ?? 1; if (k <= .01) continue; const w = q.w ?? 1; C.put(q.p.x, q.p.y, q.p.z, .040 * w, q.d.x, q.d.y, q.d.z, 34 * k, ICE, (q.go ? 3.2 : 1.5) * w); C.put(q.p.x - q.d.x * .50 * k * w, q.p.y - q.d.y * .50 * k * w, q.p.z - q.d.z * .50 * k * w, .12 * k * w, q.d.x, q.d.y, q.d.z, .22, MOON, 1.3); if (q.go) C.put(q.p.x - q.d.x * 1.9, q.p.y - q.d.y * 1.9, q.p.z - q.d.z * 1.9, .022, q.d.x, q.d.y, q.d.z, 120, TEAL, 1.2); } }
  spawnKoi(p, d) { const K = this.koi.find(k => !k.on) || this.koi[0]; K.on = true; K.t = 0; K.life = 3.2; K.p = p.clone(); K.d = d.clone().normalize(); K.hit = new Map(); K.m.visible = true; }
  throwBlade(S, P) { S.blade = true; P.rig.sword.visible = false; this.disc.visible = true; this.rb[0].pts.length = 0; }
  spinBlade(p, spin, flat) { const D = this.disc; D.position.copy(p); D.rotation.set(flat ? 0 : spin, flat ? spin : 0, 0, 'YXZ'); const f = flat ? a.set(Math.sin(spin), 0, Math.cos(spin)) : a.set(0, -Math.sin(spin), Math.cos(spin)); this.rb[0].push(b.copy(p).addScaledVector(f, .98), p.clone().addScaledVector(f, 1.18)); }
}

const swings = [{ RH: [-.85, .30, .35], B: [-.9, .3, -.2], E: [0, 1, .3], LH: [.6, -.2, -.6], LF: [.25, -.7, .45], RF: [-.2, -.75, -.5], spine: [.2, -.5, 0] }, { RH: [.45, -.1, .75], B: [.9, -.2, .2], E: [0, -.3, 1], LH: [.5, .2, -.6], LF: [.3, -.8, -.3], RF: [-.2, -.6, .55], spine: [.1, .55, 0] }, { RH: [-.2, .95, .2], B: [0, .5, -.9], E: [0, 1, 0], LH: [-.05, .85, .3], LF: [.1, -.4, .4], RF: [-.1, -.9, -.3], spine: [-.3, 0, 0] }, { RH: [-.3, -.75, .5], B: [-.2, -.3, .95], E: [0, -1, 0], LH: [.8, .3, -.2], LF: [.35, -.6, .5], RF: [-.4, -.65, -.45], spine: [.4, .2, 0] }];
const SHEATHE = { RH: [.30, -.72, .20], B: [.25, -.25, -.95], E: [0, 1, 0], LH: [.02, -.86, .12], LF: [.12, -.50, .52], RF: [-.14, -.64, -.50], hip: [0, -.34, 0], spine: [.28, -.35, 0], head: [.12, .3, 0], LK: [.2, .3, 1], RK: [-.3, -.2, 1] };

export const MOVES = {
  // Gone in a gust of petals, a cut at every enemy, and the damage only lands when the blade is home.
  petal: { n: 'Petal storm', d: 9, trail: 1,
    init(S, P) { S.list = this.targets(6, 26); S.n = S.list.length ? clamp(S.list.length + 2, 5, 8) : 5; S.next = .10; S.c = P.p.clone(); S.dir = P.aimDir().setY(0).normalize(); S.air = P.st !== 'ground'; const c = new V3(); if (S.list.length) { S.list.forEach(e => c.add(e.center)); c.divideScalar(S.list.length).lerp(P.p, .4); } else c.copy(P.p).addScaledVector(S.dir, 5); P.hold = c; S.cam.d = S.list.length ? 3.4 : 2; S.sw = swings[0]; S.hit = new Set(); this.petals(P.p, 40, 8); this.snd.focus(true); },
    run(S, P, dt) {
      P.v.set(0, 0, 0); if (P.st === 'wall') P.st = 'air';
      if (S.k < S.n && S.t >= S.next) {
        S.next += .10; const e = S.list.length ? S.list[S.k % S.list.length] : null, i = S.k++; this.fx.ghost(i % 2 ? ICE : PETAL, .55); this.petals(P.p, 9, 5); let q = null;
        if (e) { const r = (e.rad || .5) + 1.05, y = e.b ? e.center.y - e.b.hy + HY + .03 : e.center.y; for (let k = 0; k < 7 && !q; k++) { const g = rand(TAU), x = e.center.x + Math.cos(g) * r, z = e.center.z + Math.sin(g) * r; if (this.free(x, y, z)) q = new V3(x, y, z); } if (!q && this.free(e.center.x, e.center.y + 2.1, e.center.z)) q = new V3(e.center.x, e.center.y + 2.1, e.center.z); if (e.alive) { S.hit.add(e); e.hurt(.4, a.copy(e.center).sub(P.p).normalize().clone(), 'petal'); } }
        else { const d = b.copy(S.dir).multiplyScalar(3.2).addScaledVector(a.crossVectors(S.dir, UP), (i % 2 ? 1 : -1) * 2.6).clone(), l = d.length(); d.divideScalar(l); const h = raycast(P.p, d, l + .8, .3); q = P.p.clone().addScaledVector(d, Math.max(0, Math.min(l, h.t - .8))); if (!this.free(q.x, q.y, q.z)) q = null; }
        const c = e ? e.center : a.copy(q || P.p).addScaledVector(S.dir, 1.2).clone(); if (q) P.p.copy(q); b.copy(c).sub(P.p).setY(0); if (b.lengthSq() > .01) { P.wantFwd.copy(b.normalize()); P.fwd.copy(P.wantFwd); } S.sw = swings[i % 4]; this.fx.arc(c, new T.Quaternion().setFromEuler(new T.Euler(rand(-1.2, 1.2), rand(TAU), rand(-1, 1))), rand(2.2, 3), i % 2 ? ICE : MOON, .34); this.snd.swing(1 + i * .07); if (S.k === S.n) { S.sheathe = S.t; S.d = S.t + .95; }
      }
      if (S.sheathe && !S.fin && S.t > S.sheathe + .12 && !S.out) { S.out = true; this.fx.ghost(PETAL, .7); const d = P.fwd.clone().negate(), h = raycast(P.p, d, 3.4, .3); P.p.addScaledVector(d, Math.max(0, Math.min(2.4, h.t - .9))); P.wantFwd.copy(d); P.fwd.copy(d); S.cam.o = .5; }
      if (S.out && !S.fin && S.t > S.sheathe + .46) { S.fin = true; this.snd.clang(1); G.shake = Math.max(G.shake, .5); for (const e of S.hit) if (this.cut(e, 4, null, MOON)) { this.petals(e.center, 26, 10); this.fx.ring(e.center, a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().clone(), 4.5, PETAL, .45); } if (S.hit.size) { G.hitstop = .08; G.slowT = Math.max(G.slowT, .4); } this.petals(P.p, 34, 9); this.fx.ring(P.feet(), UP, 7, PETAL, .6); }
    },
    pose(S, P, Z) { if (!S.out) return Z.want(S.sw, 60); const x = st(S.sheathe + .12, S.sheathe + .42, S.t); Z.want({ ...SHEATHE, RH: [lerp(-.35, .30, x), lerp(-.1, -.72, x), lerp(.8, .20, x)], B: [lerp(-.2, .25, x), lerp(.3, -.25, x), lerp(.9, -.95, x)] }, 30); },
    done(S, P) { P.st = P.p.y - HY - floorAt(P.p.x, P.p.z, P.p.y) > .3 ? 'air' : 'ground'; P.air = .2; } },

  // He plants the blade and something large and calm swims out of it.
  koi: { n: 'Koi of light', d: .95, clip: 'Sword_Idle',
    init(S, P) { S.air = P.st !== 'ground'; S.cam.d = 1.6; S.cam.o = -.35; },
    run(S, P, dt) { this.hover(P, dt, S.air ? .5 : -4); if (!S.did && S.t > .34) { S.did = true; const f = S.air ? P.p.clone().addScaledVector(P.fwd, 1) : P.feet().addScaledVector(P.fwd, .6); this.spawnKoi(f, a.copy(P.fwd).multiplyScalar(.7).setY(1).clone()); this.fx.ring(f, UP, 7, TEAL, .7); this.fx.ring(f, UP, 4, PETAL, .5); this.fx.burst(f, 30, 9, TEAL, { up: 7, g: 12, life: 1.1 }); this.fx.light(f, 8, .5); G.shake = Math.max(G.shake, .4); this.snd.jelly(9); this.snd.bell(); } },
    pose(S, P, Z) { const x = st(.16, .34, S.t), y = 1 - st(.72, .95, S.t); if (S.air) return Z.want({ LF: POSE.stag.LF, RF: POSE.stag.RF, LH: [.7, .3, -.3], RH: [-.12, lerp(.9, .05, x), lerp(.2, .97, x)], B: [0, lerp(.7, .1, x), lerp(-.7, 1, x)], E: [0, -1, 0], spine: [lerp(-.3, .1, x), 0, 0] }, 24); const Q = P.mo.down({ ...POSE.plunge }); if (x < .02) Z.want({ RH: [-.05, .92, .25], LH: [.10, .88, .28], B: [0, -.4, -.9], E: [0, 0, 1], spine: [-.25, 0, 0], head: [-.3, 0, 0] }, 26); else Z.want({ ...Q, E: [0, 0, 1], hip: [0, -.50 * y, .02] }, 34); } },

  // One hand on the ground, legs open, the blade drawing circles. Everything near is pulled in, every bullet goes back out.
  cyclone: { n: 'Hand cyclone', d: 1.62, trail: 1,
    init(S, P) { S.cam.d = 2.4; S.ang = 0; S.dmg = 0; this.snd.dash(); },
    run(S, P, dt) {
      const x = st(0, .24, S.t), y = st(1.30, 1.62, S.t); S.rot[0] = Math.PI * x + Math.PI * y; S.rot[1] = TAU * 7 * clamp((S.t - .12) / 1.45, 0, 1); S.lift = .10 * x * (1 - y) + .5 * Math.sin(y * Math.PI); P.v.x = damp(P.v.x, P.wish.x * 7, 5, dt); P.v.z = damp(P.v.z, P.wish.z * 7, 5, dt); P.v.y -= 20 * dt; if (S.t < .22 || S.t > 1.4) return;
      const c = P.p.clone(); c.y -= .35; for (const e of G.targets()) if (e.v && !e.boss) { a.copy(P.p).sub(e.center); const d = a.length(); if (d < 9 && d > 2) e.v.addScaledVector(a.divideScalar(d), 60 * dt); }
      if ((S.next -= dt) <= 0) { S.next = .085; S.ang += 1.9; this.flat(c, lerp(2.6, 5.2, clamp(S.t / 1.2, 0, 1)), S.ang, S.k++ % 2 ? ICE : TEAL, .36); if (S.k % 2) this.snd.swing(1.2); for (let i = 0; i < 3; i++) { const g = rand(TAU), r = rand(3, 5); this.fx.part(a.set(c.x + Math.cos(g) * r, c.y + rand(-.4, 1.4), c.z + Math.sin(g) * r), Math.sin(g) * 13 - Math.cos(g) * 4, rand(.5, 3), -Math.cos(g) * 13 - Math.sin(g) * 4, .07, .7, Math.random() < .5 ? PETAL : TEAL, { g: 0, drag: .5, st: 2 }); } }
      if ((S.dmg -= dt) <= 0) { S.dmg = .26; for (const e of G.targets()) if (e.center.distanceTo(c) < (e.rad || .5) + 3.9) this.cut(e, 1.3); } const r = G.reflectNear(P.p, 5, P.fwd, -1); if (r) P.parry(r, true);
    },
    pose(S, P, Z) { const on = S.t < 1.34; if (on) { Z.want({ LH: [-.04, .985, .06], LP: [.8, 0, -.5], RH: [-.94, .16, .16], B: [-.96, .10, .22], E: [0, 0, 1], spine: [-.10, 0, 0], head: [-.35, 0, 0] }, 30); const w = Math.sin(S.t * 9) * .12; Z.want({ LF: [.72, -.62 + w, .22], RF: [-.72, -.62 - w, -.22], LK: [.3, -1, 1], RK: [-.3, -1, 1] }, 20); } else Z.want(POSE.tuck, 24); },
    done(S, P) { this.fx.ring(P.feet(), UP, 9, ICE, .5); P.v.y = 7; P.st = 'air'; P.air = 0; this.snd.boom(.35); G.shake = Math.max(G.shake, .4); } },

  // He throws it, turns his back, folds his arms and holds out a hand when it is due home.
  boomerang: { n: 'No need to look', d: 1.66,
    init(S, P) { S.list = this.targets(5, 34); S.cam.d = 2; S.cam.o = .35; S.air = P.st !== 'ground'; S.dir = P.aimDir(); if (!S.air) S.dir.setY(Math.max(.02, S.dir.y)).normalize(); S.hit = new Map(); if (S.list.length) S.dir.copy(S.list[0].center).sub(P.p).normalize(); P.wantFwd.copy(S.dir).setY(0).normalize(); P.fwd.copy(P.wantFwd); S.last = S.list.map(e => e.center.clone()); this.snd.swing(.7); },
    run(S, P, dt) {
      this.hover(P, dt, S.air ? .3 : -4); S.rot[1] = Math.PI * st(.26, .52, S.t) + Math.PI * st(1.42, 1.66, S.t);
      if (S.t > .20 && !S.blade) { this.throwBlade(S, P); this.snd.dash(); G.shake = Math.max(G.shake, .25); } if (!S.blade || S.got) return;
      const u = clamp((S.t - .20) / 1.12, 0, 1), side = a.crossVectors(S.dir, UP).normalize().clone(), hand = P.p.clone().addScaledVector(UP, .95).addScaledVector(P.fwd, .1), pts = [hand]; S.list.forEach((e, i) => { if (e.alive) S.last[i].copy(e.center); pts.push(S.last[i]); }); if (!S.list.length) for (const [f, s, y] of [[8, 4, .2], [15, 0, 1.2], [8, -4.5, .8]]) pts.push(P.p.clone().addScaledVector(S.dir, f).addScaledVector(side, s).addScaledVector(UP, y)); else if (pts.length === 2) pts.push(S.last[0].clone().addScaledVector(S.dir, 4).addScaledVector(side, 3)); pts.push(hand.clone());
      const q = new T.CatmullRomCurve3(pts, false, 'centripetal').getPoint(u < 1 ? .5 * u + .5 * ease(u) : 1); this.spinBlade(q, G.time * 34, true); if (Math.random() < dt * 30) this.fx.sparks(q, UP, 1, ICE);
      if ((S.next -= dt) <= 0) { S.next = .13; this.snd.swing(1.4); } for (const e of G.targets()) if ((S.hit.get(e) || 0) < S.t && e.center.distanceTo(q) < (e.rad || .5) + 1.7) { S.hit.set(e, S.t + .22); this.cut(e, 3, a.copy(e.center).sub(q)); G.hitstop = .03; } const r = G.reflectNear(q, 3, S.dir, -1); if (r) { P.addCombo(r); G.stats.reflected += r; }
      if (u >= 1) { S.got = true; this.disc.visible = false; P.rig.sword.visible = true; this.fx.star(q, 2.2, ICE, .2); this.snd.clang(1); }
    },
    pose(S, P, Z) {
      const t = S.t; if (S.air) Z.want({ LF: [-.22, -.72, .52], RF: [.16, -.60, .62], hipR: [-.35, 0, 0] }, 12); if (t < .30) { const x = st(.06, .22, t); return Z.want({ RH: [lerp(-.75, .45, x), lerp(.25, .0, x), lerp(-.5, .85, x)], B: [lerp(-.7, .8, x), .1, lerp(-.6, .5, x)], E: [0, -.2, 1], LH: [.6, .1, lerp(.6, -.5, x)], spine: [.1, lerp(-.8, .6, x), 0] }, 50); }
      if (t < 1.02) return Z.want({ ...CROSS, head: [-.05, .35 * st(.7, .9, t), 0] }, 16); if (!S.got) return Z.want({ LH: [-.30, -.50, .50], RH: [-.42, .84, .15], head: [.1, -.3, 0], spine: [-.05, -.15, .05] }, 22); Z.want({ RH: [lerp(-.42, -.70, st(1.36, 1.6, t)), lerp(.84, -.55, st(1.36, 1.6, t)), .30], B: [-.4, lerp(.9, -.6, st(1.36, 1.6, t)), .3], E: [0, 0, 1], LH: [.3, -.85, .1] }, 24);
    } },

  // A back flip that stops at the top just long enough to cut the sky in two.
  moon: { n: 'Moon cutter', d: 1.02, trail: 1,
    init(S, P) { P.v.y = 17; if (P.offWall) P.v.addScaledVector(P.offWall, 9); else { P.v.x *= .3; P.v.z *= .3; } P.st = 'air'; S.cam.d = 3; const d = P.aimDir().setY(0).normalize(); P.wantFwd.copy(d); P.fwd.copy(d); this.snd.jump(.8); this.fx.ring(P.feet(), UP, 4, MOON, .4); },
    run(S, P, dt) {
      const p = clamp(S.t / .98, 0, 1); S.rot[0] = -TAU * (.5 * st(0, .44, p) + .5 * st(.56, 1, p)); P.v.y = damp(P.v.y, S.t < .6 ? 0 : -2, S.t < .25 ? 1.2 : 9, dt); P.v.x = damp(P.v.x, 0, 3, dt); P.v.z = damp(P.v.z, 0, 3, dt); if (S.t > .30 && !S.slow) { S.slow = true; G.slowT = Math.max(G.slowT, .30); this.snd.focus(true); }
      if (S.t > .50 && !S.did) { S.did = true; const tg = P.pick(90), d = tg ? a.copy(tg.center).sub(P.p).normalize().clone() : P.aimDir(), l = new V3().crossVectors(UP, d).normalize(), u = new V3().crossVectors(d, l); for (const [roll, col, r, sp] of [[.95, MOON, 7, 58], [.80, ICE, 6.2, 63], [-.85, MOON, 5, 52]]) { const e = l.clone().multiplyScalar(Math.cos(roll)).addScaledVector(u, Math.sin(roll)), q = new T.Quaternion().setFromRotationMatrix(m4.makeBasis(e, d, new V3().crossVectors(e, d))), m = this.fx.crescent(P.p.clone().addScaledVector(d, 1.5), q, r, col, 1.15); P.waves.push({ m, dir: d, hit: new Set(), r: r * .8, dmg: roll > .9 ? 4 : 1.5, sp }); } this.snd.boom(.5); this.snd.swing(.5); G.shake = Math.max(G.shake, .6); G.hitstop = .05; this.fx.light(P.p, 9, .35); this.petals(P.p, 20, 9); }
    },
    pose(S, P, Z) { const x = st(.42, .58, S.t); Z.want({ LF: [.06, -.95, .15], RF: [-.06, -.62, .42], RH: [lerp(-.55, .50, x), lerp(.75, -.35, x), lerp(-.35, .75, x)], B: [lerp(-.5, .7, x), lerp(.5, -.5, x), lerp(-.7, .6, x)], E: [.4, -.6, .5], LH: [.80, .30, -.30], spine: [lerp(-.45, .35, x), lerp(-.5, .6, x), 0], head: [-.4, 0, 0] }, 36); } },

  // Twelve blades of light open behind him like a fan, then leave one by one.
  halo: { n: 'Halo of blades', d: 1.42,
    init(S, P) { S.cam.d = 2.2; S.air = P.st !== 'ground'; const d = P.aimDir().setY(0).normalize(); P.wantFwd.copy(d); P.fwd.copy(d); if (!S.air) { P.v.y = 6; P.st = 'air'; } S.my = []; this.snd.bell(); },
    run(S, P, dt) {
      this.hover(P, dt, S.t < .25 ? 2.5 : .2); const N = 12, l = a.crossVectors(UP, P.fwd).normalize().clone(), c = P.p.clone().addScaledVector(P.fwd, -.55).addScaledVector(UP, .25), aim = P.aimDir();
      while (S.k < N && S.t > .10 + S.k * .035) { const q = { p: new V3(), d: new V3(), go: false, s: 0, t: 0 }; S.my.push(q); this.darts.push(q); S.k++; this.snd.gate(S.k / N * .5); } const fold = st(.62, .78, S.t);
      S.my.forEach((q, i) => { if (q.go) return; const g = Math.PI * (.04 + .92 * i / (N - 1)) + Math.sin(S.t * 3) * .04, o = b.copy(l).multiplyScalar(Math.cos(g)).addScaledVector(UP, Math.sin(g)); q.s = damp(q.s, 1, 12, dt); q.p.copy(c).addScaledVector(o, lerp(1.25, 1.75, fold) + .1 * Math.sin(S.t * 6 + i)); q.d.copy(o).lerp(aim, fold).normalize(); });
      if (S.t > .80 && S.my.length) { const n = Math.min(N, Math.floor((S.t - .80) / .042) + 1); if (!S.list) S.list = this.targets(6, 80); while (S.next < n) { const q = S.my[(S.next * 5) % N]; S.next++; q.go = true; q.s = 1; q.t = 0; const tg = S.list.filter(e => e.alive); q.tg = tg.length ? tg[S.next % tg.length] : null; if (!q.tg) q.d.copy(aim).add(new V3(rand(-.09, .09), rand(-.06, .06), rand(-.09, .09))).normalize(); this.snd.swing(1.5); this.fx.star(q.p, .9, ICE, .1); } }
    },
    pose(S, P, Z) { const x = st(.74, .86, S.t); Z.want({ LF: [.05, -.96, -.12], RF: [-.04, -.66, .30], LH: [.86, .22, -.18], RH: [lerp(-.86, -.10, x), lerp(.22, .10, x), lerp(-.18, .97, x)], B: [lerp(-.6, 0, x), lerp(-.7, .05, x), lerp(.1, 1, x)], E: [0, lerp(0, -1, x), lerp(1, 0, x)], spine: [lerp(-.28, .10, x), lerp(0, .35, x), 0], head: [lerp(-.30, -.05, x), 0, 0] }, 15); } },

  // Curl up, point at something, become a drill.
  comet: { n: 'Comet', d: 1.55, trail: 1,
    init(S, P) { S.tg = P.pick(75); const d = S.tg ? a.copy(S.tg.center).sub(P.p).normalize().clone() : P.aimDir(); if (!S.tg && P.st !== 'fly' && d.y > -.45) { d.y = -.45; d.normalize(); } S.dir = d; P.st = 'fly'; P.v.multiplyScalar(.2); P.v.y = 6; S.cam.d = 1.6; this.rb.forEach(r => r.pts.length = 0); this.snd.focus(true); },
    run(S, P, dt) {
      if (S.t < .30) { P.v.multiplyScalar(Math.exp(-5 * dt)); S.rot[0] = -TAU * ease(S.t / .30); if (Math.random() < .6) { a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); this.fx.part(b.copy(P.p).addScaledVector(a, 3), -a.x * 11, -a.y * 11, -a.z * 11, .05, .28, TEAL, { g: 0, drag: 0, st: 5 }); } return; }
      if (!S.go) { S.go = true; P.rig.play('both', 'Swim_Fwd_Loop', { key: 'dart', from: .44, to: .62, speed: .25, fade: .06 }); this.fx.ring(P.p, S.dir, 6, ICE, .4); this.snd.dash(); this.snd.boom(.4); S.rot[0] = 0; }
      const h = P.b.hit, touch = S.went && (h.x || h.y || h.z); if (S.tg?.alive) S.dir.lerp(a.copy(S.tg.center).sub(P.p).normalize(), 1 - Math.exp(-12 * dt)).normalize(); const near = S.tg?.alive && S.tg.center.distanceTo(P.p) < (S.tg.rad || .5) + 1.8;
      if (touch || near) { const p = P.p.clone(); this.snd.boom(.9); G.shake = 1; G.hitstop = .06; this.fx.ring(p, touch ? new V3(-h.x || 0, h.y ? 1 : 0, -h.z || 0).normalize() : S.dir, 13, ICE, .6); this.fx.ring(p, UP, 8, PETAL, .5); this.fx.burst(p, 60, 17, TEAL, { up: 5, life: 1.2, s1: .16 }); this.fx.light(p, 15, .4); for (const e of G.targets()) { const d = e.center.distanceTo(p) - (e.rad || .5); if (d < 8.5) this.cut(e, d < 3.5 ? 5 : 2.5); } G.clearBullets(p, 11); P.v.copy(S.dir).multiplyScalar(-7); P.v.y = 14; P.st = 'air'; P.air = .2; S.boom = true; this.end(); P.mo.flip(true); return; }
      S.went = true; P.v.copy(S.dir).multiplyScalar(112); P.wantFwd.copy(S.dir); S.rot[2] += 26 * dt; helix(this, P, S.dir, S.t * 26, 1.0); if ((S.next -= dt) <= 0) { S.next = .05; this.fx.ghost(TEAL, .35); }
    },
    pose(S, P, Z) { S.t < .30 ? Z.want(POSE.tuck, 26) : Z.want({ LF: [.04, -.98, 0], RF: [-.04, -.97, .05], RH: [.06, .98, .12], LH: [-.04, .97, .14], B: [0, 1, .05], E: [0, 0, 1] }, 24); },
    done(S, P) { if (S.from !== 'fly') { P.st = 'air'; P.air = .3; P.mo.flip(); } P.v.multiplyScalar(.45); } },

  // Off one wall, off the next, through whoever stands between them.
  ricochet: { n: 'Ricochet', d: 2.1, trail: 1,
    init(S, P) { const d = P.aimDir(), n = P.offWall; if (n && d.dot(n) < .3) d.addScaledVector(n, .5 - d.dot(n)).normalize(); S.dir = d; S.hit = new Set(); S.still = 0; P.st = 'air'; S.cam.d = 3; this.seek(S, P); this.kick(S, P, n || S.dir); },
    run(S, P, dt) {
      const h = P.b.hit; if (S.went && (h.x || h.y || h.z)) { const n = new V3(h.x && !h.y ? h.x : 0, h.y, h.z && !h.y ? h.z : 0).normalize(), k = S.dir.dot(n); if (k < 0) S.dir.addScaledVector(n, -2 * k); if (h.y > 0) S.dir.y = Math.max(S.dir.y, .45); S.dir.y += .10; S.dir.normalize(); this.seek(S, P); this.kick(S, P, n); if (S.k > 5) S.d = 0; }
      for (const e of G.targets()) if (!S.hit.has(e) && e.center.distanceTo(P.p) < (e.rad || .5) + 1.9) { S.hit.add(e); this.cut(e, 4, S.dir); this.flat(e.center, 3, rand(TAU), ICE); G.hitstop = .045; this.seek(S, P); this.kick(S, P, S.dir.clone().negate()); }
      S.still += dt; if (S.still > .75) S.d = 0; P.v.copy(S.dir).multiplyScalar(88); S.went = true; a.copy(S.dir).setY(0); if (a.lengthSq() > .02) P.wantFwd.copy(a.normalize()); S.rot[0] += S.sg * 19 * dt; if ((S.next -= dt) <= 0) { S.next = .055; this.fx.ghost(S.k % 2 ? ICE : PETAL, .4); }
    },
    pose(S, P, Z) { Z.want(S.still < .10 ? POSE.stag : POSE.tuck, 30); Z.want({ B: [-.7, .4, .3], E: [0, 0, 1] }, 20); },
    done(S, P) { P.v.copy(S.dir).multiplyScalar(20); P.v.y = Math.max(P.v.y, 13); P.st = 'air'; P.air = .2; P.jumps = G.air; P.mo.flip(false); } },

  // Flight turned into a corkscrew of light that anything in the way has to survive.
  helix: { n: 'Double helix', d: 1.3, trail: 1, 
    init(S, P) { S.dir = P.aimDir(); S.hit = new Set(); P.st = 'fly'; S.cam.d = 2.5; P.rig.play('both', 'Swim_Fwd_Loop', { key: 'dart', from: .44, to: .62, speed: .25, fade: .1 }); this.rb.forEach(r => r.pts.length = 0); this.fx.ring(P.p, S.dir, 8, TEAL, .5); this.snd.boom(.5); this.snd.dash(); G.shake = Math.max(G.shake, .4); },
    run(S, P, dt) {
      S.dir.lerp(P.aimDir(), 1 - Math.exp(-5 * dt)).normalize(); const k = Math.min(1, S.t * 5); P.v.copy(S.dir).multiplyScalar(lerp(40, 122, k)); P.wantFwd.copy(S.dir); S.rot[2] = TAU * 5 * ease(clamp(S.t / S.d, 0, 1)); helix(this, P, S.dir, S.t * 21, 1.7 * k); if ((S.next -= dt) <= 0) { S.next = .16; this.fx.ring(P.p, S.dir, 4.5, S.k++ % 2 ? PETAL : TEAL, .45); this.snd.gate(S.t / S.d); }
      for (const e of G.targets()) if (!S.hit.has(e) && e.center.distanceTo(P.p) < (e.rad || .5) + 3.2) { S.hit.add(e); if (this.cut(e, 4, S.dir, TEAL)) this.petals(e.center, 22, 11); G.hitstop = .03; } const r = G.reflectNear(P.p, 4.2, S.dir, -1); if (r) { P.addCombo(r); G.stats.reflected += r; }
    },
    pose(S, P, Z) { Z.want({ LF: [.05, -.98, 0], RF: [-.05, -.97, .06], LH: [.92, .30, -.05], RH: [-.92, .30, -.05], B: [-.85, .30, -.40], E: [0, 0, 1], spine: [-.12, 0, 0] }, 16); },
    done(S, P) { P.v.multiplyScalar(.6); } },

  // ---------- showing off: nothing at stake, all style. Any other button ends it. ----------
  windmill: { n: 'Windmill', d: 2.7, show: 1,
    run(S, P, dt) { ground(P, dt); const x = st(0, .35, S.t) * (1 - st(2.35, 2.7, S.t)); S.rot[0] = -1.42 * x; S.rot[1] = TAU * 5 * st(.05, 2.6, S.t); S.lift = -.74 * x; S.x = x; S.cam.o = .5; S.cam.d = .4; if (x > .8 && (S.next -= dt) <= 0) { S.next = .12; const f = P.feet(); this.fx.part(f.setY(f.y + .06), rand(-4, 4), rand(.5, 2), rand(-4, 4), .05, .6, PETAL, { g: 3 }); } if (S.t > S.k * .5) { S.k++; this.snd.swing(.8); } },
    pose(S, P, Z) { const w = Math.sin(S.t * 8) * .18, x = S.x || 0; if (x < .15) return; Z.want({ LF: [.70, -.42 + w, .56], RF: [-.70, -.42 - w, .56], LK: [.2, 1, .4], RK: [-.2, 1, .4], LH: [.80, .10, .30], RH: [-.80, .10, .30], B: [-.9, .35, .2], E: [0, 0, 1], spine: [.35, 0, 0], head: [.35, 0, 0] }, 18); } },
  juggle: { n: 'Juggle', d: 2.1, show: 1, clip: 'Sword_Idle',
    run(S, P, dt) { ground(P, dt); S.cam.o = .7; if (S.t > .22 && !S.blade) { this.throwBlade(S, P); this.snd.swing(1.2); } if (S.blade && !S.got) { const u = clamp((S.t - .22) / 1.2, 0, 1), l = a.crossVectors(P.up, P.fwd).normalize(), q = P.p.clone().addScaledVector(l, lerp(-.42, -.30, u)).addScaledVector(P.fwd, lerp(.35, -.30, u)).addScaledVector(UP, lerp(.1, .55, u) + 4.4 * 4 * u * (1 - u) * .8); this.spinBlade(q, 3 + u * TAU * 5, false); if (u >= 1) { S.got = true; this.disc.visible = false; P.rig.sword.visible = true; this.snd.clang(0); this.fx.star(q, 1.3, ICE, .14); } } S.rot[1] = TAU * st(.45, 1.15, S.t); },
    pose(S, P, Z) { const t = S.t; if (t < .24) Z.want({ RH: [-.30, lerp(-.7, .4, st(.05, .22, t)), .6], B: [-.1, .7, .6], E: [0, 0, 1] }, 40); else if (t < 1.15) Z.want({ LH: [.62, .1, .35], RH: [-.62, .1, .35], head: [-.55, 0, 0], spine: [-.12, 0, 0] }, 16); else Z.want({ RH: [-.38, .55, -.48], RP: [-1, .2, .2], B: [.55, .35, -.6], E: [0, .6, -.6], LH: [.35, -.80, .25], head: [.05, .2, 0] }, 26); } },
  moonwalk: { n: 'Moonwalk', d: 2.9, show: 1, clip: 'Sword_Idle',
    run(S, P, dt) { const k = st(0, .2, S.t) * (1 - st(2.4, 2.6, S.t)); P.v.x = -P.wantFwd.x * 2.7 * k; P.v.z = -P.wantFwd.z * 2.7 * k; P.v.y -= 20 * dt; S.cam.o = 1.25; S.cam.d = -.4; S.rot[1] = -TAU * st(2.4, 2.9, S.t); if (S.t > .3 + S.k * .42) { S.k++; this.snd.foot(.6); } },
    pose(S, P, Z) { const f = S.t * 7.5, u = Math.sin(f), w = s => ({ z: .34 * s, h: Math.max(0, Math.cos(f) * (s > 0 ? 1 : 1)) }), A = w(u), B = w(-u), up = Math.cos(f); if (S.t > 2.4) return Z.want({ RH: [-.2, .75, .5], LH: [.8, .2, .1], LF: [.02, -.98, .02], RF: [-.12, -.72, .3] }, 24); Z.want({ LF: [.05, -.965 + .10 * Math.max(0, up), A.z], RF: [-.05, -.965 + .10 * Math.max(0, -up), B.z], RH: [-.18, .32, .50], RP: [-1, .1, .2], B: [-.35, .75, -.5], E: [0, .3, 1], LH: [.40, -.80, .25 + .2 * u], spine: [.12, 0, .06 * u], head: [.32, 0, 0], hip: [0, -.05, 0] }, 26); } },
  solo: { n: 'Katana solo', d: 3.0, show: 1, clip: 'Sword_Idle',
    init(S, P) { this.snd.solo(); }, run(S, P, dt) { ground(P, dt); S.cam.o = 2.5; S.cam.d = -.6; if (S.t > S.k * .24) { S.k++; const l = a.crossVectors(P.up, P.fwd).normalize(); this.fx.part(b.copy(P.p).addScaledVector(P.fwd, .4).addScaledVector(l, rand(-.2, .5)).addScaledVector(UP, .3), rand(-2, 2), rand(2, 4), rand(-2, 2), .07, 1, S.k % 2 ? TEAL : PETAL, { g: -.5 }); } },
    pose(S, P, Z) { const f = S.t * 26, bang = Math.sin(S.t * 13); Z.want({ RH: [.12, -.52 + .10 * Math.sin(f), .46], RP: [-1, -.1, -.2], B: [.92, .36, .16], E: [0, .3, -1], LH: [.62, -.05 + .05 * Math.sin(S.t * 9), .55], LP: [.6, -.8, 0], hip: [0, -.14, 0], hipR: [-.12, 0, 0], spine: [-.22 + .10 * bang, .10, -.10], head: [.18 + .38 * bang, -.15, 0], LF: [.34, -.86, .28], RF: [-.30, -.90, -.10] }, 30); } },
  lotus: { n: 'Lotus', d: 3.4, show: 1,
    init(S) { S.my = []; for (let i = 0; i < 6; i++) { const q = { p: new V3(), d: new V3(0, 1, 0), go: false, s: 0, t: 0, w: .55 }; S.my.push(q); this.darts.push(q); } this.snd.bell(); },
    run(S, P, dt) { ground(P, dt); const x = st(0, .6, S.t) * (1 - st(2.95, 3.4, S.t)); S.lift = (.55 + .08 * Math.sin(S.t * 2.4)) * x; S.rot[1] = TAU * st(.2, 3.2, S.t); S.cam.o = .5; S.my.forEach((q, i) => { const g = i / 6 * TAU - S.t * 1.6; q.s = x; q.p.set(P.p.x + Math.cos(g) * 1.5, P.p.y + .1 + S.lift + .2 * Math.sin(S.t * 2 + i * 2), P.p.z + Math.sin(g) * 1.5); }); if (Math.random() < dt * 16) { const g = rand(TAU); this.fx.part(a.set(P.p.x + Math.cos(g) * 1.4, P.p.y - .9, P.p.z + Math.sin(g) * 1.4), 0, 1.4, 0, .05, 1.8, TEAL, { g: -.4 }); } },
    pose(S, P, Z) { Z.want({ LF: [-.30, -.34, .30], RF: [.30, -.26, .34], LK: [1, .15, .5], RK: [-1, .15, .5], LH: [.42, -.76, .38], RH: [-.42, -.76, .38], B: [.95, .12, .3], E: [0, 0, 1], spine: [.05, 0, 0], head: [.1, 0, 0] }, 10); } },
};
const ground = (P, dt) => { P.v.x = damp(P.v.x, 0, 12, dt); P.v.z = damp(P.v.z, 0, 12, dt); P.v.y -= 20 * dt; };
function helix(A, P, d, q, r) { const l = a.crossVectors(UP, d); if (l.lengthSq() < .01) l.set(1, 0, 0); l.normalize(); const x = l.clone(), y = new V3().crossVectors(d, x); A.rb.forEach((R, i) => { const g = q + i * Math.PI, c = Math.cos(g), s = Math.sin(g), o = new V3().addScaledVector(x, c).addScaledVector(y, s); R.push(P.p.clone().addScaledVector(o, r), P.p.clone().addScaledVector(o, r + .26)); }); }
Arts.prototype.seek = function (S, P) { let best = null, bd = 48; for (const e of G.targets()) { if (S.hit.has(e)) continue; const d = e.center.distanceTo(P.p); if (d < bd && raycast(P.p, a.copy(e.center).sub(P.p).normalize(), d).t > d - 1.5) { bd = d; best = e; } } if (best) S.dir.copy(best.center).sub(P.p).normalize(); };
Arts.prototype.kick = function (S, P, n) { S.k++; S.still = 0; S.sg = Math.random() < .5 ? 1 : -1; this.fx.ring(P.p.clone().addScaledVector(n, -.4), n, 4, S.k % 2 ? ICE : MOON, .4); this.fx.burst(P.p, 10, 8, PETAL, { vx: n.x * 6, vy: n.y * 6, vz: n.z * 6, life: .6 }); this.snd.jump(1 + S.k * .12); this.snd.land(.3); G.shake = Math.max(G.shake, .3); };
export const RAILTRICKS = [{ n: 'Rail 360', y: 1, d: .46, p: 'stag', hop: .7 }, { n: 'Rail back flip', x: -1, d: .60, p: 'tuck', hop: 1.2 }, { n: 'Rail helicopter', y: 2, lean: [1.35, 0, 0], d: .72, p: 'split', hop: 1.3 }, { n: 'Rail cartwheel', z: 1, d: .58, p: 'star', hop: 1.1 }, { n: 'Rail cork', x: -1, y: 1, d: .70, p: 'layout', hop: 1.4 }];
export const STANCES = ['board', 'switch', 'low', 'stork', 'blade', 'handstand'];
