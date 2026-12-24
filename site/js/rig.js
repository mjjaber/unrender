// Characters. The skeleton and clips are Quaternius' CC0 library; everything worn is generated here.
import * as T from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { clone } from '../vendor/utils/SkeletonUtils.js';
import { U, GLSL, rng, clamp } from './shared.js';

const V3 = T.Vector3;
export const B = n => 'DEF-' + n;
let base, clips = {}, bindPts, boneNames;

const CHAR_VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute float aJ; attribute vec2 aT;
varying vec3 vN, vW, vB; varying float vJ; varying vec2 vT;
uniform float uGl; uniform vec3 uWind;
${GLSL}
void main(){
  vB = position; vJ = aJ; vT = aT;
  vec3 transformed = position, objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix*vec4(transformed,1.); vN = normalize(mat3(modelMatrix)*objectNormal);
  w.xyz += uWind*aT.y*aT.y;
  if(uGl > .001){ float s = floor(w.y*11.), k = floor(uTime*20.); float on = step(1.-uGl, h21(vec2(s,k)));
    vec3 r = normalize(cross(w.xyz-uCam, vec3(0,1,0))); w.xyz += r*on*(h21(vec2(s,k+9.))-.5)*.55*min(1.,uGl*2.); }
  vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w;
}`;
const CHAR_FS = /* glsl */`
varying vec3 vN, vW, vB; varying float vJ; varying vec2 vT;
uniform int uStyle; uniform vec3 uBase, uAccent; uniform vec3 uTint; uniform float uHit, uDis, uWarn, uGlow, uHero;
${GLSL}
#define ICE uTint // the light of his weapon
void main(){
  vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n;
  vec3 V = normalize(vW-uCam); float nv = max(dot(-V,n),0.);
  float edgeD = 0.;
  if(uDis > 0.){ float q = h21(floor(vB.xy*26.)+floor(vB.z*26.)*7.); q = mix(q, clamp(vB.y*.5,0.,1.), .45); if(q < uDis*1.05) discard; edgeD = smoothstep(.12,.0,q-uDis*1.05); }
  vec3 base = uBase, em = vec3(0.); float gloss = 24., spec = .35, refl = .25;
  if(uStyle == 0){                       // hero bodysuit, boots, mask
    float boot = step(vB.y,.40), head = step(1.545,vB.y)*step(abs(vB.x),.14);
    base = mix(vec3(.013,.011,.014), vec3(.007), max(boot,vJ)); refl = mix(.18,.6,max(head,boot)); spec = .6; gloss = mix(20.,70.,head);
    em += ICE*smoothstep(.007,.003,abs(vB.y-.40))*(.25+uGlow)*step(.02,vB.y);
    em += ICE*smoothstep(.006,.002,abs(abs(vB.x)-.60))*(.35+uGlow)*step(1.2,vB.y);
  } else if(uStyle == 1){                // coat, collar and tails; crimson lining
    float w = vnoise(vB.xy*vec2(26.,9.)+vB.z*14.); base = vec3(.010,.0085,.011)*(.7+.7*w); gloss = 34.; spec = .8; refl = .30+.22*w;
    if(!gl_FrontFacing){ base = vec3(.150,.030,.018); spec = .2; refl = .06; em += vec3(.018,.004,.002); }
    em += uAccent*smoothstep(.022,.008,abs(vT.x-.968))*.42*step(.5,vT.x);        // hem
    em += ICE*step(1.5,vT.x)*(.5+uGlow);                                          // seam lights
  } else if(uStyle == 2){                // hair
    base = mix(vec3(.12,.12,.135), vec3(.40,.395,.42), vT.y); gloss = 40.; spec = .22; refl = .08; em += vec3(.018,.019,.023);
  } else if(uStyle == 3){                // glowing parts: visor, lights
    base = vec3(0.); em += uAccent*(1.6+uGlow*2.5);
  } else if(uStyle == 4){                // blade
    base = vec3(.10); refl = 1.3; spec = 2.2; gloss = 90.; float ed = smoothstep(.55,1.,vT.x); em += ICE*(ed*(.55+uGlow*2.6)+uGlow*.35);
  } else if(uStyle == 5){                // enemy: chalk mannequin with nothing where the face should be
    float grain = vnoise(vB.xy*60.+vB.z*40.); base = mix(uBase*(.80+.3*grain), vec3(.012), vJ); refl = .10; gloss = 18.; spec = .25;
    float crack = smoothstep(.030,.0,abs(vnoise(vB.xy*9.+vB.z*7.)-.5)); base *= 1.-.75*crack; em += uAccent*crack*(.10+.9*uWarn)*(1.-vJ);
    em += uAccent*vJ*(.10+.10*sin(uTime*3.+vB.y*9.)+uWarn*.7);
    if(vB.y > 1.525 && abs(vB.x) < .15){
      float ln = floor(vB.y*70.), k = floor(uTime*13.); base = vec3(.003); refl = .05; spec = .0;
      float bar = step(.60,h21(vec2(ln,k)))*step(vB.z*.0+.02,vB.z); em = uAccent*bar*(.55+1.6*uWarn)*step(abs(vB.x+(h21(vec2(ln,k+4.))-.5)*.08),.055);
    }
  } else if(uStyle == 6){                // black slab armour
    base = vec3(.010); refl = .75; spec = 1.; gloss = 60.; em += uAccent*step(.5,vT.x)*(.8+1.5*uWarn);
  } else if(uStyle == 7){                // dark fighting suit: wrapped forearms and shins, thin seams of light, a mask with two eyes
    float w = vnoise(vB.xy*vec2(34.,14.)+vB.z*20.), arm = step(.46,abs(vB.x))*step(1.2,vB.y), leg = step(vB.y,.50), wrap = max(arm,leg), q = arm > .5 ? abs(vB.x)*30.+vB.y*9. : vB.y*26.+vB.x*8., f = fract(q);
    base = mix(uBase*(.65+.6*w), uBase*2.1*(.35+.65*smoothstep(.0,.35,f)*smoothstep(1.,.8,f)), wrap); base = mix(base, vec3(.008), vJ*.8); refl = .10; spec = .35; gloss = 22.;
    em += uAccent*(smoothstep(.006,.002,abs(abs(vB.x)-.46))*step(1.2,vB.y)+smoothstep(.007,.002,abs(vB.y-.50))+smoothstep(.007,.002,abs(vB.y-1.02)))*(.45+1.4*uWarn);
    if(vB.y > 1.545 && abs(vB.x) < .15 && vT.x < .2){ base = vec3(.006); vec2 e = vec2(abs(vB.x)-.036, vB.y-1.672-abs(vB.x)*.22); em = uAccent*smoothstep(1.,.55,length(e/vec2(.024,.0085)))*step(.03,vB.z)*(1.9+2.*uWarn); }
  }
  float d = dot(n,uSun), key = smoothstep(-.12,.55,d);
  vec3 sunC = mix(uSunC*1.15, vec3(.75,.95,1.1), uFocus*.75), F = fill(n);
  vec3 col = base*(sunC*key*1.5 + F*1.7 + vec3(.030,.032,.036)*(.6+.4*n.y));
  vec3 rf = reflect(V,n); float fr = .06+.94*pow(1.-nv,4.);
  col += skyLite(rf)*fr*refl*1.8;
  col += sunC*pow(max(dot(rf,uSun),0.),gloss)*spec*.55;
  col += mix(vec3(1.,.13,.06), ICE*.75, uHero)*pow(1.-nv,3.)*mix(.10,.21,uHero)*(.45+.55*max(n.y,0.));
  if(uLight.w > 0.){ vec3 l = uLight.xyz-vW; float q = dot(l,l); col += (base+.03)*ICE*uLight.w*max(dot(n,l)/sqrt(q),0.)/(1.+q*.25)*2.; }
  if(uStyle == 7) col += uAccent*pow(1.-nv,2.6)*.20 + base*vec3(.3)*(.5+.5*n.y);
  if(uStyle == 5) col += base*vec3(.34,.27,.27)*(.55+.45*n.y) + vec3(1.,.12,.06)*pow(1.-nv,2.2)*.22; // enemies must read at a distance
  col += em; col = mix(col, vec3(3.2,2.9,2.8), uHit*.85); col += mix(vec3(1.,.16,.07),ICE,.35)*edgeD*4.;
  gl_FragColor = vec4(fogged(col,vW),1.);
}`;

export function charMat(style, o = {}) {
  return new T.ShaderMaterial({ vertexShader: CHAR_VS, fragmentShader: CHAR_FS, side: o.side ?? T.FrontSide,
    uniforms: { ...U, uStyle: { value: style }, uBase: { value: new T.Color(...(o.base || [.46, .43, .42])) }, uAccent: { value: new T.Color(...(o.accent || [1, .07, .04])) },
      uGl: { value: 0 }, uHit: { value: 0 }, uDis: { value: 0 }, uWarn: { value: 0 }, uGlow: { value: 0 }, uHero: { value: o.hero ? 1 : 0 }, uWind: { value: new V3() }, ...(o.share || {}) } });
}
// every character geometry carries aJ (joint mask) and aT (paint coordinates)
function finish(g, aT) {
  const n = g.attributes.position.count;
  if (!g.attributes.aJ) g.setAttribute('aJ', new T.BufferAttribute(new Float32Array(n), 1));
  if (!g.attributes.aT) { const a = new Float32Array(n * 2); if (aT) for (let i = 0; i < n; i++) { a[i * 2] = aT[0]; a[i * 2 + 1] = aT[1]; } g.setAttribute('aT', new T.BufferAttribute(a, 2)); }
  return g;
}
function merged(list) { list = list.map(g => { g = finish(g.index ? g.toNonIndexed() : g); g.deleteAttribute('uv'); return g; }); return mergeGeometries(list); }

export async function loadFighter(buf) {
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  const skins = []; gltf.scene.traverse(o => { if (o.isSkinnedMesh) skins.push(o); });
  const gs = skins.map(m => { const g = m.geometry.clone(), j = /Joint/i.test(m.material.name) ? 1 : 0; g.setAttribute('aJ', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(j), 1)); return finish(g); });
  const mesh = new T.SkinnedMesh(mergeGeometries(gs), skins[0].material);
  const par = skins[0].parent; mesh.bind(skins[0].skeleton, skins[0].bindMatrix); mesh.name = 'body'; mesh.frustumCulled = false;
  skins.forEach(s => s.removeFromParent()); gltf.scene.add(mesh); gltf.scene.updateMatrixWorld(true);
  base = gltf.scene; boneNames = mesh.skeleton.bones.map(b => b.name);
  // split every clip into legs and torso so the two can play different things
  const upper = /spine00[23]|neck|head|shoulder|arm|hand|f_|thumb/;
  for (const c of gltf.animations) {
    const u = c.tracks.filter(t => upper.test(t.name)), l = c.tracks.filter(t => !upper.test(t.name) && !/^root/.test(t.name));
    clips[c.name] = { dur: c.duration, U: new T.AnimationClip(c.name + 'U', c.duration, u), L: new T.AnimationClip(c.name + 'L', c.duration, l) };
  }
  // sample points used to wrap clothes around the body
  const p = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight; bindPts = [];
  for (let i = 0; i < p.count; i++) bindPts.push({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), i: [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], w: [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)] });
}

/** More clips for the same skeleton, as plain numbers (see tools/prep_scenes.mjs). Only the story scenes need them. */
export function addClips(data) {
  const upper = /spine00[23]|neck|head|shoulder|arm|hand|f_|thumb/, bin = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  for (const [name, { d, T: tr }] of Object.entries(data)) { if (clips[name]) continue; const all = Object.entries(tr).map(([key, [t, v]]) => { const q = /quaternion$/.test(key), dot = key.lastIndexOf('.'); key = T.PropertyBinding.sanitizeNodeName(key.slice(0, dot)) + key.slice(dot); const times = Float32Array.from(new Uint16Array(bin(t)), x => x / 1000), vals = Float32Array.from(new Int16Array(bin(v)), x => x / (q ? 32767 : 10000)); return q ? new T.QuaternionKeyframeTrack(key, times, vals) : new T.VectorKeyframeTrack(key, times, vals); });
    clips[name] = { dur: d, U: new T.AnimationClip(name + 'U', d, all.filter(t => upper.test(t.name))), L: new T.AnimationClip(name + 'L', d, all.filter(t => !upper.test(t.name) && !/^root/.test(t.name))) }; }
}
/** Radius of the convex outline of pts (2D) in direction a, so cloth bridges the gaps between muscles. */
function outline(pts, cx, cy, n) {
  const M = 40, h = []; for (let k = 0; k < M; k++) { const a = k / M * 6.28319, c = Math.cos(a), s = Math.sin(a); let m = .001; for (const p of pts) m = Math.max(m, (p[0] - cx) * c + (p[1] - cy) * s); h.push(m); }
  const out = []; for (let k = 0; k <= n; k++) { const a = k / n * 6.28319; let r = 9; for (let q = 0; q < M; q++) { const d = Math.cos(a - q / M * 6.28319); if (d > .2) r = Math.min(r, h[q] / d); } out.push(r); } return out;
}
function skinFrom(x, y, z, filter) {
  const best = []; for (const p of bindPts) { if (filter && !filter(p)) continue; const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (best.length < 10) { best.push([d, p]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[9][0]) { best[9] = [d, p]; best.sort((a, b) => a[0] - b[0]); } }
  const acc = {}; for (const [d, p] of best) for (let k = 0; k < 4; k++) if (p.w[k] > 0) acc[p.i[k]] = (acc[p.i[k]] || 0) + p.w[k] / (d + 1e-4);
  const e = Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, b) => a + b[1], 0); while (e.length < 4) e.push([0, 0]);
  return { i: e.map(x => +x[0]), w: e.map(x => x[1] / s) };
}
/** Lofts rings [{pts:[V3...], t}] into a skinned tube. */
function loft(rings, skinFilter, tFn, flip) {
  const n = rings[0].length, pos = [], si = [], sw = [], aT = [], idx = [];
  rings.forEach((r, ri) => r.forEach((p, k) => { pos.push(p.x, p.y, p.z); const s = skinFrom(p.x, p.y, p.z, skinFilter); si.push(...s.i); sw.push(...s.w); aT.push(...tFn(ri / (rings.length - 1), k / (n - 1), p)); }));
  for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < n - 1; k++) { const a = r * n + k, b = a + 1, c = a + n, d = c + 1; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.setAttribute('aT', new T.Float32BufferAttribute(aT, 2)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('aJ', new T.BufferAttribute(new Float32Array(pos.length / 3), 1)); // weld the seam's normals
  const N = g.attributes.normal; for (let r = 0; r < rings.length; r++) { const a = r * n, b = a + n - 1; if (rings[r][0].distanceTo(rings[r][n - 1]) < 1e-4) { const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
let coatGeo;
function coatGeometry() {
  if (coatGeo) return coatGeo; const n = 26, parts = [];
  { // torso
    const rings = [], f = p => Math.abs(p.x) < .23 && p.y > .85 && p.y < 1.56;
    for (let r = 0; r <= 13; r++) {
      const y = .93 + r / 13 * .575, lim = y > 1.33 ? .20 : .24, pts = bindPts.filter(p => Math.abs(p.y - y) < .035 && Math.abs(p.x) < lim).map(p => [p.x, p.z]);
      const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length, o = outline(pts, 0, cz, n), off = .020 + .012 * Math.max(0, 1 - r / 4);
      rings.push(o.map((q, k) => { const a = k / n * 6.28319; return new V3(Math.cos(a) * (q + off), y, cz + Math.sin(a) * (q + off)); }));
    }
    parts.push(loft(rings, f, (v, u, p) => { const seam = Math.abs(p.x + .055 - (p.y - .95) * .13) < .012 && p.z > 0 ? 1.6 : 0; return [seam, 0]; }, true));
  }
  for (const s of [-1, 1]) { // sleeves
    const rings = [], f = p => p.x * s > .12 && p.y > 1.25;
    for (let r = 0; r <= 12; r++) {
      const x = .165 + r / 12 * .525, pts = bindPts.filter(p => Math.abs(p.x * s - x) < .035 && p.y > 1.28 && p.y < 1.62).map(p => [p.y, p.z]);
      const cy = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length, o = outline(pts, cy, cz, 16), off = .013 + .020 * Math.max(0, (r - 7) / 5);
      rings.push(o.map((q, k) => { const a = k / 16 * 6.28319; return new V3(x * s, cy + Math.cos(a) * (q + off), cz + Math.sin(a) * (q + off)); }));
    }
    parts.push(loft(rings, f, v => [v > .5 ? v * .985 : 0, 0], s < 0));
  }
  { // collar: tall, open at the throat, higher on the left
    const rings = [], m = 20, k3 = boneNames.indexOf('DEF-spine003');
    for (let r = 0; r <= 4; r++) { const v = r / 4, ring = []; for (let k = 0; k <= m; k++) { const a = -Math.PI / 2 + (k / m - .5) * 5.0, side = Math.cos(a), hgt = .150 + .035 * side + .02 * Math.max(0, -Math.sin(a)); const rad = .098 + v * .040; ring.push(new V3(Math.cos(a) * rad * 1.12, 1.475 + v * hgt, -.012 + Math.sin(a) * rad)); } rings.push(ring); }
    const g = loft(rings, p => Math.abs(p.x) < .1 && p.y > 1.3 && p.y < 1.48, v => [v * .99, 0], true);
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (k3 >= 0) for (let i = 0; i < si.count; i++) { si.setXYZW(i, k3, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0); }
    parts.push(g);
  }
  return coatGeo = mergeGeometries(parts);
}
function hairGeometry() {
  const r = rng(9), pos = [], aT = [], C = new V3(0, 1.715, .012), R = new V3(.092, .118, .108);
  const strand = (root, dir, len, wid) => {
    const side = new V3().crossVectors(dir, root.clone().sub(C)).normalize(), out = root.clone().sub(C).normalize(), P = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4, c = root.clone().addScaledVector(dir, len * t).addScaledVector(out, .030 * Math.sin(t * 2.6)).add(new V3(0, -len * .34 * t * t, 0)), w = wid * (1 - t ** 1.7) + .0008; P.push([c.clone().addScaledVector(side, w), c.clone().addScaledVector(out, w * .55), c.clone().addScaledVector(side, -w), t]); }
    for (let k = 0; k < 4; k++) for (const [a, b] of [[0, 1], [1, 2]]) { const A = P[k], D = P[k + 1]; const q = [A[a], D[a], A[b], A[b], D[a], D[b]], t = [A[3], D[3], A[3], A[3], D[3], D[3]]; q.forEach((v, i) => { pos.push(v.x, v.y, v.z); aT.push(0, t[i]); }); }
  };
  for (let i = 0; i < 150; i++) {
    const th = r() * 6.283, ph = Math.acos(1 - r() * 1.18); const u = new V3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    if (u.z > .45 && u.y < .55) continue; const root = C.clone().add(u.clone().multiply(R));
    const dir = new V3(u.x * .55 + (r() - .5) * .35 + .12, .34 - Math.max(0, -u.z) * .55 + r() * .22, -.9 + r() * .15).normalize();
    strand(root, dir, .085 + r() * .085 + Math.max(0, -u.z) * .05, .013 + r() * .012);
  }
  for (let i = 0; i < 9; i++) { const x = (r() - .2) * .09; strand(new V3(x, 1.80 + r() * .02, .088), new V3(x * 2 + .35, .15 - r() * .5, .55).normalize(), .10 + r() * .07, .011); } // fringe over one eye
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(aT, 2)); g.computeVertexNormals(); return finish(g);
}
/** The person's hair: short and untidy, all round the head. */
function mopGeometry() {
  const r = rng(21), pos = [], aT = [], C = new V3(0, 1.700, .006), R = new V3(.088, .112, .106); for (let i = 0; i < 420; i++) {
    const th = r() * 6.283, ph = Math.acos(1 - r() * 1.42), u = new V3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)); if (u.z > .30 && u.y < .62 || u.y < .05 && u.z > -.15) continue;
    const o = C.clone().add(u.clone().multiply(R)), down = new V3(u.x * .8 + (r() - .5) * .9, -.35 - r() * .5 + Math.max(0, u.y) * .75, u.z * .9 + (r() - .5) * .7 + Math.max(0, u.y) * .55).normalize(), len = .05 + r() * .045, w = .010 + r() * .008, side = new V3().crossVectors(down, u).normalize(), P = [];
    for (let k = 0; k <= 3; k++) { const t = k / 3, c = o.clone().addScaledVector(down, len * t).addScaledVector(u, .016 * Math.sin(t * 2.4) + .004), q = w * (1 - t ** 2.2) + .0006; P.push([c.clone().addScaledVector(side, q), c.clone().addScaledVector(u, q * .5), c.clone().addScaledVector(side, -q), .15 + t * .85 * (.6 + r() * .4)]); }
    for (let k = 0; k < 3; k++) for (const [a, b] of [[0, 1], [1, 2]]) { const A = P[k], D = P[k + 1], q = [A[a], D[a], A[b], A[b], D[a], D[b]], t = [A[3], D[3], A[3], A[3], D[3], D[3]]; q.forEach((v, n) => { pos.push(v.x, v.y, v.z); aT.push(0, t[n]); }); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(aT, 2)); g.computeVertexNormals(); return finish(g);
}
function bandGeometry(cy, rx, rz, cz, h, a0, a1, bulge = 0) { // curved strip around the head
  const n = 14, pos = [], idx = []; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n, hh = h * (1 - .55 * Math.abs(k / n - .35)); for (const s of [-1, 1]) pos.push(Math.sin(a) * rx, cy + s * hh, cz + Math.cos(a) * rz); }
  for (let k = 0; k < n; k++) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return finish(g);
}
export const BLADE = { from: .14, to: .98 };
export function katana(glowU, accent) {
  const grp = new T.Group(), n = 14, pos = [], aT = [], L = BLADE.to - BLADE.from;
  const P = t => ({ z: BLADE.from + L * t, y: -.055 * Math.sin(t * 1.5) * t * .9 }), sec = t => { const c = P(t), w = .0165 * (1 - .15 * t) * (t > .93 ? (1 - (t - .93) / .07 * .96) : 1); return [[0, c.y - w - (t > .93 ? w * .2 : 0), c.z, 1], [.0042, c.y + w * .45, c.z, .2], [0, c.y + w, c.z, 0], [-.0042, c.y + w * .45, c.z, .2]]; };
  for (let k = 0; k < n; k++) { const A = sec(k / n), D = sec((k + 1) / n); for (let q = 0; q < 4; q++) { const b = (q + 1) % 4; for (const v of [A[q], A[b], D[q], A[b], D[b], D[q]]) { pos.push(v[0], v[1], v[2]); aT.push(v[3], 0); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(aT, 2)); g.computeVertexNormals();
  const share = { uGlow: glowU }, blade = new T.Mesh(finish(g), charMat(accent ? 3 : 4, { side: T.DoubleSide, hero: !accent, accent, share: accent ? {} : share }));
  const grip = merged([new T.BoxGeometry(.022, .032, .27).translate(0, 0, .0), new T.CylinderGeometry(.042, .042, .010, 6).rotateX(Math.PI / 2).translate(0, 0, .137)]);
  const handle = new T.Mesh(grip, charMat(6, { accent: [1, .06, .04] })); grp.add(blade, handle); grp.blade = blade; return grp;
}

const _m = new T.Matrix4(), _q = new T.Quaternion();
export class Rig {
  constructor(bodyMat) {
    this.model = clone(base); this.bones = {}; this.model.traverse(o => { if (o.isBone || /^DEF|^root/.test(o.name)) this.bones[o.name.replace('DEF-', '')] = o; if (o.isSkinnedMesh) this.body = o; });
    this.body.material = bodyMat; this.body.frustumCulled = false; this.skel = this.body.skeleton;
    this.pivot = new T.Group(); this.root = new T.Group(); this.pivot.position.y = .95; this.model.position.y = -.95; this.pivot.add(this.model); this.root.add(this.pivot);
    this.mix = new T.AnimationMixer(this.model); this.layers = { U: { act: {}, cur: null }, L: { act: {}, cur: null } };
    this.mats = [bodyMat]; this.dirty = new Map();
  }
  /** Adds a mesh designed in the T-pose to a bone. */
  attach(bone, obj, pos, quat) {
    const i = this.skel.bones.findIndex(b => b.name === B(bone)), inv = this.skel.boneInverses[i], g = new T.Group();
    inv.decompose(g.position, g.quaternion, g.scale); g.add(obj); if (pos) obj.position.copy(pos); if (quat) obj.quaternion.copy(quat); this.skel.bones[i].add(g);
    obj.traverse(o => { o.frustumCulled = false; if (o.material && !this.mats.includes(o.material)) this.mats.push(o.material); }); return obj;
  }
  wear(geo, mat) { const m = new T.SkinnedMesh(geo, mat); m.bind(this.skel, this.body.bindMatrix); m.frustumCulled = false; this.body.parent.add(m); this.mats.push(mat); return m; }
  bindPos(bone) { const i = this.skel.bones.findIndex(b => b.name === B(bone)); return new V3().setFromMatrixPosition(_m.copy(this.skel.boneInverses[i]).invert()); }
  /** Plays a clip on a layer. from/to pick a slice; hold stops on the last frame. */
  play(layer, name, o = {}) {
    if (layer === 'both') { this.play('U', name, o); this.play('L', name, o); return; }
    const Y = this.layers[layer], key = o.key || name; let a = Y.act[key];
    if (!a) { const c = clips[name][layer]; const act = this.mix.clipAction(o.key ? c.clone() : c); act.enabled = true; act.setEffectiveWeight(0); act.play(); a = Y.act[key] = { act, w: 0, dur: clips[name].dur, key }; }
    if (Y.cur === a && !o.restart) { if (o.speed !== undefined) a.speed = o.speed; return a; }
    a.from = o.from || 0; a.to = o.to || a.dur; a.speed = o.speed ?? 1; a.loop = o.loop ?? !(o.hold || o.to); a.fade = o.fade ?? .16; a.done = false;
    if (o.restart || a.w < .02 || !a.loop) a.t = o.sync !== undefined ? o.sync : a.from; Y.cur = a; Y.fade = a.fade; return a;
  }
  /** The mixer only rewrites a bone when its clip value changes, so anything posed by hand must be put back first. */
  touch(b) { if (!this.dirty.has(b)) this.dirty.set(b, [b.quaternion.clone(), b.position.clone()]); }
  update(dt) {
    for (const [b, [q, p]] of this.dirty) { b.quaternion.copy(q); b.position.copy(p); } this.dirty.clear();
    for (const k in this.layers) { const Y = this.layers[k]; let sum = 0;
      for (const n in Y.act) { const a = Y.act[n]; const on = a === Y.cur; a.w = clamp(a.w + (on ? 1 : -1) * dt / Math.max(Y.fade || .15, .001), 0, 1);
        if (a.w > 0) { a.t += dt * a.speed; if (a.loop) { const L = a.to - a.from; a.t = a.from + (((a.t - a.from) % L) + L) % L; } else if (a.t >= a.to) { a.t = a.to; a.done = true; } a.act.time = a.t; }
        sum += a.w; }
      for (const n in Y.act) { const a = Y.act[n]; a.act.enabled = a.w > 0; a.act.setEffectiveWeight(sum > 0 ? a.w / sum : 0); a.act.setEffectiveTimeScale(0); }
    }
    this.mix.update(1e-6);
  }
  set(u, v) { for (const m of this.mats) if (m.uniforms[u]) m.uniforms[u].value = v; }
  bend(bone, x, y = 0, z = 0) { const b = this.bones[bone]; if (b) { this.touch(b); b.quaternion.multiply(_q.setFromEuler(_e.set(x, y, z))); } }
  dispose() { this.mix.stopAllAction(); this.mix.uncacheRoot(this.model); this.root.removeFromParent(); this.skel.dispose?.(); this.mats.forEach(m => m.dispose()); }
}
const _e = new T.Euler();

/** Coat tails: a small verlet cloth hung from the hips. */
export class Tails {
  constructor(scene, mat) {
    this.C = 15; this.R = 8; const { C, R } = this, n = C * R; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.len = [];
    this.anchor = []; for (let c = 0; c < C; c++) { const u = c / (C - 1), a = -Math.PI / 2 + (u - .5) * 5.35; this.anchor.push(new V3(Math.cos(a) * .178, 1.0, -.005 + Math.sin(a) * .150)); this.len.push((.80 + .16 * u + .05 * Math.sin(u * 9)) / (R - 1)); }
    const idx = [], aT = new Float32Array(n * 2), g = this.geo = new T.BufferGeometry(); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { aT[(r * C + c) * 2] = Math.max(r / (R - 1), 0) * .985; if (c === 0 || c === C - 1) aT[(r * C + c) * 2] = Math.max(aT[(r * C + c) * 2], .955); }
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = r * C + c; idx.push(a, a + 1, a + C, a + 1, a + C + 1, a + C); }
    g.setIndex(idx); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aT', new T.BufferAttribute(aT, 2)); finish(g);
    this.mesh = new T.Mesh(g, mat); this.mesh.frustumCulled = false; scene.add(this.mesh); this.o = new V3(); this.init = false; this.t = 0;
  }
  /** wind: world-space velocity of the air relative to the wearer. */
  update(rig, dt, wind) {
    const { C, R, p, q, anchor, len } = this, hips = rig.bones.hips, i = rig.skel.bones.indexOf(hips); _m.multiplyMatrices(hips.matrixWorld, rig.skel.boneInverses[i]);
    const o = new V3().setFromMatrixPosition(hips.matrixWorld), A = anchor.map(a => a.clone().applyMatrix4(_m).sub(o));
    if (!this.init) { for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const k = (r * C + c) * 3; p[k] = q[k] = A[c].x; p[k + 1] = q[k + 1] = A[c].y - r * len[c]; p[k + 2] = q[k + 2] = A[c].z; } this.init = true; this.o.copy(o); }
    // simulate relative to the hips, letting a little of their motion through as drag
    const dx = clamp((this.o.x - o.x) * .10, -.06, .06), dy = clamp((this.o.y - o.y) * .10, -.06, .06), dz = clamp((this.o.z - o.z) * .10, -.06, .06); this.o.copy(o);
    const caps = [['thighL', 'shinL', .098], ['shinL', 'footL', .072], ['thighR', 'shinR', .098], ['shinR', 'footR', .072]].map(([a, b, r]) => [new V3().setFromMatrixPosition(rig.bones[a].matrixWorld).sub(o), new V3().setFromMatrixPosition(rig.bones[b].matrixWorld).sub(o), r]);
    this.t += dt; const st = Math.min(dt, .033), g = -7.5 * st * st, damp = Math.pow(.965, dt * 60), wl = wind.length();
    // at speed a wave runs down the cloth, across the wind, and the two halves flap out of step
    const pull = Math.min(1, 10.5 / Math.max(wl, .01)) * 1.9, n = wl > .1 ? new V3(wind.x / wl, wind.y / wl, wind.z / wl) : new V3(0, 0, 1), up = new V3(0, 1, 0).addScaledVector(n, -n.y), side = new V3(); if (up.lengthSq() < .05) up.set(1, 0, 0).addScaledVector(n, -n.x); up.normalize(); side.crossVectors(up, n); const amp = clamp(wl - 5, 0, 14) * 4.6;
    for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) { const k = (r * C + c) * 3, fl = (.5 + .5 * Math.sin(this.t * 7 + c * .8 + r * .9)) * (1.6 + wl * 1.25), f = st * st * r / R, half = c < C / 2 ? 0 : 1.9, w1 = amp * Math.sin(this.t * 12.5 - r * 1.05 + c * .22 + half) + amp * .35 * Math.sin(this.t * 21 - r * 1.9 + c * .7), w2 = amp * .55 * Math.sin(this.t * 8.3 - r * .8 + half * 1.6);
      const vx = (p[k] - q[k]) * damp, vy = (p[k + 1] - q[k + 1]) * damp, vz = (p[k + 2] - q[k + 2]) * damp; q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2];
      p[k] += vx + dx + (wind.x * pull + up.x * w1 + side.x * w2 + fl * Math.sin(c * 1.7 + this.t * 3)) * f; p[k + 1] += vy + dy + g + (wind.y * pull + up.y * w1 + side.y * w2 + fl * .3) * f; p[k + 2] += vz + dz + (wind.z * pull + up.z * w1 + side.z * w2 + fl * Math.cos(c * 2.1 + this.t * 2.6)) * f; }
    const link = (a, b, L, wa, stiff) => { const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.hypot(x, y, z) || 1e-5, e = (d - L) / d * stiff; p[a] += x * e * wa; p[a + 1] += y * e * wa; p[a + 2] += z * e * wa; p[b] -= x * e * (1 - wa); p[b + 1] -= y * e * (1 - wa); p[b + 2] -= z * e * (1 - wa); };
    for (let it = 0; it < 5; it++) {
      for (let c = 0; c < C; c++) { const k = c * 3; p[k] = A[c].x; p[k + 1] = A[c].y; p[k + 2] = A[c].z; }
      for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) { const k = (r * C + c) * 3; link(k - C * 3, k, len[c], r === 1 ? 0 : .5, 1);
        if (c) { const L = .068 * (1 + r * .075); const d = Math.hypot(p[k] - p[k - 3], p[k + 1] - p[k - 2], p[k + 2] - p[k - 1]); if (d > L * 1.05 || d < L * .6) link(k - 3, k, d > L ? L * 1.05 : L * .6, .5, .8); } }
      for (const [a, b, rad] of caps) { const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, ll = abx * abx + aby * aby + abz * abz; for (let k = C * 3; k < p.length; k += 3) { const t = clamp(((p[k] - a.x) * abx + (p[k + 1] - a.y) * aby + (p[k + 2] - a.z) * abz) / ll, 0, 1), x = p[k] - a.x - abx * t, y = p[k + 1] - a.y - aby * t, z = p[k + 2] - a.z - abz * t, d2 = x * x + y * y + z * z; if (d2 < rad * rad && d2 > 1e-8) { const d = Math.sqrt(d2), e = (rad - d) / d; p[k] += x * e; p[k + 1] += y * e; p[k + 2] += z * e; } } }
    }
    const P = this.geo.attributes.position; P.array.set(p); P.needsUpdate = true; this.mesh.position.copy(o); this.geo.computeVertexNormals();
  }
}

export function buildHero(scene) {
  const glow = { value: 0 }, wind = { value: new V3() }, share = { uGlow: glow };
  const rig = new Rig(charMat(0, { hero: true, share })); rig.glow = glow; rig.wind = wind;
  const coatMat = charMat(1, { hero: true, accent: [1, .34, .20], side: T.DoubleSide, share }); rig.wear(coatGeometry(), coatMat);
  rig.attach('head', new T.Mesh(hairGeometry(), charMat(2, { hero: true, side: T.DoubleSide, share: { uWind: wind } })));
  rig.attach('head', new T.Mesh(bandGeometry(1.695, .101, .124, .012, .017, -.35, 1.25), charMat(3, { side: T.DoubleSide, share: { ...share, uAccent: U.uTint } })));
  // shoulder plate, right side only
  const plate = merged([new T.BoxGeometry(.15, .035, .16).rotateZ(.12).translate(-.225, 1.505, -.005), new T.BoxGeometry(.11, .03, .14).rotateZ(.05).translate(-.31, 1.485, -.005)]);
  rig.attach('upper_armR', new T.Mesh(plate, charMat(6, { hero: true, share: { uAccent: U.uTint } })));
  // scabbard on the left hip
  const sc = merged([new T.BoxGeometry(.034, .048, .82), finish(new T.BoxGeometry(.036, .05, .02), [1, 0]).translate(0, 0, .36)]);
  rig.attach('hips', new T.Mesh(sc, charMat(6, { hero: true, accent: [1, .40, .24] })), new V3(.215, .99, -.14), new T.Quaternion().setFromEuler(new T.Euler(.42, .18, 0)));
  const hand = rig.bindPos('handR'); rig.sword = rig.attach('handR', katana(glow), new V3(hand.x - .085, hand.y - .030, hand.z + .03));
  const hl = rig.bindPos('handL'); rig.swordL = rig.attach('handL', katana(glow), new V3(hl.x + .085, hl.y - .030, hl.z + .03)); rig.swordL.visible = false; // held here while the right hand is on a wall
  rig.tails = new Tails(scene, coatMat); scene.add(rig.root); return rig;
}
/** The person on the sofa: the same body in a hoodie and jeans. mat(part) makes the material: 0 body, 1 hoodie, 2 hair. */
export function buildPerson(mat) {
  const rig = new Rig(mat(0)); rig.wear(coatGeometry(), mat(1)); rig.attach('head', new T.Mesh(mopGeometry(), mat(2)));
  const hood = new T.TorusGeometry(.105, .046, 10, 24), p = hood.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = Math.max(0, y / .15); p.setXYZ(i, x * 1.12, y * 1.05 + b * .02, z * (1 + b * .9) - b * .02); } hood.rotateX(-Math.PI / 2 - .38); hood.translate(0, 1.512, -.045); hood.computeVertexNormals();
  rig.attach('spine003', new T.Mesh(finish(hood.toNonIndexed(), [.5, 0]), mat(1))); return rig;
}
export { finish, merged, clips, CHAR_VS };
