// Demolition: a building hit by a rocket breaks into chunks that keep their windows, topples, and later writes itself back.
import * as T from 'three';
import { G, U, GLSL, DIGITS, TILE, clamp, lerp, rand, wrapD, district } from './shared.js';
import { boxes, props, inside, SITES, BOX_FS, floorAt } from './world.js';
import { ICE, HOT } from './fx.js';
const V3 = T.Vector3, a = new V3(), b = new V3(), q0 = new T.Quaternion(), UP = new V3(0, 1, 0), DUST = [.42, .38, .34], SLOTS = 8, BACK = 75, GROW = 6;
const CAP = () => { const f = G.q?.fx ?? 1; return f < .6 ? 130 : f < .9 ? 220 : 320; };

const CHUNK_VS = /* glsl */`#define CHUNK
attribute vec4 iPos, iQ, iHome, iD; attribute vec3 iSize, iH; varying vec3 vL, vW; flat varying vec3 vN, vH, vWN; flat varying vec4 vD; varying float vOut, vAge; ${GLSL}
vec3 turn(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
float hs(vec3 p){ return h21(p.xy*.37+p.z*1.71); }
void main(){ vD=iD; vH=iH; vec3 s=sign(position), c=iHome.xyz+s*iSize; // neighbours share their corners, so the cracks fit together until they part
  vec3 id=floor(c*3.+.5), j=vec3(hs(id),hs(id+7.),hs(id+13.))-.5; vec3 edge=step(iH-.05,abs(c)); c+=j*(1.-edge)*min(iSize,vec3(5.))*.95; vL=c; vN=normal; vOut=max(max(abs(normal.x)*edge.x*step(0.,c.x*normal.x),abs(normal.y)*edge.y*step(0.,c.y*normal.y)),abs(normal.z)*edge.z*step(0.,c.z*normal.z));
  vec3 o=iPos.xyz-uCamT; o.xz=mod(o.xz+TILE*.5,TILE)-TILE*.5; o.y=iPos.y-uCam.y; vAge=iHome.w; vWN=turn(iQ,normal); vW=uCam+o+turn(iQ,(c-iHome.xyz)*iPos.w); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const SMOKE_VS = /* glsl */`attribute vec4 iA, iB; varying vec2 v; varying vec4 vB; varying vec3 vW; ${GLSL} void main(){ v=uv*2.-1.; vB=iB; vec3 f=normalize(uCam-iA.xyz), r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); float c=cos(iB.y*6.3+iB.x*0.), s=sin(iB.y*6.3); vec2 p=mat2(c,s,-s,c)*position.xy; vec3 w=iA.xyz+(r*p.x+u*p.y)*iA.w; vW=w; vB.x*=smoothstep(iA.w*.25,iA.w*1.3+4.,distance(iA.xyz,uCam)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const SMOKE_FS = /* glsl */`varying vec2 v; varying vec4 vB; varying vec3 vW; ${GLSL} void main(){ float r=length(v); if(r>1.) discard; vec2 q=v*1.5+vB.y*37.; float n=vnoise(q+uWT*.12)*.62+vnoise(q*2.7-uWT*.17)*.38; float a=smoothstep(1.,.15,r+(n-.5)*.75)*vB.x; vec3 N=normalize(vec3(v.x,.5-v.y*-.8,.4)); vec3 c=vec3(.50,.43,.36)*(fill(vec3(0.,1.,0.))*(.9+1.5*n*n+v.y*.7)+uSunC*.22*(.6+.4*v.y))*1.45; c=mix(c,mix(vec3(1.5,.28,.04),vec3(3.,1.5,.5),smoothstep(.45,.75,n+vB.z*.25))*(n+.2),min(1.,vB.z*1.5)*smoothstep(1.,.2,r+(1.-vB.z)*.5)); gl_FragColor=vec4(fogged(c,vW),a); }`;

const inst = (geo, n, L) => { const g = new T.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const o = {}; for (const [k, s] of L) { o[k] = new Float32Array(n * s); g.setAttribute(k, new T.InstancedBufferAttribute(o[k], s).setUsage(T.DynamicDrawUsage)); } g.instanceCount = 0; return [g, o]; };
const flush = (g, n) => { g.instanceCount = n; for (const k in g.attributes) { const A = g.attributes[k]; if (!A.isInstancedBufferAttribute) continue; A.clearUpdateRanges(); A.addUpdateRange(0, n * A.itemSize); A.needsUpdate = true; } };

export class Ruin {
  constructor(scene) {
    this.max = 340; this.C = []; this.S = []; this.slots = []; this.count = 0;
    [this.g, this.A] = inst(new T.BoxGeometry(2, 2, 2), this.max, [['iPos', 4], ['iQ', 4], ['iHome', 4], ['iD', 4], ['iSize', 3], ['iH', 3]]);
    this.mesh = new T.Mesh(this.g, new T.ShaderMaterial({ vertexShader: CHUNK_VS, fragmentShader: '#define CHUNK\n' + BOX_FS, uniforms: { ...U, uMir: { value: 1 } }, side: T.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    [this.sg, this.SA] = inst(new T.PlaneGeometry(2, 2), 110, [['iA', 4], ['iB', 4]]); this.smoke = new T.Mesh(this.sg, new T.ShaderMaterial({ vertexShader: SMOKE_VS, fragmentShader: SMOKE_FS, uniforms: U, transparent: true, depthWrite: false })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 6; this.smoke.visible = false; scene.add(this.smoke); G.ruin = this;
  }
  get extras() { return [this.mesh, this.smoke]; }
  puff(p, size, life, o = {}) { const cap = (G.q?.fx ?? 1) < .6 ? 34 : (G.q?.fx ?? 1) < .9 ? 70 : 110; if (this.S.length >= cap) this.S.shift(); this.S.push({ x: p.x, y: p.y, z: p.z, vx: o.vx || 0, vy: o.vy ?? 2, vz: o.vz || 0, s: size, gr: o.gr ?? size * .9, t: 0, life, k: o.k ?? .55, hot: o.hot || 0, r: Math.random() }); }

  /** What a rocket found: the whole building this box belongs to, or null if it must stand. */
  target(B) {
    if (!B || B.off || B.mv) return null; if (B.kind === 3) return { list: [B], base: B, frag: 1 };
    let base = B; if (B.kind !== 0) { base = null; for (const k of boxes) if (k.kind === 0 && !k.off && Math.abs(wrapD(k.x - B.x)) < k.hx + 1.4 && Math.abs(wrapD(k.z - B.z)) < k.hz + 1.4 && B.y > k.y - k.hy - 1 && B.y < k.top + 30 && (!base || k.top > base.top)) base = k; if (!base) return null; }
    for (const k of boxes) if (k.kind === 0 && k.seed === base.seed && !k.off && k.y < base.y && Math.abs(wrapD(k.x - base.x)) < k.hx && Math.abs(wrapD(k.z - base.z)) < k.hz) base = k; // a tower is a stack: take it from its foot
    const s = SITES.start, near = (x, z, r) => Math.abs(wrapD(x - base.x)) < base.hx + r && Math.abs(wrapD(z - base.z)) < base.hz + r; if (near(s.x, s.z, -2) || SITES.anchors.some(A => near(A.x, A.z, Math.min(A.r, 16)))) return null;
    const y0 = base.y - base.hy; let y1 = base.top; for (const k of boxes) if (k.kind === 0 && !k.off && k.y > y0 && Math.abs(wrapD(k.x - base.x)) < base.hx && Math.abs(wrapD(k.z - base.z)) < base.hz) y1 = Math.max(y1, k.top); y1 += 28; const list = []; for (const L of [boxes, props]) for (const k of L) if (!k.off && !k.move && k.kind !== 3 && k.y > y0 && k.y < y1 && Math.abs(wrapD(k.x - base.x)) < base.hx + 1.3 && Math.abs(wrapD(k.z - base.z)) < base.hz + 1.3) list.push(k); return { list, base, y1 };
  }
  hit(B, p, dir) {
    const Q = this.target(B); this.puff(p, 6, 1.7, { hot: 1, k: .95, gr: 11, vy: 5 }); if (!Q) return false; const { base, list } = Q, P = G.player;
    while (this.slots.length >= SLOTS) { const s = this.slots.find(s => !this.near(s)) || this.slots[0]; this.restore(s); }
    const free = [...Array(SLOTS).keys()].find(i => !this.slots.some(s => s.i === i)), y0 = Q.frag ? base.y - .1 : base.y - base.hy, S = { i: free, base, list, t: 0, y0, y1: Q.frag ? base.top + 9 : Q.y1, frag: Q.frag || 0, foot: base.y - base.hy, hx: base.hx + 1.3, hz: base.hz + 1.3, landed: 0 }; this.slots.push(S); U.uGoneA.value[free].set(base.x, base.z, S.hx, S.hz); U.uGoneB.value[free].set(y0, -1, S.y1, S.frag); U.uGoneN.value = SLOTS; for (const k of list) k.off = true; if (P.st === 'wall' && list.includes(P.box)) P.leaveWall(); if (G.life) G.life.at.x = 1e9; this.count++;
    // break it up, from the biggest pieces that fit the budget
    const solid = list.filter(k => (k.kind === 0 || k.kind === 3) && k.mat === undefined), vol = solid.reduce((s, k) => s + (k.hx * k.hz + k.hy * (k.hx + k.hz)) * 8, 0), want = Math.min(CAP() * .55, 40 + vol / 90); let cell = Math.max(3.2, Math.sqrt(vol / want)); const seen = new V3(P.p.x, 0, P.p.z), tilt = new V3(dir.x, 0, dir.z).normalize(), pv = new V3(base.x, p.y, base.z).addScaledVector(tilt, -Math.abs(tilt.x) * base.hx * .6 - Math.abs(tilt.z) * base.hz * .6);
    for (const k of solid) { const n = [k.hx, k.hy, k.hz].map((h, i) => Math.max(i === 1 ? 1 : 2, Math.round(h * 2 / cell / (i === 1 ? 1.1 : 1)))), h = new V3(k.hx / n[0], k.hy / n[1], k.hz / n[2]);
      for (let x = 0; x < n[0]; x++) for (let y = 0; y < n[1]; y++) for (let z = 0; z < n[2]; z++) { if (x > 0 && x < n[0] - 1 && z > 0 && z < n[2] - 1 && y > 0 && y < n[1] - 1) continue; const home = new V3((x * 2 + 1) * h.x - k.hx, (y * 2 + 1) * h.y - k.hy, (z * 2 + 1) * h.z - k.hz), c = { S, k, home, h: h.clone(), p: home.clone().add(k), v: new V3(), q: new T.Quaternion(), w: new V3(), s: 1, t: 0, on: false, age: 0, hits: 0 };
        a.set(wrapD(c.p.x - p.x), c.p.y - p.y, wrapD(c.p.z - p.z)); const d = a.length(), R = 15; c.above = a.y > -4; if (d < R) { c.wait = 0; c.v.copy(a).addScaledVector(dir, -5).setLength(lerp(30, 7, d / R)).add(b.set(rand(-5, 5), rand(2, 11), rand(-5, 5))); c.w.set(rand(-3, 3), rand(-3, 3), rand(-3, 3)); } else c.wait = c.above ? 1.15 + a.y / 95 + rand(.5) : .45 + -a.y / 62 + rand(.35); c.pv = pv; c.tilt = tilt; this.C.push(c); } }
    while (this.C.length > this.max) this.C.shift(); this.fall = Math.max(this.fall || 0, 2.4);
    for (let i = 0; i < 9; i++) this.puff(a.copy(p).add(b.set(rand(-6, 6), rand(-6, 6), rand(-6, 6))), rand(5, 9), rand(1.6, 3), { vx: -dir.x * rand(4, 16) + rand(-6, 6), vy: rand(1, 9), vz: -dir.z * rand(4, 16) + rand(-6, 6), hot: i < 6 ? 1 : 0, k: .85 });
    G.snd.crumble(clamp(1.2 - P.p.distanceTo(p) / 420, .25, 1)); G.stats.razed = (G.stats.razed || 0) + 1; return true;
  }
  near(S) { const P = G.player.p, m = 9; return Math.abs(wrapD(P.x - S.base.x)) < S.hx + m && Math.abs(wrapD(P.z - S.base.z)) < S.hz + m && P.y < S.y1 + m; }
  restore(S) { for (const k of S.list) k.off = false; U.uGoneA.value[S.i].z = 0; this.slots.splice(this.slots.indexOf(S), 1); this.C = this.C.filter(c => c.S !== S); if (!this.slots.length) U.uGoneN.value = 0; if (G.life) G.life.at.x = 1e9; }
  reset() { while (this.slots.length) this.restore(this.slots[0]); this.C.length = this.S.length = 0; }

  update(dt) {
    const P = G.player, fx = G.fx, cam = G.camPos; this.fall = Math.max(0, (this.fall || 0) - dt); if (this.fall > 0) G.shake = Math.max(G.shake, .35 * Math.min(1, this.fall));
    for (const S of [...this.slots]) { S.t += dt; const B = U.uGoneB.value[S.i];
      if (S.t < 3.4 && Math.random() < dt * 22) { const e = Math.random() < .5, x = S.base.x + (e ? rand(-1, 1) : Math.sign(rand(-1, 1))) * S.hx, z = S.base.z + (e ? Math.sign(rand(-1, 1)) : rand(-1, 1)) * S.hz; this.puff(this.close(a.set(x, S.foot + rand(1, 7), z)), rand(8, 14), rand(3, 5.5), { vx: wrapD(x - S.base.x) * rand(.25, .7), vy: rand(.5, 4), vz: wrapD(z - S.base.z) * rand(.25, .7), gr: rand(9, 17), k: .62 }); }
      if (S.t > BACK && !S.grow && !this.near(S)) { S.grow = .001; this.C = this.C.filter(c => c.S !== S); } if (S.grow) { S.grow += dt / GROW; B.y = lerp(S.y0, S.y1, Math.min(1, S.grow)); if (this.near(S)) { S.grow = 0; B.y = -1; } else if (S.grow >= 1) { this.restore(S); continue; } } }
    const ps = G.cars?.ride; let j = 0; for (const c of this.C) {
      if (!c.on) { c.wait -= dt; c.t += dt; if (c.above && c.S.t > .12) { // everything over the wound tips as one piece before it comes apart
          const t = Math.min(c.S.t, 3), g = .085 * t * t, ax = a.set(-c.tilt.z, 0, c.tilt.x).negate(); q0.setFromAxisAngle(ax, g); b.copy(c.home).add(c.k).sub(c.pv).applyQuaternion(q0).add(c.pv); b.y -= 2.6 * t * t; c.v.copy(b).sub(c.p).divideScalar(Math.max(dt, .001)).clampLength(0, 60); c.p.copy(b); c.q.copy(q0); }
        if (c.wait <= 0) { c.on = true; if (!c.w.lengthSq()) { c.w.set(rand(-1, 1), rand(-.6, .6), rand(-1, 1)).multiplyScalar(1.3); c.v.x += rand(-3, 3) + wrapD(c.p.x - c.S.base.x) * .10; c.v.z += rand(-3, 3) + wrapD(c.p.z - c.S.base.z) * .10; } } }
      else { c.age += dt; c.v.y -= 27 * dt; const f = Math.exp(-.12 * dt); c.v.multiplyScalar(f); c.p.addScaledVector(c.v, dt); const wl = c.w.length(); if (wl > .01) { q0.setFromAxisAngle(a.copy(c.w).divideScalar(wl), wl * dt); c.q.premultiply(q0).normalize(); }
        const r = Math.min(c.h.x, c.h.y, c.h.z) * c.s, S = c.S, mound = S.frag ? 0 : Math.max(0, 1 - Math.hypot(wrapD(c.p.x - S.base.x) / (S.hx + 9), wrapD(c.p.z - S.base.z) / (S.hz + 9))) * Math.min(7, S.landed * .10), fl = (S.frag ? floorAt(c.p.x, c.p.z, c.p.y) : S.foot) + mound + r * .72;
        if (c.p.y < fl) { const hard = -c.v.y; c.p.y = fl; if (hard > 7) { if (!c.hits++) S.landed++; const near = 1 / (1 + this.close(b.copy(c.p)).distanceTo(P.p) / 60); if (near > .15 && Math.random() < .6) { G.shake = Math.max(G.shake, near * .7); if ((this.bt = (this.bt || 0) - 1) <= 0) { this.bt = 5; G.snd.land(near); } } if (Math.random() < .55) this.puff(b, rand(4, 8) * (.6 + r * .12), rand(1.6, 3.4), { vx: c.v.x * .25 + rand(-5, 5), vy: rand(1, 4), vz: c.v.z * .25 + rand(-5, 5), k: .5 }); fx.burst(b, 5, 11, DUST, { up: 5, s0: .15, s1: .55, life: 1.1, mix: .1 });
              if (c.h.length() * c.s > 5.5 && c.hits === 1) { c.s *= .74; c.w.set(rand(-3, 3), rand(-2, 2), rand(-3, 3)); if (this.C.length < CAP() && Math.random() < .5) this.extra(c); } }
            c.v.y = hard > 5 ? hard * .22 : 0; c.v.x *= .62; c.v.z *= .62; c.w.multiplyScalar(hard > 5 ? .6 : .2); }
        else if (c.age < 6 && c.p.y > S.foot + 3 && inside(c.p.x, c.p.y, c.p.z)) { c.v.x *= -.35; c.v.z *= -.35; c.p.addScaledVector(c.v, dt * 2.5); }
        if (!c.did && !ps && !P.dead && c.v.lengthSq() > 160 && this.close(b.copy(c.p)).distanceTo(P.p) < c.h.length() * c.s * .75 + .8 && !P.dodge) { c.did = 1; P.hurt(12, a.copy(c.v).normalize().clone()); } }
      const old = c.on && c.age > 11 + (c.home.x * 7.3 % 1 + 1) * 3 ? c.end = (c.end || 0) + dt / 1.4 : c.end || 0; if (old >= 1) continue; this.C[j++] = c; } this.C.length = j;
    const A = this.A; let n = 0; for (const c of this.C) { if (n >= this.max) break; const k = c.k; A.iPos.set([c.p.x, c.p.y, c.p.z, c.s], n * 4); A.iQ.set([c.q.x, c.q.y, c.q.z, c.q.w], n * 4); A.iHome.set([c.home.x, c.home.y, c.home.z, (c.end || 0) + Math.min(c.S.t, 9) * 10], n * 4); A.iD.set([k.seed, k.kind, k.extra || 0, k.dist ??= district(k.x, k.z)], n * 4); A.iSize.set([c.h.x, c.h.y, c.h.z], n * 3); A.iH.set([k.hx, k.hy, k.hz], n * 3); n++; } this.mesh.visible = n > 0; if (n || this.g.instanceCount) flush(this.g, n);
    j = 0; for (const s of this.S) { s.t += dt; if (s.t >= s.life) continue; const d = Math.exp(-1.1 * dt); s.vx *= d; s.vy *= d; s.vz *= d; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; this.S[j++] = s; } this.S.length = j; this.S.sort((x, y) => (y.x - cam.x) ** 2 + (y.y - cam.y) ** 2 + (y.z - cam.z) ** 2 - (x.x - cam.x) ** 2 - (x.y - cam.y) ** 2 - (x.z - cam.z) ** 2);
    n = 0; for (const s of this.S) { const u = s.t / s.life; this.SA.iA.set([s.x, s.y, s.z, s.s + s.gr * (1 - (1 - u) ** 2)], n * 4); this.SA.iB.set([s.k * Math.min(1, u * 9) * (1 - u) ** 1.3, s.r, s.hot * Math.max(0, 1 - u * 2.6), 0], n * 4); n++; } this.smoke.visible = n > 0; if (n || this.sg.instanceCount) flush(this.sg, n);
  }
  extra(c) { this.C.unshift({ ...c, home: c.home.clone(), h: c.h.clone().multiply(b.set(rand(.5, .8), rand(.5, .8), rand(.5, .8))), p: c.p.clone().add(a.set(rand(-2, 2), 1, rand(-2, 2))), v: c.v.clone().multiplyScalar(.4).add(a.set(rand(-9, 9), rand(3, 9), rand(-9, 9))), q: c.q.clone(), w: new V3(rand(-5, 5), rand(-5, 5), rand(-5, 5)), hits: 1, s: c.s * .8 }); }
  /** The copy of a tile position nearest to the hero. */
  close(p) { const P = G.player.p; p.x = P.x + wrapD(p.x - P.x); p.z = P.z + wrapD(p.z - P.z); return p; }
}
