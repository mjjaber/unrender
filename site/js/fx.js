// Effects: voxel sparks, bullets, blade ribbons, slash arcs, shockwaves, rain, blob shadows, ghosts.
import * as T from 'three';
import { G, U, GLSL, clamp, rand, wrapD } from './shared.js';
import { floorAt } from './world.js';
const V3 = T.Vector3, ADD = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
// Red belongs to enemies. The hero leaves warm petals and cold light.
export const ICE = [.56, .9, 1], RED = [1, .10, .05], HOT = [1, .75, .55], PETAL = [1, .50, .40];
/** The hero's own two colours. They follow the weapon he carries. */
export const TINT = [...ICE], TINT2 = [...PETAL];

/** Many little boxes in one draw call, each stretched along its own direction. */
export class Cubes {
  constructor(scene, max) {
    this.max = max; this.n = 0; const s = new T.BoxGeometry(1, 1, 1), g = this.g = new T.InstancedBufferGeometry(); g.index = s.index; g.setAttribute('position', s.attributes.position);
    this.P = new Float32Array(max * 4); this.D = new Float32Array(max * 4); this.C = new Float32Array(max * 3);
    for (const [k, a, i] of [['iP', this.P, 4], ['iD', this.D, 4], ['iC', this.C, 3]]) g.setAttribute(k, new T.InstancedBufferAttribute(a, i).setUsage(T.DynamicDrawUsage));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, vertexShader: `attribute vec4 iP,iD; attribute vec3 iC; varying vec3 vC,vW; ${GLSL}
      void main(){ vec3 f=normalize(iD.xyz+vec3(1e-5,2e-5,0.)), r=normalize(cross(f,abs(f.y)>.95?vec3(1,0,0):vec3(0,1,0))), u=cross(r,f); vC=iC;
      vec3 w=iP.xyz+(r*position.x+u*position.y)*iP.w+f*position.z*iP.w*iD.w; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec3 vC,vW; ${GLSL} void main(){ gl_FragColor=vec4(fogged(vC,vW),1.); }` }));
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(x, y, z, size, dx, dy, dz, stretch, c, k = 1) { const i = this.n; if (i >= this.max) return; this.n++; const P = this.P, D = this.D, C = this.C; P[i * 4] = x; P[i * 4 + 1] = y; P[i * 4 + 2] = z; P[i * 4 + 3] = size; D[i * 4] = dx; D[i * 4 + 1] = dy; D[i * 4 + 2] = dz; D[i * 4 + 3] = stretch; C[i * 3] = c[0] * k; C[i * 3 + 1] = c[1] * k; C[i * 3 + 2] = c[2] * k; }
  end() { this.g.instanceCount = this.n; for (const k of ['iP', 'iD', 'iC']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } this.mesh.visible = this.n > 0; }
}

/** Ribbon through pairs of points, smoothed with a Catmull-Rom curve so fast swings stay round. */
export class Ribbon {
  constructor(scene, color, life, sub = 4, max = 22, core = 1) {
    this.pts = []; this.life = life; this.sub = sub; this.max = max; const n = max * sub * 2 + 2; this.g = new T.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.al = new Float32Array(n * 2); this.g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); this.g.setAttribute('aA', new T.BufferAttribute(this.al, 2).setUsage(T.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < n / 2 - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } this.g.setIndex(idx);
    this.u = { uC: { value: new T.Vector3(...color) } }; this.mesh = new T.Mesh(this.g, new T.ShaderMaterial({ ...ADD, side: T.DoubleSide, uniforms: this.u, vertexShader: `attribute vec2 aA; varying vec2 vA; void main(){ vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vA; uniform vec3 uC; void main(){ float e=vA.y; float a=vA.x*vA.x; gl_FragColor=vec4((uC*(e*e*.9+.10)+vec3(1.)*pow(e,14.)*${(core * 1.1).toFixed(2)})*a,1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh); this.o = new V3();
  }
  push(a, b) { this.pts.unshift({ a: a.clone(), b: b.clone(), t: 0 }); if (this.pts.length > this.max) this.pts.pop(); }
  update(dt) {
    const p = this.pts; for (const q of p) q.t += dt; while (p.length && p[p.length - 1].t > this.life) p.pop(); this.mesh.visible = p.length > 1; if (p.length < 2) return;
    const o = this.mesh.position.copy(p[0].a); let k = 0; const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < p.length - 1; i++) { const A = p[Math.max(0, i - 1)], B = p[i], C = p[i + 1], D = p[Math.min(p.length - 1, i + 2)];
      for (let s = 0; s < this.sub + (i === p.length - 2 ? 1 : 0); s++) { const t = s / this.sub, al = clamp(1 - (B.t + (C.t - B.t) * t) / this.life, 0, 1);
        for (const [w, e] of [['a', 0], ['b', 1]]) { this.pos[k * 3] = cr(A[w].x, B[w].x, C[w].x, D[w].x, t) - o.x; this.pos[k * 3 + 1] = cr(A[w].y, B[w].y, C[w].y, D[w].y, t) - o.y; this.pos[k * 3 + 2] = cr(A[w].z, B[w].z, C[w].z, D[w].z, t) - o.z; this.al[k * 2] = al; this.al[k * 2 + 1] = e; k++; } } }
    this.g.setDrawRange(0, Math.max(0, (k / 2 - 1) * 6)); this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true;
  }
}

function pool(scene, n, geo, fs, extra = {}) {
  const list = []; for (let i = 0; i < n; i++) { const m = new T.Mesh(geo, new T.ShaderMaterial({ ...ADD, side: T.DoubleSide, uniforms: { ...U, uK: { value: 0 }, uC: { value: new V3() }, uS: { value: Math.random() }, uF: { value: 0 } }, vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uK,uS,uF; uniform vec3 uC; ${GLSL} ${fs}`, ...extra })); m.visible = false; m.frustumCulled = false; m.renderOrder = 7; m.t = 9; m.life = 1; scene.add(m); list.push(m); }
  let i = 0; list.next = () => { const m = list[i++ % n]; m.visible = true; m.t = 0; return m; }; return list;
}

export class FX {
  constructor(scene) {
    this.scene = scene; this.cubes = new Cubes(scene, 1100); this.parts = [];
    this.blade = new Ribbon(scene, ICE, .20); this.streaks = [0, 1, 2].map(() => new Ribbon(scene, [.34, .30, .24], .34, 2, 26, 0));
    const arc = new T.RingGeometry(.35, 1, 40, 1, -.35, Math.PI + .5), P = arc.attributes.position, uv = arc.attributes.uv;
    for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getY(i)); let a = Math.atan2(P.getY(i), P.getX(i)); if (a < -1.8) a += 6.283; uv.setXY(i, (a + .35) / (Math.PI + .5), (r - .35) / .65); }
    this.arcs = pool(scene, 7, arc, `void main(){ float a=vUv.x, r=vUv.y; float head=uK*1.5; float body=mix(smoothstep(head-.75,head,a)*step(a,head), smoothstep(0.,.25,uK*6.+.3-abs(a-.5)), uF); float w=pow(r,3.)*smoothstep(1.,.94,r); float thin=sin(a*3.14159); float n=vnoise(vec2(a*14.,r*3.+uS*40.)); vec3 c=mix(uC,vec3(1.3),smoothstep(.72,.97,r)); gl_FragColor=vec4(c*body*w*thin*(.55+.7*n)*mix(1.-uK,1.-uK*uK*uK,uF)*2.4,1.); }`);
    const pl = new T.PlaneGeometry(2, 2);
    this.rings = pool(scene, 10, pl, `void main(){ vec2 p=vUv*2.-1.; float r=length(p); float a=atan(p.y,p.x); float n=vnoise(vec2(a*9.,uS*30.)); float e=smoothstep(.16,.0,abs(r-.90))*step(r,1.); float t=smoothstep(.0,.9,r)*step(r,.9)*.22; gl_FragColor=vec4(uC*(e*(.6+.8*n)+t)*(1.-uK)*(1.-uK)*1.8,1.); }`);
    this.flash = pool(scene, 14, pl, `void main(){ vec2 p=vUv*2.-1.; float r=length(p); float s=exp(-abs(p.x)*18.)*exp(-abs(p.y)*2.6)+exp(-abs(p.y)*18.)*exp(-abs(p.x)*2.6); float g=exp(-r*7.)*1.4; float q=smoothstep(1.,.6,r); gl_FragColor=vec4((uC*(s*.9+g)+vec3(1.)*exp(-r*16.)*2.)*(1.-uK)*q*2.2,1.); }`, { depthTest: true });
    // rain
    const n = 1500, a = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); a.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(a, 3)); rg.setAttribute('aE', new T.BufferAttribute(e, 1)); this.rainN = n;
    this.rain = new T.LineSegments(rg, new T.ShaderMaterial({ ...ADD, uniforms: { ...U, uV: { value: new V3() } }, vertexShader: `attribute float aE; varying float vA; uniform vec3 uV; ${GLSL}
      void main(){ vec3 B=vec3(34.,22.,34.); float sp=24.+fract(position.x*91.)*8.; vec3 p=position*B; p.y-=uWT*sp; p.x+=uWT*2.; p=mod(p-uCamT+B*.5,B)-B*.5; float d=length(p); 
      vec3 st=normalize(vec3(2.,-sp,0.)-uV*.6)*mix(.75,.13,uFocus); p+=uCam+st*aE; vA=(.10+.25*uFocus)*smoothstep(17.,7.,d)*smoothstep(.6,2.5,d)*(1.-aE*.6); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying float vA; uniform float uFocus,uAlarm; void main(){ gl_FragColor=vec4(mix(mix(vec3(.60,.72,.76),vec3(1.,.42,.34),uAlarm),vec3(.7,.95,1.),uFocus)*vA,1.); }` })); this.rain.frustumCulled = false; this.rain.renderOrder = 9; scene.add(this.rain);
    // blob shadows
    this.shN = 18; const sg = new T.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2); this.shadow = new T.InstancedMesh(sg, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: `varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 v; void main(){ float r=length(v); gl_FragColor=vec4(0.,0.,0.,smoothstep(1.,.1,r)*.8); }` }), this.shN); this.shadow.frustumCulled = false; this.shadow.renderOrder = 5; scene.add(this.shadow);
    this.lightT = 0; this.ghosts = [];
  }
  /** Afterimages: reuse the hero's mesh with a frozen copy of its bones. */
  setupGhosts(rig) {
    for (let i = 0; i < 5; i++) {
      const sk = new T.Skeleton(rig.skel.bones, rig.skel.boneInverses); sk.computeBoneTexture(); sk.update = () => {};
      const mat = new T.ShaderMaterial({ ...ADD, uniforms: { ...U, uA: { value: 0 }, uO: { value: new V3() }, uC: { value: new V3(...RED) } }, vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvarying float vF; varying vec3 vW; uniform vec3 uO; ${GLSL} void main(){ vec3 transformed=position, objectNormal=normal; #include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>\n transformed+=uO; vW=transformed; vF=1.-abs(dot(normalize(objectNormal),normalize(uCam-transformed))); gl_Position=projectionMatrix*viewMatrix*vec4(transformed,1.); }`.replace('; #include', ';\n#include'), fragmentShader: `varying float vF; varying vec3 vW; uniform float uA; uniform vec3 uC; ${GLSL} void main(){ gl_FragColor=vec4(uC*(pow(vF,1.6)*1.1+.05)*uA*smoothstep(2.2,6.,distance(uCam,vW))*(.7+.3*step(.5,fract(vW.y*14.))),1.); }` });
      const m = new T.SkinnedMesh(rig.body.geometry, mat); m.bindMode = 'detached'; m.bind(sk, rig.body.bindMatrix); m.bindMatrixInverse.identity(); m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.renderOrder = 6; m.t = 9; this.scene.add(m); this.ghosts.push(m);
    } this.gi = 0; this.rig = rig;
  }
  /** off: beside him instead of where he is. */
  ghost(c, life = .45, off) { const g = this.ghosts[this.gi++ % this.ghosts.length], s = this.rig.skel; s.update(); g.skeleton.boneMatrices.set(s.boneMatrices); g.skeleton.boneTexture.needsUpdate = true; g.t = 0; g.life = life; g.visible = true; g.material.uniforms.uC.value.set(...c); off ? g.material.uniforms.uO.value.copy(off) : g.material.uniforms.uO.value.set(0, 0, 0); }
  part(p, vx, vy, vz, size, life, c, o = {}) { if (this.parts.length > 760) this.parts.shift(); this.parts.push({ x: p.x, y: p.y, z: p.z, vx, vy, vz, s: size, t: 0, life, c, g: o.g ?? 16, drag: o.drag ?? 1.2, st: o.st ?? 1, k: o.k ?? 1.6, floor: o.floor }); }
  burst(p, n, speed, c, o = {}) { n = Math.ceil(n * (G.q?.fx ?? 1)); for (let i = 0; i < n; i++) { const a = rand(6.283), u = rand(-1, 1), s = Math.sqrt(1 - u * u), v = speed * rand(.25, 1); this.part(p, Math.cos(a) * s * v + (o.vx || 0), u * v + (o.up ?? 2) + (o.vy || 0), Math.sin(a) * s * v + (o.vz || 0), rand(o.s0 ?? .03, o.s1 ?? .10), rand(.35, 1) * (o.life ?? .8), Math.random() < (o.mix ?? .3) ? HOT : c, o); } }
  sparks(p, dir, n, c = HOT) { n = Math.ceil(n * (G.q?.fx ?? 1)); for (let i = 0; i < n; i++) { const v = rand(6, 22); this.part(p, dir.x * v + rand(-7, 7), dir.y * v + rand(-5, 9), dir.z * v + rand(-7, 7), rand(.012, .026), rand(.15, .45), c, { st: rand(6, 16), g: 20, k: 2.6 }); } }
  arc(p, quat, r, c = ICE, life = .24) { const m = this.arcs.next(); m.position.copy(p); m.quaternion.copy(quat); m.scale.setScalar(r); m.life = life; m.material.uniforms.uC.value.set(...c); m.material.uniforms.uS.value = Math.random(); m.material.uniforms.uF.value = 0; return m; }
  /** A crescent that stays whole and flies. */
  crescent(p, quat, r, c, life) { const m = this.arc(p, quat, r, c, life); m.material.uniforms.uF.value = 1; return m; }
  ring(p, normal, r, c = ICE, life = .5) { const m = this.rings.next(); m.position.copy(p).addScaledVector(normal, .06); m.quaternion.setFromUnitVectors(new V3(0, 0, 1), normal); m.r = r; m.life = life; m.scale.setScalar(.01); m.material.uniforms.uC.value.set(...c); m.material.uniforms.uS.value = Math.random(); return m; }
  star(p, r, c = ICE, life = .16) { const m = this.flash.next(); m.position.copy(p); m.r = r; m.life = life; m.roll = rand(6.28); m.material.uniforms.uC.value.set(...c); }
  light(p, s, dur = .2) { U.uLight.value.set(p.x, p.y, p.z, s); this.lightS = s; this.lightT = this.lightD = dur; }
  update(dt, pdt, cam, camV) {
    const C = this.cubes; C.begin();
    const ps = this.parts; let j = 0;
    for (let i = 0; i < ps.length; i++) { const p = ps[i]; p.t += dt; if (p.t >= p.life) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .03) { p.y = .03; p.vy *= -.35; } const k = 1 - p.t / p.life; C.put(p.x, p.y, p.z, p.s * (.35 + .65 * k), p.vx, p.vy, p.vz, p.st, p.c, p.k * k); ps[j++] = p; } ps.length = j;
    G.extras?.draw(C); G.arms?.draw(C); G.climb?.draw(C); G.player?.arts?.draw(C); G.drawBullets?.(C); C.end();
    this.blade.update(pdt); for (const s of this.streaks) s.update(dt);
    const step = (l, f, d) => { for (const m of l) if (m.visible) { m.t += d; const k = m.t / m.life; if (k >= 1) m.visible = false; else { m.material.uniforms.uK.value = k; f(m, k); } } };
    step(this.arcs, (m, k) => {}, pdt); step(this.rings, (m, k) => m.scale.setScalar(m.r * (1 - (1 - k) ** 3) + .01), dt); step(this.flash, (m, k) => { m.quaternion.copy(cam.quaternion); m.rotateZ(m.roll); m.scale.setScalar(m.r * (.6 + .6 * k)); }, pdt);
    for (const g of this.ghosts) if (g.visible) { g.t += pdt; const k = g.t / g.life; if (k >= 1) g.visible = false; else g.material.uniforms.uA.value = (1 - k) ** 1.5 * .8; }
    if (this.lightT > 0) { this.lightT -= pdt; U.uLight.value.w = this.lightS * Math.max(0, this.lightT / this.lightD); } else U.uLight.value.w = 0;
    this.rain.material.uniforms.uV.value.copy(camV); this.rain.geometry.setDrawRange(0, Math.floor(this.rainN * (G.q?.rain ?? 1) * U.uRainK.value) * 2);
  }
  shadows(list) { const m = new T.Matrix4(); let i = 0; for (const e of list) { if (i >= this.shN) break; const f = floorAt(e.x, e.z, e.y + .4), h = e.y - f; if (h > 30) continue; const s = e.r * (1 + h * .05) * 2 * clamp(1 - h / 30, .0, 1); m.makeScale(s, 1, s); m.setPosition(e.x, f + .03, e.z); this.shadow.setMatrixAt(i++, m); } this.shadow.count = i; this.shadow.instanceMatrix.needsUpdate = true; }
}
