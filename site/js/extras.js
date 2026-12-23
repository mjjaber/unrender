// Things to find between fights: fragments on rooftops and timed runs through the streets.
import * as T from 'three';
import { G, U, TILE, clamp, rng, wrapD } from './shared.js';
import { boxes, floorAt, inside } from './world.js';
import './life.js'; // the street furniture has to exist before anything is placed around it
import './wild.js';
import { ICE, HOT } from './fx.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), a = new V3(), GOLD = [1, .72, .30];
const near = (v, p) => a.set(p.x + wrapD(v.x - p.x), v.y, p.z + wrapD(v.z - p.z));

export const SHARDS = (() => { // one per roof, spread out, never under something else
  const r = rng(77), out = [], c = boxes.filter(b => b.solid && (b.kind === 0 || b.kind === 3 || b.kind === 5) && b.hx > 3.5 && b.hz > 3.5 && b.top > 24); let guard = 0;
  while (out.length < 30 && guard++ < 4000) { const b = c[Math.floor(r() * c.length)], x = b.x + (r() - .5) * b.hx, z = b.z + (r() - .5) * b.hz; if (Math.abs(floorAt(x, z) - b.top) > .1) continue; if (out.some(s => Math.hypot(wrapD(s.x - x), wrapD(s.z - z)) < 88)) { if (guard < 2500) continue; } out.push({ x, y: b.top + 1.7, z, got: false }); }
  return out;
})();

const RUNS = [
  { name: 'Eclipse run', gates: [[400, 100, 400], [400, 74, 335], [400, 42, 280], [400, 18, 225], [400, 6.2, 160], [400, 24, 105], [470, 40, 80], [560, 54, 80], [636, 40, 84], [640, 32, 160], [640, 62, 240], [640, 104, 320], [640, 150, 400]] },
  { name: 'Spire climb', gates: [[480, 14, 450], [480, 34, 400], [560, 56, 400], [560, 80, 480], [480, 106, 480], [480, 134, 400], [560, 164, 400], [560, 196, 480], [480, 230, 480], [484, 270, 402], [548, 318, 412], [520, 388, 440]] },
  { name: 'Loop run', gates: Array.from({ length: 13 }, (_, k) => [240, 34 + 24 * Math.sin(k * 1.15), 720 - 80 * k]) },
];
export const R = 6.2;
for (const run of RUNS) { run.gates = run.gates.map(g => new V3(...g)); run.par = null; for (const g of run.gates) for (let k = 0; k < 14; k++) { let hit = false; for (let i = 0; i < 12; i++) { const q = i / 12 * 6.283; if (inside(g.x + Math.cos(q) * R * .7, g.y + Math.sin(q) * R * .8, g.z + Math.sin(q * 2) * 3) || inside(g.x + Math.cos(q) * 3, g.y + Math.sin(q) * R * .8, g.z + Math.cos(q) * R * .7)) { hit = true; break; } } if (!hit) break; g.y += 4; } }
RUNS[0].par = 15; RUNS[1].par = 19; RUNS[2].par = 14.5;

/** A courier that bolts through the streets with something worth taking. Catch it or cut it down. */
class Courier {
  constructor() { this.on = false; this.wait = 35; this.p = new V3(); this.v = new V3(); this.caught = 0; }
  spawn() { const P = G.player.p, ax = Math.random() < .5, line = Math.round((ax ? P.z : P.x) / 80) * 80, s = Math.random() < .5 ? 1 : -1; this.ax = ax; this.s = s; this.y = 9; this.t = 0; this.turn = 0; this.p.set(ax ? P.x + s * 45 : line, 9, ax ? line : P.z + s * 45); this.on = true; this.hot = false; G.toast('A courier. Catch it.', 3); G.snd.gate(.6); }
  update(dt, busy) {
    const P = G.player, fx = G.fx; if (!this.on) { if (!busy && !G.extras.run && !P.dead && (this.wait -= dt) <= 0) this.spawn(); return; }
    this.t += dt; const d = this.p.distanceTo(P.p), sp = clamp(24 + (60 - d) * .30, 14, 35) * (1 - Math.min(.5, this.t / 50)), k = this.ax ? 'x' : 'z', o = this.ax ? 'z' : 'x', before = this.p[k]; this.p[k] += this.s * sp * dt;
    // at every crossing it may turn, never back toward him
    if (Math.floor(before / 80) !== Math.floor(this.p[k] / 80) && Math.random() < .45) { this.p[k] = Math.round(this.p[k] / 80) * 80; this.ax = !this.ax; const q = this.ax ? 'x' : 'z'; this.s = Math.sign(this.p[q] - P.p[q]) || 1; fx.ring(this.p, UP, 3, GOLD, .35); }
    const line = Math.round(this.p[o] / 80) * 80; this.p[o] += (line + Math.sin(this.t * 2.1) * 3 - this.p[o]) * Math.min(1, dt * 4); const want = floorAt(this.p.x, this.p.z, this.p.y + 1) + 7 + Math.sin(this.t * 1.3) * 3.5; this.y += (clamp(want, 4, 40) - this.y) * Math.min(1, dt * 2); this.p.y = this.y;
    if (Math.random() < dt * 40) fx.part(this.p, 0, 1, 0, .09, .7, GOLD, { g: -1 });
    if (d < 3.4 || ((P.atk || P.sp) && d < 6)) { this.on = false; this.caught++; this.wait = 70; fx.burst(this.p, 60, 15, GOLD, { life: 1.2, s1: .16 }); fx.ring(this.p, UP, 8, GOLD, .6); fx.light(this.p, 9, .4); G.snd.pick(8); G.hitstop = .06; P.addFocus(100); P.hp = G.maxHp(); G.extras.boost = 12; G.toast('Caught it. Free slow motion for 12 seconds.', 3.5); G.save(); } else if (d > 230 || this.t > 50 || busy) { this.on = false; this.wait = 45; if (!busy) G.toast('The courier got away', 2); }
  }
  draw(C) { if (!this.on) return; const p = this.p, q = this.t * 7; for (let i = 0; i < 3; i++) { const a = q + i * 2.094; C.put(p.x + Math.cos(a) * .55, p.y + Math.sin(a * 1.3) * .2, p.z + Math.sin(a) * .55, .26, Math.cos(a), .5, Math.sin(a), 1.6, GOLD, 2); } C.put(p.x, p.y, p.z, .42, Math.sin(q), 1, Math.cos(q), 1, [1, .9, .75], 2.4); C.put(p.x, p.y + 14, p.z, .07, 0, 1, 0, 330, GOLD, .35); }
}

export class Extras {
  constructor(scene) {
    this.courier = new Courier(); this.boost = 0; this.runs = RUNS; this.best = {}; this.got = 0; this.run = null; const g = new T.TorusGeometry(R, .13, 6, 48);
    this.rings = [0, 1, 2, 3, 4].map(() => { const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...U, uC: { value: new V3() }, uA: { value: 1 } }, vertexShader: `varying float vQ; void main(){ vQ=atan(position.y,position.x); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying float vQ; uniform vec3 uC; uniform float uA,uTime; void main(){ float s=.55+.45*step(.35,fract(vQ*3.8197-uTime*.8)); gl_FragColor=vec4(uC*s*uA*2.2,1.); }` })); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); return m; });
  }
  get maxHp() { return 100 + 20 * Math.floor(this.got / 10); }
  restore(d) { for (const i of d.shards || []) if (SHARDS[i] && !SHARDS[i].got) { SHARDS[i].got = true; this.got++; } Object.assign(this.best, d.best || {}); }
  save() { return { shards: SHARDS.map((s, i) => s.got ? i : -1).filter(i => i >= 0), best: this.best }; }
  medal(r, t) { return t <= r.par ? 'Gold' : t <= r.par * 1.35 ? 'Silver' : 'Bronze'; }
  update(dt, busy) {
    const P = G.player, fx = G.fx, snd = G.snd; this.courier.update(dt, busy); this.boost = Math.max(0, this.boost - G.rdt);
    for (const s of SHARDS) if (!s.got) { const p = near(s, P.p); if (p.distanceTo(P.p) < 3.1) { s.got = true; this.got++; fx.burst(p, 34, 11, ICE, { life: 1.2, g: 2 }); fx.ring(p, UP, 5, ICE, .5); fx.light(p, 5, .3); snd.pick(this.got); P.addFocus(30); if (this.got % 10 === 0) { P.hp = this.maxHp; G.toast('Ten fragments. Your health bar grew.', 3.5); } else G.toast(`Fragment ${this.got} of ${SHARDS.length}`, 1.6); G.save(); } }
    this.rings.forEach(m => m.visible = false); const put = (m, g, to, c, al, k = 1) => { m.position.copy(near(g, P.p)); m.lookAt(near(to, P.p).x, to.y, near(to, P.p).z); m.scale.setScalar(k); m.material.uniforms.uC.value.set(...c); m.material.uniforms.uA.value = al; m.visible = true; };
    const Q = this.run;
    if (Q) {
      Q.t += G.rdt; Q.idle += G.rdt; const g = Q.r.gates, to = near(g[Q.i], P.p), d = to.distanceTo(P.p); if (d < R + 1.4) { Q.idle = 0; Q.i++; snd.gate(Q.i / g.length); fx.ring(to, a.copy(P.v).normalize().clone(), 11, ICE, .4); P.addFocus(4);
        if (Q.i >= g.length) { const t = Q.t, b = this.best[Q.r.name], m = this.medal(Q.r, t); if (!b || t < b) this.best[Q.r.name] = +t.toFixed(2); G.toast(`${m}. ${t.toFixed(2)} seconds${!b ? '' : t < b ? ', a new best' : `, best ${b.toFixed(2)}`}`, 5); snd.pick(10); Q.r.cool = 6; this.run = null; G.save(); return; } }
      if (Q.idle > 14 || P.dead || busy) { G.toast('Run abandoned', 2); Q.r.cool = 6; this.run = null; return; }
      for (let k = 0; k < 3 && Q.i + k < g.length; k++) put(this.rings[k], g[Q.i + k], g[Q.i + k + 1] || g[Q.i + k - 1], k ? ICE : GOLD, [1.2, .45, .2][k], k ? .9 : 1 + .05 * Math.sin(G.time * 9));
    } else this.runs.forEach((r, i) => { r.cool = Math.max(0, (r.cool || 0) - G.rdt); const s = near(r.gates[0], P.p), d = s.distanceTo(P.p); if (d > 330 || busy) return; put(this.rings[i], r.gates[0], r.gates[1], GOLD, .8); if (d < R + 1 && !r.cool) { this.run = { r, i: 1, t: 0, idle: 0 }; snd.gate(.1); const b = this.best[r.name]; G.toast(`${r.name}: ${b ? 'beat ' + b.toFixed(2) : 'gold is ' + r.par.toFixed(1)} seconds`, 2.4); } });
  }
  /** Fragments share the particle draw call, so all thirty cost nothing extra. */
  draw(C) { this.courier.draw(C); const cp = G.camPos; for (const s of SHARDS) { if (s.got) continue; const p = near(s, cp), d = p.distanceTo(cp); if (d > 300) continue; const q = G.time * 1.6 + s.x, y = p.y + Math.sin(G.time * 2 + s.z) * .2, z = Math.max(.26, d * .0045); C.put(p.x, y, p.z, z, Math.cos(q) * .5, 1, Math.sin(q) * .5, 2.4, ICE, 1.8); C.put(p.x, y, p.z, z * .7, Math.sin(q), .3, Math.cos(q), 1.2, ICE, 1.2); C.put(p.x, p.y + 26, p.z, .03 + d * .0006, 0, 1, 0, 52 / (.03 + d * .0006), ICE, .30 * clamp(d / 40, 0, 1)); } }
  goal() { const Q = this.run; return Q ? `${Q.r.name}: gate ${Q.i} of ${Q.r.gates.length}, ${Q.t.toFixed(1)} s` : ''; }
  markers() { const P = G.player.p; if (this.run) { const g = near(this.run.r.gates[this.run.i], P); return [{ p: g.clone(), run: true, force: true }]; } if (this.courier.on) return [{ p: this.courier.p.clone(), run: true, name: 'Courier' }]; return this.runs.filter(r => near(r.gates[0], P).distanceTo(P) < 330).map(r => ({ p: near(r.gates[0], P).clone(), run: true, name: r.name })); }
}
