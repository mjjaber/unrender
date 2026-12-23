// Boot, main loop, HUD, quality scaling.
import * as T from 'three';
import { G, U, TILE, DIFF, clamp, lerp, damp, rand } from './shared.js';
import { buildWorld, setReflections, SITES, floorAt, inside, stepMovers, movers, boxes } from './world.js';
import { Post } from './post.js';
import { FX, ICE, RED } from './fx.js';
import { loadFighter } from './rig.js';
import { Player } from './player.js';
import { IDLES } from './moves.js';
import { Foes, updateBullets, bullets, wipeBullets } from './foes.js';
import { Director, POWERS } from './director.js';
import { Colossus, loadBeast } from './colossus.js';
import { Extras, SHARDS } from './extras.js';
import { Mirror } from './mirror.js';
import { Life, COUNTS } from './life.js';
import { Input } from './input.js';
import { Mood } from './mood.js';
import { Cars } from './cars.js';
import { Ruin } from './ruin.js';
import { Wild, WILD_COUNTS, RAILS, JELLIES, QUIET } from './wild.js';
import { Sound } from './audio.js';
import { DETAIL } from './detail.js';
import { Climb, WALLS, PADS, MOTES, STRAYS } from './climb.js';

const $ = id => document.getElementById(id), canvas = $('c');
const QUALITY = { low: { scale: .6, max: .75, msaa: 0, refl: false, rain: .35, fx: .5 }, medium: { scale: .85, max: 1, msaa: 0, refl: true, rain: .7, fx: .8 }, high: { scale: 1, max: 1.5, msaa: 4, refl: true, rain: 1, fx: 1 } };
// Phones and tablets: their own graphics level, because their screens are sharp but their chips are small
const PHONE = matchMedia('(pointer: coarse)').matches; QUALITY.phone = { scale: .72, max: 1.75, msaa: 0, refl: false, rain: .3, fx: .55 };
const store = { get: k => { try { return localStorage.getItem('unrender.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('unrender.' + k, v); } catch { } } };

const r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__test }); r.autoClear = false; r.outputColorSpace = T.LinearSRGBColorSpace; r.setPixelRatio(1); r.info.autoReset = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(66, 1, .12, 900), post = new Post(r); G.camPos = cam.position; G.camQuat = cam.quaternion;
buildWorld(scene); const mood = G.mood = new Mood(0);
const fx = G.fx = new FX(scene), snd = G.snd = new Sound(), inp = G.inp = new Input(canvas);
G.stats = { kills: 0, reflected: 0, best: 0, time: 0 }; G.hurt = G.glitch = 0; G.slowT = 0; G.rdt = .016; G.targets = noAnchor => { const l = []; for (const e of G.foes) if (e.alive) l.push(e); if (sun?.on) for (const s of sun.parts) if (s.alive) l.push(s); return l; };
G.maxHp = () => G.extras?.maxHp || 100; let P, foes, dir, sun, climb, extras, mirror, cars, ruin, showFps = false, W = 1, H = 1, dyn = 1, auto = true, frames = 0, msAvg = 16, firstMs = 0;

function setQuality(name) { auto = name === 'auto'; firstMs = 0; const ph = auto && PHONE, q = G.q = { ...(ph ? QUALITY.phone : QUALITY[name] || QUALITY.medium), name: ph ? 'low' : name }; if (PHONE) q.max = Math.max(q.max, 1.2); dyn = q.scale; setReflections(q.refl); U.uEco.value = q.refl ? 0 : 1; G.life?.quality(q.name); store.set('quality', name); document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === name)); resize(); }
let lay = 0;
function resize() { const v = window.fit(); W = v.w; H = v.h; if (v.turned !== lay) { lay = v.turned; inp?.drop?.(); } const dpr = Math.min(devicePixelRatio || 1, G.q.max); r.setSize(W, H, false); const out = Math.min(PHONE ? 1.5 : 1, dpr); canvas.width = Math.round(W * out); canvas.height = Math.round(H * out); r.setViewport(0, 0, canvas.width, canvas.height); post.setSize(W * dpr, H * dpr, dyn, G.q.msaa); cam.aspect = W / H; }
addEventListener('resize', resize); addEventListener('orientationchange', () => [250, 700].forEach(t => setTimeout(resize, t))); for (const t of [400, 1200, 2600]) setTimeout(() => { if (innerWidth * innerHeight !== W * H) resize(); }, t); // phones settle their bars late
/** Trades resolution, then reflections and rain, for frame rate. */
function adapt(ms) {
  msAvg = lerp(msAvg, Math.min(ms, 100), .05); if (++frames % 45 || G.state === 'pause') return; if (!auto) return; const old = dyn;
  if (dyn < .55 && firstMs && msAvg > firstMs * .92) { auto = false; dyn = PHONE ? .62 : .85; resize(); return; } // fewer pixels did not help, so the limit is elsewhere: keep the picture
  if (msAvg > 19.5 && !firstMs) firstMs = msAvg;
  if (msAvg > 19.5) dyn = Math.max(PHONE ? .42 : .5, dyn - (msAvg > 30 ? .15 : .07)); else if (msAvg < 17.2 && dyn < 1) dyn = Math.min(1, dyn + .04);
  if (dyn <= .5 && msAvg > 24 && G.q.refl) { G.q.refl = false; setReflections(false); U.uEco.value = 1; G.life?.quality('low'); G.q.rain = .3; G.q.fx = .5; } if (Math.abs(old - dyn) > .001) resize();
}

// ---------- HUD ----------
const hud = { hp: $('hp'), fo: $('fo'), goal: $('goal'), combo: $('combo'), cn: $('cn'), toast: $('toast'), hint: $('hint'), boss: $('boss'), bh: $('bh'), marks: $('marks'), spd: $('spd'), frag: $('frag') }; let toastT = 0, hintT = 0; const said = {}; const txt = (e, s) => { if (e._t !== s) { e._t = s; e.textContent = s; } };
let bannT = 0; const ban = $('banner');
/** The big message in the middle: which round it is and what to do. */
G.banner = (a, b, t = 3.5) => { ban.firstElementChild.textContent = a; ban.lastElementChild.textContent = b; ban.classList.remove('on'); void ban.offsetWidth; ban.classList.add('on'); bannT = t; toastT = 0; if (/^Round/.test(a)) snd.round(); };
G.onCount = () => { hud.goal.classList.remove('pop'); void hud.goal.offsetWidth; hud.goal.classList.add('pop'); };
G.toast = (s, t = 2.6) => { txt(hud.toast, s); hud.toast.classList.add('on'); toastT = t; };
const HINTS = { wall: ['Push into the wall to climb. ', 'Space', ' leaps off.'], fly: ['Hold ', 'Shift', ' to break the sound barrier.'], reflect: ['Tap ', 'Right mouse', ' just before a bullet lands. A timed block is free, a held one drains you.'], focus: ['Time is slow, you are not. ', 'Q', ' lets go early.'], perfect: ['Perfect dodge. Time bends for a second.'], slam: ['Enemies near the landing get thrown.'], speed: ['Run at a building with ', 'Shift', ' held to go straight up it.'], air: ['Press ', 'F', ' to fly.'], ride: ['Trains and flying cars are solid. Ride them, or run along their sides.'], special: ['Press ', 'R', ' for a special move. It depends on where you are: street, wall, air or flight.'], show: ['Nobody around? Press ', 'G', ' to show off.'], rail: ['Hold ', 'Shift', ' to grind faster, ', 'R', ' for a trick, ', 'Space', ' to leap off.'], car: ['The car behind you is yours. Stand next to it and press ', 'F', '.'], drive: ['Hold ', 'Shift', ' to boost. ', 'Left mouse', ' fires rockets, and buildings come down.'], ram: ['At this speed, everything on the street gets out of your way.'] };
const KEYOF = { Space: 'jump', Shift: 'speed', 'Right mouse': 'guard', Q: 'focus', F: 'fly', R: 'special', G: 'show', 'Left mouse': 'slash', E: 'dodge' };
let callT = 0; G.callout = s => { txt($('move'), s); $('move').classList.add('on'); callT = 1.5; };
/** The few things a phone player needs to be told. */
const THUMBS = { move: ['Left thumb runs. Push past the ring to boost.'], look: ['Right thumb looks around. Hold Attack to keep swinging.'], speed: ['Boost straight at a building to run up it.'], car: ['The car behind you is yours. Walk up to it.'], wall: ['Keep pushing to run up the wall. Jump leaps off.'], drive: ['Boost works here too. Rockets bring buildings down.'], defend: ['Hold Defense to send bullets back.'], focus: ['Tap Slow-mo again to end it early.'] };
G.onHint = k => { const H = inp.thumbs ? THUMBS : HINTS; if (!H[k] || said[k] || G.state !== 'play' || hintT > 1.5) return; said[k] = 1; hud.hint.replaceChildren(...H[k].map((s, i) => { if (i % 2) { const e = document.createElement('kbd'); e.textContent = inp.label(KEYOF[s]) || s; return e; } return s; })); hud.hint.classList.add('on'); hintT = 5; };
G.hintOff = () => { hintT = 0; hud.hint.classList.remove('on'); }; const markEls = []; const v = new T.Vector3();
function drawHud(dt) {
  hud.hp.style.transform = `scaleX(${P.hp / G.maxHp()})`; hud.hp.parentNode.style.width = G.maxHp() + '%'; txt(hud.frag, extras.got ? `Fragments: ${extras.got} of ${SHARDS.length}` : ''); hud.hp.parentNode.classList.toggle('low', P.hp < 35); hud.fo.style.transform = `scaleX(${P.focus / 100})`; txt(hud.goal, sun.on ? sun.goal() : climb.goal() || extras.goal() || dir.goal()); txt(hud.cn, String(P.combo)); hud.combo.classList.toggle('on', P.combo > 1); const kmh = Math.round(P.speed * 3.6); txt(hud.spd, kmh > 40 ? kmh + ' km/h' : '');
  vehHud(); if ((callT -= dt) <= 0) $('move').classList.remove('on'); $('sp').classList.toggle('on', P.focus >= P.arts.cost && !P.sp);
  if ((bannT -= dt) <= 0) ban.classList.remove('on'); if ((toastT -= dt) <= 0 || bannT > 0) hud.toast.classList.remove('on'); if ((hintT -= dt) <= 0) hud.hint.classList.remove('on'); const b = sun.on ? sun : dir.boss; if (b) txt($('bn'), sun.on ? `Ashmaw, ${Math.max(0, Math.ceil(sun.hp))} of ${sun.max}` : b.name); hud.boss.hidden = !(b && b.alive); if (b?.alive) hud.bh.style.transform = `scaleX(${b.hp / b.max})`;
  const ms = sun.on ? sun.markers() : climb.busy ? climb.markers() : extras.run ? extras.markers() : [...dir.markers(), ...(dir.calm ? [...extras.markers(), ...G.wild.markers()] : [])]; while (markEls.length < ms.length) { const e = document.createElement('div'); e.className = 'mark'; e.append(document.createElement('i'), document.createElement('span')); hud.marks.append(e); markEls.push(e); }
  let near = 0; ms.forEach((m, i) => { if ((!m.name || sun.on) && m.p.distanceTo(P.p) < ms[near].p.distanceTo(P.p)) near = i; });
  markEls.forEach((e, i) => { const m = ms[i]; e.hidden = !m; if (!m) return; const d = m.p.distanceTo(P.p); v.copy(m.p); v.y += 5; v.project(cam); const beh = v.z > 1; let x = v.x, y = v.y; if (beh) { x = -x; y = -1; } const mx = .90, my = .78, out = beh || Math.abs(x) > mx || Math.abs(y) > my; if (out) { const k = Math.min(mx / Math.max(Math.abs(x), .001), my / Math.max(Math.abs(y), .001)); if (k < 1 || beh) { x *= k; y *= k; } } e.hidden = d < 26 || (i !== near && (out || inp.thumbs)); e.style.transform = `translate(${((x * .5 + .5) * W).toFixed(1)}px,${((-y * .5 + .5) * H).toFixed(1)}px)`; e.classList.toggle('open', !!m.open); e.classList.toggle('run', !!m.run); e.classList.toggle('calm', !!m.calm); e.style.opacity = i === near ? 1 : .55; txt(e.lastChild, (m.name ? m.name + ', ' : '') + Math.round(d) + ' m'); });
}

const ICONS = { sword: 'M20 4 9.5 14.5M20 4h-4M20 4v4M6.5 12.5l5 5M8 16l-4 4', jump: 'M12 18V6M6 11l6-6 6 6M6 21h12', slow: 'M7 3h10M7 21h10M8 3v3.500L16 17.500V21M16 3v3.500L8 17.500V21', shield: 'M12 2.800l7.500 2.700v5.800c0 4.600-3.200 8-7.500 9.700-4.300-1.700-7.500-5.100-7.500-9.700V5.500z', dodge: 'M4 6l6 6-6 6M12 6l6 6-6 6', star: 'M12 2.500l2.300 6.700 6.700 2.300-6.700 2.300L12 20.500l-2.300-6.700L3 11.500l6.700-2.300z', rocket: 'M14 4.500c3-1.500 5-1.500 6-.5s1 3-.5 6L12 17.500 6.500 12zM7.500 13H4l2.500-3.500 3-1M11 16.500V20l3.500-2.500 1-3M4.500 19.500l2.500-2.500', exit: 'M10 4H5v16h5M9 12h11M16 8l4 4-4 4', drift: 'M4 19c7 0 4-13 11-13h5M17 3l3 3-3 3', car: 'M3 16v-3l3-1.200L8.500 7.500h6L18 12l3 1.200V16zM7.500 16.200v1.800M16.500 16.200v1.800' };
const icon = n => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', ICONS[n]); e.append(p); return e; };
/** What the buttons do follows from where the hero is: on foot or in a car. */
function thumbHud(R) {
  const set = (id, a, n, t, on = true) => { const e = $(id); e.hidden = !on; e.dataset.a = a; if (e._t !== t) { e._t = t; e.replaceChildren(icon(n), t); e.setAttribute('aria-label', t); } };
  set('t1', 'slash', R ? 'rocket' : 'sword', R ? 'Rocket' : 'Attack'); R ? set('t2', 'guard', 'drift', 'Drift') : set('t2', 'jump', 'jump', 'Jump'); set('t3', 'dodge', R ? 'exit' : 'dodge', R ? 'Get out' : 'Dodge'); set('t4', 'focus', 'slow', 'Slow-mo'); set('t5', 'special', 'star', 'Special', !R); set('t6', 'guard', 'shield', 'Defense', !R);
  $('t5').classList.toggle('dimmed', P.focus < P.arts.cost); $('t4').classList.toggle('lit', P.slow); $('t4').classList.toggle('dimmed', !P.slow && P.focus <= 12);
}
/** The car prompt, the list of vehicle controls, and the sight that locks on. */
let vehK = ''; const kb = (L) => L.map(s => { if (typeof s === 'string') return s; const e = document.createElement('kbd'); e.textContent = inp.label(s[1]) || s[0]; return e; });
function vehHud() {
  const R = cars.ride, pr = cars.prompt(), key = [!!R, pr, inp.pad, inp.brand, inp.touch && P.slow, inp.touch && P.focus > 12, inp.touch && P.focus >= P.arts.cost].join(); const L = $('lock'); if (R) { const { best } = cars.aim(); if (best) { v.copy(best.center).project(cam); L.style.transform = `translate(${((v.x * .5 + .5) * W).toFixed(1)}px,${((-v.y * .5 + .5) * H).toFixed(1)}px)`; } L.hidden = !best; } else L.hidden = true;
  if (key === vehK) return; vehK = key; document.body.classList.toggle('veh', !!R); $('take').hidden = !pr; if (pr) $('take').replaceChildren(...(inp.thumbs ? [icon('car'), pr] : kb([['F', 'fly'], ' ' + pr]))); $('ctl').hidden = !R; if (R) $('ctl').replaceChildren(...[[['Left mouse', 'slash'], ' Rockets'], [['Shift', 'jump'], ' Boost'], [['Space', 'guard'], ' Drift'], [['E', 'dodge'], ' Get out']].map(l => { const e = document.createElement('span'); e.append(...kb(l)); return e; }));
  if (inp.touch) thumbHud(R);
}

// ---------- flow ----------
let menuT = 0, respawnT = 0, safe = new T.Vector3(), safeT = 0;
function toStart() { const s = SITES.start; P.reset(); P.p.set(s.x, s.y + .95, s.z); P.st = 'ground'; P.yaw = 0; P.pitch = -.03; P.camI = false; P.wantFwd.set(0, 0, -1); P.fwd.set(0, 0, -1); P.up.set(0, 1, 0); safe.copy(P.p); }
const root = document.documentElement;
/** Phones that allow it go full screen and turn sideways by themselves. On the others the picture turns (see index.html), and the button explains the rest. */
async function fill() { if (!PHONE || !inp.thumbs) return; try { if (!document.fullscreenElement) await root.requestFullscreen?.({ navigationUI: 'hide' }); } catch { } try { await screen.orientation?.lock?.('landscape'); } catch { } }
function play() { if (inp.touch) fill(); snd.start(); inp.active = true; inp.clear(); inp.look(); G.state = 'play'; document.body.classList.add('playing'); $('menu').hidden = $('pause').hidden = $('end').hidden = true; $('hud').hidden = false; inp.hold(); if (!inp.touch && !inp.pad) inp.lock(); dir.begin(); if (!said.go && inp.thumbs) { said.go = 1; [['move', 1200], ['look', 9000], ['speed', 20000], ['car', 32000]].forEach(([k, t]) => setTimeout(() => G.onHint(k), t)); } if (!said.go) { said.go = 1; setTimeout(() => G.onHint('car'), 33000); setTimeout(() => G.onHint('speed'), 9500); setTimeout(() => G.onHint('air'), 15000); setTimeout(() => G.onHint('special'), 24000); setTimeout(() => G.onHint('ride'), 46000); setTimeout(() => G.onHint('show'), 70000); } }
/** Straight to the giant: puts the hero on the first rooftop and wakes him. */
function faceSun() { if (!said.go && inp.thumbs) [['move', 1200], ['look', 7500]].forEach(([k, t]) => setTimeout(() => G.onHint(k), t)); said.go = 1; $('menu').hidden = true; play(); if (sun.on) return; dir.hold(); extras.run = null; toStart(); cars.ready(); ruin.reset(); P.hp = G.maxHp(); P.pitch = .13; sun.start(); }
/** Straight to the Skywalls: from the first rooftop, or from the highest platform reached. The same button leaves the climb. */
function runWalls() { if (climb.on) { climb.quit('Your platform is saved.'); toStart(); return play(); } if (!said.go && inp.thumbs) [['move', 1200]].forEach(([k, t]) => setTimeout(() => G.onHint(k), t)); said.go = 1; $('menu').hidden = true; play(); extras.run = null; toStart(); cars.ready(); climb.go(); }
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function climbLabel() { $('climb2').textContent = climb.on ? 'Leave the climb' : climb.top ? 'Skywalls, go on' : 'Skywalls'; $('climb2').hidden = !climb.on && (sun.on || dir.stage === 'boss'); $('climbb').hidden = !climb.wins && !climb.top; $('climbb').textContent = climb.wins ? `Skywalls: climbed${climb.best ? `, best time ${clock(climb.best)}` : ''}` : `Skywalls: platform ${climb.top} of ${PADS.length - 1}`; }
function pause() { if (G.state !== 'play') return; G.state = 'pause'; document.body.classList.remove('playing'); inp.active = false; inp.src = {}; inp.h = {}; inp.hold(); listPowers(); sunLabel(); climbLabel(); document.exitPointerLock?.(); $('pause').hidden = false; $('resume').focus(); }
/** Names every button on screen after the device in use. */
inp.onDevice = () => {
  document.body.classList.toggle('gp', inp.pad); document.querySelectorAll('[data-k]').forEach(e => { e._keys ||= [...e.querySelectorAll('kbd')].map(k => k.textContent); const a = e.dataset.k, L = !inp.pad ? e._keys : a === 'move' ? ['Left stick', 'Right stick'] : [inp.label(a)]; const ks = L.flatMap((s, i) => { const k = document.createElement('kbd'); k.textContent = s; return i ? [' ', k] : [k]; }); if (e.id === 'sp') e.replaceChildren('Special ready ', ...ks); else e.replaceChildren(...ks); });
  const m = $('padmsg'); m.hidden = !(inp.pad || inp.blocked) || inp.touch; m.textContent = inp.pad ? `Controller connected. Press ${inp.label('jump')} to play.` : 'Your browser is not letting this page read controllers. Keyboard and mouse still work.';
};
/** The menus with a controller: move to the nearest button that way, slide sliders, press. */
function padMenu(n) {
  const pan = n && [...document.querySelectorAll('.panel')].find(e => !e.hidden); if (!pan) return; const first = pan.querySelector('#play, #resume, #free'), L = [...pan.querySelectorAll('button, input')].filter(e => !e.disabled && e.getClientRects().length), cur = L.includes(document.activeElement) ? document.activeElement : null;
  if (n.start || (n.back && G.state === 'pause')) return first.click(); if (n.ok) return cur?.type === 'range' ? 0 : (cur || first).click(); if (!n.go) return; if (!cur) return first.focus();
  const [dx, dy] = n.go; if (cur.type === 'range' && dx) { dx > 0 ? cur.stepUp(2) : cur.stepDown(2); cur.dispatchEvent(new Event('input')); return; }
  const c = cur.getBoundingClientRect(); let best = null, bs = 1e9; for (const e of L) { if (e === cur) continue; const q = e.getBoundingClientRect(), ox = dx ? (dx > 0 ? q.left - c.right : c.left - q.right) : (dy > 0 ? q.top - c.bottom : c.top - q.bottom); if (ox < -2) continue; const side = dx ? Math.abs(q.top + q.height / 2 - c.top - c.height / 2) : Math.max(0, q.left - c.right, c.left - q.right) + Math.abs(q.left - c.left) * .01; if (dx && side > c.height * .7) continue; const s = ox + side * (dx ? 2 : .4); if (s < bs) { bs = s; best = e; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { if (snd.ctx?.state === 'suspended') snd.ctx.resume(); });
/** The first touch anywhere turns the thumb controls on, so laptops with touch screens get them too. */
function thumbs() { if (inp.touch) return; $('take').onpointerdown = e => { if (!inp.thumbs) return; e.preventDefault(); inp.set('ttake', 'take', 1); inp.set('ttake', 'take', 0); setTimeout(() => { inp.p.take = 0; }, 150); }; inp.setupTouch($('touch')); document.body.classList.add('touch'); inp.onDevice?.(); vehK = ''; if (P) vehHud(); }
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') thumbs(); else if (e.pointerType === 'mouse' && inp.touch && !PHONE) { inp.touch = false; $('touch').hidden = true; document.body.classList.remove('touch'); vehK = ''; inp.onDevice?.(); } }, true); for (const t of ['touchend', 'click']) addEventListener(t, () => { if (snd.ctx?.state === 'suspended' && !document.hidden) snd.ctx.resume(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); snd.ctx?.suspend?.(); } else snd.ctx?.resume?.(); }); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && inp.thumbs && G.state === 'play') pause(); }); for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); }); 
/** The Full screen button: does it where the phone lets a page do it. An iPhone doesn't, so there it shows the way that works. */
const APPLE = /iPhone|iPod/.test(navigator.userAgent), alone = () => !!document.fullscreenElement || !!navigator.standalone || ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches);
function fullUI() { const can = document.fullscreenEnabled && root.requestFullscreen, show = PHONE && !alone() && (can || APPLE && document.querySelector('link[rel=manifest]')); $('full').hidden = $('full2').hidden = !show; }
$('full').onclick = $('full2').onclick = async () => { thumbs(); if (document.fullscreenEnabled && root.requestFullscreen) { await fill(); return fullUI(); } const app = /FBAN|FBAV|Instagram|TikTok|musical_ly|Bytedance|Snapchat|Twitter|Line\//i.test(navigator.userAgent) || !/Safari\//.test(navigator.userAgent); $('fsapp').hidden = $('fscopy').hidden = !app; $('fs').hidden = false; $('fsok').focus(); };
$('fsok').onclick = () => { $('fs').hidden = true; }; $('fscopy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('fscopy').textContent = 'Link copied'; } catch { $('fscopy').textContent = location.host + location.pathname; } };
document.addEventListener('fullscreenchange', fullUI); fullUI();
/** While the picture lies on its side the browser still scrolls and slides along the upright screen, so menus do both by hand. */
{
  let id = null, bar = null, pan = null, y0 = 0, top = 0, moved = false; const V = window.view, set = e => { const r = bar.getBoundingClientRect(), a = V.at(r.left, r.top)[0], b = V.at(r.right, r.bottom)[0], lo = Math.min(a, b) + 8, w = Math.abs(b - a) - 16, k = Math.min(1, Math.max(0, (V.at(e.clientX, e.clientY)[0] - lo) / w)); bar.value = +bar.min + k * (bar.max - bar.min); bar.dispatchEvent(new Event('input')); };
  addEventListener('pointerdown', e => { if (!V.turned || e.pointerType === 'mouse' || id !== null) return; const p = e.target.closest?.('.panel'); if (!p) return; id = e.pointerId; bar = e.target.type === 'range' ? e.target : null; pan = p; y0 = V.at(e.clientX, e.clientY)[1]; top = p.scrollTop; moved = false; if (bar) set(e); });
  addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (bar) return set(e); const d = V.at(e.clientX, e.clientY)[1] - y0; if (Math.abs(d) > 8) moved = true; if (moved) pan.scrollTop = top - d; });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === id) { id = null; bar = null; } });
  addEventListener('click', e => { if (moved) { moved = false; if (V.turned) { e.preventDefault(); e.stopPropagation(); } } }, true); // the end of a scroll is not a tap
  document.querySelectorAll('input[type=range]').forEach(b => b.addEventListener('touchstart', e => { if (V.turned) e.preventDefault(); }, { passive: false }));
}
inp.onPause = () => G.state === 'pause' ? 0 : pause(); addEventListener('blur', () => { if (!window.__test) pause(); });
G.onKill = e => { G.stats.kills++; P.addFocus(12); dir.killed(e); if (G.has(5)) P.hp = Math.min(G.maxHp(), P.hp + 8); if (G.foes.filter(x => x.alive && x !== e).length === 0 && !e.boss) { G.slowT = Math.max(G.slowT, .5); P.mo.T.idle = .35; P.mo.next_ = IDLES.filter(I => /flick|twirl|shoulder/.test(I.n))[Math.floor(Math.random() * 3)]; } };
G.onDeath = () => { respawnT = 2.4; G.toast('Signal lost. Reloading you.', 2.4); };
G.onWin = () => { G.slowT = 2.4; wipeBullets(); for (const e of G.foes) if (e.alive) e.hurt(99, new T.Vector3(0, 1, 0), 'crack'); const s = sun.C; G.end = .001; snd.win(); U.uBreaks.value[5].set(s.x, 0, s.z, 1); setTimeout(() => { if (G.state !== 'play') return; const t = Math.round(G.stats.time); $('endstats').replaceChildren(...[['Time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`], ['Enemies cut down', G.stats.kills], ['Bullets sent back', G.stats.reflected], ['Best combo', G.stats.best]].flatMap(([a, b]) => { const d = document.createElement('dt'), e = document.createElement('dd'); d.textContent = a; e.textContent = b; return [d, e]; })); G.state = 'pause'; document.body.classList.remove('playing'); inp.active = false; document.exitPointerLock?.(); $('end').hidden = false; $('free').focus(); }, 8000); };
const snapshot = () => ({ ...(dir ? dir.save() : {}), stats: G.stats, ...(extras ? extras.save() : {}), quiet: G.wild?.save() || [], climb: climb?.save(), sun: sun?.wins ? [sun.wins, sun.best] : 0 }); G.save = () => { store.set('run', JSON.stringify(snapshot())); $('cont').hidden = !dir.round && !extras.got; };
function setDiff(n) { if (!DIFF[n]) n = 'normal'; G.diff = DIFF[n]; store.set('diff', n); document.querySelectorAll('[data-d]').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === n)); }
document.querySelectorAll('[data-d]').forEach(b => b.onclick = () => setDiff(b.dataset.d));
function sunLabel() { const s = Math.round(sun.best); $('sunb').textContent = sun.wins ? `Ashmaw: beaten, best time ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''; $('sunb').hidden = !sun.wins; }
function setFps(on) { showFps = on; store.set('fps', on ? 1 : ''); $('fpsb').setAttribute('aria-pressed', on); $('fps').hidden = !on; } $('fpsb').onclick = () => setFps(!showFps);
function listPowers() { $('powers').replaceChildren(...POWERS.slice(0, dir.done).map(s => { const e = document.createElement('li'); e.textContent = s; return e; })); $('pw').hidden = !dir.done; }
$('play').onclick = play; $('sun').onclick = $('sun2').onclick = faceSun; $('climb').onclick = $('climb2').onclick = runWalls; $('resume').onclick = play; $('free').onclick = play; $('restart').onclick = $('again').onclick = () => { store.set('run', ''); location.reload(); };
document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => setQuality(b.dataset.q)); $('sens').oninput = e => { inp.sens = +e.target.value; store.set('sens', e.target.value); }; G.onTrack = n => { $('song').textContent = n; }; const mv = store.get('mvol'); if (mv !== null) $('mvol').value = snd.mvol = +mv; $('mvol').oninput = e => { snd.mvol = +e.target.value; store.set('mvol', e.target.value); }; $('skip').onclick = () => snd.skip();
$('vol').oninput = e => { snd.vol = +e.target.value; snd.mute(snd.vol === 0); store.set('vol', e.target.value); };

function step(rdt) { // one simulation step of real time
  G.rdt = rdt; if (inp.hit('mute')) snd.mute(!snd.muted);
  if (G.hitstop > 0) { G.hitstop -= rdt; rdt *= .06; } G.slowT = Math.max(0, G.slowT - G.rdt); if (inp.thumbs && !G.end && !(sun.on && sun.st === 'dead')) G.slowT = 0; // on a phone only the button slows time
  const slow = P.slow || P.bonus > 0 || P.dead, want = P.slow ? .16 : P.bonus > 0 ? .22 : G.slowT > 0 ? .28 : P.dead ? .35 : 1; G.ts = damp(G.ts, want, want < G.ts ? 16 : 7, G.rdt); const pts = slow || G.slowT > 0 ? lerp(1, G.ts, P.slow || P.bonus > 0 ? .50 : 1) : lerp(1, G.ts, .5);
  const wdt = rdt * G.ts, pdt = rdt * pts; G.wtime += wdt; U.uWT.value = G.wtime; stepMovers(G.wtime); climb.move(wdt); P.update(pdt, inp); climb.update(pdt, sun.on || !!cars.ride || !!extras.run || dir.stage === 'boss'); updateBullets(wdt); foes.update(wdt); dir.update(wdt); sun.update(wdt); cars.update(wdt); ruin.update(wdt); extras.update(wdt, !dir.calm || sun.on || climb.busy); return [wdt, pdt];
}
let last = 0, fpsT = 0;
/** The thumb catches fire while he boosts: flames stream back from it, like out of an engine. */
const flames = [], fireC = $('fire').getContext('2d'), embers = ['255,238,180', '255,158,52', '255,66,22'].map(c => { const e = document.createElement('canvas'); e.width = e.height = 48; const x = e.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24); for (const [k, o] of [[0, .95], [.35, .55], [1, 0]]) g.addColorStop(k, `rgba(${c},${o})`); x.fillStyle = g; x.fillRect(0, 0, 48, 48); return e; }); let lit = false, owed = 0;
function flame(dt) {
  if (!inp.boost && !flames.length) { if (lit) fireC.clearRect(0, 0, 300, 300); lit = false; return; } lit = true; const x = inp.nx, y = inp.ny, l = Math.hypot(x, y) || 1, ux = -x / l, uy = -y / l;
  if (inp.boost) for (owed += dt * 210; owed >= 1; owed--) { const q = rand(6.283), back = Math.random() < .62, s = back ? rand(110, 300) : rand(30, 95), r = rand(14, 27), c = Math.cos(q), n = Math.sin(q); flames.push({ x: x + c * r, y: y + n * r, vx: (back ? ux * s : c * s) + rand(-26, 26), vy: (back ? uy * s : n * s) + rand(-26, 26) - (back ? 20 : 70), t: 0, T: back ? rand(.26, .50) : rand(.22, .40), s: rand(30, 52) }); }
  fireC.clearRect(0, 0, 300, 300); fireC.globalCompositeOperation = 'lighter';
  for (let i = flames.length; i--;) { const f = flames[i], k = (f.t += dt) / f.T; if (k >= 1) { flames.splice(i, 1); continue; } f.x += f.vx * dt; f.y += f.vy * dt; const s = f.s * (1 - k * .55); fireC.globalAlpha = Math.min(1, (1 - k) * 1.25); fireC.drawImage(embers[k < .22 ? 0 : k < .58 ? 1 : 2], 150 + f.x - s / 2, 150 + f.y - s / 2, s, s); }
}
inp.onBoost = () => { if (G.state !== 'play') return; try { navigator.vibrate?.(22); } catch { } snd.dash(); for (let i = 0; i < 30; i++) { const q = i / 30 * 6.283, s = rand(120, 240); flames.push({ x: inp.nx, y: inp.ny, vx: Math.cos(q) * s, vy: Math.sin(q) * s, t: 0, T: rand(.22, .42), s: rand(24, 40) }); } };
let buzzed = 0; // phones shake in the hand when the picture shakes
function buzz() { if (!inp.thumbs) return; if (G.shake > .45 && G.shake > buzzed + .15) try { navigator.vibrate?.(Math.round(12 + G.shake * 26)); } catch { } buzzed = G.shake; }
function frame(now) { requestAnimationFrame(frame); const ms = now - last; if (PHONE && ms < 9.5) return; // 120 Hz screens: half the frames, half the heat
  last = now; if (ms > 0) adapt(ms); tick(clamp(ms / 1000, .001, .1)); }
function tick(rdt, draw = true) {
  G.time += rdt; U.uTime.value = G.time; let wdt = 0, pdt = 0; if (G.state !== 'play') padMenu(inp.nav(rdt));
  if (G.state === 'play') {
    G.stats.time += rdt; inp.poll(rdt); const n = Math.ceil(rdt / .0215); for (let i = 0; i < n; i++) { const [w, p] = step(rdt / n); wdt += w; pdt += p; } P.camera(cam, rdt, W / H);
    if (P.dead) { P.dead += rdt; if ((respawnT -= rdt) <= 0) { P.reset(); P.p.copy(sun.on && sun.alive ? sun.respawn() : climb.on ? climb.spot() : safe); P.p.y += 1; P.camI = false; P.inv = 2; G.glitch = .8; wipeBullets(); dir.fell(); } }
    else if ((safeT -= rdt) <= 0 && P.st === 'ground' && P.hurtT > 2) { safeT = 1; safe.copy(P.p); }
    drawHud(rdt); if (inp.touch) flame(rdt); buzz(); G.shake = Math.max(0, G.shake - rdt * 2.2);
  } else if (G.state === 'menu' || G.state === 'pause') {
    if (G.state === 'menu') { menuT += rdt; wdt = pdt = rdt; G.wtime += rdt; U.uWT.value = G.wtime; P.wish ||= new T.Vector3(); P.animate(rdt, false, false); const q = .20 + Math.sin(menuT * .13) * .16, narrow = W < 720, d = narrow ? 5.6 : 4.6; cam.position.set(P.p.x + Math.sin(q) * d, P.p.y - .15 + Math.sin(menuT * .17) * .12, P.p.z + Math.cos(q) * d); cam.up.set(0, 1, 0); cam.fov = narrow ? 64 : 52; const s = new T.Vector3(Math.cos(q), 0, -Math.sin(q)); cam.lookAt(P.p.x - s.x * (narrow ? .3 : 1.25), P.p.y + (narrow ? -.5 : .52), P.p.z - s.z * (narrow ? .3 : 1.25)); }
  }
  // look
  mood.update(rdt, G.state !== 'menu' && !G.end && dir.boss?.alive ? 1 : 0, sun?.on && G.state !== 'menu' ? 1 : 0);
  const sl = P.slow || P.bonus > 0 ? 1 : 0; U.uFocus.value = damp(U.uFocus.value, sl, sl ? 9 : 5, rdt); const pu = U.uPulse.value; if (sl) pu.w = Math.min(pu.w + rdt * 130, 400); else if (U.uFocus.value < .02) pu.w = 0;
  if (G.end) { G.end += rdt; U.uBreaks.value[5].w = Math.min(690, 1 + Math.max(0, G.end - 2.5) * 95); }
  G.hurt = Math.max(0, G.hurt - rdt * 1.6); G.glitch = Math.max(0, G.glitch - rdt * 2.4); post.u.uHurt.value = G.hurt + (P.hp < 35 && !P.dead ? .22 + .12 * Math.sin(G.time * 6) : 0); post.u.uGlitch.value = G.glitch + (P.dead ? .35 : 0); post.u.uSpeed.value = damp(post.u.uSpeed.value, G.state === 'play' ? clamp((P.speed - (cars.ride ? 46 : 24)) / (cars.ride ? 105 : 62), 0, 1) : 0, 6, rdt); post.u.uFade.value = Math.min(1, post.u.uFade.value + rdt * .9);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uCamT.value.set(((cam.position.x % TILE) + TILE) % TILE, cam.position.y, ((cam.position.z % TILE) + TILE) % TILE);
  fx.update(wdt, pdt, cam, P.camV); const sh = [{ x: P.p.x, y: P.p.y - P.b.hy, z: P.p.z, r: cars.ride ? .01 : .55 }]; if (cars.driver.root.visible) sh.push({ x: cars.dP.x, y: cars.dP.y, z: cars.dP.z, r: .5 }); for (const e of G.foes) if (e.root.visible) sh.push({ x: e.center.x, y: e.center.y - (e.b?.hy || .4), z: e.center.z, r: e.sep ? e.sep * 1.3 : e.boss ? 2.2 : .55 }); fx.shadows(sh); mirror.update(); G.life.update(cam.position); G.wild.update(wdt, cam.position); if (showFps && (fpsT += rdt) > .4) { fpsT = 0; txt($('fps'), `${Math.round(1000 / msAvg)} fps, ${Math.round(dyn * 100)}% resolution`); } snd.tick(rdt);
  if (draw) { r.info.reset(); post.render(scene, cam); }
}

(async () => {
  setQuality(store.get('quality') || 'auto'); const bar = $('bar'); 
  const beast = fetch('assets/ashmaw.json').then(r => { if (!r.ok) throw new Error('model ' + r.status); return r.text(); }); beast.catch(() => {}); const res = await fetch('assets/fighter.json'); if (!res.ok) throw new Error('model ' + res.status); const total = 1354330, rd = res.body.getReader(), chunks = []; let got = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; bar.style.transform = `scaleX(${Math.min(.9, got / total * .9)})`; }
  // the .glb travels as base64 in JSON, because hosts serve that to every visitor
  const b64 = JSON.parse(await new Blob(chunks).text())[0]; await loadFighter(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); new Life(scene); G.life.quality(G.q.name); G.life.reflect(G.q.refl); const wild = G.wild = new Wild(scene); P = G.player = new Player(scene, fx, snd); foes = G.foesMgr = new Foes(scene); extras = G.extras = new Extras(scene); mirror = new Mirror(scene); mirror.add([P.rig.root, P.rig.tails.mesh], () => ({ y: P.p.y - .92, on: true })); foes.all.forEach(e => mirror.add(e.slabs ? [e.root, e.slabs] : e.scarf ? [e.root, e.scarf.mesh] : [e.root], () => ({ y: e.center.y - 1, on: e.root.visible }))); climb = new Climb(scene); dir = G.director = new Director(scene, foes); loadBeast(await beast); sun = G.sun = new Colossus(scene); ruin = new Ruin(scene); cars = new Cars(scene); mirror.add([cars.root], () => ({ y: P.p.y - P.b.hy, on: !!cars.ride })); toStart(); post.u.uFade.value = 0;
  // compile everything now, so the first fight doesn't stutter
  G.foes.forEach(e => e.root.visible = true); foes.warden.slabs.visible = foes.kuroha.scarf.mesh.visible = true; sun.root.visible = true; sun.extras.forEach(m => m.visible = true); [...cars.extras, ...ruin.extras].forEach(m => m.visible = true); [...fx.arcs, ...fx.rings, ...fx.flash, ...fx.ghosts].forEach(m => m.visible = true); P.animate(.016, false, false); r.compile(scene, cam); sun.stop(); cars.root.visible = cars.driver.root.visible = false; ruin.extras.forEach(m => m.visible = false); [...fx.arcs, ...fx.rings, ...fx.flash, ...fx.ghosts].forEach(m => m.visible = false); foes.clear(); G.foes.forEach(e => { e.st = 'off'; e.root.visible = false; }); foes.warden.slabs.visible = foes.kuroha.scarf.mesh.visible = false;
  const boot = d => { const run = d?.round !== undefined || d?.shards ? d : (() => { try { return JSON.parse(store.get('run') || 'null'); } catch { return null; } })(); if (run) { if (run.sun) [sun.wins, sun.best] = run.sun; sunLabel(); extras.restore(run); G.wild.restore(run.quiet); climb.restore(run.climb); dir.restore(run); Object.assign(G.stats, run.stats || {}); $('cont').hidden = !dir.round && !extras.got; } }; const hot = window.claude?.hot; hot?.snapshot?.(snapshot); hot?.ready ? hot.ready(boot) : boot(hot?.data);
  setDiff(store.get('diff') || (PHONE ? 'story' : 'normal')); setFps(!!store.get('fps')); const sv = store.get('sens'), vo = store.get('vol'); if (sv) $('sens').value = inp.sens = +sv; if (vo !== null) { $('vol').value = snd.vol = +vo; snd.muted = +vo === 0; }
  if (PHONE) thumbs();
  bar.style.transform = 'scaleX(1)'; document.body.classList.add('ready'); snd.preload(); $('play').disabled = $('sun').disabled = $('climb').disabled = false; $('play').textContent = 'Play'; window.game = { DETAIL, climb, WALLS, PADS, MOTES, STRAYS, thumbs, cars, ruin, boxes, movers, sun, faceSun, runWalls, COUNTS, WILD_COUNTS, RAILS, JELLIES, QUIET, inBox: inside, scene, extras, mirror, setDiff, SHARDS, G, U, P, foes, dir, inp, tick, play, cam, post, T, bullets, SITES, setQuality }; if (!window.__test) requestAnimationFrame(t => { last = t; frame(t); }); window.gameReady = true;
})().catch(e => { console.error(e); $('play').textContent = 'Could not start'; $('err').textContent = 'The game could not load: ' + e.message + '. It needs WebGL 2, so try a current Chrome, Edge or Firefox.'; });
