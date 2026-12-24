// Thirteen weapons hidden in the city. None hits harder than another: each one changes how he looks, cuts and runs.
import * as T from 'three';
import { G, U, GLSL, TILE, clamp, lerp, damp, rand, wrapD } from './shared.js';
import { floorAt } from './world.js';
import { ICE, PETAL, HOT, TINT, TINT2 } from './fx.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { koiGeometry } from './wild.js';
import { IDLES } from './moves.js';
import { Sprites, Band, GLOW, FLAME, SNOW, PETALS, MIST, NOTE, FEATHER, PIXEL, DROP, WISP, SPARK, SHARD } from './sprites.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0), TAU = 6.28319, a = new V3(), b = new V3(), c = new V3(), sd = new V3(), dir = new V3(), N = new V3(), ft = new V3(), m4 = new T.Matrix4();

// ---------- shapes ----------
// aT: how close to the edge, how far along, and what it is made of (0 the blade itself, 1 grip, 2 light, 3 metal)
const paint = (g, part, edge = 0, along = .5) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) { A[i * 3] = edge; A[i * 3 + 1] = along; A[i * 3 + 2] = part; } g.setAttribute('aT', new T.BufferAttribute(A, 3)); return g; };
/** A blade along a path in the plane of the cut. at(t) gives [y, z], w(t) half its width, h(t) half its thickness. two: sharp on both sides. */
function blade({ n = 14, at, w, h = () => .0045, two = false }) {
  const pos = [], aT = [], sec = t => { const [y, z] = at(t), [y1, z1] = at(Math.min(1, t + .01)), [y0, z0] = at(Math.max(0, t - .01)); let ty = y1 - y0, tz = z1 - z0; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l; const W = w(t), H = h(t), P = (k, x, e) => [x, y - tz * k * W, z + ty * k * W, e]; return two ? [P(1, 0, 1), P(0, H, 0), P(-1, 0, 1), P(0, -H, 0)] : [P(1, 0, 1), P(-.45, H, .2), P(-1, 0, 0), P(-.45, -H, .2)]; };
  for (let k = 0; k < n; k++) { const A = sec(k / n), B = sec((k + 1) / n); for (let q = 0; q < 4; q++) { const r = (q + 1) % 4; for (const [v, t] of [[A[q], k], [A[r], k], [B[q], k + 1], [A[r], k], [B[r], k + 1], [B[q], k + 1]]) { pos.push(v[0], v[1], v[2]); aT.push(v[3], t / n, 0); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(aT, 3)); g.computeVertexNormals(); return g;
}
const tip = (t, k = .93) => t > k ? 1 - (t - k) / (1 - k) * .97 : 1, line = (z0, z1, bend = .05) => t => [-bend * Math.sin(t * 1.5) * t, z0 + (z1 - z0) * t];
const box = (x, y, z, px = 0, py = 0, pz = 0, part = 1, edge = 0) => paint(new T.BoxGeometry(x, y, z).translate(px, py, pz), part, edge), rod = (r0, r1, l, z, part = 1, seg = 7) => paint(new T.CylinderGeometry(r1, r0, l, seg).rotateX(Math.PI / 2).translate(0, 0, z), part), grip = (l = .27, z = 0) => box(.022, .032, l, 0, 0, z), disc = (r, z = .137, part = 3, seg = 8) => rod(r, r, .011, z, part, seg);
const tri = x => Math.abs(((x % 1) + 1) % 1 - .5) * 2, PX = .052;
const SHAPES = {
  edge: () => [blade({ at: line(.14, .98), w: t => .0165 * (1 - .15 * t) * tip(t) }), grip(), disc(.042, .137, 3, 6)],
  ember: () => [blade({ n: 26, at: line(.14, 1.04, .07), w: t => (.022 + .007 * Math.sin(t * 26)) * tip(t, .86), h: () => .006 }), grip(.29), disc(.05), ...[0, 1, 2, 3].map(i => paint(new T.ConeGeometry(.014, .075, 4).rotateX(i % 2 ? 0 : Math.PI).translate(0, (i % 2 ? 1 : -1) * .062, .137 + (i < 2 ? .012 : -.012)), 2))],
  frost: () => [blade({ n: 18, two: true, at: t => [.008 * Math.sin(t * 19), .15 + .93 * t], w: t => (.030 + .013 * tri(t * 4.5)) * tip(t, .80), h: t => .012 * (1.1 - t) + .002 }), grip(), ...[[.05, .06, .5], [-.05, .05, -.4], [.03, -.06, 2.4], [-.035, -.05, 3.7], [0, .075, 0]].map(([x, y, q]) => paint(new T.ConeGeometry(.016, .12, 4).rotateZ(q).translate(x * .8, y * .8, .15), 0, .6, .2))],
  storm: () => [blade({ n: 12, two: true, at: t => [(tri(t * 3 + .5) - .5) * .085 * (1 - t * .5), .14 + .94 * t], w: t => .021 * tip(t, .84), h: () => .006 }), grip(), box(.018, .16, .022, 0, 0, .14, 3), box(.012, .012, .10, 0, .078, .18, 2), box(.012, .012, .10, 0, -.078, .18, 2)],
  bloom: () => [blade({ at: line(.15, 1.02, .10), w: t => .0135 * tip(t, .88), h: () => .0036 }), grip(), ...Array.from({ length: 6 }, (_, i) => paint(new T.SphereGeometry(.030, 6, 4).scale(.62, 1, .22).translate(0, .036, 0).rotateZ(i / 6 * TAU).translate(0, 0, .142), 2)), paint(new T.SphereGeometry(.016, 6, 4).translate(0, 0, .146), 3), ...[0, 1].map(i => box(.004, .012, .16, .012 * (i ? 1 : -1), -.03, -.20, 2))],
  void: () => [blade({ n: 16, two: true, at: t => [0, .20 + 1.12 * t], w: t => (.066 + .012 * t) * tip(t, .82), h: () => .010 }), grip(.38, -.02), paint(new T.TorusGeometry(.085, .012, 6, 22).rotateY(Math.PI / 2).translate(0, 0, .20), 2), box(.030, .24, .035, 0, 0, .185, 3), disc(.030, -.215, 3)],
  prism: () => [paint(new T.CylinderGeometry(.040, .030, .66, 6, 1).rotateX(Math.PI / 2).translate(0, 0, .50), 0, .4, .4), paint(new T.ConeGeometry(.040, .20, 6).rotateX(Math.PI / 2).translate(0, 0, .93), 0, .8, .95), paint(new T.ConeGeometry(.030, .05, 6).rotateX(-Math.PI / 2).translate(0, 0, .145), 0, .5, 0), grip(.25, -.02), ...[0, 1, 2].map(i => paint(new T.OctahedronGeometry(.022).scale(.6, 1, 1.6).translate(0, .078, 0).rotateZ(i / 3 * TAU).translate(0, 0, .20), 0, .7, .3 * i))],
  tide: () => [blade({ n: 16, at: t => [-.16 * t * t + .02 * t, .14 + .84 * t], w: t => (.020 + .030 * Math.sin(t * 2.5) ** 2) * tip(t, .80), h: () => .005 }), grip(), disc(.048), paint(new T.TorusGeometry(.030, .006, 5, 12).rotateY(Math.PI / 2).translate(0, 0, -.165), 2)],
  moon: () => [rod(.013, .016, 1.72, .30), paint(new T.TorusGeometry(.03, .008, 5, 12).rotateY(Math.PI / 2).translate(0, .0, -.58), 2), box(.030, .06, .07, 0, 0, 1.12, 3), blade({ n: 16, at: t => { const q = -.25 + t * 1.75; return [-.02 - .62 * Math.sin(q), 1.14 - .62 * (1 - Math.cos(q)) * 1.02]; }, w: t => .058 * Math.sin(Math.min(1, t * 3 + .35) * 1.57) * (1 - t) ** .7 + .002, h: () => .007 }), paint(new T.ConeGeometry(.02, .13, 5).rotateX(Math.PI / 2).translate(0, 0, 1.22), 3)],
  quake: () => [rod(.017, .020, 1.02, .28), paint(new T.CylinderGeometry(.115, .115, .40, 8).translate(0, 0, .86), 0, .3, .5), ...[-1, 1].flatMap(s => [paint(new T.CylinderGeometry(s > 0 ? .10 : .125, s > 0 ? .125 : .10, .05, 8).translate(0, s * .215, .86), 3), paint(new T.CylinderGeometry(.075, .075, .012, 8).translate(0, s * .245, .86), 2)]), paint(new T.TorusGeometry(.118, .012, 5, 16).rotateX(Math.PI / 2).translate(0, 0, .86), 2), disc(.034, -.235, 3)],
  loud: () => { const s = new T.Shape(); s.moveTo(.055, .50); s.lineTo(.10, .62); s.lineTo(.27, 1.02); s.lineTo(.17, 1.06); s.lineTo(0, .84); s.lineTo(-.17, 1.06); s.lineTo(-.27, 1.02); s.lineTo(-.10, .62); s.lineTo(-.055, .50); s.closePath(); // drawn flat, then stood on its edge
    const body = new T.ExtrudeGeometry(s, { depth: .036, bevelEnabled: true, bevelSize: .010, bevelThickness: .008, bevelSegments: 1 }).translate(0, 0, -.018).applyMatrix4(m4.set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); return [paint(body, 0, .2, .5), box(.026, .046, .62, 0, 0, .22, 1), box(.024, .09, .15, 0, .012, -.16, 0, .9), ...[-2.5, -1.5, -.5, .5, 1.5, 2.5].map(i => box(.003, .003, .93, .030, i * .0085, .35, 2)), box(.012, .075, .022, .028, 0, .66, 2), box(.012, .075, .022, .028, 0, .74, 2), ...[0, 1, 2].flatMap(i => [-1, 1].map(k => box(.012, .022, .012, 0, k * .06 + .012, -.12 - i * .035, 3)))]; },
  zero: () => { const o = [], put = (y, z, part, e) => o.push(paint(new T.BoxGeometry(PX * .9, PX * .96, PX * .96).translate(0, y * PX, z * PX), part, e, (z + 3) / 20)); for (let z = 4; z < 19; z++) for (let y = -1; y <= 1; y++) if (z < 18 || !y) put(y, z, 0, y ? 1 : .2); for (let y = -4; y <= 4; y++) if (y) put(y, 3, 0, .5); put(0, 3, 2); for (const y of [-4, 4]) put(y, 4, 0, .8); for (let z = -3; z < 3; z++) put(0, z, 1, 0); put(0, -4, 2); return o; },
  crown: () => [blade({ at: line(.14, 1.06), w: t => .021 * tip(t, .88), h: () => .0055 }), grip(.30), disc(.040, .137, 2, 12), ...[-1, 1].flatMap(s => [0, 1, 2].map(i => paint(new T.ConeGeometry(.013 - i * .002, .19 - i * .035, 4).scale(.6, 1, 1).rotateX(-s * (.75 - i * .42) + (s < 0 ? Math.PI : 0)).translate(0, s * (.075 + i * .012), .175 - i * .035), 0, .9, .5)))],
};

const VS = /* glsl */`attribute vec3 aT; varying vec3 vN,vW,vP,vT; uniform int uStyle; ${GLSL}
void main(){ vP=position; vT=aT; vec3 p=position; if(uStyle==7&&aT.z<.5) p.y+=sin(p.z*22.-uTime*9.)*.007; if(uStyle==11){ float g=step(.93,h21(vec2(floor(p.z*19.),floor(uTime*8.)))); p.y+=g*.05; } vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FS = /* glsl */`varying vec3 vN,vW,vP,vT; uniform int uStyle; uniform vec3 uC,uD; uniform float uGlow; ${GLSL}
vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); }
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 V=normalize(vW-uCam), rf=reflect(V,n), base=vec3(.10), em=vec3(0.); float nv=max(dot(-V,n),0.), fr=pow(1.-nv,3.), ed=vT.x, al=vT.y, refl=1.2, spec=1.6, gl=.55+uGlow*1.9; int pt=int(vT.z+.5);
  if(pt==1){ base=vec3(.014,.012,.015); refl=.35; spec=.5; float w=abs(fract(vP.z*26.+vP.y*9.)-.5); base+=uC*.05*step(.38,w); }
  else if(pt==2){ base=uC*.1; em=uC*(1.1+uGlow*1.2); refl=.2; if(uStyle==6) em=hue(vP.z*2.+uTime*.2)*1.2; if(uStyle==10) em=mix(uC,uD,step(0.,sin(uTime*34.+vP.y*300.)))*1.3; }
  else if(pt==3){ base=mix(vec3(.16),uC,.22); refl=1.; }
  else if(uStyle==1){ float q=vnoise(vec2(al*11.-uTime*2.6,vP.y*34.+uTime*.7)), h=clamp(ed*.55+q*.85-.12+uGlow*.2,0.,1.); base=vec3(.018,.012,.010); refl=.4*(1.-h); em=mix(vec3(.85,.07,.01),mix(uC,vec3(1.7,1.15,.45),smoothstep(.55,1.,h)),smoothstep(.15,.6,h))*smoothstep(.12,.7,h)*1.9; }
  else if(uStyle==2){ float q=abs(vnoise(vP.zy*vec2(21.,34.)+vP.x*60.)-.5); base=vec3(.34,.46,.56); refl=1.7; spec=3.; em=uC*(.12+fr*.9+ed*.38*gl)+vec3(.9,1.,1.1)*smoothstep(.05,.0,q)*.5; }
  else if(uStyle==3){ float k=floor(uTime*20.), q=abs(vnoise(vec2(al*13.+k*3.7,vP.y*42.+k))-.5); base=vec3(.05,.055,.075); refl=1.4; em=uC*(smoothstep(.085,.0,q)*2.4+smoothstep(.6,1.,ed)*.7*gl)+uD*smoothstep(.03,.0,q)*1.5; }
  else if(uStyle==4){ float q=vnoise(vec2(al*16.,vP.y*60.)); base=vec3(.42,.24,.30); em=mix(uC,uD,al*.8+q*.3)*(smoothstep(.4,1.,ed)*.8*gl+.16); }
  else if(uStyle==5){ base=vec3(0.); refl=.10; spec=.3; float st=step(.984,h21(floor(vP.yz*85.)))*(.4+.6*sin(uTime*3.+vP.z*70.)); em=uC*smoothstep(.62,1.,ed)*(1.2+uGlow)+uD*pow(ed,7.)*1.6*(.7+.3*sin(uTime*5.-al*9.))+vec3(.8,.75,1.)*st; }
  else if(uStyle==6){ base=vec3(.16); refl=2.; spec=3.; em=hue(dot(V,n)*1.1+al*.9+uTime*.10)*(.34+.8*fr+uGlow*.35); }
  else if(uStyle==7){ float q=vnoise(vec2(al*9.-uTime*2.4,vP.y*30.)), w=abs(q-.5); base=uC*.16; refl=1.5; em=uC*(.20+.35*q+ed*.35*gl)+vec3(.75,1.,1.)*(smoothstep(.07,.0,w)*.45+smoothstep(.75,1.,ed+q*.2)*.6); }
  else if(uStyle==8){ base=vec3(.40,.43,.42)*(.7+.5*vnoise(vP.zy*30.)); refl=.9; em=uC*(smoothstep(.55,1.,ed)*.75*gl+fr*.22); }
  else if(uStyle==9){ float q=vnoise(vP.zy*17.+vP.x*13.), w=abs(vnoise(vP.yz*13.+vP.x*9.+4.)-.5); base=vec3(.10,.085,.08)*(.5+q); refl=.25; spec=.4; em=uC*smoothstep(.055,.0,w)*(1.1+uGlow*2.4)+uD*smoothstep(.13,.0,w)*.45; }
  else if(uStyle==10){ float g=smoothstep(.5,1.05,vP.z); base=mix(uC,uD,g)*.42; refl=1.6; spec=3.; em=mix(uC,uD,g)*(.10+fr*.6+uGlow*.25); }
  else if(uStyle==11){ vec2 q=floor(vP.yz*19.2+.5); float h=h21(q+floor(uTime*3.)*.71), e=max(abs(fract(vP.y*19.2+.5)-.5),abs(fract(vP.z*19.2+.5)-.5)); vec3 k=h<.34?uC:h<.68?uD:vec3(1.,.90,.25); base=k*.10; refl=.1; em=k*(.35+.55*step(.36,e)+ed*.25+uGlow*.4); }
  else if(uStyle==12){ base=vec3(.52,.33,.09); refl=1.9; spec=3.; em=uC*(smoothstep(.5,1.,ed)*.85*gl+.07); }
  else { em=mix(uC,vec3(1.,.62,.20),0.)*(smoothstep(.55,1.,ed)*(.55+uGlow*2.6)+uGlow*.35); }
  float key=smoothstep(-.12,.55,dot(n,uSun)); vec3 col=base*(uSunC*key*1.6+fill(n)*1.8+vec3(.03))+skyLite(rf)*(.06+.94*pow(1.-nv,4.))*refl*1.7+uSunC*pow(max(dot(rf,uSun),0.),70.)*spec*.55;
  if(uLight.w>0.){ vec3 l=uLight.xyz-vW; float q=dot(l,l); col+=(base+.04)*vec3(.7,.9,1.)*uLight.w*max(dot(n,l)/sqrt(q),0.)/(1.+q*.25)*2.; }
  gl_FragColor=vec4(fogged(col+em,vW),1.); }`;

// ---------- the list ----------
/** hold: where the trail of a cut starts and ends on the weapon. hum: how its cuts sound. */
export const WEAPONS = [
  { id: 'edge', name: 'Quiet Edge', line: 'Your own blade. Cold light, no fuss.', c: ICE, c2: PETAL, st: 0 },
  { id: 'ember', name: 'Ember', line: 'A katana that never stopped burning.', c: [1, .40, .08], c2: [1, .66, .20], st: 1, at: [350.5, 430.5], s: ['fire', 1] },
  { id: 'frost', name: 'Winterbite', line: 'Cut from a frozen river. The ground freezes with you.', c: [.50, .84, 1], c2: [.86, .96, 1], st: 2, at: [358, 372], s: ['ice', 1] },
  { id: 'storm', name: 'Stormcall', line: 'It hums before it rains. Lightning runs along.', c: [.50, .62, 1], c2: [1, .95, .62], st: 3, at: [680, 200], s: ['spark', 1] },
  { id: 'bloom', name: 'Petalfall', line: 'Wherever it goes, it is spring.', c: [1, .46, .66], c2: [1, .78, .86], st: 4, at: [280, 268], s: ['soft', 1] },
  { id: 'void', name: 'Eventide', line: 'Light goes in. It does not come out.', c: [.56, .22, 1], c2: [1, .45, .16], st: 5, at: [440, 456], hold: [.35, 1.30], s: ['deep', .8] },
  { id: 'prism', name: 'Prism', line: 'White light, taken apart.', c: [.95, .85, 1], c2: [.55, 1, .85], st: 6, at: [440, 600], s: ['glass', 1] },
  { id: 'tide', name: 'Tidebound', line: 'Two koi live in the blade. They like to run.', c: [.16, .72, 1], c2: [.62, 1, .95], st: 7, at: [330, 631.5], s: ['water', 1] },
  { id: 'moon', name: 'Hollow Moon', line: 'A scythe. With it you never run alone.', c: [.74, 1, .88], c2: [.42, .86, .70], st: 8, at: [760, 680], hold: [.95, 1.12, -.05, -.62], s: ['soft', .75] },
  { id: 'quake', name: 'Groundswell', line: 'A hammer. The ground remembers every step.', c: [1, .55, .16], c2: [1, .24, .08], st: 9, at: [796.5, 440], hold: [.62, 1.0], s: ['heavy', .7] },
  { id: 'loud', name: 'Loud One', line: 'Six strings, one very sharp edge.', c: [1, .22, .62], c2: [.18, .90, 1], st: 10, at: [200, 680], hold: [.5, 1.06], s: ['chord', 1] },
  { id: 'zero', name: 'Zero', line: 'Somebody forgot to render it.', c: [1, .20, .82], c2: [.16, .92, 1], st: 11, at: [680, 840], s: ['bit', 1] },
  { id: 'crown', name: 'Crownlight', line: 'It waited at the top. It gives you wings.', c: [1, .74, .30], c2: [1, .92, .70], st: 12, top: true, s: ['glass', .8] },
];
const NONE = [0, 0, 0], geos = {}, geoOf = id => geos[id] ||= mergeGeometries(SHAPES[id]());
const near = (q, p, o) => o.set(p.x + wrapD(q.x - p.x), q.y, p.z + wrapD(q.z - p.z));

/** Lightning: a few broken lines that jump to somewhere new many times a second. */
class Bolts {
  constructor(scene, max = 9, seg = 7) {
    this.max = max; this.seg = seg; this.L = []; const n = max * seg * 4, g = this.g = new T.BufferGeometry(), idx = []; this.pos = new Float32Array(n * 3); this.al = new Float32Array(n * 2); for (let i = 0; i < max * seg; i++) { const k = i * 4; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setIndex(idx); g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aA', new T.BufferAttribute(this.al, 2).setUsage(T.DynamicDrawUsage)); this.u = { uC: { value: new V3(.6, .7, 1) } };
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: this.u, vertexShader: `attribute vec2 aA; varying vec2 vA; void main(){ vA=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vA; uniform vec3 uC; void main(){ float m=1.-abs(vA.x); gl_FragColor=vec4((uC*pow(m,1.8)*1.2+vec3(1.3)*pow(m,9.))*vA.y,1.); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** from and to are world points; to may move along with him. */
  add(from, to, w = .16, life = .16) { if (this.L.length >= this.max) this.L.shift(); this.L.push({ a: from.clone(), b: to.clone(), w, t: 0, T: life, j: null, jt: 0 }); }
  update(dt, v) {
    let k = 0; this.L = this.L.filter(q => (q.t += dt) < q.T); this.mesh.visible = this.L.length > 0; if (!this.L.length) return; const e = G.camPos, S = this.seg;
    for (const q of this.L) { q.a.addScaledVector(v, dt); if ((q.jt -= dt) <= 0) { q.jt = .035; const l = q.a.distanceTo(q.b) * .13; q.j = Array.from({ length: S + 1 }, (_, i) => i && i < S ? new V3(rand(-l, l), rand(-l, l), rand(-l, l)) : new V3()); } const al = (1 - q.t / q.T) * rand(.6, 1.1); let p0 = null;
      for (let i = 0; i <= S; i++) { const p1 = new V3().lerpVectors(q.a, q.b, i / S).add(q.j[i]); if (p0) { a.copy(p1).sub(p0); b.copy(e).sub(p0); c.crossVectors(a, b).normalize().multiplyScalar(q.w * (1 - .5 * i / S)); for (const [p, s] of [[p0, -1], [p0, 1], [p1, -1], [p1, 1]]) { this.pos[k * 3] = p.x + c.x * s; this.pos[k * 3 + 1] = p.y + c.y * s; this.pos[k * 3 + 2] = p.z + c.z * s; this.al[k * 2] = s; this.al[k * 2 + 1] = al; k++; } } p0 = p1; } }
    this.g.setDrawRange(0, k / 4 * 6); this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true;
  }
}

/** Wings of light for the last weapon: two fans of feathers that open when he is fast. */
class Wings {
  constructor(scene) {
    const F = 11, pos = [], A = [], idx = []; for (const s of [-1, 1]) for (let i = 0; i < F; i++) { const k = pos.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { pos.push(x, y, 0); A.push(s, i / (F - 1), x, y); } idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new T.Float32BufferAttribute(A, 4)); g.setIndex(idx); this.u = { uOpen: { value: 0 }, uFlap: { value: 0 }, uTime: U.uTime, uC: { value: new V3(1, .74, .3) } };
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: this.u, vertexShader: `attribute vec4 aW; varying vec3 vQ; uniform float uOpen,uFlap,uTime;
      void main(){ float s=aW.x, i=aW.y, len=mix(1.55,.55,i)*(.35+.65*uOpen), sp=mix(.55,-1.05,i)*uOpen+mix(-1.45,-1.5,i)*(1.-uOpen)+uFlap*(1.-i*.5)+sin(uTime*2.+i*4.)*.03; vec2 d=vec2(cos(sp),sin(sp)), t=vec2(-d.y,d.x); vec2 p=vec2(.10,.05)+d*(.10+.30*(1.-i)*uOpen)+d*aW.w*len+t*aW.z*.085*sin(min(aW.w*1.15+.12,1.)*3.0+.05)*(1.4-.5*i); vQ=vec3(aW.z,aW.w,i);
      vec3 q=vec3(p.x*s, p.y, -.16-.28*p.x*(1.-uOpen*.55)-aW.w*.12); gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.); }`, fragmentShader: `varying vec3 vQ; uniform vec3 uC; uniform float uOpen,uTime; void main(){ float m=1.-abs(vQ.x), rib=.6+.4*smoothstep(.2,.8,abs(fract(vQ.y*9.+abs(vQ.x)*1.2)-.5)*2.); float a=(pow(m,.6)*.42*rib+smoothstep(.16,.0,abs(vQ.x))*.5)*mix(1.,.35,vQ.y)*(.25+.75*uOpen); gl_FragColor=vec4(mix(vec3(1.15,1.05,.9),uC,smoothstep(.0,.55,vQ.y))*a,1.); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; scene.add(this.mesh); this.o = 0; this.fl = 0;
  }
  update(dt, P, on) {
    this.mesh.visible = on; if (!on) return; const s = P.speed, up = P.v.y; this.o = damp(this.o, P.st === 'air' || s > 13 ? 1 : .10, 6, dt); this.fl += dt * (P.st === 'air' && up > 0 ? 17 : s > 13 ? 7 : 2); this.u.uOpen.value = this.o; this.u.uFlap.value = Math.sin(this.fl) * (P.st === 'air' ? .42 : .14) * this.o; const B = P.rig.bones.spine003; this.mesh.position.setFromMatrixPosition(B.matrixWorld); if (P.mo.pose.che) this.mesh.quaternion.copy(P.mo.pose.che); else this.mesh.quaternion.copy(P.rig.root.quaternion); this.mesh.scale.setScalar(1.05);
  }
}

export class Weapons {
  constructor(scene, P) {
    G.arms = this; this.P = P; this.spr = new Sprites(scene); this.bands = [0, 1, 2].map(() => new Band(scene)); this.bolts = new Bolts(scene); this.wings = new Wings(scene); this.t = {}; this.found = new Set(['edge']); this.i = 0; this.near = null; this.q = 0; this.beat = 0; this.run = 0;
    const mat = (share) => new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uStyle: { value: 0 }, uC: { value: new V3() }, uD: { value: new V3() }, uGlow: share || { value: .3 } } }); this.mat = mat(P.rig.glow); this.geo = geoOf('edge');
    this.held = [P.rig.sword, P.rig.swordL, P.arts.disc].map(g => { g.clear(); const m = new T.Mesh(this.geo, this.mat); m.frustumCulled = false; g.add(m); g.blade = m; return m; });
    this.koi = [0, 1].map(i => { const m = new T.Mesh(koiGeometry(), P.arts.koi[i].m.material.clone()); m.material.uniforms = { ...U, uPh: { value: i * 2 }, uA: { value: 1.1 } }; m.frustumCulled = false; m.visible = false; m.scale.setScalar(.62); scene.add(m); return m; });
    // where they wait
    this.spots = WEAPONS.map((W, i) => ({ W, i, x: 0, y: 0, z: 0, got: false })).filter(s => s.W.at || s.W.top); this.show = [0, 1, 2].map(() => { const m = new T.Mesh(this.geo, mat()); m.frustumCulled = false; m.visible = false; m.scale.setScalar(2.1); scene.add(m); return m; }); this.equip(0, true);
  }
  get now() { return WEAPONS[this.i]; }
  /** Puts every weapon on the ground of its place, once the whole city stands. */
  place(top) { for (const s of this.spots) { if (s.W.top) { s.x = top.x + 8; s.y = top.y; s.z = top.z + 2; } else { [s.x, s.z] = s.W.at; s.y = floorAt(s.x, s.z); } } }
  equip(i, quiet) {
    const W = WEAPONS[i], P = this.P; this.i = i; this.geo = geoOf(W.id); const u = this.mat.uniforms; u.uStyle.value = W.st; u.uC.value.set(...W.c); u.uD.value.set(...W.c2); for (const m of this.held) m.geometry = this.geo; const H = W.hold || [.14, .98]; this.hold = [H[0], H[1], H[2] || 0, H[3] ?? -.03];
    for (let k = 0; k < 3; k++) { TINT[k] = W.c[k]; TINT2[k] = W.c2[k]; } U.uTint.value.set(...W.c); G.fx.blade.u.uC.value.set(...W.c); P.scrape.u.uC.value.set(W.c[0] * .55, W.c[1] * .7, W.c[2] * .8); for (const B of this.bands) B.P.length = 0; this.koi.forEach(k => k.visible = false); const L = LOOK[W.id]; L?.bands?.forEach((l, k) => this.bands[k].look(...l)); this.bolts.u.uC.value.set(...W.c); if (quiet) return; this.sound(1.1); P.rig.glow.value = 2.2; this.puff(P.p, 26, 7); G.fx.ring(P.p.clone(), UP, 4, W.c, .45); G.fx.light(P.p, 6, .3);
  }
  /** Next of the ones he has found. */
  swap(d = 1) { const L = WEAPONS.map((W, i) => i).filter(i => this.found.has(WEAPONS[i].id)); if (L.length < 2) { G.toast('Find more weapons in the city', 1.8); return; } const k = (L.indexOf(this.i) + d + L.length) % L.length; this.equip(L[k]); G.callout?.(this.now.name); G.save(); }
  take(s) { const W = s.W, first = !this.found.has(W.id), P = this.P; this.found.add(W.id); this.equip(s.i); this.near = null; const p = near(s, P.p, a).clone(); p.y += 1.4; this.puff(p, 40, 9); G.fx.ring(p.clone().setY(s.y + .1), UP, 9, W.c, .8); G.fx.ring(p, UP, 5, W.c2, .5); G.fx.light(p, 10, .5); G.fx.burst(p, 40, 10, W.c, { life: 1.1, g: 4 }); if (first) { G.snd.found(); G.banner(W.name, W.line, 3.6); } else G.callout?.(W.name); if (P.st === 'ground' && P.speed < 3) { P.mo.next_ = IDLES.find(I => I.n === 'inspect'); P.mo.T.idle = .1; } if (first && this.count === 3) setTimeout(() => G.toast(G.inp?.thumbs ? 'Tap the weapon at the top left to change it.' : `Press ${G.inp?.label('swap') || 'X'} to change weapons.`, 4.5), 4200); if (first && this.count === WEAPONS.length) setTimeout(() => G.toast('Every weapon found.', 4), 4200); G.save(); }
  get count() { return this.found.size; }
  prompt() { return this.near ? `Take ${this.near.W.name}` : ''; }
  save() { return { have: [...this.found], now: this.now.id }; }
  restore(d) { if (!d) return; for (const id of d.have || []) if (WEAPONS.some(W => W.id === id)) this.found.add(id); const i = WEAPONS.findIndex(W => W.id === d.now); if (i > 0 && this.found.has(d.now)) this.equip(i, true); }
  sound(v = 1) { const [n, r] = this.now.s || ['', 1]; if (n) G.snd.weapon?.(n, v, r); }
  /** The nearest one he has not got yet is marked, wherever he is. */
  markers() { const P = this.P.p; let k = null, bd = 190; for (const s of this.spots) if (!this.found.has(s.W.id)) { const d = near(s, P, a).distanceTo(P); if (d < bd) { bd = d; k = s; } } return k ? [{ p: near(k, P, new V3()).setY(k.y + 1), arm: true, name: k.W.name }] : []; }

  // ---------- cuts ----------
  /** A cloud of what the weapon is made of. */
  puff(p, n, v, o = {}) { const L = LOOK[this.now.id]; if (!L) return; n = Math.ceil(n * (G.q?.fx ?? 1)); for (let i = 0; i < n; i++) { const q = rand(TAU), u = rand(-1, 1), s = Math.sqrt(1 - u * u), w = v * rand(.3, 1); L.bit(this, p, Math.cos(q) * s * w + (o.x || 0), u * w + 1 + (o.y || 0), Math.sin(q) * s * w + (o.z || 0), rand(.7, 1.2) * (o.s || 1)); } }
  /** Along the edge of every cut. */
  cut(P, S) { const L = LOOK[this.now.id]; this.sound(S.spin ? 1 : .75); if (!L) return; const n = Math.ceil((S.spin ? 16 : 10) * (G.q?.fx ?? 1)), cr = Math.cos(S.roll), sr = Math.sin(S.roll), l = a.crossVectors(P.up, P.fwd).normalize().clone(), r = S.spin ? 2.4 : 1.9; for (let i = 0; i < n; i++) { const t = (S.spin ? rand(-3, 3) : rand(-1.2, 1.2)), x = Math.sin(t), z = Math.cos(t), p = b.copy(P.p).addScaledVector(l, x * cr * r).addScaledVector(P.up, .25 + x * sr * r).addScaledVector(P.fwd, z * r); L.bit(this, p, P.fwd.x * 5 + l.x * z * 4 * S.dir, 1.2, P.fwd.z * 5 + l.z * z * 4 * S.dir, 1); } L.cut?.(this, P, S); }
  hit(e, d) { this.puff(e.center, 12, 7, { x: d.x * 5, z: d.z * 5 }); LOOK[this.now.id]?.hit?.(this, e); }
  kill(e) { if (e?.center) { this.puff(e.center, 22, 9); LOOK[this.now.id]?.hit?.(this, e); } }

  every(k, dt, s) { this.t[k] = (this.t[k] ?? 0) - dt; if (this.t[k] > 0) return false; this.t[k] = Math.max(0, this.t[k] + s); return true; }
  rate(k, dt, n) { const v = (this.t[k] || 0) + dt * n * (G.q?.fx ?? 1); this.t[k] = v % 1; return Math.min(12, Math.floor(v)); }
  update(dt, wdt) {
    const P = this.P, W = this.now, L = LOOK[W.id], s = P.speed, ride = !!G.cars?.ride, fast = !ride && !P.dead && s > 12.5; this.run = damp(this.run, fast ? 1 : 0, fast ? 9 : 6, dt);
    // which way things lie under his feet
    N.copy(P.st === 'wall' ? P.wn : UP); dir.copy(P.v); if (dir.lengthSq() < .01) dir.copy(P.fwd); dir.normalize(); sd.crossVectors(dir, N); if (sd.lengthSq() < .01) sd.set(1, 0, 0); sd.normalize(); ft.copy(P.feet()).addScaledVector(N, .05);
    if (L && !ride && !P.dead) { if (fast) L.run?.(this, dt, P, s); if (this.held[0].parent.visible || this.held[1].parent.visible) { const n = this.rate('idle', dt, (L.idle ?? 9) * (P.atk ? 3 : 1)); for (let i = 0; i < n; i++) { const p = P.tip(rand(.1, 1)); L.bit(this, p, P.v.x * .55 + rand(-.4, .4), P.v.y * .5 + rand(.1, .9), P.v.z * .55 + rand(-.4, .4), .55); } } }
    if (!fast) for (const B of this.bands) B.cut(); L?.each?.(this, dt, P, fast); this.wings.update(dt, P, W.id === 'crown' && !ride && !P.dead && P.rig.root.visible);
    // the ones that wait in the city
    const C = G.camPos; this.near = null; let k = 0; const L2 = this.spots.filter(q => q.i !== this.i && (!q.W.top || !G.climb?.away)).map(q => [near(q, C, a).distanceTo(C), q]).filter(q => q[0] < 230).sort((x, y) => x[0] - y[0]).slice(0, 3); this.vis = L2;
    for (const [d, q] of L2) { const m = this.show[k++], u = m.material.uniforms, w = q.W; near(q, C, m.position); const base = q.y; m.position.y = base + 2.05 + Math.sin(G.time * 1.5 + q.i) * .12; m.visible = true; m.geometry = geoOf(w.id); u.uStyle.value = w.st; u.uC.value.set(...w.c); u.uD.value.set(...w.c2); u.uGlow.value = .35 + .2 * Math.sin(G.time * 2.2); const mid = ((w.hold?.[0] ?? .1) + (w.hold?.[1] ?? 1)) * .42; m.rotation.set(-1.05, G.time * .8 + q.i, 0, 'YXZ'); a.set(0, 0, -mid * 2.1).applyQuaternion(m.quaternion); m.position.add(a);
      if (d < 60) { const n = this.rate('s' + q.i, wdt, 11); for (let i = 0; i < n; i++) { a.set(0, 0, rand(.15, 1)).applyMatrix4(m.matrixWorld); LOOK[w.id]?.bit(this, a, rand(-.4, .4), rand(.2, 1.1), rand(-.4, .4), .9, w); } }
      if (d < 200 && this.every('r' + q.i, wdt, 1.4)) { a.set(m.position.x, base + .12, m.position.z); near(q, C, a); a.y = base + .12; G.fx.ring(a, UP, 3.2, w.c, 1.5); }
      near(q, P.p, a); if (!ride && !P.dead && P.st !== 'fly' && Math.hypot(a.x - P.p.x, a.z - P.p.z) < 4.2 && Math.abs(a.y + .9 - P.p.y) < 3) this.near = q; }
    for (; k < 3; k++) this.show[k].visible = false; for (const B of this.bands) B.update(dt); this.bolts.update(dt, fast ? P.v : NONE3); this.spr.update(dt, P);
  }
  draw(C) { for (const [d, q] of this.vis || []) { const w = q.W, p = near(q, G.camPos, a); C.put(p.x, p.y + 30, p.z, .05 + d * .0011, 0, 1, 0, 60 / (.05 + d * .0011), w.c, .42 * clamp(d / 30, .25, 1)); for (let i = 0; i < 3; i++) { const r = G.time * .9 + i * 2.094 + q.i; C.put(p.x + Math.cos(r) * 1.15, p.y + .16, p.z + Math.sin(r) * 1.15, .055, -Math.sin(r), 0, Math.cos(r), 12, w.c, 1.5); } } }
}
const NONE3 = new V3();

// ---------- what each one does ----------
// bit: one small piece of it. run: every frame while he is fast. bands: the look of the three bands of light.
const ang = () => rand(TAU), hues = [[1, .25, .3], [1, .6, .2], [1, .95, .35], [.35, 1, .5], [.3, .65, 1], [.72, .4, 1]];
const back = (P, k, y = 0) => new V3().copy(P.p).addScaledVector(dir, -k).addScaledVector(P.up, y);
const LOOK = {
  edge: { bands: [[0, [.34, .62, .85], ICE, .42]], idle: 0, bit: (A, p, x, y, z, s) => A.spr.add(SPARK, p.x, p.y, p.z, x, y, z, .10 * s, .4, ICE), run(A, dt, P) { const t = P.tip(1); A.bands[0].push(P.tip(.80), t, .3); } },
  ember: { bands: [[1, [.85, .30, .05], 0, .8], [1, [.85, .30, .05], 0, .8], [1, [.70, .22, .03], 0, .32]], idle: 24,
    bit: (A, p, x, y, z, s) => A.spr.add(FLAME, p.x, p.y, p.z, x * .7, y + 1.1, z * .7, .20 * s, rand(.28, .55), [.80, .30, .06], { e: .06, tall: 1.7, g: -5, d: 2.2, axis: null, i: .85, dark: .25 }),
    run(A, dt, P, s) { const [L, R, B] = A.bands; for (const [Q, k] of [[L, .34], [R, -.34]]) Q.push(a.copy(ft).addScaledVector(sd, k + .26), b.copy(ft).addScaledVector(sd, k - .26)); B.push(back(P, .34, -.10), back(P, .46, .62), .3);
      for (let i = A.rate('f', dt, 58); i--;) { const k = rand(-.75, .75); a.copy(ft).addScaledVector(sd, k).addScaledVector(dir, rand(-.5, 1.6)); A.spr.add(FLAME, a.x, a.y, a.z, P.v.x * .52, P.v.y * .5 + 0, P.v.z * .52, rand(.20, .42), rand(.26, .46), [.72, .26, .05], { dark: .35, e: .10, tall: 1.8, axis: [N.x * 1 - dir.x * .5, N.y - dir.y * .5, N.z - dir.z * .5], d: 2.4, i: .8 }); }
      for (let i = A.rate('e', dt, 20); i--;) G.fx.part(a.copy(ft).addScaledVector(sd, rand(-.6, .6)), P.v.x * .5 + rand(-3, 3), rand(2, 7), P.v.z * .5 + rand(-3, 3), rand(.02, .05), rand(.4, .9), [1, .55, .16], { g: -2, k: 2.6 }); },
    hit(A, e) { for (let i = 0; i < 8; i++) A.spr.add(FLAME, e.center.x + rand(-.5, .5), e.center.y + rand(-.8, .5), e.center.z + rand(-.5, .5), 0, 1.5, 0, rand(.4, .8), rand(.4, .8), [1, .4, .1], { tall: 1.8, g: -4, axis: [0, 1, 0], late: i * .02 }); } },
  frost: { bands: [[2, [.45, .80, 1], 0, 1.6], [0, [.45, .80, 1], 0, .5]], idle: 12,
    bit: (A, p, x, y, z, s) => Math.random() < .55 ? A.spr.add(SNOW, p.x, p.y, p.z, x * .5, y * .4, z * .5, .10 * s, rand(.6, 1.2), [.75, .93, 1], { g: 1.2, spin: rand(-2, 2), d: 2 }) : A.spr.add(MIST, p.x, p.y, p.z, x * .4, -.3, z * .4, .20 * s, rand(.5, .9), [.30, .46, .55], { e: .5 * s, d: 2.4, dark: .16 }),
    run(A, dt, P, s) { A.bands[0].push(a.copy(ft).addScaledVector(sd, 1.05), b.copy(ft).addScaledVector(sd, -1.05)); A.bands[1].push(P.tip(.6), P.tip(1), .3);
      for (let i = A.rate('f', dt, 34); i--;) { const k = (Math.random() < .5 ? -1 : 1) * rand(.55, 1.7), h = rand(.5, 1.15); a.copy(ft).addScaledVector(sd, k).addScaledVector(dir, rand(1, 5) * clamp(s / 30, .4, 1.4)); if (P.st === 'air') a.addScaledVector(UP, rand(-.6, 1)); A.spr.add(SHARD, a.x + N.x * h * .5, a.y + N.y * h * .5, a.z + N.z * h * .5, P.st === 'air' ? P.v.x * .8 : 0, 0, P.st === 'air' ? P.v.z * .8 : 0, h * .30, rand(.45, .8), [.62, .88, 1.05], { e: h * .36, tall: 2.3, axis: [N.x + sd.x * k * .3, N.y + sd.y * k * .3, N.z + sd.z * k * .3], dark: .5, d: 0 }); }
      for (let i = A.rate('m', dt, 16); i--;) { a.copy(ft).addScaledVector(sd, rand(-.8, .8)); A.spr.add(MIST, a.x, a.y + .15, a.z, P.v.x * .5, .4, P.v.z * .5, .3, .6, [.32, .46, .54], { e: .95, dark: .2, d: 2 }); } for (let i = A.rate('w', dt, 14); i--;) { a.copy(P.p).addScaledVector(sd, rand(-1.2, 1.2)).addScaledVector(P.up, rand(-.6, 1.2)); A.spr.add(SNOW, a.x, a.y, a.z, P.v.x * .72, 0, P.v.z * .72, rand(.06, .13), .8, [.8, .95, 1], { spin: rand(-3, 3), g: 1.5 }); } },
    hit(A, e) { for (let i = 0; i < 9; i++) { const q = i * .7, r = rand(.3, .9); A.spr.add(SHARD, e.center.x + Math.cos(q) * r, e.center.y - .4, e.center.z + Math.sin(q) * r, 0, 0, 0, .1, .8, [.65, .9, 1.1], { e: .5, tall: 2.2, axis: [Math.cos(q) * .5, 1, Math.sin(q) * .5], dark: .5, d: 0, late: i * .012 }); } } },
  storm: { bands: [[0, [.40, .52, 1], 0, .35]], idle: 10,
    bit: (A, p, x, y, z, s) => A.spr.add(SPARK, p.x, p.y, p.z, x * 2, y, z * 2, .16 * s, rand(.08, .2), [.7, .8, 1.3], { i: 1.3 }),
    each(A, dt, P, fast) { if (P.dead || G.cars?.ride) return; if (A.every('z', dt, fast ? .30 : .5)) A.bolts.add(P.tip(.15), P.tip(1), .05, .14); },
    run(A, dt, P, s) { A.bands[0].push(P.tip(.7), P.tip(1), .3); if (A.every('b', dt, .075)) { const k = (Math.random() < .5 ? -1 : 1) * rand(1.2, 4); b.copy(ft).addScaledVector(sd, k).addScaledVector(dir, rand(1.5, 7)); if (P.st === 'air') b.addScaledVector(UP, rand(-2, 2)); A.bolts.add(back(P, 0, rand(-.2, .8)), b, .13, .17); A.spr.add(SPARK, b.x, b.y + .1, b.z, 0, 0, 0, .75, .18, [.7, .8, 1.2], { i: 1.2 }); if (Math.random() < .5) G.fx.sparks(b, UP, 3, [.75, .85, 1.2]); } if (A.every('g', dt, .11)) G.fx.ghost([.45, .6, 1.2], .22); if (A.every('s', dt, .9)) G.snd.weapon?.('spark', .25, 1.3); },
    cut(A, P, S) { for (let i = 0; i < 3; i++) { b.copy(P.p).addScaledVector(P.fwd, rand(3, 6)).addScaledVector(sd, rand(-3, 3)).setY(P.p.y + rand(-.8, 1.4)); A.bolts.add(P.tip(1), b, .16, .2); } }, hit(A, e) { for (let i = 0; i < 2; i++) A.bolts.add(b.set(e.center.x + rand(-2, 2), e.center.y + 13, e.center.z + rand(-2, 2)), e.center, .3, .24); G.fx.light(e.center, 8, .15); } },
  bloom: { bands: [[0, [1, .42, .60], 0, .65]], idle: 14,
    bit: (A, p, x, y, z, s) => A.spr.add(PETALS, p.x, p.y, p.z, x + rand(-.6, .6), y, z + rand(-.6, .6), rand(.06, .12) * s, rand(.9, 1.7), Math.random() < .6 ? [.95, .50, .66] : [1, .78, .85], { g: 1.4, d: 1.8, spin: rand(-5, 5), dark: 1, i: .85 }),
    run(A, dt, P, s) { A.bands[0].push(P.tip(.85), P.tip(1), .3); A.q += dt * 13; for (let i = A.rate('f', dt, 120); i--;) { const q = A.q + Math.floor(rand(3)) * 2.094 + rand(-.3, .3), r = rand(.75, 1.45); a.copy(P.p).addScaledVector(sd, Math.cos(q) * r).addScaledVector(P.up, Math.sin(q) * r).addScaledVector(dir, rand(-.4, 1.2)); b.copy(sd).multiplyScalar(-Math.sin(q) * 5).addScaledVector(P.up, Math.cos(q) * 5); A.spr.add(PETALS, a.x, a.y, a.z, P.v.x * .74 + b.x, P.v.y * .74 + b.y, P.v.z * .74 + b.z, rand(.08, .17), rand(.6, 1.1), Math.random() < .6 ? [1, .42, .62] : [1, .78, .85], { d: .5, spin: rand(-7, 7), dark: 1, i: .85 }); } } },
  void: { bands: [[5, [.52, .18, 1], [1, .40, .14], .75], [0, [.6, .25, 1], 0, .3]], idle: 10,
    bit: (A, p, x, y, z, s) => Math.random() < .6 ? A.spr.add(MIST, p.x, p.y, p.z, x * .5, y * .3, z * .5, .16 * s, rand(.4, .8), [.10, .02, .22], { e: .42 * s, dark: .85, d: 2 }) : A.spr.add(SPARK, p.x + x * .5, p.y + y * .4, p.z + z * .5, -x * 1.2, -y, -z * 1.2, .12 * s, .4, [.75, .4, 1.2]),
    run(A, dt, P, s) { A.bands[0].push(back(P, .28, -.55).addScaledVector(sd, .15), back(P, .45, .95), .3); for (let i = A.rate('f', dt, 26); i--;) { a.copy(P.p).addScaledVector(sd, rand(-.5, .5)).addScaledVector(P.up, rand(-.8, .8)); A.spr.add(MIST, a.x, a.y, a.z, P.v.x * .55, P.v.y * .5, P.v.z * .55, .25, .55, [.09, .02, .20], { e: .75, dark: .9, d: 1 }); }
      for (let i = A.rate('w', dt, 30); i--;) { const q = ang(), r = rand(1.8, 3.2); b.copy(sd).multiplyScalar(Math.cos(q)).addScaledVector(P.up, Math.sin(q)); a.copy(P.p).addScaledVector(b, r).addScaledVector(dir, rand(0, 2)); A.spr.add(SPARK, a.x, a.y, a.z, -b.x * r * 2.4, -b.y * r * 2.4, -b.z * r * 2.4, rand(.10, .2), .42, Math.random() < .3 ? [1, .55, .25] : [.7, .4, 1.2], { follow: 1, d: 0, tall: 2.6, e: .04 }); } if (A.every('r', dt, .34)) G.fx.ring(P.p.clone(), dir.clone(), 2.7, [.42, .16, .85], .5); },
    hit(A, e) { G.fx.ring(e.center.clone(), a.copy(G.camPos).sub(e.center).normalize().clone(), 3.4, [1, .42, .15], .4); for (let i = 0; i < 16; i++) { const q = ang(), u = rand(-1, 1), r = 2.6; A.spr.add(SPARK, e.center.x + Math.cos(q) * r, e.center.y + u * r, e.center.z + Math.sin(q) * r, -Math.cos(q) * r * 2.6, -u * r * 2.6, -Math.sin(q) * r * 2.6, .2, .4, [.7, .4, 1.2], { d: 0, tall: 2.5 }); } } },
  prism: { bands: [[3, [1, 1, 1], 0, 1.35], [3, [1, 1, 1], 0, .35]], idle: 9,
    bit: (A, p, x, y, z, s) => A.spr.add(SPARK, p.x, p.y, p.z, x, y, z, rand(.12, .24) * s, rand(.3, .6), hues[Math.floor(rand(5.99))], { d: 2 }),
    run(A, dt, P, s) { const w = .62; A.bands[0].push(back(P, .35, .10).addScaledVector(sd, w), back(P, .35, .10).addScaledVector(sd, -w), .45); A.bands[1].push(P.tip(.25), P.tip(1), .3); for (let i = A.rate('f', dt, 26); i--;) { a.copy(P.p).addScaledVector(sd, rand(-1.1, 1.1)).addScaledVector(P.up, rand(-.7, 1)); A.spr.add(SPARK, a.x, a.y, a.z, P.v.x * .7, P.v.y * .6, P.v.z * .7, rand(.14, .34), rand(.3, .6), hues[Math.floor(rand(5.99))]); } } },
  tide: { bands: [[4, [.18, .70, 1], 0, .62], [4, [.18, .70, 1], 0, .62], [0, [.3, .8, 1], 0, .35]], idle: 12,
    bit: (A, p, x, y, z, s) => A.spr.add(DROP, p.x, p.y, p.z, x * 1.4, y + 1, z * 1.4, rand(.03, .07) * s, rand(.4, .8), [.5, .9, 1.1], { g: 8, d: .8 }),
    each(A, dt, P, fast) { const on = A.run > .04 && !G.cars?.ride && !P.dead; A.koi.forEach((K, i) => { K.visible = on; if (!on) return; K.material.uniforms.uA.value = A.run * 1.1; K.material.uniforms.uPh.value -= dt * 15; const q = G.time * 3.6 + i * Math.PI, r = 1.35, f = Math.sin(G.time * 1.7 + i * 2) * .9 + .5; b.copy(sd).multiplyScalar(Math.cos(q) * r).addScaledVector(P.up, Math.sin(q) * r * .75 + .35).addScaledVector(dir, f); a.copy(P.p).add(b); K.position.copy(a); c.copy(dir).addScaledVector(sd, -Math.sin(q) * .55).addScaledVector(P.up, Math.cos(q) * .45); K.up.copy(P.up); K.lookAt(a.add(c)); if (fast) { a.copy(K.position).addScaledVector(dir, -.45); A.bands[i].push(b.copy(a).addScaledVector(P.up, .17), a.addScaledVector(P.up, -.17), .3); } }); },
    run(A, dt, P, s) { A.bands[2].push(P.tip(.7), P.tip(1), .3); for (let i = A.rate('f', dt, 36); i--;) { const k = rand(-1, 1); a.copy(ft).addScaledVector(sd, k * .8).addScaledVector(dir, rand(0, 1.5)); A.spr.add(DROP, a.x, a.y, a.z, P.v.x * .6 + sd.x * k * 4 + N.x * 3, rand(2, 6), P.v.z * .6 + sd.z * k * 4 + N.z * 3, rand(.04, .11), rand(.35, .7), [.5, .9, 1.1], { g: 17, d: .6 }); } if (A.every('r', dt, .30) && P.st !== 'air') G.fx.ring(ft.clone(), N.clone(), 2.2, [.25, .75, 1], .6); } },
  moon: { bands: [[0, [.60, .95, .80], 0, .6]], idle: 5,
    bit: (A, p, x, y, z, s) => A.spr.add(Math.random() < .3 ? WISP : GLOW, p.x, p.y, p.z, x * .6, y * .8 + .3, z * .6, .14 * s, rand(.6, 1.1), [.55, .9, .76], { r: 0, d: 1.4, g: -.4 }),
    run(A, dt, P, s) { A.bands[0].push(P.tip(.6), P.tip(1), .3); if (A.every('c', dt, .055)) { A.k = -(A.k || 1); G.fx.ghost([.62, 1, .82], .13, a.copy(sd).multiplyScalar(A.k * 1.45).addScaledVector(dir, -.5)); } if (A.every('d', dt, .21)) G.fx.ghost([.4, .8, .62], .2, a.copy(sd).multiplyScalar(A.k * 2.8).addScaledVector(dir, -1.3)); for (let i = A.rate('f', dt, 9); i--;) { a.copy(P.p).addScaledVector(sd, rand(-2.2, 2.2)).addScaledVector(P.up, rand(-.1, 1.3)); A.spr.add(WISP, a.x, a.y, a.z, sd.x * rand(-1, 1) - dir.x * 1.5, .5, sd.z * rand(-1, 1) - dir.z * 1.5, rand(.22, .42), rand(.8, 1.3), [.52, .86, .72], { r: rand(-.2, .2), follow: .93, d: .2 }); } },
    hit(A, e) { A.spr.add(WISP, e.center.x, e.center.y + .6, e.center.z, 0, 2.2, 0, .7, 1.5, [.6, 1, .82], { r: 0, d: .4, e: 1.1 }); } },
  quake: { bands: [[1, [.85, .30, .05], 0, 1.1]], idle: 5,
    bit: (A, p, x, y, z, s) => { G.fx.part(p, x * 1.6, y + 1, z * 1.6, rand(.02, .05) * s, rand(.4, .8), Math.random() < .5 ? [1, .5, .14] : [.16, .13, .12], { g: 9 }); },
    run(A, dt, P, s) { A.bands[0].push(a.copy(ft).addScaledVector(sd, .30), b.copy(ft).addScaledVector(sd, -.30)); if (P.st === 'air' || P.st === 'rail') return; A.st_ = (A.st_ || 0) - s * dt; if (A.st_ > 0) return; A.st_ = 5.2; A.k = -(A.k || 1); a.copy(ft).addScaledVector(sd, A.k * .25).addScaledVector(dir, 2.2); G.fx.ring(a.clone(), N.clone(), 3.4, [1, .46, .12], .5); G.fx.ring(a.clone(), N.clone(), 1.7, [1, .75, .4], .3); for (let i = Math.ceil(13 * (G.q?.fx ?? 1)); i--;) { const q = ang(), v = rand(2, 6); b.copy(sd).multiplyScalar(Math.cos(q) * v).addScaledVector(dir, Math.sin(q) * v + s * .45).addScaledVector(N, rand(4, 9)); G.fx.part(c.copy(a).addScaledVector(sd, Math.cos(q) * .8), b.x, b.y, b.z, rand(.06, .20), rand(.5, .9), Math.random() < .3 ? [1, .5, .14] : [.17, .14, .13], { g: 20, k: 1, st: rand(.8, 1.6) }); } for (let i = 0; i < 3; i++) A.spr.add(MIST, a.x + rand(-.7, .7), a.y, a.z + rand(-.7, .7), P.v.x * .4, 1.2, P.v.z * .4, .4, .55, [.12, .08, .06], { e: 1.2, dark: .5, d: 2 }); G.snd.weapon?.('heavy', .30, 1.25); },
    cut(A, P, S) { if (P.st === 'ground') { a.copy(ft).addScaledVector(P.fwd, 1.6); G.fx.ring(a.clone(), UP, S.spin ? 7 : 4, [1, .46, .12], .5); G.shake = Math.max(G.shake, S.spin ? .4 : .22); } } },
  loud: { bands: [[7, [1, .22, .62], [.18, .9, 1], .85], [7, [1, .22, .62], [.18, .9, 1], .85], [0, [1, .3, .7], 0, .35]], idle: 4,
    bit: (A, p, x, y, z, s) => A.spr.add(NOTE, p.x, p.y, p.z, x, y + .8, z, rand(.10, .19) * s, rand(.6, 1.1), Math.random() < .5 ? [1, .3, .7] : [.25, .95, 1.1], { r: rand(-.35, .35), g: -1.2, d: 1.6 }),
    run(A, dt, P, s) { [1, -1].forEach((k, i) => { a.copy(ft).addScaledVector(sd, k * .95); A.bands[i].push(a, b.copy(a).addScaledVector(N, 1.35), .4); }); A.bands[2].push(P.tip(.7), P.tip(1), .3); if (A.every('r', dt, .42)) G.fx.ring(P.p.clone(), dir.clone(), 3, A.k++ % 2 ? [1, .25, .65] : [.2, .9, 1], .55); for (let i = A.rate('f', dt, 11); i--;) { a.copy(P.p).addScaledVector(sd, rand(-1.3, 1.3)).addScaledVector(P.up, rand(0, 1.2)); A.spr.add(NOTE, a.x, a.y, a.z, sd.x * rand(-1, 1), 1.4, sd.z * rand(-1, 1), rand(.16, .30), rand(.7, 1.1), Math.random() < .5 ? [1, .3, .7] : [.25, .95, 1.1], { r: rand(-.35, .35), follow: .86, d: .3 }); } },
    cut(A, P, S) { b.copy(P.p).addScaledVector(P.fwd, 1.4); for (let i = 0; i < 3; i++) G.fx.ring(b.clone().addScaledVector(P.fwd, i * .9), P.fwd.clone(), 1.6 + i * .8, i % 2 ? [.2, .9, 1] : [1, .25, .65], .3 + i * .08); } },
  zero: { bands: [[6, [1, .18, .80], [.14, .9, 1], .8]], idle: 9,
    bit: (A, p, x, y, z, s) => A.spr.add(PIXEL, p.x, p.y, p.z, x, y * .6, z, (.03 + Math.floor(rand(3)) * .025) * s, rand(.3, .7), [[1, .2, .82], [.16, .92, 1], [1, .9, .25]][Math.floor(rand(2.99))], { r: 0, d: 2.6 }),
    run(A, dt, P, s) { A.bands[0].push(back(P, .35, -.65), back(P, .35, .85), .4); if (A.every('g', dt, .10)) G.fx.ghost(A.k++ % 2 ? [1, .2, .8] : [.16, .9, 1], .2, a.copy(sd).multiplyScalar(rand(-.35, .35))); P.rig.gl = Math.max(P.rig.gl || 0, Math.sin(G.time * 7) > .55 ? .22 : 0); for (let i = A.rate('f', dt, 40); i--;) { a.copy(P.p).addScaledVector(sd, Math.round(rand(-4, 4)) * .3).addScaledVector(P.up, Math.round(rand(-3, 4)) * .3); A.spr.add(PIXEL, a.x, a.y, a.z, P.v.x * .6, P.v.y * .6, P.v.z * .6, [.05, .08, .13][Math.floor(rand(2.99))], rand(.25, .6), [[1, .2, .82], [.16, .92, 1], [1, .9, .25]][Math.floor(rand(2.99))], { r: 0, d: 1.2 }); } } },
  crown: { bands: [[0, [1, .70, .30], 0, .7], [0, [1, .70, .30], 0, .7], [0, [1, .75, .35], 0, .35]], idle: 6,
    bit: (A, p, x, y, z, s) => Math.random() < .35 ? A.spr.add(FEATHER, p.x, p.y, p.z, x, y * .4, z, rand(.10, .17) * s, rand(1, 1.7), [1, .84, .52], { g: .7, d: 2, spin: rand(-1.5, 1.5) }) : A.spr.add(GLOW, p.x, p.y, p.z, x, y, z, .07 * s, .7, [1, .74, .32], { g: -1 }),
    run(A, dt, P, s) { const W = A.wings, m = W.mesh; m.updateMatrixWorld(); [-1, 1].forEach((k, i) => { a.set(k * 1.65, .95 + W.u.uFlap.value * 1.2, -.5).applyMatrix4(m.matrixWorld); A.bands[i].push(b.copy(a).addScaledVector(P.up, .05), a.addScaledVector(P.up, -.05), .4); }); A.bands[2].push(P.tip(.7), P.tip(1), .3); for (let i = A.rate('f', dt, 13); i--;) { a.set(rand(-1.5, 1.5), rand(-.3, .9), -.4).applyMatrix4(m.matrixWorld); A.spr.add(FEATHER, a.x, a.y, a.z, P.v.x * .55 + rand(-1, 1), rand(-.5, .8), P.v.z * .55 + rand(-1, 1), rand(.12, .24), rand(.7, 1.3), [1, .84, .52], { g: .8, d: .9, spin: rand(-3, 3) }); } } },
};
