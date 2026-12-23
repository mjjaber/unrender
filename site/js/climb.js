// The Skywalls: long walls hanging over the city, from the first rooftop to a crown above everything. Every stretch asks for something new.
import * as T from 'three';
import { G, U, GLSL, DIGITS, TILE, clamp, damp, wrapD, rng, rand } from './shared.js';
import { solid, unsolid, boxes, movers, props, inside, SITES } from './world.js';
import { trees } from './life.js';
import { RAILS, JELLIES, Rail } from './wild.js';
import { SHARDS } from './extras.js';
import { ICE, HOT } from './fx.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), a = new V3(), TH = 1.2, HB = .92, GOLD = [1, .72, .30], S = 1;
const COL = [[.45, .85, 1], [1, .50, .42], [.70, .55, 1], [.36, 1, .78], [1, .45, .85], [1, .66, .26], [1, .86, .58]];
export const WALLS = [], PADS = [], MOTES = [];

// ---------- building ----------
/** A stretch of the way: where it starts, which way it runs. u goes along it, v to the left. */
const way = (x, z, dx, dz, stage) => ({ x, z, dx, dz, lx: dz, lz: -dx, stage, yaw: Math.atan2(-dx, -dz), at(u, v, y) { return new V3(this.x + dx * u + this.lx * v, y, this.z + dz * u + this.lz * v); } });
function box(c, hx, hy, hz, kind) { const b = { x: c.x, y: c.y, z: c.z, hx, hy, hz, top: c.y + hy, kind, solid: true, seed: 0, extra: 0, dx: 0, dy: 0, dz: 0 }; return b; }
/** side: 1 left, -1 right. hot: [from, to, low, high] in metres on the wall. path: where the lights lead, [along, height]. */
function wall(F, side, u0, u1, y0, h, o = {}) {
  const g = o.g ?? 9, c = F.at((u0 + u1) / 2, side * (g + TH), y0 + h / 2), hu = (u1 - u0) / 2, b = box(c, F.dx ? hu : TH, h / 2, F.dx ? TH : hu, 8), W = { b, F, side, len: u1 - u0, h, y0, u0, home: c, ax: F.dx, az: F.dz, nx: -side * F.lx, nz: -side * F.lz, hot: o.hot || [], mv: o.mv, bl: o.bl, cr: o.cr, yaw: F.yaw, up: o.up || 0, stage: F.stage, on: 1, cut: 0, t: -1, i: WALLS.length, seed: WALLS.length * .137 };
  W.path = o.path || [[6, h * .42], [W.len - 8, h * .5]]; b.run = W; WALLS.push(W); return W;
}
/** A wall that stands across the way, to be run straight up. */
function face(F, u, v0, v1, y0, h, o = {}) {
  const c = F.at(u + TH, (v0 + v1) / 2, y0 + h / 2), hv = (v1 - v0) / 2, b = box(c, F.dx ? TH : hv, h / 2, F.dx ? hv : TH, 8), W = { b, F, side: 0, len: v1 - v0, h, y0, u0: v0, home: c, ax: F.lx, az: F.lz, nx: -F.dx, nz: -F.dz, hot: o.hot || [], yaw: F.yaw, up: 1, stage: F.stage, on: 1, cut: 0, t: -1, i: WALLS.length, seed: WALLS.length * .137, path: o.path || [[(v1 - v0) / 2, 4], [(v1 - v0) / 2, h - 4]] };
  b.run = W; WALLS.push(W); return W;
}
function pad(x, z, y, hx, hz, F, name, tip, o = {}) { const b = box(new V3(x, y - S, z), hx, S, hz, 9), p = { b, x, y, z, hx, hz, F, name, tip, i: PADS.length, spot: o.spot || new V3(x - F.dx * (F.dx ? hx : hz) * .35, y, z - F.dz * (F.dz ? hz : hx) * .35), virt: o.virt, trees: o.trees }; b.pad = p; PADS.push(p); return p; }

{
  // 1. Four of the longest walls in the city. Nothing to fear but the drop.
  const s = SITES.start, A = way(344, 436, 0, -1, 0); pad(s.x, s.z + 15, s.y, 20, 17, A, 'The first rooftop', '', { virt: true, spot: new V3(343.5, s.y, 429) });
  wall(A, 1, 0, 122, 106, 36, { path: [[14, 15], [112, 20]] }); wall(A, -1, 92, 206, 112, 36, { path: [[34, 15], [106, 20]] }); wall(A, 1, 174, 288, 119, 36, { path: [[34, 15], [106, 20]] }); wall(A, -1, 256, 352, 126, 36, { path: [[34, 15], [88, 24]] });
  // 2. Red panels: over, under, and one real gap.
  const B = way(344, 57, -1, 0, 1); pad(344, 57, 150, 15, 16, B, 'Red lines', 'Red burns. Run over it or under it.');
  wall(B, 1, 20, 110, 142, 36, { hot: [[28, 42, -1, 17]], path: [[8, 15], [20, 23], [46, 24], [64, 18]] }); wall(B, -1, 76, 196, 146, 36, { hot: [[74, 90, 19, 37]], path: [[34, 17], [60, 14], [72, 9], [94, 9], [112, 16]] }); wall(B, -1, 214, 286, 155, 38, { hot: [[32, 42, -1, 15]], path: [[8, 12], [24, 24], [46, 26], [64, 28]] });
  // 3. The shaft: up, across before the red, up again.
  const C = way(34, 57, 0, 1, 2); pad(34, 57, 178, 16, 16, C, 'The shaft', 'Push into the wall to go up. Jump across before the red.');
  const cw = (side, hot, path) => wall(C, side, 20, 74, 170, side > 0 ? 82 : 90, { g: 8, hot, path, up: 1 }); cw(-1, [[0, 54, 30, 37]], [[16, 10], [27, 25]]); cw(1, [[0, 54, 50, 57]], [[27, 32], [27, 45]]);
  WALLS[7].hot.push([0, 54, 76, 89]); WALLS[7].path2 = [[27, 52], [27, 69]]; WALLS[8].path2 = [[27, 70], [27, 77]];
  // 4. Walls that move.
  const D = way(34 + 8 + 2 * TH + 15.1, 104, 0, 1, 3); pad(D.x, D.z, 250, 15, 17, D, 'Restless walls', 'These walls move. Time your jump.');
  wall(D, 1, 22, 98, 238, 40, { mv: { k: 'y', A: 7, T: 5.6, p: 0 }, path: [[8, 19], [70, 23]] }); wall(D, -1, 76, 160, 251, 30, { mv: { k: 'n', A: 4, T: 4.4, p: .25 }, path: [[30, 13], [76, 17]] }); wall(D, 1, 134, 216, 257, 30, { mv: { k: 'y', A: 9, T: 4.8, p: .5 }, hot: [[38, 46, 20, 31]], path: [[28, 12], [50, 11], [74, 16]] }); wall(D, -1, 190, 268, 262, 32, { hot: [[30, 38, 0, 11, 10, 3.4]], path: [[28, 17], [70, 19]] });
  // 5. Walls that come and go, one half of them at a time.
  const E = way(D.x, 396, 1, 0, 4); pad(E.x, 396, 284, 16, 16, E, 'Blink', 'Go when a wall lights up. Jump before it leaves.');
  const bl = p => ({ T: 5.2, p }); wall(E, 1, 22, 102, 277, 34, { bl: bl(0), path: [[8, 14], [70, 18]] }); wall(E, -1, 70, 160, 282, 34, { bl: bl(.5), path: [[28, 14], [80, 18]] }); wall(E, 1, 130, 220, 288, 34, { bl: bl(0), path: [[28, 14], [80, 19]] }); wall(E, -1, 190, 265, 293, 34, { bl: bl(.5), path: [[28, 15], [66, 20]] });
  // 6. Walls that fall apart behind whoever runs on them.
  const H = way(344, 396, 0, -1, 5); pad(344, 396, 316, 17, 16, H, 'Falling behind', 'They crumble when you touch them. Keep running.');
  wall(H, -1, 22, 94, 310, 28, { cr: 1, path: [[8, 12], [64, 15]] }); wall(H, 1, 68, 144, 314, 28, { cr: 1, hot: [[42, 52, -1, 13]], path: [[26, 14], [36, 20], [68, 20]] }); wall(H, -1, 118, 186, 319, 26, { cr: 1, hot: [[36, 46, 15, 27]], path: [[26, 11], [34, 8], [60, 12]] }); wall(H, 1, 160, 224, 323, 26, { cr: 1, path: [[26, 11], [58, 15]] }); wall(H, 1, 244, 306, 327, 26, { cr: 1, path: [[6, 13], [54, 17]] });
  // 7. The last wall, straight up.
  const K = way(344, 58, 0, -1, 6); pad(344, 58, 345, 18, 17, K, 'The last wall', 'Straight up. Slow time if you need to.');
  face(K, 24, -22, 22, 338, 134, { hot: [[0, 25, 34, 39], [19, 44, 60, 65], [0, 17, 86, 91, 27, 5.2], [0, 16, 108, 113, 28, 3.8]], path: [[33, 9], [34, 42], [30, 50], [10, 56], [10, 68], [22, 80], [22, 128]] });
  pad(344, 58 - 24 - 2 * TH - 19.1, 470, 22, 19, way(344, 12, 0, 1, 6), 'The crown', '', { trees: 3 });
}
export const TOP = PADS[PADS.length - 1];
// lights that show the way, and are nice to run through
for (const W of WALLS) for (const p of [W.path, W.path2]) if (p) for (let i = 0; i < p.length - 1; i++) { const [u0, y0] = p[i], [u1, y1] = p[i + 1], d = Math.hypot(u1 - u0, y1 - y0), n = Math.max(1, Math.round(d / 8.5)); for (let k = i ? 1 : 0; k <= n; k++) MOTES.push({ W, s: u0 + (u1 - u0) * k / n, y: y0 + (y1 - y0) * k / n, t: 9, got: false }); }

// ---------- long walls out in the city: no goal, just room to run ----------
export const STRAYS = [];
{
  const r = rng(6102), R = (p, q) => p + r() * (q - p), hit = (x, y, z, hx, hy, hz, m = 5) => {
    for (const L of [boxes, WALLS.map(w => w.b), PADS.map(p => p.b), STRAYS.map(w => w.b)]) for (const b of L) if (b.solid && Math.abs(wrapD(b.x - x)) < b.hx + hx + m && Math.abs(b.y - y) < b.hy + hy + m && Math.abs(wrapD(b.z - z)) < b.hz + hz + m) return true;
    for (const b of movers) if (Math.abs(b.y - y) < hy + 5 && (b.ax === 'x' ? Math.abs(wrapD(b.z - z)) < hz + 5 : Math.abs(wrapD(b.x - x)) < hx + 5)) return true;
    for (const L of RAILS) for (let i = 0; i < L.p.length; i += 3) { const q = L.p[i]; if (Math.abs(wrapD(q.x - x)) < hx + 4 && Math.abs(q.y - y) < hy + 5 && Math.abs(wrapD(q.z - z)) < hz + 4) return true; }
    for (const j of JELLIES) if (Math.abs(wrapD(j.x - x)) < hx + 8 && Math.abs(j.y - y) < hy + 12 && Math.abs(wrapD(j.z - z)) < hz + 8) return true; return false; };
  for (let k = 0; k < 9000 && STRAYS.length < 22; k++) {
    const alongX = r() < .5, hu = R(48, 78), h = R(20, 30), x = r() * TILE, z = r() * TILE, y0 = R(46, 118), hx = alongX ? hu : TH, hz = alongX ? TH : hu; if (Math.hypot(wrapD(x - 360), wrapD(z - 424)) < 90 || STRAYS.some(w => Math.hypot(wrapD(w.b.x - x), wrapD(w.b.z - z)) < 105)) continue;
    if (hit(x, y0 + h / 2, z, hx, h / 2, hz)) continue; const b = box(new V3(x, y0 + h / 2, z), hx, h / 2, hz, 8), W = { b, stray: true, len: hu * 2, h, y0, home: new V3(x, y0 + h / 2, z), ax: alongX ? 1 : 0, az: alongX ? 0 : 1, hot: [], stage: Math.floor(r() * 6), on: 1, cut: 0, t: -1, seed: r(), up: 0 }; b.run = W; STRAYS.push(W);
  }
}
const ALL = [...WALLS, ...STRAYS]; for (const W of ALL) solid(W.b, W.mv ? 12 : 0); for (const p of PADS) if (!p.virt) solid(p.b);
// flying cars whose lane runs through a wall take a lower one
for (const m of movers) if (!m.loose && [...WALLS, ...PADS].some(w => !w.virt && Math.abs(m.y - w.b.y) < w.b.hy + 4 && (m.ax === 'x' ? Math.abs(wrapD(m.z - w.b.z)) < w.b.hz + 4 : Math.abs(wrapD(m.x - w.b.x)) < w.b.hx + 4))) { const d = 38; for (const q of props) if (q.move && Math.abs(q.y - m.y) < 1.5 && Math.abs(wrapD(q.x - m.x)) < 4 && Math.abs(wrapD(q.z - m.z)) < 4) { q.y -= d; q.top -= d; } m.y -= d; m.top -= d; }
// pieces of the drifting city that hang in the way go, and what lay on them moves to a platform
{ let n = 0; const clear = (b, q, m) => Math.abs(wrapD(b.x - q.x)) < b.hx + q.hx + m && Math.abs(b.y - q.y) < b.hy + q.hy + m && Math.abs(wrapD(b.z - q.z)) < b.hz + q.hz + m; for (const b of [...boxes]) if (b.kind === 3) { const F = [...WALLS, ...PADS.filter(p => !p.virt)].find(w => clear(b, w.b, w.F && w.side ? 14 : 7)); if (!F) continue; boxes.splice(boxes.indexOf(b), 1); unsolid(b); for (let i = trees.length; i--;) if (Math.abs(wrapD(trees[i][0] - b.x)) < .1 && Math.abs(trees[i][1] - b.top) < .1) trees.splice(i, 1); for (const s of SHARDS) if (Math.abs(s.y - b.top - 1.7) < .2 && Math.abs(wrapD(s.x - b.x)) < b.hx && Math.abs(wrapD(s.z - b.z)) < b.hz) { const p = PADS[1 + n++ % (PADS.length - 1)]; s.x = p.x + 9; s.y = p.y + 1.7; s.z = p.z + 9; } } }
for (const p of PADS) if (!p.virt) { const L = p.trees ? [[-.8, -.7, 1.5], [.8, -.7, 1.35], [.8, .75, 1.2]] : [[-.82, .8, 1.1], [.82, -.82, .8]]; for (const [x, z, k] of L) trees.push([p.x + x * p.hx, p.y, p.z + z * p.hz, k, 0, 2]); }
/** The way down: one long slide of light from the crown to the first rooftop. */
RAILS.push(new Rail('Crown line', .12, [[366, 471.4, 22], [388, 464, 34], [399, 440, 74], [402, 396, 132], [402, 338, 196], [400, 276, 262], [394, 214, 326], [384, 162, 380], [371, 129, 418], [362, 119.4, 436]].map(q => new V3(...q)), false, false));

// ---------- drawing ----------
const VS = /* glsl */`attribute vec3 iPos,iHalf; attribute vec4 iA,iB,iH,iK; varying vec3 vL,vW; flat varying vec3 vN,vH; flat varying vec4 vA,vB,vR,vS; ${GLSL}
void main(){ vA=iA; vB=iB; vR=iH; vS=iK; vH=iHalf; vN=normal; vL=position*2.*iHalf; vec3 o=iPos-uCamT; o.xz=mod(o.xz+TILE*.5,TILE)-TILE*.5; o.y=iPos.y-uCam.y; vW=uCam+o+vL; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FS = /* glsl */`varying vec3 vL,vW; flat varying vec3 vN,vH; flat varying vec4 vA,vB,vR,vS; uniform vec4 uTrail[8]; ${GLSL}${DIGITS}
vec3 hue(float s){ return alarmed(${COL.map((c, i) => i < COL.length - 1 ? `s<${i}.5?vec3(${c.map(v => v.toFixed(2))}):` : `vec3(${c.map(v => v.toFixed(2))})`).join('')}); }
float rect(vec2 p, vec4 r){ if(r.y<=r.x) return 99.; vec2 c=vec2(r.x+r.y,r.z+r.w)*.5, d=abs(p-c)-vec2(r.y-r.x,r.w-r.z)*.5; return length(max(d,0.))+min(max(d.x,d.y),0.); }
void main(){
  vec3 n=vN, V=vW-uCam; float dist=length(V); V/=dist; float aa=max(dist*.0012,.012), seed=vA.y, pres=vA.w; vec3 c=hue(vA.z), F=fill(n), Sn=uSunC*max(dot(n,uSun),0.), col;
  bool ax=vH.z>vH.x; bool wide=ax?abs(n.x)>.5:abs(n.z)>.5; float near_=1.-smoothstep(40.,130.,dist);
  if(vA.x<1.5){
    float len=(ax?vH.z:vH.x)*2., al=(ax?vL.z:vL.x)*vB.x+len*.5, y=vL.y+vH.y, hh=vH.y*2.; vec2 p=vec2(al,y); float ex=min(al,len-al), ey=min(y,hh-y), edge=min(ex,ey);
    if(vB.y>0.){ float cut=vB.y*len, j=h21(floor(p/1.7)+seed*9.); if(al<cut+j*5.-2.) discard; }
    if(!wide){ float e=ax?vL.x:vL.z, r=ax?vL.z:vL.x, m=abs(n.y)>.5?r:vL.y; col=vec3(.09,.105,.125)*F+skyLite(reflect(V,n))*.16; col*=1.-.4*smoothstep(.44,.5,abs(fract(m/4.)-.5)); col+=c*(smoothstep(.16+aa,.05,abs(abs(e)-1.1))*1.1+smoothstep(.14+aa,.03,abs(e))*(.35+.65*step(.4,fract(m*.12-uWT*.9)))*.8); }
    else {
      // dark lacquer in long panels, each leaning a little, so the sky breaks up as he runs along
      vec2 ps=vec2(12.,hh/4.), id=floor(p/ps), q=fract(p/ps)*ps; float r=h21(id+seed*57.), r2=h11(r*71.); vec2 pe=min(q,ps-q); float seam=min(pe.x,pe.y);
      vec3 nn=normalize(n+vec3(h11(r*31.)-.5,(r2-.5)*.7,h11(r*83.)-.5)*.07), rf=reflect(V,nn); float fr=.09+.42*pow(1.-max(dot(-V,nn),0.),5.), cl=mix(.42,1.,smoothstep(2.,26.,dist)); // lines right in front of the eye stay quiet
      vec3 alb=mix(vec3(.10,.125,.155),vec3(.17,.175,.20),r)*(.82+.36*vnoise(p*vec2(.35,1.6)+seed*40.)); col=alb*(F*.85+Sn*.45)+skyLite(rf)*fr*.95;
      col*=1.-.55*smoothstep(.10+aa,.02,seam); col+=c*.10*smoothstep(.05,.0,abs(seam-.22))*near_;
      if(r2>.62){ float rib=abs(fract(q.y*1.4)-.5); col*=.80+.35*smoothstep(.12,.30,mix(rib,.25,1.-near_)); }                                   // vents
      else if(r2<.30&&near_>.01){ vec2 g=q*1.1, gi=floor(g), gf=fract(g)-.5; float k=h21(gi+id*13.), ln=k<.5?abs(gf.x):abs(gf.y); float run=step(.62,h11(k*31.+floor(uWT*1.5+k*7.))); col+=c*smoothstep(.09,.03,ln)*step(.35,k)*(.10+.75*run*step(.8,k))*near_*step(.5,seam); } // circuits
      // two rails of light, and arrows that run ahead of him
      float up=vB.z, tr=up>.5?y:al, si=up>.5?al-len*.5:y-hh*.5, hw=up>.5?len*.5:hh*.5; float rail=abs(abs(si)-hw*.60); float dash=smoothstep(.0,.25,fract(tr*.045-uWT*1.1))*smoothstep(1.,.65,fract(tr*.045-uWT*1.1));
      col+=c*smoothstep(.16+aa,.04,rail)*(.30+1.1*dash)*cl;
      float ch=abs(fract((tr+abs(si)*.95)/11.)-.5)*11.; float arrow=smoothstep(.62+aa,.38,ch)*step(abs(si),hw*.34); col+=c*arrow*(.10+.95*pow(max(0.,sin(tr*.05-uWT*3.6)),8.))*cl;
      // big quiet marks: how far along the way this is
      vec2 mk=p-vec2(7.,hh-4.2); if(vA.x<.5){ float bar=step(abs(mk.y),1.3)*step(0.,mk.x)*step(mk.x,(vA.z+1.)*1.5)*step(fract(mk.x/1.5),.55); col+=c*bar*.85; }
      // where the light has just been touched
      float tg=0.; for(int i=0;i<8;i++){ if(uTrail[i].w<=0.) continue; vec3 d=vW-uTrail[i].xyz; tg=max(tg,exp(-dot(d,d)*.085)*uTrail[i].w); }
      if(tg>.01){ vec2 tq=p/1.05, ti=floor(tq), tf=abs(fract(tq)-.5); float tr_=h21(ti+seed*3.); col+=mix(c,vec3(1.),.35)*step(tr_*.8,tg*1.3)*(.10+smoothstep(.38,.47,max(tf.x,tf.y))*.7)*tg*.8*cl; }
      // red: do not touch
      float hd=min(rect(p,vR),rect(p,vS)); if(hd<9.){ float st=smoothstep(.40,.60,abs(fract((p.x+p.y)*.17-uTime*.35)-.5)*2.); vec3 hot=mix(vec3(.62,.02,.01),vec3(1.5,.24,.06),st); col=mix(col,hot*(.85+.25*sin(uTime*7.)),smoothstep(.05+aa,-.05,hd)); col+=vec3(1.6,.42,.14)*smoothstep(.34+aa,.05,abs(hd))+vec3(1.,.12,.04)*exp(-max(hd,0.)*.55)*.38*step(0.,hd); }
      col+=(c*smoothstep(.42+aa,.06,abs(edge-.12))*1.30+c*exp(-edge*.9)*.16)*cl;
      if(vB.y>0.){ float d=al-vB.y*len; col+=vec3(1.,.50,.16)*smoothstep(9.,0.,d)*step(.35,h21(floor(p/1.7)+floor(uTime*12.)))*1.3; }
      if(vB.w>0.){ float t=1.-vB.w; col+=c*step(hh-1.1,y)*step(abs(al-len*.5),len*.5*t)*1.2; }                                             // time left before it blinks out
    }
    if(pres<.99){ vec2 g=abs(fract(p/6.)-.5)*6.; float ln=max(smoothstep(.16+aa,.05,3.-max(g.x,g.y)),smoothstep(.40+aa,.1,edge)); float fl=step(.45,h11(floor(uTime*18.)+seed)); if(pres<.5){ if(ln<.35||(h21(floor(p*.8))<.35&&edge>.5)) discard; col=c*ln*(.30+.9*max(0.,vB.w-.72)*3.*fl); } else col*=.45+.9*fl; }
  } else {
    vec2 q=vL.xz; float ed=min(vH.x-abs(q.x),vH.z-abs(q.y)); bool top=n.y>.5;
    if(top){ float d=length(q), g1=vnoise(vW.xz*1.7), g2=dist<60.?vnoise(vW.xz*9.):.5; vec2 t=abs(fract(q/3.)-.5); vec3 rf=reflect(V,n); col=vec3(.17,.18,.19)*(.8+.4*g1)*(F*.75+Sn*.3)+skyLite(rf)*(.05+.7*pow(1.-max(-V.y,0.),4.)); col*=1.-.4*smoothstep(.47,.5,max(t.x,t.y))*near_;
      vec3 gc=mix(vec3(.13,.22,.11),vec3(.40,.46,.19),g1*.6+g2*.4)*(F*.95+Sn*.45)*(.7+.5*g2); gc+=step(.88,g2)*step(.45,g1)*vec3(.95,.60,.68)*F*1.5; float k=max(smoothstep(vH.x*.62,vH.x*.80,abs(q.x)+g1*2.),smoothstep(vH.z*.62,vH.z*.80,abs(q.y)+g1*2.)); col=mix(col,gc,k);
      float rg=abs(d-6.2), lit=vB.y; col+=c*(smoothstep(.22+aa,.05,rg)+smoothstep(.10+aa,.02,abs(d-5.3))*.6)*(.55+lit*.9); float an=fract(atan(q.y,q.x)*1.9099+uTime*.12); col+=c*smoothstep(.12+aa,.03,abs(d-7.2))*step(.5,an)*.8; if(d<5.2) col+=c*(.04+.10*lit)+c*smoothstep(.12,.0,abs(fract(d*.5-uTime*.35)-.5))*.18;
      vec2 f=vB.zw, aq=vec2(dot(q,f),dot(q,vec2(-f.y,f.x))); float ch=abs(fract((aq.x+abs(aq.y)*.9)/3.4+.0-uTime*.7)-.5)*3.4; if(dot(f,f)>.1) col+=c*smoothstep(.36+aa,.2,ch)*step(abs(aq.y),2.3)*step(8.2,aq.x)*step(aq.x,min(vH.x,vH.z)*.98)*1.1; }
    else { col=vec3(.10,.115,.13)*F+skyLite(reflect(V,n))*.18; if(n.y<-.5){ float d=length(q); col+=c*(smoothstep(5.,0.,abs(d-6.))*.35+smoothstep(.3,.0,abs(d-6.))*1.4)*(.8+.2*sin(uTime*3.)); } }
    col+=c*smoothstep(.34+aa,.08,abs(ed-.14))*(top?1.1:.0)+(abs(n.y)<.5?c*smoothstep(.30,.05,abs(vL.y-vH.y+.35))*1.3:vec3(0.));
  }
  if(uLight.w>0.){ vec3 l=uLight.xyz-vW; float q=dot(l,l); col+=vec3(.60,.90,1.)*uLight.w*max(dot(n,l)/sqrt(q),0.)/(1.+q*.25)*.35; }
  float pd=distance(vW,uPulse.xyz); if(uPulse.w>0.) col+=vec3(.56,.90,1.)*smoothstep(5.,0.,abs(pd-uPulse.w))*.35;
  gl_FragColor=vec4(fogged(col,vW),1.); }`;

export class Climb {
  constructor(scene) {
    this.on = false; this.rest = 0; this.cp = 0; this.t = 0; this.clean = false; this.falls = 0; this.lights = 0; this.top = 0; this.best = 0; this.wins = 0; this.idle = 0; this.touch = null; this.trail = Array.from({ length: 8 }, () => new T.Vector4()); this.ti = 0; this.tt = 0; this.run = 0;
    const src = new T.BoxGeometry(1, 1, 1), g = this.g = new T.InstancedBufferGeometry(); g.index = src.index; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); this.list = [...ALL, ...PADS.filter(p => !p.virt)]; const n = this.list.length; this.A = {}; for (const [k, s] of [['iPos', 3], ['iHalf', 3], ['iA', 4], ['iB', 4], ['iH', 4], ['iK', 4]]) { this.A[k] = new Float32Array(n * s); g.setAttribute(k, new T.InstancedBufferAttribute(this.A[k], s).setUsage(T.DynamicDrawUsage)); } g.instanceCount = n;
    this.list.forEach((W, i) => { const b = W.b, h = W.home || b; this.A.iPos.set([((h.x % TILE) + TILE) % TILE, h.y, ((h.z % TILE) + TILE) % TILE], i * 3); this.A.iHalf.set([b.hx, b.hy, b.hz], i * 3); if (W.len) { this.A.iA.set([W.stray ? 1 : 0, W.seed, W.stage, 1], i * 4); this.A.iB.set([W.ax + W.az, 0, W.up && !W.side ? 1 : W.up, 0], i * 4); } else this.A.iA.set([2, 0, W.F.stage, 1], i * 4); if (!W.len) this.A.iB.set([0, 0, W === TOP ? 0 : W.F.dx, W === TOP ? 0 : W.F.dz], i * 4); });
    this.m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uTrail: { value: this.trail } } })); this.m.frustumCulled = false; scene.add(this.m);
    const halo = this.halo = new T.Mesh(new T.TorusGeometry(30, .34, 6, 72), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: U, vertexShader: `varying float vQ; void main(){ vQ=atan(position.y,position.x); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying float vQ; uniform float uTime; void main(){ float s=.5+.5*step(.3,fract(vQ*5.7296-uTime*.3)); gl_FragColor=vec4(vec3(1.,.80,.46)*s*1.5,1.); }` })); halo.frustumCulled = false; halo.renderOrder = 6; scene.add(halo); this.halo2 = halo.clone(); this.halo2.scale.setScalar(.72); scene.add(this.halo2); G.climb = this; this.move(0);
  }
  /** Passing close along a wall is enough to catch it. */
  pull(P) { for (const W of ALL) { const b = W.b; if (b.off || P.p.y > b.top - 1.4 || P.p.y < b.y - b.hy - .5) continue; const x = wrapD(P.p.x - b.x), z = wrapD(P.p.z - b.z), al = W.ax ? Math.abs(x) - b.hx : Math.abs(z) - b.hz; if (al > -.4) continue; const l = W.ax ? z : x, s = Math.sign(l), d = Math.abs(l) - TH - .35, v = (W.ax ? P.v.z : P.v.x) * s; if (d < 0 || d > 2.1 || v > 3 || P.wish.x * (W.ax ? 0 : s) + P.wish.z * (W.ax ? s : 0) > .5) continue; if (W.ax) P.v.z = Math.min(v, -7) * s; else P.v.x = Math.min(v, -7) * s; return; } }
  get busy() { return this.on || this.rest > 0; }
  get pad() { return PADS[this.cp]; }

  // ---------- the walls themselves ----------
  /** Before the hero moves: everything that slides, blinks or crumbles takes its next place. */
  move(dt) {
    const t = G.wtime, A = this.A; this.m.visible = true;
    WALLS.forEach((W, i) => {
      const b = W.b, o = i * 4;
      if (W.mv) { const M = W.mv, q = M.A * Math.sin((t / M.T + M.p) * 6.2832), x = W.home.x + (M.k === 'n' ? W.nx * -q : 0), y = W.home.y + (M.k === 'y' ? q : 0), z = W.home.z + (M.k === 'n' ? W.nz * -q : 0); b.dx = x - b.x; b.dy = y - b.y; b.dz = z - b.z; if (!dt) b.dx = b.dy = b.dz = 0; b.x = x; b.y = y; b.z = z; b.top = y + b.hy; b.mv = true; A.iPos[i * 3] = ((x % TILE) + TILE) % TILE; A.iPos[i * 3 + 1] = y; A.iPos[i * 3 + 2] = ((z % TILE) + TILE) % TILE; }
      if (W.bl) { const f = (((t / W.bl.T + W.bl.p) % 1) + 1) % 1, on = f < .62; W.on = on ? (f > .50 ? .7 : 1) : 0; b.off = !on; A.iA[o + 3] = W.on; A.iB[o + 3] = on ? f / .62 : (f - .62) / .38; }
      if (W.cr) { if (W.t >= 0) { W.t += dt; const L = W.len; W.cut = clamp((W.t - .55) * 27 / L, 0, 1); if (W.cut >= 1 && W.t > L / 27 + 3.2) { W.t = -1; W.cut = 0; } const k = W.cut * L, hu = Math.max(.01, (L - k) / 2), s = k / 2; b.x = W.home.x + W.ax * s; b.z = W.home.z + W.az * s; if (W.ax) b.hx = hu; else b.hz = hu; b.off = W.cut >= 1; } A.iB[o + 1] = W.cut; }
      for (let k = 0; k < 2; k++) { const near = W.hot.length > 2 ? this.pick(W, k) : W.hot[k], B = k ? A.iK : A.iH; if (near) { const [p, q] = this.span(near, t); B[o] = p; B[o + 1] = q; B[o + 2] = near[2]; B[o + 3] = near[3]; } }
    });
    for (let i = 0; i < PADS.length - 1; i++) A.iB[(ALL.length + i) * 4 + 1] = this.on && this.cp === i + 1 ? 1 : 0; for (const k of ['iPos', 'iA', 'iB', 'iH', 'iK']) this.g.attributes[k].needsUpdate = true;
  }
  /** Only two red panels fit into one wall's data, so a wall with more shows the two that matter to him now. */
  pick(W, k) { const y = (G.player ? G.player.p.y : 0) - W.y0, L = [...W.hot].sort((p, q) => (p[3] < y - 3 ? 1e3 : 0) + p[2] - (q[3] < y - 3 ? 1e3 : 0) - q[2]); return L[k]; }
  span(h, t) { const s = h[4] ? h[4] * (.5 - .5 * Math.cos(t / h[5] * 6.2832)) : 0; return [h[0] + s, h[1] + s]; }

  // ---------- the climb ----------
  begin(cp, clean) { this.on = true; this.rest = 0; this.cp = cp; this.clean = clean; this.t = 0; this.falls = 0; this.lights = 0; this.idle = 0; for (const m of MOTES) m.got = false; if (clean) { G.banner('The Skywalls', 'Wall to wall, all the way up', 3); if (G.snd.track !== 8) G.snd.boss?.(8); } }
  quit(s) { if (!this.on) return; this.on = false; this.rest = 0; if (s) G.toast(s, 2.6); G.save(); }
  /** Back to the last platform. Nothing is lost but a few seconds. */
  back() { const P = G.player, s = this.pad.spot; this.falls++; this.idle = 0; P.setSlow(false); P.leaveWall(); P.ride = null; P.fling = null; P.slam = false; P.dodge = null; P.toss = null; P.sp && P.arts.end(); P.p.set(P.p.x + wrapD(s.x - P.p.x), s.y + HB + .1, P.p.z + wrapD(s.z - P.p.z)); P.v.set(0, 0, 0); P.st = 'ground'; P.jumps = G.air; P.yaw = this.pad.F.yaw; P.pitch = .02; P.camI = false; P.inv = 1; P.wantFwd.set(this.pad.F.dx, 0, this.pad.F.dz); P.fwd.copy(P.wantFwd); G.glitch = .9; G.snd.blink(P.p); for (const W of WALLS) if (W.cr) { W.t = -1; W.cut = 0; W.b.off = false; W.b.x = W.home.x; W.b.z = W.home.z; if (W.ax) W.b.hx = W.len / 2; else W.b.hz = W.len / 2; } G.fx.ring(P.p.clone(), UP, 5, ICE, .5); }
  /** From the menu: to the highest platform reached, or to the start. */
  go() { const P = G.player; this.begin(this.top, this.top === 0); this.back(); this.armed = 1; this.falls = 0; P.hp = G.maxHp(); if (this.top) G.banner(this.pad.name, this.pad.tip, 3.5); }
  spot() { return this.pad.spot.clone(); }
  local(W, p) { return [(wrapD(p.x - W.home.x) * W.ax + wrapD(p.z - W.home.z) * W.az) + W.len / 2, p.y - (W.b.y - W.h / 2)]; }
  /** After the hero moved: what he touches counts. */
  update(dt, blocked) {
    const P = G.player, W = P.st === 'wall' && P.box?.run && !P.box.run.stray ? P.box.run : null, any = P.st === 'wall' && P.box?.run; this.rest = Math.max(0, this.rest - G.rdt);
    for (const v of this.trail) v.w = Math.max(0, v.w - dt * 1.5); if (any && (this.tt -= dt * Math.max(P.speed, 4)) <= 0) { this.tt = 3.4; const v = this.trail[this.ti = (this.ti + 1) % 8], f = P.feet(); v.set(f.x, f.y, f.z, 1); }
    if (this.rest > 0) { const d = Math.hypot(wrapD(P.p.x - TOP.x), wrapD(P.p.z - TOP.z)); if (d < 60 && P.p.y > TOP.y - 40 || P.st === 'rail') this.rest = 2.5; }
    if (W && W !== this.touch) { if (W.cr && W.t < 0) { W.t = 0; } G.fx.ring(P.feet(), P.wn, 3.2, COL[W.stage], .4); }
    if (!this.on) { this.touch = W; if (blocked || P.dead || P.st === 'fly' || this.rest) return; if (W?.i === 0 && !this.armed) { this.armed = 1; G.toast('Skywalls. Jump across to the next wall.', 3); } if (W && W.i > 0 && W.i < 4) this.begin(0, true); else { const p = this.under(P); if (p && p.i && p !== TOP) this.begin(p.i, false), this.arrive(p); } return; }
    this.t += G.rdt; this.touch = W; if (P.dead) return; if (P.st === 'fly') return this.quit('Flying ends the climb. Your platform is saved.'); if (blocked) return this.quit();
    if (W) { const [s, y] = this.local(W, P.p); this.idle = 0; if (!(P.inv > 0)) for (const h of W.hot) { const [p, q] = this.span(h, G.wtime); if (s > p - .1 && s < q + .1 && y > h[2] - .3 && y < h[3] + .3) { this.burn(W); break; } } if (W.b.off) { P.leaveWall(); } }
    const near = P.p; for (const m of MOTES) { if (m.got || m.W.b.off) continue; const q = this.mote(m, near); if (q.distanceToSquared(near) < 12) { m.got = true; this.lights++; this.chain = (this.chainT > 0 ? this.chain + 1 : 0); this.chainT = 1.2; P.addFocus(1.6); P.hp = Math.min(G.maxHp(), P.hp + .6); G.snd.pick(this.chain); G.fx.burst(q, 5, 5, COL[m.W.stage], { life: .45, s1: .08 }); } } this.chainT = Math.max(0, (this.chainT || 0) - dt);
    const p = this.under(P); if (p) { this.idle += dt; if (p.i > this.cp) this.arrive(p); if (p.i < this.cp && p.i > 0) { /* he may look around below */ } } else if (P.st !== 'wall' && (P.p.y < this.pad.y - 31 || P.st === 'ground' && P.p.y - HB < this.pad.y - 9)) this.back();
    if (this.cp === 0 && this.idle > 14) this.quit();
  }
  under(P) { if (P.st !== 'ground') return null; for (const p of PADS) if (Math.abs(P.p.y - HB - p.y) < .6 && Math.abs(wrapD(P.p.x - p.x)) < p.hx + .6 && Math.abs(wrapD(P.p.z - p.z)) < p.hz + .6) return p; return null; }
  burn(W) { const P = G.player; P.inv = .7; P.hp = Math.max(1, P.hp - 12 * G.diff.dmg); P.hurtT = 0; P.combo = 0; G.hurt = .7; G.shake = Math.max(G.shake, .5); G.snd.zap(P.p); const n = P.wn.clone(); P.leaveWall(); P.wallCd = .3; P.v.multiplyScalar(.45).addScaledVector(n, 13); P.v.y = 9; P.jumps = G.air; G.fx.burst(P.feet(), 26, 12, HOT, { life: .6 }); this.touch = null; }
  arrive(p) {
    this.cp = p.i; this.idle = 0; const P = G.player, q = new V3(P.p.x, p.y + .1, P.p.z); G.fx.ring(q, UP, 14, COL[p.F.stage], .8); G.fx.ring(q, UP, 7, ICE, .5); G.fx.burst(P.p, 30, 9, COL[p.F.stage], { life: 1, g: 3 }); P.hp = G.maxHp(); P.addFocus(60); if (p === TOP) return this.finish(); G.snd.gate(p.i / PADS.length); this.top = Math.max(this.top, p.i); G.banner(p.name, p.tip, 4); G.save(); }
  finish() {
    const P = G.player, t = this.t, first = !this.wins, b = this.best, full = this.clean; this.on = false; this.rest = 3; this.wins++; this.top = 0; G.air = 3; U.uGold.value = 1; if (full && (!b || t < b)) this.best = +t.toFixed(1); const c = new V3(P.p.x, TOP.y + 1, P.p.z);
    for (let i = 0; i < 5; i++) setTimeout(() => { if (G.state !== 'play') return; const q = rand(6.283); G.fx.burst(a.set(c.x + Math.cos(q) * 14, c.y + rand(6, 16), c.z + Math.sin(q) * 14).clone(), 60, 18, i % 2 ? GOLD : COL[i], { life: 1.7, g: 6, s1: .2 }); G.fx.ring(c.clone(), UP, 26, GOLD, 1); }, i * 420); G.snd.win();
    const m = !full ? '' : t <= PAR ? 'Gold. ' : t <= PAR * 1.7 ? 'Silver. ' : 'Bronze. ', time = `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; G.banner('The crown', first ? 'New power: a third jump in the air. Your blade turns gold.' : `${m}${time}${full && b && t < b ? ', a new best' : this.best ? `, best ${Math.floor(this.best / 60)}:${(this.best % 60).toFixed(1).padStart(4, '0')}` : ''}`, 6); setTimeout(() => { if (G.state === 'play') G.toast(first && full ? `${m}${time}. Take the line of light back down.` : 'Take the line of light back down.', 5); }, 6500); G.save(); }
  restore(d) { if (!d) return; [this.top, this.best, this.wins] = [clamp(d[0] | 0, 0, PADS.length - 2), +d[1] || 0, d[2] | 0]; if (this.wins) { G.air = 3; U.uGold.value = 1; } }
  save() { return [this.top, this.best, this.wins]; }

  // ---------- what the player sees and what helps his thumbs ----------
  mote(m, p) { const W = m.W, s = m.s - W.len / 2, x = W.b.mv ? W.b.x : W.home.x, y = W.b.mv ? W.b.y : W.home.y, z = W.b.mv ? W.b.z : W.home.z; return a.set(p.x + wrapD(x + W.ax * s + W.nx * (TH + 1.1) - p.x), y - W.h / 2 + m.y, p.z + wrapD(z + W.az * s + W.nz * (TH + 1.1) - p.z)); }
  draw(C) {
    const cp = G.camPos, q = new V3(TOP.x, TOP.y, TOP.z), X = cp.x + wrapD(TOP.x - cp.x), Z = cp.z + wrapD(TOP.z - cp.z); const near = Math.hypot(X - cp.x, Z - cp.z); if (near > 26) C.put(X, TOP.y + 150, Z, .5, 0, 1, 0, 620, GOLD, .34 * clamp((near - 26) / 60, 0, 1)); this.halo.position.set(X, TOP.y + 26, Z); this.halo.rotation.set(1.25 + Math.sin(G.time * .2) * .08, G.time * .11, 0); this.halo2.position.copy(this.halo.position); this.halo2.rotation.set(1.75, -G.time * .16, 0);
    for (const m of MOTES) { if (m.got || m.W.b.off) continue; const p = this.mote(m, cp), d = p.distanceTo(cp); if (d > 210) continue; const k = clamp(d * .012, .17, .5), r = G.time * 2 + m.s; C.put(p.x, p.y, p.z, k, Math.cos(r), .7, Math.sin(r), 1.5, COL[m.W.stage], 1.9 * clamp((230 - d) / 90, 0, 1)); }
  }
  /** Where a thumb player should be looking: along the wall, or up it. */
  aim(P) { const W = P.st === 'wall' && P.box?.run; if (W) { if (W.stray) return null; return [W.yaw, W.side ? (W.up ? .42 : .06) : .95]; } if (!this.on) return null; if (P.st === 'ground') { const p = this.under(P); return p && p !== TOP ? [p.F.yaw, .06] : null; } return this.touch0 ? [this.touch0.yaw, this.touch0.side ? .04 : .8] : null; }
  goal() { const s = this.t; return this.on ? `Skywalls ${this.cp + 1} of ${PADS.length - 1}${this.clean ? `, ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : ''}` : ''; }
  markers() { const P = G.player.p, at = (x, y, z) => new V3(P.x + wrapD(x - P.x), y, P.z + wrapD(z - P.z)); if (this.on) { const p = PADS[this.cp + 1]; return [{ p: at(p.x, p.y, p.z), run: true, force: true, name: p === TOP ? 'The crown' : '' }]; } return []; }
  gate() { const P = G.player.p, x = 339, y = 122, z = 420, p = new V3(P.x + wrapD(x - P.x), y, P.z + wrapD(z - P.z)); return p.distanceTo(P) < 420 ? [{ p, run: true, name: 'Skywalls' }] : []; }
}
export const PAR = 95;
