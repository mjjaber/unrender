// Flames, frost, petals, notes, feathers: small pictures that always face the camera, all in one draw call. And the wide bands of light he leaves behind.
import * as T from 'three';
import { G, U, GLSL, clamp, rand } from './shared.js';
const V3 = T.Vector3;
export const GLOW = 0, FLAME = 1, SNOW = 2, PETALS = 3, MIST = 4, NOTE = 5, FEATHER = 6, PIXEL = 7, DROP = 8, WISP = 9, SPARK = 10, SHARD = 11;
/** Light adds up, and what is dark covers: both in the same pass. */
const MIX = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor };

export class Sprites {
  constructor(scene, max = 460) {
    this.max = max; this.L = []; const g = this.g = new T.InstancedBufferGeometry(), s = new T.PlaneGeometry(2, 2); g.index = s.index; g.setAttribute('position', s.attributes.position);
    this.A = {}; for (const [k, n] of [['iP', 4], ['iD', 4], ['iC', 4], ['iT', 4]]) { this.A[k] = new Float32Array(max * n); g.setAttribute(k, new T.InstancedBufferAttribute(this.A[k], n).setUsage(T.DynamicDrawUsage)); }
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ ...MIX, uniforms: U, vertexShader: /* glsl */`attribute vec4 iP,iD,iC,iT; varying vec2 vQ; flat varying vec4 vC,vT; varying float vFade; ${GLSL}
      void main(){ vC=iC; vT=iT; vQ=position.xy; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec2 p=position.xy;
        if(iD.w>0.){ vec3 e=normalize(uCam-iP.xyz), d=normalize(iD.xyz+vec3(1e-5,2e-5,0.)); u=d-e*dot(d,e); float l=length(u); u=l>.05?u/l:vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); r=normalize(cross(u,e)); p.y*=mix(1.,iD.w,l); }
        else { float c=cos(iT.w), s=sin(iT.w); p=mat2(c,s,-s,c)*p; if(iD.w<0.) p.x*=abs(cos(uTime*-iD.w+iT.z*40.))*.85+.15; }
        vec3 w=iP.xyz+(r*p.x+u*p.y)*iP.w; float d=distance(w,uCam); vFade=smoothstep(.25,1.3,d)*smoothstep(240.,150.,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: /* glsl */`varying vec2 vQ; flat varying vec4 vC,vT; varying float vFade; ${GLSL}
      void main(){ vec2 q=vQ; float k=vT.y, s=vT.z, r=length(q), a=0., d=0.; vec3 c=vC.rgb; int t=int(vT.x+.5);
        if(t==0){ a=exp(-r*r*3.4)-.033; }
        else if(t==1){ float y=q.y*.5+.5, w=.62*pow(max(1.-y,0.),.55)*smoothstep(-.02,.22,y); float n=vnoise(vec2(q.x*2.6+s*31.,y*3.2-uTime*3.4-s*9.)); float e=abs(q.x+(n-.5)*y*1.1)/max(w,.001); a=smoothstep(1.,.35,e+k*.55)*smoothstep(1.,.55,y+n*.5*k+k*.25); float hot=smoothstep(.75,.0,e)*(1.-y)*(1.-k*.7); c=mix(c*vec3(1.,.55,.4),c,1.-y*.7); c=mix(c,vec3(1.5,1.25,.75)*max(c.r,max(c.g,c.b)),hot*.8); a*=1.25; }
        else if(t==2){ float an=atan(q.y,q.x), m=abs(fract(an*.95493+.5)-.5)*1.0472; vec2 b=r*vec2(cos(m),sin(m)); float l=smoothstep(.055,.0,b.y)*step(b.x,.92); for(float i=.35;i<.9;i+=.24) l=max(l,smoothstep(.05,.0,abs((b.x-i)*.87-b.y*.5-b.y*.37)-.004)*step(b.y,.24*(1.1-i))*step(i,b.x+.02)); a=l+exp(-r*r*7.)*.35; }
        else if(t==3){ vec2 b=vec2(q.x*1.35,q.y); float w=.72*sqrt(max(0.,1.-b.y*b.y))*(1.+.22*b.y); float n=step(.10,abs(b.x)+(1.-b.y)*1.3); a=smoothstep(w+.05,w-.05,abs(b.x))*mix(1.,n,step(.72,b.y)); c*=(.62+.45*(b.y*.5+.5))*(1.-.18*smoothstep(.10,.0,abs(b.x))); d=a; }
        else if(t==4){ float n=vnoise(q*2.1+s*37.+uTime*.35)*.6+vnoise(q*4.7+s*11.-uTime*.5)*.4; a=smoothstep(1.,.15,r+(n-.5)*1.1)*.75*(.45+.55*n); d=a; }
        else if(t==5){ vec2 h=q-vec2(-.22,-.62); h=mat2(.94,.34,-.34,.94)*h; float e=smoothstep(1.08,.92,length(h/vec2(.34,.25))); float st=step(abs(q.x-.08),.055)*step(-.62,q.y)*step(q.y,.80); vec2 f=q-vec2(.08,.80); float fl=step(0.,f.x)*step(f.x,.50)*smoothstep(.13,.09,abs(f.y+f.x*.62+f.x*f.x*.5)); a=max(e,max(st,fl)); }
        else if(t==6){ float y=q.y, w=.27*sqrt(max(0.,1.-y*y))*(1.+.3*y); float x=q.x-.10*y*y, rib=smoothstep(.2,.9,abs(fract((y*1.0+abs(x)*1.3)*7.)-.5)*2.); a=smoothstep(w+.04,w-.03,abs(x))*(.62+.38*rib)+step(abs(x),.022)*step(-1.,y); d=a*.55; }
        else if(t==7){ float m=max(abs(q.x),abs(q.y)); a=step(m,.86)*mix(.50,1.,step(.60,m)); d=a*.4; }
        else if(t==8){ a=smoothstep(.16,.0,abs(r-.72))*.8+smoothstep(.22,.05,length(q-vec2(-.28,.34)))+smoothstep(.8,.0,r)*.22; }
        else if(t==9){ float y=q.y; vec2 h=vec2(q.x+sin(y*4.+uTime*7.+s*20.)*.10*(1.-smoothstep(-.2,.5,y)),y-.30); float b=min(1.,smoothstep(.50,.36,length(h))+smoothstep(.40*smoothstep(-1.,.3,y),.0,abs(h.x))*step(y,.32)*step(-1.,y)); float ey=smoothstep(.10,.06,length(vec2((abs(h.x)-.16),(h.y-.04)*.62))); a=b*(.55+.45*smoothstep(-1.,.3,y)); a*=1.-ey; d=max(ey*b,a*.35); c*=.8+.6*smoothstep(.2,.5,length(h)); }
        else if(t==10){ a=exp(-abs(q.x)*13.)*exp(-abs(q.y)*3.)+exp(-abs(q.y)*13.)*exp(-abs(q.x)*3.)+exp(-r*r*26.); a*=smoothstep(1.,.5,r); }
        else { float y=q.y*.5+.5, w=.34*(1.-y)*smoothstep(-.02,.06,y), x=q.x/max(w,.001); a=step(abs(x),1.); float fc=x<-.2?.45:x<.35?1.05:.70; c=mix(c*fc,vec3(1.2)*fc,.25+.35*smoothstep(.75,1.,abs(x))); a*=1.; d=a*.75; }
        a*=vFade*(t==1?1.:1.-k*k); d*=vFade*(1.-k*k)*vC.a; if(a<.004&&d<.004) discard; gl_FragColor=vec4(c*a,d); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** t: which picture. o: size at the end (e), life, gravity, drag, tall (stretch along its way), spin, flip, dark (how much it covers), axis. */
  add(t, x, y, z, vx, vy, vz, size, life, c, o = {}) { if (this.L.length >= this.max) this.L.shift(); this.L.push({ t, x, y, z, vx, vy, vz, s: size, e: o.e ?? size, T: life, k: 0, c, i: o.i ?? 1, g: o.g ?? 0, d: o.d ?? 1.5, w: o.tall ?? 0, ax: o.axis, r: o.r ?? rand(6.283), rs: o.spin ?? 0, dark: o.dark ?? 0, seed: Math.random(), follow: o.follow || 0, late: o.late || 0 }); }
  update(dt, P) {
    const L = this.L, { iP, iD, iC, iT } = this.A; let j = 0; const vx = P?.v.x || 0, vy = P?.v.y || 0, vz = P?.v.z || 0;
    for (const p of L) {
      if (p.late > 0) { p.late -= dt; L[j++] = p; iP[(j - 1) * 4 + 3] = 0; continue; } p.k += dt / p.T; if (p.k >= 1) continue; const q = Math.exp(-p.d * dt); p.vx *= q; p.vy = p.vy * q - p.g * dt; p.vz *= q; p.x += (p.vx + vx * p.follow) * dt; p.y += (p.vy + vy * p.follow) * dt; p.z += (p.vz + vz * p.follow) * dt; p.r += p.rs * dt;
      const i = j * 4; L[j++] = p; iP[i] = p.x; iP[i + 1] = p.y; iP[i + 2] = p.z; iP[i + 3] = p.s + (p.e - p.s) * p.k; const a = p.ax; iD[i] = a ? a[0] : p.vx + vx * p.follow; iD[i + 1] = a ? a[1] : p.vy + vy * p.follow; iD[i + 2] = a ? a[2] : p.vz + vz * p.follow; iD[i + 3] = p.w; const m = p.i; iC[i] = p.c[0] * m; iC[i + 1] = p.c[1] * m; iC[i + 2] = p.c[2] * m; iC[i + 3] = p.dark; iT[i] = p.t; iT[i + 1] = p.k; iT[i + 2] = p.seed; iT[i + 3] = p.r;
    } L.length = j; this.mesh.visible = j > 0; this.g.instanceCount = j; if (j) for (const k in this.A) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, j * 4); a.needsUpdate = true; }
  }
}

/** A band through pairs of points. m picks what it is made of: 0 light, 1 fire, 2 frost, 3 rainbow, 4 water, 5 night, 6 blocks, 7 sound. */
export class Band {
  constructor(scene, max = 46) {
    this.max = max; this.n = 0; this.P = []; this.life = .8; this.u = { ...U, uM: { value: 0 }, uC: { value: new V3() }, uD: { value: new V3() }, uK: { value: 1 } }; const g = this.g = new T.BufferGeometry(), idx = []; this.pos = new Float32Array(max * 6); this.al = new Float32Array(max * 6);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aA', new T.BufferAttribute(this.al, 3).setUsage(T.DynamicDrawUsage)); for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ ...MIX, side: T.DoubleSide, uniforms: this.u, vertexShader: `attribute vec3 aA; varying vec3 vA; varying float vN; ${GLSL} void main(){ vA=aA; vec4 w=modelMatrix*vec4(position,1.); vN=smoothstep(.5,2.6,distance(w.xyz,uCam)); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`varying vec3 vA; varying float vN; uniform int uM; uniform vec3 uC,uD; uniform float uK; ${GLSL}
      void main(){ float l=vA.x, e=vA.y, s=vA.z, m=1.-abs(e*2.-1.); vec3 c=uC; float a=0., d=0.;
        if(uM==1){ float n=vnoise(vec2(s*1.3+uTime*7.,e*3.5))*.55+vnoise(vec2(s*3.6+uTime*11.,e*8.))*.45; float b=smoothstep(.0,.6,m)*pow(l,.7); float h=clamp(b*1.75-n*1.25+.05,0.,1.); a=smoothstep(0.,.5,h)*(.25+.6*h); c=mix(vec3(.85,.07,.01),mix(uC,vec3(1.05,.66,.20),smoothstep(.55,1.,h)),smoothstep(.0,.55,h)); d=.45*b*smoothstep(0.,.3,h); }
        else if(uM==2){ float n=vnoise(vec2(s*2.3,e*4.)), v=abs(vnoise(vec2(s*1.3,e*3.+7.))-.5); a=l*(smoothstep(.05,.0,v)*.9+.20+.35*n*smoothstep(.0,.4,m))*smoothstep(.0,.18,m); d=a*.25; c=mix(uC,vec3(1.1),n*.5); }
        else if(uM==3){ float h=e*6.; c=h<1.?vec3(1.,.16,.20):h<2.?vec3(1.,.52,.12):h<3.?vec3(1.,.90,.22):h<4.?vec3(.25,.95,.40):h<5.?vec3(.22,.58,1.):vec3(.66,.32,1.); a=l*(.72+.25*sin(s*.9-uTime*9.))*smoothstep(0.,.04,m); d=l*.45*smoothstep(0.,.04,m); }
        else if(uM==4){ float w=sin(s*1.7-uTime*8.+e*5.)*.5+.5, n=vnoise(vec2(s*1.1-uTime*3.,e*4.)); a=l*(.28+.55*smoothstep(.62,.80,n+w*.25)+.8*smoothstep(.16,.0,m))*smoothstep(0.,.06,m); d=l*.25; c=mix(uC,vec3(.9,1.1,1.1),smoothstep(.62,.85,n+w*.2)); }
        else if(uM==5){ float n=vnoise(vec2(s*.8-uTime*2.,e*3.)); d=l*smoothstep(0.,.35,m)*(.80+.2*n); a=l*(smoothstep(.20,.0,abs(m-.22))*1.1+step(.985,h21(floor(vec2(s*7.,e*14.))))*1.6); c=mix(uC,uD,smoothstep(.4,.7,n)); }
        else if(uM==6){ vec2 g=floor(vec2(s*2.2,e*6.)); float h=h21(g+floor(uTime*9.)*.37); float on=step(h,l*1.05); vec2 f=abs(fract(vec2(s*2.2,e*6.))-.5); a=on*(.30+.8*step(.36,max(f.x,f.y))); float q=fract(h*7.); c=q<.33?uC:q<.66?uD:vec3(1.,.92,.25); d=on*.5; }
        else if(uM==7){ float b=floor(s*2.4), h=.18+.82*abs(sin(b*1.9+uTime*11.)*sin(b*.73-uTime*6.1)); float on=step(e,h)*step(.16,fract(s*2.4)); a=on*l*1.1*(.6+.4*step(.25,fract(e*9.))); c=mix(uC,uD,e*1.2); }
        else { a=l*l*(pow(m,1.6)*.7+pow(m,9.)*.9); c=mix(uC,vec3(1.1),pow(m,12.)*.6); }
        a*=vN*uK; d*=vN*uK; gl_FragColor=vec4(c*a,d); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh); this.s = 0; this.last = new V3();
  }
  look(m, c, d, life = .8) { this.u.uM.value = m; this.u.uC.value.set(...c); this.u.uD.value.set(...(d || c)); this.life = life; }
  /** min: how far apart two pairs have to be, so that a slow walk does not use up the band. */
  push(a, b, min = .5) { const P = this.P, q = P[0]; if (q && !q.cut) { const dist = a.distanceTo(q.a); if (dist > 14) this.cut(); else if (dist < min && P[1] && !P[1].cut) { q.a.copy(a); q.b.copy(b); return; } else this.s += dist; } P.unshift({ a: a.clone(), b: b.clone(), t: 0, s: this.s, cut: false }); if (P.length > this.max) P.pop(); }
  /** The next pair starts a new band. */
  cut() { if (this.P[0]) this.P[0].cut = true; }
  update(dt) {
    const P = this.P; for (const q of P) q.t += dt; while (P.length && P[P.length - 1].t > this.life) P.pop(); this.mesh.visible = P.length > 1; if (P.length < 2) return; const o = this.mesh.position.copy(P[0].a), n = P.length;
    P.forEach((q, i) => { const k = i * 6; for (const [v, j, e] of [[q.a, 0, 0], [q.b, 3, 1]]) { this.pos[k + j] = v.x - o.x; this.pos[k + j + 1] = v.y - o.y; this.pos[k + j + 2] = v.z - o.z; this.al[k + j] = q.cut || P[i + 1]?.cut || i === n - 1 ? 0 : clamp(1 - q.t / this.life, 0, 1); this.al[k + j + 1] = e; this.al[k + j + 2] = q.s; } if (q.cut && i) { /* no light across a jump */ this.al[k - 6] = this.al[k - 3] = i > 1 ? this.al[k - 6] : 0; } });
    this.g.setDrawRange(0, (n - 1) * 6); this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true;
  }
}
