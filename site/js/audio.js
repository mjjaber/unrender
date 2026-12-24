// Sound. Every effect and all ten tracks were made for this game by the scripts in tools/audio, then played from files here.
import * as T from 'three';
import { G, clamp, lerp } from './shared.js';
const DIR = 'assets/sound/', get = async (f, k) => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r[k](); };
/** The soundtrack: name, and the second where its first drop lands. */
export const TRACKS = [['Neon Arteries', 15], ['Chrome Teeth', 9.14], ['Zero Hour', 11.03], ['Acid Rain', 14.12], ['Night Circuit', 15.74], ['Iron Choir', 12.8], ['Razor Line', 15.74], ['Overclock', 13.43], ['Skywall', 14.33], ['Black Voltage', 18.82]];
const POOL = [0, 1, 2, 3, 4, 6, 7, 8, 9]; // the giant keeps his own
const GAP = { shot: .045, hit: .03, kill: .04, foot: .05, clang: .04, whiz: .07, boom: .06, swing: .05, warn: .09, spider: .11, crash: .08, grind: .06, zap: .05, shield: .06, blink: .05 }, right = new T.Vector3(), d = new T.Vector3();

export class Sound {
  constructor() { this.on = false; this.muted = false; this.heat = 0; this.vol = .8; this.mvol = .8; this.raw = {}; this.live = 0; this.last = {}; this.take = {}; this.cur = null; this.old = []; this.buf = {}; this.bag = []; this.track = -1; this.played = []; }
  /** Fetches the files while the player is still in the menu. */
  preload() { this.fxFile ||= Promise.all([get('fx.mp3', 'arrayBuffer'), get('fx.json', 'json')]); this.fxFile.catch(() => { this.fxFile = null; }); this.file(this.first ??= [6, 7, 9][Math.floor(Math.random() * 3)]).catch(() => {}); }
  file(i) { this.raw[i] ||= get(`track${i + 1}.mp3`, 'arrayBuffer'); this.raw[i].catch(() => { delete this.raw[i]; }); return this.raw[i]; }
  decode(b) { return new Promise((ok, no) => { const p = this.ctx.decodeAudioData(b, ok, no); p?.then?.(ok, no); }); }
  start() {
    if (this.on) { this.ctx.resume?.(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A({ latencyHint: 'interactive' }); this.on = true; c.resume?.();
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : this.vol; const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 10; lim.attack.value = .002; lim.release.value = .16; this.out.connect(lim).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = .85; this.sfx.connect(this.out); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 900; this.lp.Q.value = .5; this.duck = c.createGain(); this.mus = c.createGain(); this.mus.gain.value = 0; this.duck.connect(this.mus).connect(this.lp).connect(this.out);
    this.preload(); this.fxFile?.then(async ([b, m]) => { const x = await this.decode(b), q = x.getChannelData(0), n = Math.floor(.4 * x.sampleRate); let i = 0; while (i < n && Math.abs(q[i]) < .4) i++; this.off = i < n ? i / x.sampleRate - .12 : 0; /* some browsers keep the silence an MP3 starts with */ this.map = m; this.fx = x; }).catch(e => console.warn('effects', e)); this.go(this.first);
  }
  mute(v) { this.muted = v; if (this.on) this.out.gain.setTargetAtTime(v ? 0 : this.vol, this.ctx.currentTime, .03); }

  // ---------- effects ----------
  rate() { return .5 + .5 * clamp(G.ts * 1.2, 0, 1); }
  fall(p) { const q = G.camPos ? G.camPos.distanceTo(p) : 0; return 1 / (1 + q * q * .0012); }
  /** v: volume, r: pitch, p: where it happens, at: seconds from now. Never the same take twice in a row. */
  play(name, v = 1, r = 1, p = null, at = 0) {
    if (!this.fx || this.ctx.state !== 'running' || this.live > 26) return; const c = this.ctx, t = c.currentTime + at, L = this.map[name]; if (!L || (this.last[name] || -1) > t - (GAP[name] || .02)) return; if (p) v *= this.fall(p); if (v < .012) return; this.last[name] = t;
    let k = Math.floor(Math.random() * L.length); if (L.length > 1 && k === this.take[name]) k = (k + 1) % L.length; this.take[name] = k; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.fx; s.playbackRate.value = r * this.rate() * (.96 + Math.random() * .08); g.gain.value = v; s.connect(g);
    if (p && c.createStereoPanner) { const n = c.createStereoPanner(); d.copy(p).sub(G.camPos).normalize(); right.set(1, 0, 0).applyQuaternion(G.camQuat); n.pan.value = clamp(d.dot(right) * .75, -.75, .75); g.connect(n).connect(this.sfx); } else g.connect(this.sfx);
    this.live++; s.onended = () => { this.live--; g.disconnect(); }; s.start(t, Math.max(0, L[k][0] + this.off - .002), L[k][1] + .02);
  }
  /** The music steps back for a moment, so something big can be heard. */
  dip(k = .5, s = .5) { if (!this.on) return; const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, .02); g.setTargetAtTime(1, t + s * .4, s * .5); }
  swing(k = 1) { this.play('swing', .55, clamp(k, .55, 1.5)); }
  hit() { this.play('hit', .95); }
  kill() { this.play('kill', .9); }
  clang(p = 0) { this.play('clang', .62 + p * .1, p ? 1.08 : 1); }
  shot(p) { this.play('shot', .62, 1, p); }
  whiz() { this.play('whiz', .4); }
  jump(f = 1) { this.play('jump', .55, clamp(f, .6, 1.5)); }
  foot(s) { this.play('foot', .5 * s); }
  land(k) { this.play('land', clamp(.25 + .75 * k, 0, 1)); }
  boom(k = 1) { this.play('boom', clamp(k, 0, 1.1), k > 1 ? .86 : k < .5 ? 1.15 : 1); if (k > .7) this.dip(.6, .5); }
  crumble(k = 1) { this.play('crumble', clamp(k, 0, 1)); this.boom(k * .8); }
  door() { this.play('door', .8); }
  skid() { this.play('skid', .32); }
  crash(k = 1) { this.play('crash', .3 + .65 * k, 1.12 - .2 * k); }
  horn() { this.play('horn', .5); }
  rocket() { this.play('rocket', .75); }
  hurt() { this.play('hurt', .85); }
  dash() { this.play('dash', .7); }
  focus(on) { this.play(on ? 'focusOn' : 'focusOff', on ? .85 : .6, on ? 1.6 : 1); }
  warn(p) { this.play('warn', .5, 1, p); }
  breakUp() { this.play('shatter', .9); this.dip(.4, 1.1); }
  roar(k = 1) { this.play(k >= 1 ? 'roar' : 'snarl', k >= 1 ? 1 : .8, k >= 1 ? 1 : .8); this.dip(.4, k >= 1 ? 1.6 : .6); }
  growl(p, r = 1) { this.play('snarl', .8, r, p); }
  pick(n = 0) { this.play('pick', .5, 2 ** ((n % 5) / 12)); }
  rail() { this.play('rail', .5); }
  grind(s) { if ((this.gr = (this.gr || 0) + 1) % 3 === 0) this.play('grind', .22, .8 + s * .006); }
  solo() { this.play('solo', .7); this.dip(.25, 3.2); }
  jelly(s) { this.play('jelly', .7, 1 / s ** .35); }
  bell() { this.play('bell', .6); }
  gate(k) { this.play('gate', .55, .9 + k * .5); }
  ui() { this.play('ui', .4); }
  blink(p) { this.play('blink', .8, 1, p); }
  zap(p) { this.play('zap', .7, 1, p); }
  shield(p, r = 1) { this.play('shield', .75, r, p); }
  spider(p) { this.play('spider', .55, 1, p); }
  round() { this.play('round', .85); this.dip(.35, 1.4); }
  bossIn() { this.play('boss', 1); this.dip(.25, 1.8); }
  weapon(n, v = 1, r = 1) { this.play('w_' + n, .7 * v, r); }
  found() { this.play('found', .9); this.dip(.35, 1.6); }
  win() { this.play('win', 1); this.dip(.15, 3.2); }
  /** The engine: three warm voices through one filter that opens with the revs. */
  engine(on, k = 0, boost = 0) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime; if (!this.en) { if (!on) return; const E = this.en = {}; E.lp = c.createBiquadFilter(); E.lp.type = 'lowpass'; E.lp.Q.value = 1.1; E.g = c.createGain(); E.g.gain.value = 0; const w = c.createWaveShaper(); w.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.2)); E.o = [['sawtooth', 0], ['sawtooth', 11], ['triangle', 0]].map(([f, q], i) => { const o = c.createOscillator(), g = c.createGain(); o.type = f; o.detune.value = q; g.gain.value = i < 2 ? .3 : .55; o.connect(g).connect(w); o.start(); return o; }); w.connect(E.lp).connect(E.g).connect(this.sfx); }
    const E = this.en, r = this.rate(), gear = k < .22 ? k / .22 : k < .5 ? .35 + (k - .22) / .28 * .65 : .5 + (k - .5) * .7, f = (46 + gear * 84 + (boost ? 12 : 0)) * r; E.o[0].frequency.setTargetAtTime(f, t, .05); E.o[1].frequency.setTargetAtTime(f * 1.5, t, .05); E.o[2].frequency.setTargetAtTime(f * .5, t, .05); E.lp.frequency.setTargetAtTime((240 + gear * 900 + (boost ? 500 : 0)) * r, t, .08); E.g.gain.setTargetAtTime(on ? .10 + .06 * gear : 0, t, .07);
  }

  // ---------- music ----------
  get title() { return this.track < 0 ? '' : TRACKS[this.track][0]; }
  /** Gets track i decoded and ready. Only two are ever kept, because each takes about 40 MB of memory. */
  ready(i) { if (this.buf[i]) return this.buf[i]; const p = this.buf[i] = this.file(i).then(b => { delete this.raw[i]; return this.decode(b); }); p.catch(() => { delete this.buf[i]; }); for (const k of Object.keys(this.buf)) if (+k !== i && +k !== this.track) delete this.buf[k]; return p; }
  /** Changes to track i with a crossfade. from: the second to start at. */
  async go(i, from = 0, fade = 3) {
    if (!this.on) return; const id = this.want = (this.want || 0) + 1; let b; try { b = await this.ready(i); } catch (e) { console.warn('music', e); if (id === this.want) { this.retry = 8; } return; } if (id !== this.want) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.connect(g).connect(this.duck);
    const o = this.cur; if (o) { o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + fade); o.s.stop(t + fade + .1); o.s.onended = () => { o.g.disconnect(); this.old = this.old.filter(q => q !== o); }; this.old.push(o); } g.gain.setValueAtTime(o || from ? 0 : 1, t); g.gain.linearRampToValueAtTime(1, t + Math.min(fade, 1.2)); s.start(t, from); this.cur = { s, g, pos: from, len: b.duration }; this.track = i; this.nxt = null; this.played.push(i); G.onTrack?.(this.title);
  }
  /** What comes next: every track once, in a new order each time, never one twice in a row. */
  /** A shuffled round of all of them; none comes back until at least two others have played. */
  pickNext() { if (!this.bag.length) { const last = [...this.played.slice(-2), this.track], all = POOL, mix = l => l.map(k => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map(q => q[1]); this.bag = this.played.length < 2 ? mix(all.filter(k => k !== this.track)) : [...mix(all.filter(k => !last.includes(k))), ...mix(all.filter(k => last.includes(k) && k !== this.track))]; } const i = this.bag.shift(); return i === this.track && this.bag.length ? this.pickNext() : i === this.track ? POOL[(POOL.indexOf(i) + 1) % POOL.length] : i; }
  skip() { if (this.on) this.go(this.nxt ?? this.pickNext(), 0, 1.5); }
  roomGet() { this.roomRaw ||= get('room.mp3', 'arrayBuffer'); this.roomRaw.catch(() => { this.roomRaw = null; }); return this.roomRaw; }
  /** The quiet piece for the living room. While it plays, the soundtrack is silent. */
  async room(on, fade = 1, quiet = on) {
    if (!this.on) return; const c = this.ctx, id = this.roomId = (this.roomId || 0) + 1; this.quiet = quiet; const o = this.rm; if (o) { this.rm = null; const t = c.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + fade); o.s.stop(t + fade + .1); } if (!on) return;
    try { this.roomFile ||= this.roomGet().then(b => this.decode(b)); const b = await this.roomFile; if (id !== this.roomId) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.linearRampToValueAtTime(this.mvol * .85, c.currentTime + 1.2); s.connect(g).connect(this.out); s.start(); this.rm = { s, g }; } catch (e) { this.roomFile = null; console.warn('room', e); }
  }
  /** A boss brings his own track, straight to the drop. */
  boss(i) { if (this.on && this.track !== i) this.go(i, Math.max(0, TRACKS[i][1] - 2.2), 1.6); this.bag = this.bag.filter(k => k !== i); }
  /** called every frame */
  tick(dt = .016) {
    if (!this.on || this.ctx.state !== 'running') return; const now = this.ctx.currentTime, play = G.state === 'play' || G.state === 'scene', ts = play ? clamp(G.ts, .12, 1) : 1, slow = clamp((1 - ts) / .8, 0, 1), h = this.heat; if (this.en && (!play || !G.cars?.ride)) this.engine(0);
    const rate = lerp(1, .56, slow), C = this.cur; this.mus.gain.setTargetAtTime(this.quiet ? 0 : this.mvol * (play ? .40 + .26 * clamp(h * 1.3, 0, 1) : .30), now, this.quiet ? .15 : .4); this.lp.frequency.setTargetAtTime(!play ? 850 : lerp(lerp(5200, 17000, clamp(h * 1.5, 0, 1)), 520, slow ** .6), now, slow > .1 ? .06 : .25);
    if (this.retry && (this.retry -= dt) <= 0) { this.retry = 0; this.go(this.pickNext()); }
    if (!C) return; for (const q of [C, ...this.old]) q.s.playbackRate.setTargetAtTime(rate, now, .09); const e = now - (this.t0 ?? now); this.t0 = now; C.pos += Math.min(e, .5) * rate; const left = C.len - C.pos; if (left < 24 && this.nxt === null) { this.nxt = this.pickNext(); this.ready(this.nxt).catch(() => {}); } if (left < 3.2 && !C.done) { C.done = true; this.go(this.nxt ?? this.pickNext(), 0, 3); }
  }
}
