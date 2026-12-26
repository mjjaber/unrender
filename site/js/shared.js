// Shared state, uniforms and GLSL used by every part of the game.
import * as T from 'three';

export const TILE = 960;          // the city repeats every 960 m: fly far enough and the simulation loops
export const G = { air: 2, ts: 1, time: 0, wtime: 0, quality: null, enemies: [], shake: 0, hitstop: 0, state: 'menu' };

export const U = {
  uTime: { value: 0 }, uWT: { value: 0 },
  uCam: { value: new T.Vector3() },           // camera, world space
  uCamT: { value: new T.Vector3() },          // camera, wrapped into the tile (keeps precision far out)
  uTint: { value: new T.Vector3(.56, .9, 1) }, // the light of the weapon in his hand
  uSun: { value: new T.Vector3(0.10, 0.235, -1).normalize() },
  uZen: { value: new T.Vector3() }, uHaz: { value: new T.Vector3() }, uGlo: { value: new T.Vector3() }, uSunC: { value: new T.Vector3() }, // the sky of the moment, see mood.js
  uAlarm: { value: 0 }, uRainK: { value: 0 }, uEco: { value: 0 }, // 1 = the red sky of a fight; how hard it rains
  uFocus: { value: 0 },                       // 0..1 slow-motion look
  uPulse: { value: new T.Vector4(0, 0, 0, 0) }, // xyz origin, w radius of the reveal wave
  uBreaks: { value: Array.from({ length: 6 }, () => new T.Vector4(0, -9999, 0, 0)) }, // unrendered zones
  uBossA: { value: Array.from({ length: 8 }, () => new T.Vector4()) }, uBossB: { value: Array.from({ length: 8 }, () => new T.Vector4()) }, // the giant's limbs, for the walls he walks through
  uGoneA: { value: Array.from({ length: 8 }, () => new T.Vector4()) }, uGoneB: { value: Array.from({ length: 8 }, () => new T.Vector4()) }, uGoneN: { value: 0 }, // demolished buildings: centre and half size; foot, rebuilt height, top, floating piece
  uLight: { value: new T.Vector4(0, -999, 0, 0) }, // one moving point light (blade, explosions): xyz, strength
};

// Difficulty: damage taken, enemy health, how many may shoot at once, aim time, and what a lazy (untimed) block costs.
export const DIFF = {
  story: { block: .8, dmg: .8, hp: 1, tokens: 2, aim: 1.12, guard: 0, extra: 0, lead: .4 },
  normal: { dmg: 1.2, hp: 1.1, tokens: 3, aim: .95, guard: 6, extra: 0, lead: .7 },
  hard: { block: 1.15, dmg: 1.8, hp: 1.5, tokens: 5, aim: .74, guard: 10, extra: 1, lead: 1 },
};
G.diff = DIFF.normal;
G.has = n => (G.director?.done || 0) >= n; // the hunters he beats leave their powers behind

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapD = d => d - TILE * Math.round(d / TILE);
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Five districts around the spire: 0 core, 1 garden, 2 works, 3 market, 4 old town. The shader has the same function.
export const district = (x, z) => { const a = wrapD(x - 520), b = wrapD(z - 440); return a * a + b * b < 150 * 150 ? 0 : a < 0 ? (b < 0 ? 1 : 4) : b < 0 ? 2 : 3; };
export const DCOL = [[.72, .58, 1], [.42, .95, .74], [1, .60, .28], [1, .47, .34], [.40, .78, 1]];

// Two streets are canals: one runs along z at x = 240, one along x at z = 640. Cross streets bridge them.
export const CANAL = { x: 240, z: 640 };
export const canalAt = (x, z, pad = 0) => (Math.abs(wrapD(x - CANAL.x)) < 7 + pad && Math.abs(((z + 40) % 80 + 80) % 80 - 40) > 7) || (Math.abs(wrapD(z - CANAL.z)) < 7 + pad && Math.abs(((x + 40) % 80 + 80) % 80 - 40) > 7);

export const GLSL = /* glsl */`
#define TILE ${TILE.toFixed(1)}
uniform float uTime, uWT, uFocus, uAlarm, uRainK, uEco;
uniform vec3 uCam, uCamT, uSun, uZen, uHaz, uGlo, uSunC;
uniform vec4 uPulse, uBreaks[6], uLight;
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }

// Cheap sky: used as the backdrop, as the fog colour and as every reflection, so they always agree.
vec3 skyLite(vec3 d){
  float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  float az = dot(normalize(d.xz+1e-5), normalize(uSun.xz))*.5+.5;
  vec3 hor = mix(uHaz, uGlo, pow(az, 2.6));
  vec3 c = mix(uZen, hor, exp(-y*mix(5.4,4.2,az)));
  c += uSunC*(pow(s,12.)*.13 + pow(s,80.)*.28);
  float l = dot(c, vec3(.4,.5,.3));
  return mix(c, l*vec3(.62,.86,1.05), uFocus*.72)*(1.-uFocus*(1.-uAlarm)*.55); // slow motion dims a bright sky, so the wireframe reads
}
// Soft light from the whole sky on a surface facing n. Everything that is not a lamp is lit by this and the sun.
vec3 fill(vec3 n){ return (uHaz*(.80-.20*n.y)+uZen*(.70+.55*n.y))*(1.-uFocus*(1.-uAlarm)*.55); }
vec3 alarmed(vec3 c){ return mix(c, vec3(1.,.10,.06)*max(c.r,max(c.g,c.b)), uAlarm*.78); } // in a fight every lamp in the city turns red
vec3 neon(float h){ h = fract(h)*6.; return alarmed(h<1.?vec3(.25,.90,1.):h<2.?vec3(.30,.55,1.):h<3.?vec3(.66,.40,1.):h<4.?vec3(1.,.32,.86):h<5.?vec3(.48,.36,1.):vec3(.70,.92,1.)); }
vec3 fogged(vec3 col, vec3 wp){
  vec3 v = wp-uCam; float d = length(v); v /= d;
  float low = exp(-max(wp.y,0.)*.028);
  float f = 1.-exp(-pow(d*(.0025+.0017*low), 1.5));
  f = max(f, smoothstep(360., 462., d));
  return mix(col, skyLite(vec3(v.x, max(v.y,.015), v.z)), f);
}
vec3 dcol(float d){ return alarmed(d<.5?vec3(.72,.58,1.):d<1.5?vec3(.42,.95,.74):d<2.5?vec3(1.,.60,.28):d<3.5?vec3(1.,.47,.34):vec3(.40,.78,1.)); }
float district(vec2 t){ vec2 a = mod(t-vec2(520.,440.)+TILE*.5,TILE)-TILE*.5; return dot(a,a)<22500. ? 0. : a.x<0. ? (a.y<0.?1.:4.) : a.y<0. ? 2. : 3.; }
float canal(vec2 t, vec2 c){ vec2 k = abs(mod(t-vec2(240.,640.)+TILE*.5,TILE)-TILE*.5); vec2 on = step(k,vec2(6.4)); return max(on.x*max(step(7.,abs(c.y)),on.y), on.y*max(step(7.,abs(c.x)),on.x)); }
// How far a point has been "unrendered": 0 = normal city, 1 = bare wireframe.
float broken(vec3 wp, out float rim){
  float b = 0.; rim = 0.;
  for(int i=0;i<6;i++){
    if(uBreaks[i].w < 1.) continue;
    vec3 o = wp-uBreaks[i].xyz; o.xz = mod(o.xz+TILE*.5, TILE)-TILE*.5;
    float q = uBreaks[i].w-length(o) + (h21(floor(wp.xz*.25)+floor(wp.y*.25))-.5)*7.;
    b = max(b, step(0.,q)); rim = max(rim, smoothstep(3.,0.,abs(q)));
  }
  return b;
}
`;

// Pictures for the city's screens. q runs 0..1 across, 0..aspect up. All of it moves slowly, and none of it is a real brand or word.
export const ART = /* glsl */`
float fishy(vec2 p, float t){ p.y += sin(p.x*5.-t*5.)*.045; float b = smoothstep(.03,-.03,length(p*vec2(1.,2.7))-.30); vec2 q = p+vec2(.36,0.); float tail = step(-.17,q.x)*step(q.x,.06)*smoothstep(.02,-.02,abs(q.y)-(.02+max(0.,-q.x+.05)*.75)); return max(b,tail); }
vec3 art(vec2 q, float asp, float seed, vec3 c, float t){
  float k = floor(fract(seed*17.31)*6.); vec2 p = (q-vec2(.5,asp*.5)); vec3 c2 = neon(seed*5.7+.37), o = vec3(0.);
  if(k < 1.){ // two koi circling
    o = c*.10; for(int i=0;i<2;i++){ float a = t*.45+float(i)*3.1416; vec2 r = p/min(1.,asp)*1.55; float s = sin(a), d = cos(a); r = mat2(d,s,-s,d)*r; r.y += .46; o = mix(o, i==0?vec3(1.,.50,.24):vec3(.95,.93,.88), fishy(r,t+float(i))); } o += c*.35*smoothstep(.03,.0,abs(fract(length(p)*3.-t*.18)-.5)*.35);
  } else if(k < 2.){ // sun over hills
    float y = q.y/asp; o = mix(c2*.42, c*.75, y); vec2 s = p-vec2(.0,asp*.10); float d = length(s); o = mix(o, vec3(1.,.86,.66), smoothstep(.215,.205,d)*step(.16,fract(s.y*13.+t*.12)+step(0.,s.y)));
    for(int i=0;i<3;i++){ float f = float(i), h = .46-.13*f+.15*vnoise(vec2(q.x*(2.2+f)+t*.03*(f+1.)+seed*30.,f*7.)); o = mix(o, mix(c2,vec3(.02,.05,.06),.45+.25*f)*(.55-.13*f), smoothstep(.004,-.004,y-h)); }
  } else if(k < 3.){ // a flower opening
    float a = atan(p.y,p.x), r = length(p)/min(1.,asp)*2.2; o = c*.05; for(int i=0;i<3;i++){ float f = float(i), w = (.92-.24*f)*(.86+.14*sin(t*.5+f)); float e = w*(.62+.38*abs(cos(a*2.5+f*.63+t*.08))); float g = smoothstep(e+.02,e-.02,r); o = mix(o, mix(c,c2,f*.4)*(.35+.65*r/max(e,.1)), g); } o = mix(o, vec3(1.,.85,.5), smoothstep(.13,.10,r));
  } else if(k < 4.){ // waves
    vec2 g = q*vec2(5.,10.); float row = floor(g.y); g.x += mod(row,2.)*.5+sin(t*.4+row*.5)*.12; vec2 f = vec2(fract(g.x)-.5,fract(g.y)); float d = length(vec2(f.x,f.y*.5)); float rings = smoothstep(.10,.0,abs(fract(d*7.-t*.25)-.5)-.22); o = mix(c*.18,c,rings*(.35+.65*q.y/asp));
  } else if(k < 5.){ // a slow signal
    float n = 18., x = floor(q.x*n), h = (.15+.75*vnoise(vec2(x*.7+seed*50.,t*.7)))*asp*.5; float on = step(abs(p.y),h)*step(.22,fract(q.x*n)); o = mix(c,c2,abs(p.y)/max(h,.01))*on*(.4+.6*step(.3,fract(q.y*16.)))+c*.05;
  } else { // columns of invented script
    float s = .12; vec2 g = vec2(q.x, q.y+t*.05*(1.+floor(h11(floor(q.x/s)+seed*9.)*3.)))/s; vec2 id = floor(g), sb = floor(fract(g)*5.); float on = step(.42,h21(sb+id*13.+seed*37.))*step(.5,sb.x)*step(.5,sb.y); o = mix(c,c2,h21(id+3.))*on+c*.06; }
  return o;
}`;

export const FSQ_VS = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// The numbers everything here is made of: one 0 or 1 per cell, each changing its mind now and then. Warm, like a coal bed.
export const DIGITS = /* glsl */`
float digit(vec2 q, vec2 id, float r, float w){ w = max(w*1.6,.02); if(w>.26) return .34; float one = step(.5,h21(id+floor(uTime*(1.5+5.*r)+r*9.)*1.7)); vec2 f = fract(q)-.5; f.x *= .86;
  float z = abs(length(max(abs(f)-vec2(.05,.16),0.))-.145)-.050, o = max(abs(f.x)-.052,abs(f.y)-.33); o = min(o,max(abs(f.y+.30)-.045,abs(f.x)-.15)); o = min(o,max(abs(f.y-f.x*.8-.31)-.06,abs(f.x+.075)-.09));
  return mix(smoothstep(w,-w,one>.5?o:z),.34,smoothstep(.10,.26,w)); }
vec3 numCol(float r, float hot){ return mix(mix(vec3(1.,.56,.20),vec3(1.,.90,.70),step(.62,r)),mix(vec3(.62,.90,1.),vec3(1.,.16,.06),hot),step(.86,r)+hot*.6*(1.-step(.86,r))); }
`;

// How high something standing at p has been rebuilt after a demolition: -1 = gone, 1e6 = never touched. k: -1 anything, 0 buildings, 1 floating pieces.
export const GONE = /* glsl */`
uniform vec4 uGoneA[8], uGoneB[8]; uniform float uGoneN;
float gone(vec3 p, float k){ if(uGoneN < .5) return 1e6; for(int i=0;i<8;i++){ if(uGoneA[i].z <= 0. || (k > -.5 && uGoneB[i].w != k)) continue; vec2 d = abs(mod(p.xz-uGoneA[i].xy+TILE*.5,TILE)-TILE*.5); if(d.x < uGoneA[i].z && d.y < uGoneA[i].w && p.y > uGoneB[i].x && p.y < uGoneB[i].z) return uGoneB[i].y; } return 1e6; }
`;
