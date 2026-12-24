// Keyboard + mouse, gamepad, and touch, all reduced to the same few actions.
import { clamp } from './shared.js';
const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'dn', ArrowDown: 'dn', KeyA: 'lf', ArrowLeft: 'lf', KeyD: 'rt', ArrowRight: 'rt', Space: 'jump', ShiftLeft: 'speed', ShiftRight: 'speed', KeyF: 'fly', KeyQ: 'focus', KeyE: 'dodge', KeyC: 'slam', KeyJ: 'slash', KeyK: 'guard', KeyM: 'mute', KeyR: 'special', KeyG: 'show', KeyX: 'swap', KeyZ: 'swapL' };
const PAD = { 0: 'jump', 1: 'dodge', 2: 'slash', 3: 'fly', 4: 'focus', 5: 'guard', 6: 'special', 7: 'speed', 11: 'slam', 12: 'special', 13: 'show', 14: 'swapL', 15: 'swap' };
const PADS = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'], ps: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'], nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus', 'Plus', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'] };
const PADOF = { jump: 0, dodge: 1, slash: 2, fly: 3, focus: 4, guard: 5, special: 6, speed: 7, start: 9, slam: 11, show: 13, swap: 15 };
const dead = (x = 0, y = 0) => { const l = Math.hypot(x, y); if (!(l > .15)) return [0, 0]; const k = Math.min(1, (l - .15) / .8) / l; return [x * k, y * k]; };
export class Input {
  constructor(el) {
    this.el = el; this.h = {}; this.p = {}; this.dx = this.dy = 0; this.mx = this.my = 0; this.locked = false; this.free = false; this.edge = 0; this.src = {}; this.stick = [0, 0]; this.sens = 1; this.touch = false; this.pad = false; this.brand = 'xbox'; this.eat = new Set(); this.old = []; this.blocked = false; this.idle = 9; this.boost = false; this.nx = this.ny = 0;
    addEventListener('keydown', e => { this.use(false); if (e.code === 'Escape' || e.code === 'KeyP') this.onPause?.(); const k = KEY[e.code]; if (!k) return; if (this.active) e.preventDefault(); if (!e.repeat) this.set('k' + e.code, k, 1); });
    addEventListener('keyup', e => { const k = KEY[e.code]; if (k) this.set('k' + e.code, k, 0); });
    addEventListener('blur', () => { this.src = {}; this.h = {}; });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; this.use(false); if (!this.active) return; if (!this.locked) this.lock(); this.set('m' + e.button, e.button === 2 ? 'guard' : e.button === 1 ? 'focus' : 'slash', 1); e.preventDefault(); });
    addEventListener('pointerup', e => { if (e.pointerType !== 'touch') this.set('m' + e.button, e.button === 2 ? 'guard' : e.button === 1 ? 'focus' : 'slash', 0); });
    addEventListener('mousemove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 12) this.use(false); if (!this.active || this.touch) return; if (this.locked) { this.dx += clamp(e.movementX, -160, 160); this.dy += clamp(e.movementY, -160, 160); } else if (this.free) { this.dx += clamp(e.movementX, -120, 120) * 1.3; this.dy += clamp(e.movementY, -120, 120) * 1.3; const w = innerWidth; this.edge = e.clientX < w * .07 ? -1 : e.clientX > w * .93 ? 1 : 0; } });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (this.locked) this.free = false; if (was && !this.locked && this.active) this.onPause?.(); });
    document.addEventListener('pointerlockerror', () => { this.free = true; });
    addEventListener('gamepadconnected', e => { this.gi = e.gamepad.index; this.use(true, e.gamepad); });
    addEventListener('gamepaddisconnected', () => { for (const b in PAD) this.set('g' + b, PAD[b], 0); if (this.pad) { this.use(false); if (this.active) this.onPause?.(); } });
  }
  /** Some hosts refuse pointer lock; then the mouse steers freely and turns at the screen edges. */
  lock() { if (this.touch) return; try { const r = this.el.requestPointerLock?.(); if (r?.catch) r.catch(() => { this.free = true; }); if (!this.el.requestPointerLock) this.free = true; } catch { this.free = true; } }
  set(src, a, v) { const S = this.src[a] || (this.src[a] = new Set()); if (v) { if (!S.size) this.p[a] = 1; S.add(src); } else S.delete(src); this.h[a] = S.size > 0; }
  hit(a) { const v = this.p[a]; this.p[a] = 0; return !!v; }
  poll(dt) {
    this.idle += dt;
    let x = (this.h.rt ? 1 : 0) - (this.h.lf ? 1 : 0) + this.stick[0], y = (this.h.up ? 1 : 0) - (this.h.dn ? 1 : 0) + this.stick[1];
    const g = this.read();
    if (g) { x += g.l[0]; y -= g.l[1]; const [lx, ly] = g.r, l = Math.hypot(lx, ly); this.dx += lx * l * 1500 * dt; this.dy += ly * l * 1000 * dt; for (const b in PAD) this.set('g' + b, PAD[b], g.b[b] && !this.eat.has(+b) ? 1 : 0); if (g.b[9] && !this.eat.has(9)) this.onPause?.(); }
    if (this.free && this.edge && !this.pad) this.dx += this.edge * 900 * dt;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.mx = x; this.my = y;
  }
  /** Remembers which device is in the player's hands, so that the screen names the right buttons. */
  use(pad, g) { const brand = g ? /054c|playstation|dualshock|dualsense|sony|^wireless controller/i.test(g.id) ? 'ps' : /057e|nintendo|joy-?con|switch pro|pro controller/i.test(g.id) ? 'nin' : 'xbox' : this.brand; if (pad === this.pad && brand === this.brand) return; this.pad = pad; this.brand = brand; this.onDevice?.(); }
  /** True while the game is played with thumbs on glass: then it helps with aiming, blocking and the camera. */
  get thumbs() { return this.touch && !this.pad; }
  label(a) { return this.pad ? PADS[this.brand][PADOF[a]] : null; }
  /** Buttons held down while a menu opens or closes count for nothing until they are let go. */
  hold() { this.eat = new Set((this.read()?.b || []).flatMap((v, i) => v ? [i] : [])); }
  read() {
    let L; try { L = [...navigator.getGamepads()]; this.blocked = false; } catch { if (!this.blocked) { this.blocked = true; this.onDevice?.(); } return null; }
    L = L.filter(g => g && g.connected && g.buttons.length >= 8 && g.axes.length >= 2); if (!L.length) return null; const live = L.find(g => g.buttons.some(b => b.pressed)); if (live) this.gi = live.index;
    const g = L.find(g => g.index === this.gi) || L.find(g => g.mapping === 'standard') || L[0], odd = g.mapping !== 'standard' && g.axes.length >= 6; const b = [...g.buttons].map(b => b.pressed || b.value > .35); for (const i of this.eat) if (!b[i]) this.eat.delete(i);
    const s = { b, l: dead(g.axes[0], g.axes[1]), r: dead(g.axes[2], g.axes[odd ? 5 : 3]) }; if (b.some(Boolean) || Math.hypot(...s.l) > .4 || Math.hypot(...s.r) > .4) this.use(true, g); return s;
  }
  /** The controller in menus: one step in a direction, with repeat, and the three buttons that matter. */
  nav(dt) {
    const s = this.read(); if (!s) { this.old = []; return null; } const [x, y] = s.l, B = s.b, on = i => B[i] && !this.old[i] && !this.eat.has(i); let dx = (B[15] ? 1 : 0) - (B[14] ? 1 : 0), dy = (B[13] ? 1 : 0) - (B[12] ? 1 : 0); if (!dx && !dy && Math.hypot(x, y) > .5) Math.abs(x) > Math.abs(y) ? dx = Math.sign(x) : dy = Math.sign(y); if (dy) dx = 0;
    const k = dx + ',' + dy; let go = null; if (k !== this.nk) { this.nk = k; this.nt = .4; if (dx || dy) go = [dx, dy]; } else if ((dx || dy) && (this.nt -= dt) <= 0) { this.nt = .11; go = [dx, dy]; }
    const r = { go, ok: on(0), back: on(1), start: on(9) }; this.old = B; return r;
  }
  look() { const r = [this.dx * this.sens, this.dy * this.sens]; this.dx = this.dy = 0; return r; }
  clear() { this.p = {}; }
  /** Thumbs on a phone held sideways. Left: a stick that starts wherever the thumb lands, and speeds up when pushed past its ring. Right: drag to look, also from on top of a button. */
  setupTouch(root) {
    if (this.touch) return; this.touch = true; root.hidden = false; if (this.wired) return; this.wired = true; const ring = root.querySelector('#stick'), nub = root.querySelector('#nub'), zone = root.querySelector('#zone'), R = 48; let sid = null, sx = 0, sy = 0;
    const BOOST = 72; // the dashed ring: inside it he runs, past it he boosts
    const pt = e => window.view.at(e.clientX, e.clientY); // where the thumb is in the game, whichever way the picture lies
    const mv = e => { if (e.pointerId !== sid) return; const [cx, cy] = pt(e); let x = cx - sx, y = cy - sy, l = Math.hypot(x, y); const far = l > (this.boost ? BOOST - 11 : BOOST); if (l > 92) { const k = (l - 92) / l; sx += x * k; sy += y * k; ring.style.left = sx + 'px'; ring.style.top = sy + 'px'; x = cx - sx; y = cy - sy; l = 92; } const d = clamp((l - 7) / 38, 0, 1), q = l || 1; this.stick = [x / q * d, -y / q * d]; this.nx = x; this.ny = y; nub.style.transform = `translate(${x}px,${y}px)`; ring.style.setProperty('--p', clamp((l - 34) / (BOOST - 34), 0, 1).toFixed(2)); if (far !== this.boost) { this.boost = far; this.set('tstick', 'speed', far ? 1 : 0); ring.classList.toggle('fast', far); if (far) this.onBoost?.(); } };
    zone.addEventListener('pointerdown', e => { e.preventDefault(); if (sid !== null) return; this.use(false); sid = e.pointerId; zone.setPointerCapture(sid); const [cx, cy] = pt(e); sx = Math.max(cx, R + 18); sy = clamp(cy, R + 18, window.view.h - R - 14); ring.style.left = sx + 'px'; ring.style.top = sy + 'px'; ring.classList.add('on'); mv(e); });
    const up = e => { if (e.pointerId !== sid) return; sid = null; this.stick = [0, 0]; this.boost = false; this.set('tstick', 'speed', 0); ring.classList.remove('on', 'fast'); ring.style.setProperty('--p', 0); ring.style.left = ring.style.top = nub.style.transform = ''; }; zone.addEventListener('pointermove', mv); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, up);
    // looking: the same swipe turns the same amount on every screen size
    const at = new Map(), look = e => { const q = at.get(e.pointerId); if (!q) return; const k = 1050 / Math.max(window.view.w, 560), [cx, cy] = pt(e), x = cx - q[0], y = cy - q[1]; this.dx += x * 2.5 * k; this.dy += y * 2 * k; if (Math.abs(x) + Math.abs(y) > .5) this.idle = 0; q[0] = cx; q[1] = cy; };
    this.el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; this.use(false); at.set(e.pointerId, pt(e)); this.el.setPointerCapture(e.pointerId); }); this.el.addEventListener('pointermove', look); for (const t of ['pointerup', 'pointercancel']) this.el.addEventListener(t, e => at.delete(e.pointerId));
    // a thumb at the edge must not swipe the page back, and a long press must not select or zoom
    for (const e of [zone, this.el, ...root.querySelectorAll('[data-a]')]) e.addEventListener('touchstart', v => v.preventDefault(), { passive: false });
    root.querySelector('#tpause').addEventListener('click', () => this.onPause?.());
    root.querySelectorAll('[data-a]').forEach(b => { const off = e => { at.delete(e.pointerId); if (b.act) this.set('t' + b.id, b.act, 0); b.act = null; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); this.use(false); b.setPointerCapture(e.pointerId); at.set(e.pointerId, pt(e)); b.act = b.dataset.a; this.set('t' + b.id, b.act, 1); b.classList.add('on'); }); b.addEventListener('pointermove', look); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off); });
    this.drop = () => { up({ pointerId: sid }); at.clear(); }; addEventListener('blur', this.drop);
  }
}
