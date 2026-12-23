// Goals, spawning and the open-world loop: five anchors, then the Warden.
import * as T from 'three';
import { G, U, TILE, clamp, lerp, rand, wrapD, GLSL } from './shared.js';
import { SITES, floorAt, inside } from './world.js';
import { ICE, RED, HOT } from './fx.js';
import { charMat, merged, finish } from './rig.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), a = new V3();
const WAVES = [
  [['gun', 'gun', 'gun'], ['gun', 'blade', 'blade']],
  [['gun', 'gun', 'blade', 'blade'], ['drone', 'drone', 'gun', 'blade']],
  [['gun', 'gun', 'drone', 'drone', 'blade'], ['heavy', 'gun', 'blade', 'blade']],
  [['heavy', 'gun', 'gun', 'drone'], ['blade', 'blade', 'blade', 'gun', 'drone', 'drone']],
  [['heavy', 'gun', 'blade', 'blade', 'drone'], ['heavy', 'heavy', 'gun', 'blade', 'drone', 'drone']],
];

export const POWERS = ['Your third slash now throws a blade wave.', 'Slow motion now lasts almost twice as long.', 'Super speed now runs straight through enemies.', 'Reflected bullets now split between targets.', 'Every kill now heals you.'];

class Anchor {
  constructor(scene, s, i) {
    this.i = i; this.site = s; this.state = 'idle'; this.hp = 5; this.rad = 1.3; this.prio = 3; this.center = new V3(s.x, s.y + 3.4, s.z); this.wave = 0; this.alive = false; this.hit = 0;
    this.root = new T.Group(); this.mat = charMat(6, { accent: RED }); const g = [new T.BoxGeometry(1.5, 4.6, 1.5)]; for (const [x, z, sx, sz] of [[0, .76, .12, .02], [0, -.76, .12, .02], [.76, 0, .02, .12], [-.76, 0, .02, .12]]) g.push(finish(new T.BoxGeometry(sx, 4.2, sz), [1, 0]).translate(x, 0, z)); this.mono = new T.Mesh(merged(g), this.mat); this.root.add(this.mono);
    this.bits = []; const bg = finish(new T.BoxGeometry(.34, .34, .34)); for (let k = 0; k < 10; k++) { const m = new T.Mesh(bg, this.mat); this.root.add(m); this.bits.push(m); }
    const sm = (fs, geo) => { const m = new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { ...U, uC: { value: new V3(...RED) }, uA: { value: 1 } }, ...fs })); m.renderOrder = 6; return m; };
    this.shield = sm({ vertexShader: `varying vec3 vN,vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `varying vec3 vN,vW; uniform vec3 uC; uniform float uA; ${GLSL} void main(){ float f=1.-abs(dot(normalize(vN),normalize(uCam-vW))); vec2 g=abs(fract(vec2(atan(vN.x,vN.z)*5.,vN.y*7.))-.5); float l=smoothstep(.46,.5,max(g.x,g.y)); gl_FragColor=vec4(uC*(pow(f,3.)*.9+l*.35*(.4+.6*sin(vW.y*2.-uTime*4.)))*uA,1.); }` }, new T.SphereGeometry(3.7, 28, 18)); this.root.add(this.shield);
    this.beam = sm({ vertexShader: `varying vec2 v; varying float vD; uniform vec3 uCam; void main(){ vec3 o=vec3(modelMatrix[3]); vec3 r=normalize(vec3(uCam.z-o.z,0.,o.x-uCam.x)); float d=distance(uCam.xz,o.xz); vec3 w=o+vec3(0.,position.y*620.,0.)+r*position.x*max(1.1,d*.011); v=vec2(position.x*2.,position.y); vD=d; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: `varying vec2 v; varying float vD; uniform float uTime,uA; uniform vec3 uC; void main(){ float x=abs(v.x); float a=exp(-x*x*22.)*1.2+exp(-x*5.)*.25; a*=1.-smoothstep(.95,1.,x); a*=pow(1.-v.y,1.4)*(.75+.25*sin(v.y*90.-uTime*5.)); a*=1.-smoothstep(330.,450.,vD); gl_FragColor=vec4((uC+vec3(.5)*exp(-x*x*90.))*a*uA,1.); }` }, new T.PlaneGeometry(1, 1).translate(0, .5, 0)); this.beam.position.y = 0; this.root.add(this.beam);
    this.root.traverse(o => o.frustumCulled = false); scene.add(this.root);
  }
  hurt(d, dir) { if (this.state !== 'open') return; this.hp -= d; this.hit = 1; G.fx.burst(this.center, 26, 13, ICE, { life: 1, s1: .16 }); G.snd.clang(1); G.shake = .5; if (this.hp <= 0) this.crack(); }
  crack() { this.state = 'done'; this.alive = false; this.t = 0; const c = this.center; U.uBreaks.value[this.i].set(this.site.x, this.site.y, this.site.z, 1); G.snd.breakUp(); G.fx.ring(c, UP, 40, ICE, 1.3); G.fx.burst(c, 150, 26, ICE, { life: 2, s0: .06, s1: .34, g: 3 }); G.fx.light(c, 11, .7); G.shake = 1.2; G.slowT = 1.3; G.player.hp = G.maxHp(); G.player.addFocus(100); G.director.cracked(this); }
  update(dt, cam) {
    const s = this.site, x = cam.x + wrapD(s.x - cam.x), z = cam.z + wrapD(s.z - cam.z); this.root.position.set(x, s.y + 3.4 + Math.sin(G.wtime * .9 + this.i) * .3, z); this.center.set(x, s.y + 3.0, z); this.hit = Math.max(0, this.hit - dt * 5); this.mat.uniforms.uHit.value = this.hit; const open = this.state === 'open', done = this.state === 'done';
    this.mono.rotation.y += dt * (open ? 2.4 : .35); this.bits.forEach((m, k) => { const q = G.wtime * (.8 + (k % 3) * .25) + k * .63, r = 2 + .35 * Math.sin(k * 5 + G.wtime); m.position.set(Math.cos(q) * r, Math.sin(k * 2.1 + G.wtime * .7) * 2.1, Math.sin(q) * r); m.rotation.set(q, q * 1.3, 0); }); this.shield.rotation.y += dt * .3;
    this.shield.material.uniforms.uA.value = lerp(this.shield.material.uniforms.uA.value, open || done ? 0 : 1, 1 - Math.exp(-5 * dt)); this.shield.visible = this.shield.material.uniforms.uA.value > .02; this.mat.uniforms.uAccent.value.setRGB(...(open ? ICE : RED)); this.mat.uniforms.uWarn.value = open ? .6 + .4 * Math.sin(G.time * 8) : 0;
    this.beam.material.uniforms.uC.value.set(...(open ? ICE : RED));
    if (done) { this.t += dt; const b = U.uBreaks.value[this.i]; b.w = Math.min(92, 1 + this.t * 34); this.beam.material.uniforms.uA.value = Math.max(0, 1 - this.t); this.mono.visible = false; this.bits.forEach(m => m.visible = false); if (this.t > 1.2) this.beam.visible = false; }
  }
}

export class Director {
  constructor(scene, foes) { this.foes = foes; this.scene = scene; this.anchors = SITES.anchors.map((s, i) => new Anchor(scene, s, i)); this.done = 0; this.boss = null; this.amb = 6; this.stage = 'anchors'; this.fight = null;
    G.spawnDrones = n => { const c = this.boss.center; for (let i = 0; i < n; i++) { const q = rand(6.283); foes.spawn('drone', c.x + Math.cos(q) * 7, c.y + 6, c.z + Math.sin(q) * 7, null); } };
  }
  near(site) { const p = G.player.p; return Math.hypot(wrapD(p.x - site.x), wrapD(p.z - site.z)); }
  away(p, s) { return Math.hypot(wrapD(p.x - s.x), wrapD(p.z - s.z)); }
  spot(site, r0, r1) { const cx = G.player.p.x + wrapD(site.x - G.player.p.x), cz = G.player.p.z + wrapD(site.z - G.player.p.z); for (let i = 0; i < 30; i++) { const q = rand(6.283), r = rand(r0, r1), x = cx + Math.cos(q) * r, z = cz + Math.sin(q) * r, y = floorAt(x, z, site.y + 1); if (Math.abs(y - site.y) < 1 && !inside(x, y + 1, z) && !inside(x + .5, y + 1, z) && !inside(x, y + 1, z + .5)) return [x, y, z]; } return [cx + 4, site.y, cz + 4]; }
  wave(A) { const list = [...WAVES[Math.min(this.done, 4)][A.wave], ...(G.diff.extra ? ['blade', 'gun'].slice(0, G.diff.extra + (this.done > 2)) : [])]; list.forEach(t => { const [x, y, z] = this.spot(A.site, 6, A.site.r * .8); this.foes.spawn(t, x, t === 'drone' ? y + rand(6, 12) : y, z, A); }); }
  update(dt) {
    const P = G.player, foes = this.foes, n = foes.active;
    for (const A of this.anchors) A.update(dt, G.camPos);
    if (G.sun?.on) { G.snd.heat = lerp(G.snd.heat, G.sun.alive ? 1 : .3, 1 - Math.exp(-1.2 * dt)); return; }
    if (this.stage === 'anchors') {
      const A = this.fight; if (A) {
        const left = foes.all.filter(e => e.alive && e.home === A).length; this.left = left;
        // a guard who falls off the roof or wanders away rebuilds itself beside the anchor, so a fight can always be finished
        if (A.state === 'fight') for (const e of foes.all) { if (!e.alive || e.home !== A || e.st === 'in') continue; const s = A.site, low = e.type === 'drone' ? 30 : 8, far = Math.abs(e.center.y - s.y) > low || this.away(e.center, s) > s.r + 26; e.lost = far && e.center.distanceTo(P.p) > 11 ? (e.lost || 0) + dt : 0; if (e.lost > 3) { e.lost = 0; if (e.st === 'aim' || e.st === 'fire') G.tokens--; const [x, y, z] = this.spot(s, 6, s.r * .8), hp = e.hp, ty = e.type; e.spawn(ty, x, ty === 'drone' ? y + 7 : y, z, A); e.hp = hp; } }
        if (A.state === 'fight') { if (left <= (A.wave === 0 ? 1 : 0)) { A.wave++; if (A.wave < 2) { this.wave(A); G.toast('Second wave'); } else { A.state = 'open'; A.alive = true; G.toast('Shield down. Cut the anchor.'); G.snd.focus(false); } } }
        if (A.state !== 'done' && this.near(A.site) > 170) { foes.all.forEach(e => { if (e.alive && e.home === A) e.drop(); }); if (A.state === 'fight') { A.state = 'idle'; A.wave = 0; } this.fight = null; }
      } else for (const B of this.anchors) if (B.state === 'idle' && this.near(B.site) < B.site.r + 34 && Math.abs(P.p.y - B.site.y) < 55 && !P.dead) { foes.all.forEach(e => { if (e.alive && !e.home) e.drop(); }); this.fight = B; B.state = 'fight'; B.wave = 0; this.wave(B); G.toast('Anchor guards inbound'); break; } else if (B.state === 'open' && this.near(B.site) < 100) this.fight = B;
    } else if (this.stage === 'boss' && !this.boss && this.near(SITES.boss) < 85 && !P.dead) { const s = SITES.boss, x = P.p.x + wrapD(s.x - P.p.x), z = P.p.z + wrapD(s.z - P.p.z); this.boss = foes.warden; foes.all.forEach(e => { if (e.alive) e.drop(); }); this.boss.arrive(x, .4, z); G.snd.warn(P.p); G.toast('The Warden'); }
    // wandering enemies keep the streets alive between anchors
    this.amb -= dt; if (!this.fight && !this.boss && this.stage !== 'end' && this.amb <= 0 && !P.dead) {
      this.amb = rand(5, 8); if (n < 4 && P.speed < 55 && !G.extras.run) { const high = P.st === 'fly' || P.st === 'wall' || P.p.y - P.b.hy - floorAt(P.p.x, P.p.z, P.p.y) > 9, k = P.yaw + rand(-.9, .9), kinds = Math.min(3, 1 + this.done); for (let i = 0; i < (high ? 2 : 3); i++) { const r = rand(24, 44), x = P.p.x - Math.sin(k) * r + rand(-7, 7), z = P.p.z - Math.cos(k) * r + rand(-7, 7); if (high) { const y = P.p.y + rand(4, 12); if (!inside(x, y, z)) foes.spawn('drone', x, y, z, null); } else { const y = floorAt(x, z, P.p.y + 2); if (Math.abs(y - (P.p.y - P.b.hy)) < 9 && !inside(x, y + 1, z) && !inside(x + .6, y + 1, z) && !inside(x, y + 1, z + .6)) foes.spawn(['gun', 'blade', 'heavy'][Math.floor(rand(kinds) * .99)], x, y, z, null); } } }
    }
    G.snd.heat = lerp(G.snd.heat, this.boss?.alive ? 1 : this.fight ? .85 : n ? .62 : clamp(P.speed / 60, .12, .45), 1 - Math.exp(-1.2 * dt));
  }
  cracked(A) { this.fight = null; this.amb = 12; this.done++; this.foes.all.forEach(e => { if (e.alive && !e.boss) e.hurt(99, a.copy(e.center).sub(A.center).normalize().clone(), 'crack'); }); if (this.done >= this.anchors.length) { this.stage = 'boss'; G.toast('All anchors cut. The Warden is waiting at the spire.', 5); } else G.toast(`Anchor cut. ${POWERS[this.done - 1]}`, 5.5); G.save(); }
  markers() { if (this.stage === 'anchors') return this.anchors.filter(A => A.state !== 'done').map(A => ({ p: A.center, open: A.state === 'open' })); if (this.stage === 'boss' && !this.boss) { const s = SITES.boss, P = G.player.p; return [{ p: new V3(P.x + wrapD(s.x - P.x), 6, P.z + wrapD(s.z - P.z)), open: false, boss: true }]; } return []; }
  goal() { if (this.stage === 'end') return 'Out of the loop. The city is yours.'; if (this.boss) return ''; if (this.stage === 'boss') return 'Face the Warden at the spire'; const A = this.fight; if (A) return A.state === 'open' ? 'Cut the anchor' : `Clear the guards: ${this.left || 0} left`; return `Cut the anchors: ${this.done} of ${this.anchors.length}`; }
  restore(list) { list.forEach(i => { const A = this.anchors[i]; if (A && A.state !== 'done') { A.state = 'done'; A.alive = false; A.t = 5; U.uBreaks.value[i].set(A.site.x, A.site.y, A.site.z, 92); this.done++; } }); if (this.done >= this.anchors.length) this.stage = 'boss'; }
}
