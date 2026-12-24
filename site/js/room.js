// The living room, where the story starts and ends: a sofa, a lamp, a window over a rainy city, and somebody with a headset.
import * as T from 'three';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { G, U, GLSL, DIGITS, rng, clamp, lerp } from './shared.js';
import { buildPerson, CHAR_VS, B } from './rig.js';
const V3 = T.Vector3, a = new V3(), b = new V3(), c = new V3(), d = new V3(), qa = new T.Quaternion(), qb = new T.Quaternion(), m4 = new T.Matrix4();

/** Everything in here is lit by the same five lights: the lamp, a string of bulbs, the window, the television and the phone. */
export const R = { uO: { value: new V3() }, uK: { value: new T.Vector4(1, 1, 1, 0) }, uPh: { value: new T.Vector4(0, 0, 0, 0) }, uCut: { value: new T.Vector4(0, 0, 0, -9) }, uHs: { value: 0 }, uMap: { value: null }, uCat: { value: 0 } };
const LIGHT = /* glsl */`
uniform vec3 uO; uniform vec4 uK, uPh, uCut; uniform float uHs, uCat; // uK: lamp, window, television, morning
const vec3 LAMP = vec3(2.35,1.62,.10), WIN = vec3(.35,1.52,-2.7); const vec2 WH = vec2(1.75,.86);
float bx(vec2 p, vec2 h, float s){ vec2 q = smoothstep(h+s, h-s, abs(p)); return q.x*q.y; }
vec3 tvCol(){ float t = floor(uTime*2.6), k = fract(uTime*2.6); vec3 A = .5+.5*cos(vec3(0.,1.7,3.6)+h11(t)*6.3), D = .5+.5*cos(vec3(0.,1.7,3.6)+h11(t+1.)*6.3); return mix(A,D,smoothstep(.75,1.,k))*(.75+.25*h11(floor(uTime*17.))); }
/** p in the room, n the surface. sp: what shines back towards the eye. */
vec3 lit(vec3 p, vec3 n, vec3 V, float gloss, float spec, out vec3 sp){
  vec3 r = reflect(V,n), o = vec3(0.); sp = vec3(0.); vec3 l; float e, k;
  vec3 lc = vec3(1.,.56,.25)*uK.x; l = LAMP-p; e = length(l); l /= e; k = (.30+.70*smoothstep(.30,.72,abs(l.y)))*4.4/(1.+1.5*e*e);
  o += lc*k*max((dot(n,l)+.22)/1.22,0.); sp += lc*k*pow(max(dot(r,l),0.),gloss)*spec*2.;
  l = vec3(clamp(p.x,-1.4,2.1),2.50,-2.58)-p; e = length(l); l /= e; k = .55/(1.+1.6*e*e); o += vec3(1.,.66,.34)*k*uK.x*max((dot(n,l)+.3)/1.3,0.);
  l = vec3(clamp(p.x,WIN.x-1.3,WIN.x+1.3),clamp(p.y,1.,2.05),WIN.z)-p; e = length(l); l /= e; vec3 wc = mix(vec3(.26,.40,.78)+vec3(.36,.05,.24)*(.5+.5*sin(uTime*.55)), vec3(1.5,.86,.52)*1.5, uK.w); k = 1.9*uK.y*max(-l.z,0.)/(1.+.42*e*e);
  o += wc*k*max((dot(n,l)+.12)/1.12,0.); sp += wc*k*pow(max(dot(r,l),0.),gloss*.6)*spec*1.6;
  l = vec3(-1.55,.86,-2.1)-p; e = length(l); l /= e; k = 1.0*uK.z*max(-l.z*.9+.1,0.)/(1.+1.3*e*e); o += tvCol()*k*max(dot(n,l),0.);
  if(uPh.w > 0.){ l = uPh.xyz-p; e = dot(l,l); l /= sqrt(e); o += vec3(.62,.84,1.)*uPh.w*max((dot(n,l)+.2)/1.2,0.)/(1.+9.*e); }
  if(uK.w > 0.){ // the morning sun, through the panes of the window, onto the floor and the wall
    vec3 s = normalize(vec3(-.42,.40,-1.)); float t = (WIN.z-p.z)/s.z; vec2 w = (p+s*t).xy-WIN.xy; float g = bx(w,WH,.03)*smoothstep(.02,.05,abs(w.x-.58))*smoothstep(.02,.05,abs(w.x+.58)); o += vec3(1.,.60,.34)*7.*uK.w*g*max(dot(n,s),0.); }
  o += mix(vec3(.026,.030,.052), vec3(.17,.12,.105), uK.w)*(.75+.25*n.y);
  o *= .55+.45*smoothstep(0.,.5,p.y)*smoothstep(3.35,2.75,abs(p.x))+.0; return o;
}
/** The city on the other side of the glass, in true depth. p: the point on the glass, v: the way the eye looks. */
vec3 city(vec3 p, vec3 v, float s){
  vec3 dawn = mix(vec3(1.3,.62,.40), vec3(.34,.42,.66), smoothstep(-.05,.5,v.y)), c0 = mix(mix(vec3(.16,.085,.17), vec3(.012,.018,.048), smoothstep(-.12,.42,v.y)), dawn, uK.w); float z = max(-v.z,.08);
  for(int i=2;i>=0;i--){ float k = float(i), D = 38.+k*36., w = 12.+k*7.; vec2 q = p.xy+v.xy/z*D; q.y -= 1.5; float id = floor(q.x/w+k*13.7), h = (h11(id+k*31.)-.52)*D*.44; float in_ = smoothstep(h+s*D*.05, h-s*D*.05, q.y); if(in_ <= 0.) continue;
    vec3 wall = mix(vec3(.018,.020,.040)+vec3(.05,.022,.05)*k*.5, vec3(.30,.20,.20)+vec3(.24,.12,.08)*k, uK.w); vec2 g = vec2(fract(q.x/w+k*13.7)*w/1.05, q.y/1.45), f = fract(g)-.5; vec2 gi = vec2(floor(g.x)+id*17.,floor(g.y));
    float on = step(.56,h21(gi+k*7.)), soft = s*(1.2+k*.5); float m = smoothstep(.36+soft*.5,.36-soft*.6,abs(f.x))*smoothstep(.34+soft*.5,.34-soft*.6,abs(f.y))/(1.+soft*1.6);
    vec3 wc = mix(vec3(1.,.62,.30), vec3(.55,.80,1.), step(.72,h21(gi+9.))); wall += wc*on*m*(.55+.9*h21(gi+3.))*(1.-.82*uK.w)*(1.-k*.16);
    float sg = step(.80,h11(id+5.+k)); vec2 sp = vec2(fract(q.x/w+k*13.7)-.72, (q.y-h+5.)/4.); wall += sg*(1.-uK.w)*neon(h11(id*3.1))*smoothstep(.06+s*.05,.02,abs(sp.x))*smoothstep(1.,.86,abs(sp.y))*(.5+.5*step(.4,fract(q.y*.9)))*1.5;
    c0 = mix(c0, mix(wall, c0, .10+.24*k), in_); }
  return c0;
}
/** The world unrenders: a wave of grid lines and digits, and behind it nothing. */
void cutOut(vec3 p, vec3 n, inout vec3 col){
  if(uCut.w < 0.) return; float w = uCut.w-distance(p,uCut.xyz)-(h21(floor(p.xy*3.)+floor(p.z*3.)*5.)-.5)*.55; if(w <= 0.) return;
  vec3 q = p*5.; vec3 an = abs(n); vec2 uv = an.y > .6 ? q.xz : an.x > .6 ? q.zy : q.xy; vec2 f = fract(uv), fw = fwidth(uv)*1.4; float ln = max(1.-smoothstep(0.,fw.x+.02,min(f.x,1.-f.x)), 1.-smoothstep(0.,fw.y+.02,min(f.y,1.-f.y)));
  float cell = h21(floor(uv)+floor(p.z*2.)); if(w > .55+cell*1.5) discard; vec2 dq = uv*2.5, di = floor(dq); float rr = h21(di+3.), dg = digit(dq,di,rr,fwidth(dq.y))*step(.35,h21(di+7.));
  vec3 g = vec3(.006,.008,.010)+vec3(.42,.92,1.)*ln*.75+numCol(rr,0.)*dg*.9; col = mix(col, g, smoothstep(0.,.14,w)); col += vec3(.7,1.,1.)*smoothstep(.07,.0,w)*1.5;
}`;
const VS = /* glsl */`attribute float aM; attribute vec2 aU; attribute vec3 aC; varying vec3 vN,vW,vC; varying float vM; varying vec2 vU;
void main(){ vM=aM; vU=aU; vC=aC; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FS = /* glsl */`varying vec3 vN,vW,vC; varying float vM; varying vec2 vU; uniform sampler2D uMap; ${GLSL}
${DIGITS}
${LIGHT}
/** Drops on the glass: some sit still, some run. Returns how far they bend the view. */
vec2 rain(vec2 p){ vec2 o = vec2(0.); for(int i=0;i<2;i++){ float k = float(i); vec2 g = p*(9.+k*8.)+k*9.; vec2 id = floor(g), f = fract(g)-.5; float h = h21(id+k*40.), r = .08+.13*h21(id+2.)*h, life = fract(uTime*.045*(1.+h)+h*7.); vec2 e = f-(vec2(h21(id+5.),h21(id+8.))-.5)*.5; o += e/r*smoothstep(r,r*.55,length(e))*smoothstep(0.,.04,life)*smoothstep(1.,.7,life)*step(.30,h); }
  float x = p.x*7.; float cx = floor(x), h = h11(cx+3.); float y = p.y*1.3+uTime*(.10+.22*h)+h*9.; float fy = fract(y), wob = sin(y*9.+h*30.)*.12; vec2 e = vec2(fract(x)-.5-wob, (fy-.12)*2.9); float on = step(.35,h11(cx+floor(y)*7.)); o += on*e/.15*smoothstep(.17,.08,length(e)); float tr = on*smoothstep(.12,.16,fy)*smoothstep(1.,.35,fy)*smoothstep(.075,.03,abs(e.x)); o += vec2(e.x*7.,0.)*tr; return o; }
void main(){
  vec3 n = normalize(vN), p = vW-uO, V = normalize(vW-uCam); if(!gl_FrontFacing) n = -n; int M = int(vM+.5); vec3 col = vC, em = vec3(0.), sp; float gloss = 18., spec = .10, refl = 0.;
  if(M == 1){ float w = p.x/.17, id = floor(w), z = p.z/1.7+h11(id)*3.; float b = h21(vec2(id,floor(z))); float gr = vnoise(vec2(p.x*70.,p.z*3.5+b*20.))*.6+vnoise(vec2(p.x*22.,p.z*1.4+b*9.))*.4; col = mix(vec3(.17,.085,.045),vec3(.30,.165,.085),b*.55+gr*.45); vec2 f = vec2(fract(w),fract(z)); col *= .45+.55*smoothstep(.0,.035,min(f.x,1.-f.x))*smoothstep(0.,.006,min(f.y,1.-f.y)); refl = .55*(.6+.4*gr); spec = .5; gloss = 26.; }
  else if(M == 2){ vec2 q = (abs(n.y) > .6 ? p.xz : abs(n.x) > .6 ? p.zy : p.xy)*190.; float w = vnoise(q*.55)-.5, fa = 1./(1.+2.*fwidth(q.x+q.y)); col *= .92+.40*w*fa+.22*(vnoise(q*.05)-.5); col += col*pow(1.-max(dot(-V,n),0.),2.5)*1.2; spec = .03; gloss = 5.; }
  else if(M == 3){ vec2 q = vU*2.-1.; float r = max(abs(q.x)*1.02,abs(q.y)); float st = smoothstep(.02,.0,abs(r-.90)-.014)+smoothstep(.02,.0,abs(r-.80)-.006); float di = abs(fract(q.x*4.)-.5)+abs(fract(q.y*3.)-.5); float pa = smoothstep(.03,.0,abs(di-.32)-.03)*step(r,.76); col = mix(vC, vec3(.62,.47,.33), clamp(st+pa*.55,0.,1.)); col *= .75+.5*vnoise(p.xz*230.); spec = 0.; }
  else if(M == 4){ col *= .95+.10*vnoise(p.xy*5.+p.z*5.)+.03*(vnoise((p.xy+p.zz)*80.)-.5); spec = .03; }
  else if(M == 10){ spec = 1.2; gloss = 60.; refl = .35; }
  else if(M == 11){ col *= .65+.6*vU.y+.4*smoothstep(.06,.0,abs(vU.x-.5)); spec = .25; gloss = 14.; }
  else if(M == 12){ col *= .7+.6*vnoise(p.xy*160.+p.z*130.); spec = .12; gloss = 7.; col += .05*pow(1.-max(dot(-V,n),0.),2.); }
  else if(M == 14){ col *= .8+.4*step(.12,abs(vU.y-.78))*1.; col += vec3(.5,.42,.25)*smoothstep(.012,.0,abs(abs(vU.y-.78)-.12))*.5; }
  if(M == 5){ vec2 o = rain(p.xy)*(1.-uK.w); float fog = (1.-uK.w)*.55; vec3 v = normalize(V+vec3(o*.30,0.)); vec3 g = city(p,v,.16+fog*step(dot(o,o),.0001)*.5); float fr = pow(1.-max(dot(-V,n),0.),4.); vec3 l = lit(p,n,V,90.,.5,sp); gl_FragColor = vec4(g*(1.+uK.w*.6)+sp*.6+vec3(1.,.6,.3)*uK.x*fr*.10,1.); cutOut(p,n,gl_FragColor.rgb); return; }
  if(M == 6){ em = mix(vec3(1.,.50,.20),vec3(1.,.72,.40),smoothstep(.0,.8,1.-abs(vU.y-.45)*1.6))*1.05*uK.x*(.9+.1*sin(vU.x*180.)); col = vec3(.5,.42,.34); }
  else if(M == 7){ vec2 q = vU*vec2(26.,18.); vec2 g = floor(q); float a1 = h21(g+floor(uTime*1.3)), ln = .8+.2*sin(vU.y*260.); vec2 s = vU-vec2(.5,.52); float e = smoothstep(.215,.205,length(s*vec2(1.5,1.))); vec3 sky = mix(vec3(1.,.42,.22),vec3(.22,.12,.40),vU.y); float tw = step(vU.y,.10+.30*h11(floor(vU.x*15.))); em = mix(sky, vec3(.02), e); em += vec3(1.,.7,.4)*smoothstep(.05,.0,abs(length(s*vec2(1.5,1.))-.21))*.9; em = mix(em, vec3(.03,.03,.07)+tvCol()*step(.62,h21(floor(vU*vec2(45.,36.))))*.8, tw); em *= ln*.85*uK.z; col = vec3(0.); spec = .8; gloss = 80.; }
  else if(M == 8){ em = texture2D(uMap,vU).rgb*min(uPh.w,1.)*.62; col = vec3(.004); spec = 1.; gloss = 90.; refl = .2; }
  else if(M == 9){ em = vC*2.2*mix(uK.x,1.,vU.x); col = vC*.2; }
  else if(M == 13){ vec2 q = (vU-.5)*vec2(1.,1.42); float r = length(q-vec2(0.,.10)); col = mix(vec3(.80,.30,.16),vec3(.93,.62,.36),vU.y); col = mix(col, vec3(.03,.028,.035), smoothstep(.232,.226,r)); col += vec3(1.,.9,.7)*smoothstep(.02,.0,abs(r-.235))*.6; float tw = step(q.y+.71,.20+.34*h11(floor(vU.x*13.)+4.)); col = mix(col, vec3(.05,.045,.06), tw); col *= step(.02,min(min(vU.x,1.-vU.x),min(vU.y,1.-vU.y)))*.92+.08; spec = .5; gloss = 50.; }
  else if(M == 15){ em = vec3(.42,.92,1.)*(uHs*(1.6+.5*sin(uTime*5.))+.10); col = vec3(.01); }
  else if(M == 16){ gl_FragColor = vec4(0.,0.,0.,vC.x*smoothstep(1.,.15,length(vU*2.-1.))*(uCut.w < 0. ? 1. : smoothstep(.0,-.4,uCut.w-distance(p,uCut.xyz)))); return; }
  vec3 l = lit(p,n,V,gloss,spec,sp); vec3 o = col*l+sp+em;
  if(refl > 0.){ vec3 r = reflect(V,n); float fr = .05+.95*pow(1.-max(dot(-V,n),0.),4.); if(r.z < -.05){ float t = (WIN.z-p.z)/r.z; vec2 w = (p+r*t).xy-WIN.xy; float g = bx(w,WH+.06,.10+.05*t); if(g > 0.) o += city(vec3(p.xy+r.xy*t,WIN.z),r,.9)*g*fr*refl*1.8; } }
  cutOut(p,n,o); gl_FragColor = vec4(o,1.);
}`;
const PFS = /* glsl */`varying vec3 vN,vW,vB; varying float vJ; varying vec2 vT; uniform int uPart; uniform float uDis; ${GLSL}
${DIGITS}
${LIGHT}
void main(){
  vec3 n = normalize(vN), p = vW-uO, V = normalize(vW-uCam); if(!gl_FrontFacing) n = -n; vec3 col, sp, em = vec3(0.); float gloss = 10., spec = .06, sheen = .0; float ax = abs(vB.x);
  float edge = 0.; if(uDis > 0.){ float q = h21(floor(vB.xy*26.)+floor(vB.z*26.)*7.); q = mix(q, clamp(vB.y*.5,0.,1.), .45); if(q < uDis*1.05) discard; edge = smoothstep(.14,.0,q-uDis*1.05); }
  if(uPart == 1 || uPart == 0 && vB.y > 1.0 && ax < .60 && (vB.y < 1.545 || ax > .16)){ float cuff = smoothstep(.635,.645,ax)+smoothstep(.985,.975,vB.y)*step(ax,.3); float rib = .5+.5*sin((ax > .5 ? atan(vB.y-1.46,vB.z)*26. : vB.x*170.)); float w = vnoise(vB.xy*vec2(210.,150.)+vB.z*180.); col = vec3(.50,.27,.085)*(.78+.30*w)*(1.-.40*cuff*rib); sheen = .55; }
  else if(uPart == 2){ col = mix(vec3(.012,.008,.007), vec3(.075,.042,.028), vT.y); spec = .35; gloss = 26.; }
  else if(vB.y > 1.47 && ax < .16 || ax > .60){ col = vec3(.50,.29,.20); spec = .18; gloss = 16.; em += vec3(.05,.008,.004)*pow(1.-max(dot(-V,n),0.),2.); if(vB.y > 1.47 && (vB.y > 1.752+.03*(vnoise(vB.xz*110.)-.5)-.05*smoothstep(.05,.09,ax) || vB.z < .012+.03*(vnoise(vB.xy*90.)-.5)-.10*smoothstep(1.62,1.56,vB.y))){ col = vec3(.016,.010,.008); em = vec3(0.); spec = .1; } else if(vB.y > 1.47){ vec2 e = vec2(ax-.036, vB.y-1.668); float br = smoothstep(.006,.003,abs(vB.y-1.700+ax*.10))*smoothstep(.062,.05,ax)*smoothstep(.012,.02,ax)*step(.05,vB.z); col = mix(col, vec3(.05,.03,.025), br); float ey = smoothstep(1.,.8,length(e/vec2(.018,.006)))*step(.05,vB.z); col = mix(col, vec3(.02,.014,.012), ey); } }
  else if(vB.y > 1.0){ col = vec3(.42,.22,.07); }
  else if(vB.y > .11){ float w = vnoise(vB.xy*vec2(260.,120.)+vB.z*200.), k = smoothstep(.10,.0,abs(vB.y-.50)); col = mix(vec3(.030,.050,.095), vec3(.075,.105,.165), w*.6+k*.35); col += vec3(.14,.08,.03)*smoothstep(.005,.002,abs(ax-.185+(vB.y-.9)*.08))*.4; spec = .04; }
  else { col = mix(vec3(.62,.60,.56), vec3(.45,.10,.07), step(.5,fract(vB.y*28.))*step(.055,vB.y)); }
  vec3 l = lit(p,n,V,gloss,spec,sp); float rim = pow(1.-max(dot(-V,n),0.),2.6); vec3 o = col*l*(1.+sheen*rim*1.6)+sp+em*l+col*rim*l*.8; o += vec3(.5,.95,1.)*edge*3.; gl_FragColor = vec4(o,1.);
}`;

// ---------- building ----------
let bag = [];
const put = (g, m, col = [.5, .5, .5]) => { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count; if (!g.attributes.normal) g.computeVertexNormals(); if (g.attributes.uv) { g.setAttribute('aU', g.attributes.uv); g.deleteAttribute('uv'); } else g.setAttribute('aU', new T.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aM', new T.BufferAttribute(new Float32Array(n).fill(m), 1)); const c = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) c[i] = col[i % 3]; g.setAttribute('aC', new T.BufferAttribute(c, 3)); bag.push(g); return g; };
/** A box with soft edges. */
function soft(w, h, dd, r, s = 3) { r = Math.min(r, w / 2, h / 2, dd / 2); const n = s * 2 + 1, g = new T.BoxGeometry(w, h, dd, n, n, n), p = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, dd / 2]; for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)].map((v, k) => { const e = v / H[k], t = Math.round((e * .5 + .5) * n), side = t < n / 2 ? -1 : 1, f = side < 0 ? 1 - t / s : (t - n + s) / s; return [side * (H[k] - r), f < 0 ? 0 : side * f]; }); a.set(q[0][1], q[1][1], q[2][1]).normalize(); p.setXYZ(i, q[0][0] + a.x * r, q[1][0] + a.y * r, q[2][0] + a.z * r); N.setXYZ(i, a.x, a.y, a.z); } return g; }
const box = (x, y, z, w, h, dd, m, col, r = 0, rot) => { const g = r ? soft(w, h, dd, r) : new T.BoxGeometry(w, h, dd); if (rot) g.rotateX(rot[0] || 0).rotateY(rot[1] || 0).rotateZ(rot[2] || 0); g.translate(x, y, z); return put(g, m, col); };
const cyl = (x, y, z, r0, r1, h, m, col, n = 18, open = false) => put(new T.CylinderGeometry(r0, r1, h, n, 1, open).translate(x, y, z), m, col);
const ball = (x, y, z, rx, ry, rz, m, col, n = 14) => put(new T.SphereGeometry(1, n, n * .7 | 0).scale(rx, ry, rz).translate(x, y, z), m, col);
const shade = (x, z, w, dd, k = .55, y = .012) => put(new T.PlaneGeometry(w, dd).rotateX(-Math.PI / 2).translate(x, y, z), 16, [k, 0, 0]);
const mesh = (mat, list = bag) => { const m = new T.Mesh(mergeGeometries(list), mat); m.frustumCulled = false; bag = []; return m; };

function shell(r) {
  const W = 3.3, D0 = -2.75, D1 = 3.1, H = 2.85, wall = [.30, .235, .215], trim = [.42, .36, .32], wx = .35, wy = 1.52, ww = 1.75, wh = .86;
  put(new T.PlaneGeometry(W * 2, D1 - D0).rotateX(-Math.PI / 2).translate(0, 0, (D0 + D1) / 2), 1); put(new T.PlaneGeometry(W * 2, D1 - D0).rotateX(Math.PI / 2).translate(0, H, (D0 + D1) / 2), 4, [.27, .24, .23]);
  put(new T.PlaneGeometry(D1 - D0, H).rotateY(Math.PI / 2).translate(-W, H / 2, (D0 + D1) / 2), 4, wall); put(new T.PlaneGeometry(D1 - D0, H).rotateY(-Math.PI / 2).translate(W, H / 2, (D0 + D1) / 2), 4, wall); put(new T.PlaneGeometry(W * 2, H).rotateY(Math.PI).translate(0, H / 2, D1), 4, wall);
  // the wall with the window: four pieces round the hole
  const x0 = wx - ww, x1 = wx + ww, y0 = wy - wh, y1 = wy + wh, back = [.235, .195, .205]; for (const [ax, bx, ay, by] of [[-W, x0, 0, H], [x1, W, 0, H], [x0, x1, 0, y0], [x0, x1, y1, H]]) put(new T.PlaneGeometry(bx - ax, by - ay).translate((ax + bx) / 2, (ay + by) / 2, D0), 4, back);
  put(new T.PlaneGeometry(ww * 2, wh * 2).translate(wx, wy, D0 - .05), 5); for (const k of [-1, 1]) { box(wx + k * (ww + .02), wy, D0 + .02, .09, wh * 2 + .13, .12, 0, trim, .012); box(wx + k * .58, wy, D0, .045, wh * 2, .07, 0, trim); } box(wx, wy + wh + .02, D0 + .02, ww * 2 + .13, .09, .12, 0, trim, .012); box(wx, wy - wh - .02, D0 + .07, ww * 2 + .26, .06, .26, 0, trim, .015);
  for (const x of [-W, W]) box(x - Math.sign(x) * .012, .06, (D0 + D1) / 2, .024, .12, D1 - D0, 0, trim); box(0, .06, D0 + .012, W * 2, .12, .024, 0, trim);
  // curtains, hanging in folds
  for (const k of [-1, 1]) { const g = new T.PlaneGeometry(.52, 2.3, 40, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 62 + k) * .034 * (1.1 - y * .22) + Math.sin(x * 23) * .012); p.setX(i, x * (1 - .06 * y)); } g.computeVertexNormals(); put(g.translate(wx + k * (ww + .23), 1.36, D0 + .17), 2, [.20, .115, .16]); } cyl(wx, 2.53, D0 + .17, .012, .012, ww * 2 + 1.2, 0, [.10, .08, .07], 8); bag[bag.length - 1].translate(-wx, -2.53, -D0 - .17).rotateZ(Math.PI / 2).translate(wx, 2.53, D0 + .17);
  // a string of little lamps
  for (let i = 0; i < 17; i++) { const t = i / 16, x = wx - ww - .1 + t * (ww * 2 + .2), y = 2.47 - .13 * Math.abs(Math.sin(t * Math.PI * 4)); ball(x, y, D0 + .13, .017, .022, .017, 9, [1, .60, .26], 8); }
}
function furniture(r) {
  // rug, sofa
  put(new T.PlaneGeometry(3.3, 2.1).rotateX(-Math.PI / 2).translate(0, .008, -.35), 3, [.125, .060, .066]);
  const S = [.105, .155, .165], z = .90; shade(0, z, 2.9, 1.7, .75, .014); box(0, .21, z, 2.24, .22, .92, 2, S, .06); for (const k of [-1, 1]) { box(k * .53, .355, z - .03, 1.04, .16, .84, 2, S.map(v => v * 1.12), .07); box(k * 1.20, .37, z, .22, .56, .96, 2, S, .09); box(k * .53, .64, z + .33, 1.02, .50, .22, 2, S.map(v => v * 1.06), .09, [.16]); for (const q of [-.36, .36]) cyl(k * 1.12, .06, z + q, .028, .018, .12, 0, [.20, .10, .05], 10); } box(0, .47, z + .44, 2.24, .60, .16, 2, S, .07);
  box(.86, .62, z + .14, .40, .38, .15, 2, [.46, .20, .10], .07, [.35, -.3, .1]); // cushion
  // low table
  shade(0, -.26, 1.55, 1.0, .6, .016); box(0, .37, -.26, 1.15, .045, .58, 0, [.23, .115, .055], .02); for (const x of [-.48, .48]) for (const q of [-.2, .2]) cyl(x, .175, -.26 + q, .018, .013, .35, 0, [.16, .08, .04], 8);
  cyl(-.40, .435, -.10, .040, .034, .085, 0, [.62, .54, .46], 18); cyl(-.40, .470, -.10, .036, .036, .004, 0, [.05, .022, .010], 18); { const g = new T.TorusGeometry(.024, .006, 6, 14).translate(-.448, .437, -.10); put(g, 0, [.62, .54, .46]); } // cup
  box(-.15, .399, -.42, .21, .012, .15, 14, [.30, .08, .07], 0, [0, .35]); box(-.14, .411, -.425, .19, .012, .14, 14, [.08, .16, .22], 0, [0, .12]);
  // sideboard and television under the window
  shade(-1.55, -2.35, 2.0, .8, .6); box(-1.55, .27, -2.42, 1.75, .40, .42, 0, [.20, .10, .055], .015); for (const k of [-1, 0, 1]) box(-1.55 + k * .57, .27, -2.205, .54, .33, .012, 0, [.24, .125, .065], .004); for (const x of [-.8, .8]) cyl(-1.55 + x, .035, -2.42, .02, .015, .07, 0, [.05, .04, .04], 8);
  box(-1.55, .845, -2.42, 1.10, .66, .035, 10, [.008, .008, .010], .012); put(new T.PlaneGeometry(1.06, .60).translate(-1.55, .850, -2.401), 7); box(-1.55, .49, -2.42, .34, .03, .16, 10, [.01, .01, .012], .01);
  // standing lamp
  cyl(2.35, .015, .10, .15, .16, .03, 0, [.05, .045, .045], 24); cyl(2.35, .80, .10, .011, .011, 1.55, 0, [.30, .20, .10], 8); put(new T.CylinderGeometry(.135, .205, .29, 28, 1, true).translate(2.35, 1.62, .10), 6); shade(2.35, .10, .8, .8, .5);
  // shelf on the left wall, full of books
  shade(-3.05, .35, .8, 1.9, .5); for (let i = 0; i < 5; i++) box(-3.10, .06 + i * .46, .35, .34, .028, 1.45, 0, [.20, .10, .05]); for (const q of [-.725, .725]) box(-3.10, .98, .35 + q, .34, 1.88, .028, 0, [.20, .10, .05]);
  const cols = [[.33, .09, .07], [.07, .15, .20], [.36, .26, .10], [.10, .17, .10], [.40, .36, .30], [.15, .08, .16], [.05, .05, .07]]; for (let i = 0; i < 4; i++) for (let q = -.69; q < .66;) { const t = .018 + r() * .03, h = .22 + r() * .14, gap = r() < .07 ? .12 : 0; if (q + t > .68) break; box(-3.08 - r() * .03, .075 + i * .46 + h / 2, .35 + q + t / 2, .22, h, t * .94, 14, cols[Math.floor(r() * 7)], 0, [r() < .08 ? .16 : 0, 0, 0]); q += t + gap; }
  // plants: one by the window, one on the shelf
  const plant = (x, y, zz, s, n, seed) => { const q = rng(seed); cyl(x, y + .11 * s, zz, .13 * s, .10 * s, .22 * s, 0, [.44, .22, .13], 18); for (let i = 0; i < n; i++) { const an = q() * 6.28, L = (.45 + q() * .5) * s, le = 1.15 - q() * .55, w = (.055 + q() * .035) * s, g = new T.PlaneGeometry(w * 2, 1, 2, 8), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) + .5, u = p.getX(k) / w, ww = Math.sin(Math.PI * Math.min(1, t * .92 + .06)) ** .7, up = Math.sin(t * 1.75) * L * le * .82, out = t * t * L * .85; const lx = u * w * ww, fold = Math.abs(u) * w * .35 * ww; p.setXYZ(k, x + Math.cos(an) * out - Math.sin(an) * lx, y + .21 * s + up + fold, zz + Math.sin(an) * out + Math.cos(an) * lx); } g.computeVertexNormals(); put(g, 11, [.045 + q() * .02, .15 + q() * .05, .055]); } };
  shade(2.75, -2.15, 1.0, .9, .55); plant(2.75, 0, -2.15, 1.45, 15, 5); plant(-3.08, 1.92, .75, .55, 11, 8); plant(-2.65, .47, -2.45, .5, 10, 12);
  put(new T.PlaneGeometry(.62, .88).rotateY(-Math.PI / 2).translate(3.255, 1.62, -1.0), 13); // the picture of a black sun
  box(3.27, 1.62, -1.0, .02, .92, .66, 0, [.05, .04, .04]); box(3.05, .45, 1.3, .42, .9, .9, 0, [.17, .09, .05], .015); shade(3.0, 1.3, .8, 1.3, .5); ball(3.02, .99, 1.12, .08, .09, .08, 0, [.36, .32, .27]); for (let i = 0; i < 6; i++) box(3.03, .915 + i * .028, 1.48, .20 - i * .01, .026, .27, 14, cols[i % 7], 0, [0, (i * 7 % 5 - 2) * .06]);
}
function catGeo() { // asleep on the arm of the sofa
  const C = [.030, .027, .030]; ball(0, .075, 0, .105, .082, .165, 12, C, 18); ball(.012, .095, -.150, .062, .056, .062, 12, C, 14); for (const k of [-1, 1]) { const g = new T.ConeGeometry(.022, .045, 4).rotateZ(-k * .25).translate(.012 + k * .036, .150, -.150); put(g, 12, C); } const curve = new T.CatmullRomCurve3([new V3(.02, .06, .15), new V3(.10, .04, .14), new V3(.135, .035, .02), new V3(.11, .03, -.09), new V3(.055, .035, -.155)]); put(new T.TubeGeometry(curve, 18, .020, 7), 12, C); return bag;
}
function headsetGeo() { // no maker's mark: a dark shell, a thin line of light, a strap
  const D = [.055, .058, .066]; box(0, 0, .045, .185, .096, .078, 10, D, .034); box(0, 0, -.004, .160, .088, .040, 2, [.05, .05, .055], .02); box(0, .0, .0815, .150, .007, .006, 15, [0, 0, 0], .002); for (const k of [-1, 1]) box(k * .050, -.012, .083, .012, .012, .005, 15, [0, 0, 0], .004);
  const n = 26, pos = [], idx = []; for (let i = 0; i <= n; i++) { const an = -Math.PI * .5 - .25 + (Math.PI + .5) * i / n, x = Math.sin(an) * .098, z = -.095 - Math.cos(an) * .118; for (const y of [-.017, .017]) for (const o of [0, .006]) pos.push(x * (1 + o * 9), y + .004, z - Math.cos(an) * o); } for (let i = 0; i < n; i++) { const q = i * 4; for (const [u, v] of [[0, 1], [1, 3], [3, 2], [2, 0]]) idx.push(q + u, q + u + 4, q + v, q + v, q + u + 4, q + v + 4); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); put(g, 2, [.10, .10, .11]); box(0, .066, -.10, .030, .010, .20, 2, [.10, .10, .11], .004, [-.05]); return bag;
}
function phoneGeo() { box(0, 0, 0, .076, .0085, .156, 10, [.01, .01, .012], .004); put(new T.PlaneGeometry(.070, .148).rotateX(-Math.PI / 2).translate(0, .0048, 0), 8); return bag; }
/** What the phone shows. */
function screen() { const e = document.createElement('canvas'); e.width = 384; e.height = 812; const x = e.getContext('2d'), t = new T.CanvasTexture(e); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; const wrap = (s, w) => { const o = ['']; for (const q of s.split(' ')) { const n = (o[o.length - 1] + ' ' + q).trim(); if (x.measureText(n).width > w) o.push(q); else o[o.length - 1] = n; } return o; };
  return { t, draw(time, name, lines) { const g = x.createLinearGradient(0, 0, 0, 812); g.addColorStop(0, '#101a2c'); g.addColorStop(1, '#231426'); x.fillStyle = g; x.fillRect(0, 0, 384, 812); x.fillStyle = '#dfe9f5'; x.textAlign = 'center'; x.font = '700 78px Archivo, sans-serif'; x.fillText(time, 192, 118); x.textAlign = 'left'; let y = 168; lines.forEach((s, i) => { x.font = '600 35px Archivo, sans-serif'; const w = wrap(s, 300), h = w.length * 43 + (i ? 34 : 80); x.fillStyle = 'rgba(52,70,108,.96)'; x.beginPath(); x.roundRect(14, y, 356, h, 26); x.fill(); if (!i) { x.fillStyle = '#e8794a'; x.beginPath(); x.arc(52, y + 37, 16, 0, 7); x.fill(); x.fillStyle = '#b9f5e4'; x.font = '800 32px Archivo, sans-serif'; x.fillText(name, 80, y + 48); } x.fillStyle = '#f2f6ff'; x.font = '600 35px Archivo, sans-serif'; w.forEach((q, k) => x.fillText(q, 38, y + (i ? 46 : 92) + k * 43)); y += h + 14; }); t.needsUpdate = true; } }; }

export class Room {
  constructor() {
    const u = { ...U, ...R }, mat = this.mat = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, side: T.DoubleSide }), dark = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, transparent: true, depthWrite: false });
    this.scene = new T.Scene(); const g = this.g = new T.Group(); this.scene.add(g); const r = rng(4); shell(r); furniture(r); const sh = bag.filter(q => q.attributes.aM.array[0] === 16), so = bag.filter(q => q.attributes.aM.array[0] !== 16); bag = []; this.set = mesh(mat, so); const s = mesh(dark, sh); s.renderOrder = 1; g.add(this.set, s);
    this.cat = mesh(mat, catGeo()); this.cat.position.set(1.20, .642, .84); this.cat.rotation.y = .25; this.phone = mesh(mat, phoneGeo()); this.headset = mesh(mat, headsetGeo()); g.add(this.cat, this.phone, this.headset); this.scr = screen(); R.uMap.value = this.scr.t;
    this.mats = []; const pm = part => { const m = new T.ShaderMaterial({ vertexShader: CHAR_VS, fragmentShader: PFS, side: part ? T.DoubleSide : T.FrontSide, uniforms: { ...U, ...R, uPart: { value: part }, uDis: { value: 0 }, uGl: { value: 0 }, uWind: { value: new V3() } } }); this.mats.push(m); return m; };
    this.rig = buildPerson(pm); g.add(this.rig.root); this.reset();
  }
  at(x, y, z) { this.g.position.set(x, y, z); R.uO.value.set(x, y, z); }
  reset() { const k = this; k.rig.root.visible = true; k.rig.set('uDis', 0); k.rig.set('uGl', 0); k.headset.visible = k.phone.visible = true; k.hs = 0; k.lean = 0; k.look = 0; k.grab = 0; k.rig.root.position.set(-.42, 0, .50); k.rig.root.rotation.y = Math.PI; k.phone.position.set(.10, .3985, -.12); k.phone.rotation.set(0, -.25, 0); R.uCut.value.w = -9; R.uK.value.set(1, 1, 1, 0); R.uPh.value.w = 0; R.uHs.value = 0; k.sit(); }
  sit() { this.rig.play('both', 'Sitting_Idle_Loop', { fade: .01, speed: .6 }); }
  /** Turns a bone so that it points somewhere else, in the world. */
  turn(bone, from, to, k = 1) { const o = this.rig.bones[bone]; this.rig.touch(o); qa.setFromUnitVectors(from.normalize(), to.normalize()); if (k < 1) qa.slerp(qb.identity(), 1 - k); o.parent.getWorldQuaternion(qb); o.quaternion.premultiply(qb.clone().invert().multiply(qa).multiply(qb)); o.updateWorldMatrix(false, true); }
  /** Puts a hand on a point: shoulder and elbow follow. out: where the elbow points. */
  hand(S, to, k, out) {
    const B_ = this.rig.bones, P = n => new V3().setFromMatrixPosition(B_[n + S].matrixWorld), s = P('upper_arm'), e = P('forearm'), h = P('hand'), t = h.clone().lerp(to, k), l1 = s.distanceTo(e), l2 = e.distanceTo(h), D = t.clone().sub(s), L = clamp(D.length(), .05, (l1 + l2) * .995); D.normalize(); t.copy(s).addScaledVector(D, L);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), was = e.clone().sub(s).addScaledVector(D, -e.clone().sub(s).dot(D)).normalize(), pole = was.lerp(out.clone().addScaledVector(D, -out.dot(D)).normalize(), k).addScaledVector(D, -was.dot(D)).normalize(), E = s.clone().addScaledVector(D, x).addScaledVector(pole, y);
    this.turn('upper_arm' + S, e.sub(s), E.clone().sub(s)); const e2 = P('forearm'), h2 = P('hand'); this.turn('forearm' + S, h2.sub(e2), t.sub(e2)); const kc = k * (this.fist ?? .55); for (const n in B_) if (/^(f_|thumb)/.test(n) && n.endsWith(S)) this.rig.bend(n, /thumb/.test(n) ? kc * .35 : kc * 1.0);
  }
  /** Where the headset sits when it is on. */
  worn(obj) { const s = this.rig.skel, i = s.bones.findIndex(q => q.name === B('head')); m4.multiplyMatrices(s.bones[i].matrixWorld, s.boneInverses[i]); m4.multiply(new T.Matrix4().makeTranslation(0, 1.678, .088)); m4.decompose(obj.p, obj.q, d); obj.p.sub(this.g.position); return obj; }
  update(dt) {
    const K = this, r = K.rig, t = G.time; r.update(dt); r.bend('spine001', K.lean * .30); r.bend('spine002', K.lean * .28); r.bend('spine003', K.lean * .16); r.bend('neck', -K.lean * .24 + K.look * .3); r.bend('head', -K.lean * .16 + K.look * .4, K.side || 0); r.root.updateMatrixWorld(true);
    // the headset: on the table, then up in both hands, then on
    const h = K.hs, O = K.o ||= { p: new V3(), q: new T.Quaternion() }, tab = b.set(-.36, .445, -.13), tq = new T.Quaternion().setFromEuler(new T.Euler(0, .3, 0)); K.worn(O); const w = clamp(h, 0, 1), arc = Math.sin(Math.PI * w), e = w * w * (3 - 2 * w); K.headset.position.lerpVectors(tab, O.p, e).add(c.set(0, arc * .06, -arc * .16)); K.headset.quaternion.slerpQuaternions(tq, O.q, clamp(w * 1.25, 0, 1)); K.g.updateMatrixWorld(true);
    if (K.grab > 0) for (const S of ['L', 'R']) { const x = S === 'L' ? 1 : -1; a.set(x * (.108 + (K.let || 0) * .10), -.012, .012 - (K.let || 0) * .05).applyMatrix4(K.headset.matrixWorld); const k = S === 'R' ? clamp(K.grab * 1.3, 0, 1) : clamp(K.grab * 1.3 - .3, 0, 1); const out = new V3(x * .55, -.75, .25).applyQuaternion(r.root.quaternion); K.hand(S, a, k, out); }
    K.cat.scale.y = 1 + Math.sin(t * 1.5) * .022; R.uPh.value.set(K.phone.position.x, K.phone.position.y + .10, K.phone.position.z, R.uPh.value.w);
  }
  dispose() { this.scene.remove(this.g); this.g.removeFromParent(); this.g.traverse(o => o.geometry?.dispose()); this.mat.dispose(); this.mats.forEach(m => m.dispose()); this.scr.t.dispose(); }
}
