// All sound is synthesised here: no samples to download. Music tempo and tone follow the slow motion.
import { G, clamp, rand } from './shared.js';
export class Sound {
  constructor() { this.on = false; this.muted = false; this.heat = 0; this.vol = .8; }
  start() {
    if (this.on) { this.ctx.resume?.(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(); this.on = true;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : this.vol; const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; this.out.connect(lim).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = .75; this.sfx.connect(this.out);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.mus = c.createGain(); this.mus.gain.value = .42; this.mus.connect(this.lp).connect(this.out);
    this.duck = c.createGain(); this.duck.connect(this.mus);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * (1 - i / e.length) ** 3.2; } const rv = c.createConvolver(); rv.buffer = ir; this.rev = c.createGain(); this.rev.gain.value = .30; this.rev.connect(rv).connect(this.out);
    // rushing air, driven by speed
    const w = c.createBufferSource(); w.buffer = n; w.loop = true; this.wf = c.createBiquadFilter(); this.wf.type = 'bandpass'; this.wf.frequency.value = 400; this.wf.Q.value = .6; this.wg = c.createGain(); this.wg.gain.value = 0; w.connect(this.wf).connect(this.wg).connect(this.sfx); w.start();
    this.next = c.currentTime + .1; this.step = 0;
  }
  mute(v) { this.muted = v; if (this.on) this.out.gain.setTargetAtTime(v ? 0 : this.vol, this.ctx.currentTime, .03); }
  env(g, t, a, p, d) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  tone(type, f0, f1, d, v, o = {}) { if (!this.on || this.ctx.state !== 'running') return; const c = this.ctx, t = (o.at || c.currentTime), r = o.music ? 1 : this.rate(), q = c.createOscillator(), g = c.createGain(); q.type = type; q.frequency.setValueAtTime(f0 * r, t); q.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * r), t + d); this.env(g, t, o.a || .003, v, d / (o.music ? 1 : r)); q.connect(g); g.connect(o.to || this.sfx); if (o.rev) { const s = c.createGain(); s.gain.value = o.rev; g.connect(s).connect(this.rev); } q.start(t); q.stop(t + d / r + .1); }
  nz(type, f0, f1, Q, d, v, o = {}) { if (!this.on || this.ctx.state !== 'running') return; const c = this.ctx, t = (o.at || c.currentTime), r = o.music ? 1 : this.rate(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = r; f.type = type; f.Q.value = Q; f.frequency.setValueAtTime(f0 * r, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * r), t + d); this.env(g, t, o.a || .002, v, d / r); s.connect(f).connect(g); g.connect(o.to || this.sfx); if (o.rev) { const q = c.createGain(); q.gain.value = o.rev; g.connect(q).connect(this.rev); } s.start(t, Math.random()); s.stop(t + d / r + .1); }
  rate() { return .5 + .5 * clamp(G.ts * 1.2, 0, 1); }
  fall(p) { const d = G.camPos ? G.camPos.distanceTo(p) : 0; return 1 / (1 + d * d * .0012); }
  swing(k = 1) { this.nz('bandpass', 900 * k, 3600 * k, 1.6, .17, .55, { a: .03 }); this.tone('sine', 520 * k, 170, .12, .06); }
  hit() { this.nz('lowpass', 5200, 500, .8, .16, .9); this.tone('triangle', 210, 48, .20, .75); this.nz('highpass', 5200, 7000, 1, .10, .22, { rev: .5 }); }
  kill() { this.tone('sawtooth', 190, 38, .42, .34, { rev: .5 }); for (let i = 0; i < 5; i++) this.tone('square', rand(300, 2600), rand(80, 700), .05, .06, { at: this.ctx?.currentTime + i * .035 }); }
  clang(p = 0) { const b = p ? 1.25 : 1; for (const f of [1870, 2630, 3910, 5230]) this.tone('sine', f * b * rand(.97, 1.03), f * b * .985, .32 + p * .5, .115, { rev: .7 }); this.nz('highpass', 4800, 8000, .7, .07, .5); }
  shot(p) { const v = this.fall(p); this.nz('lowpass', 3600, 260, .9, .16, .62 * v, { rev: .5 * v }); this.tone('square', 260, 55, .09, .25 * v); }
  whiz() { this.nz('bandpass', 3400, 700, 5, .22, .4); }
  jump(f = 1) { this.nz('bandpass', 320 * f, 1300 * f, 1, .20, .34, { a: .02 }); }
  foot(s) { this.nz('lowpass', 620, 160, 1, .06, .20 * s); }
  land(k) { this.tone('sine', 120, 34, .3, .5 * k); this.nz('lowpass', 900, 90, .8, .28, .55 * k, { rev: .4 * k }); }
  boom(k = 1) { this.tone('sine', 110, 22, 1.2, .95 * k); this.nz('lowpass', 2400, 60, .6, 1.1, .85 * k, { rev: .9 }); }
  crumble(k = 1) { this.boom(k); this.nz('lowpass', 900, 70, .5, 4.2, .9 * k, { a: .25, rev: .7 }); this.nz('bandpass', 2400, 240, .6, 2.6, .30 * k, { a: .4 }); for (let i = 0; i < 9; i++) this.nz('lowpass', rand(400, 1100), 90, .9, .35, .5 * k, { at: this.ctx?.currentTime + .5 + i * rand(.22, .34), rev: .5 }); this.tone('sine', 46, 22, 3.6, .7 * k, { a: .3 }); }
  door() { this.nz('lowpass', 1500, 160, 1, .14, .7, { rev: .2 }); this.tone('sine', 150, 60, .14, .5); this.nz('bandpass', 2600, 1600, 3, .06, .3, { at: this.ctx?.currentTime + .10 }); }
  skid() { this.nz('bandpass', rand(1500, 2100), rand(1100, 1500), 6, .22, .22, { a: .04 }); }
  crash(k = 1) { this.nz('lowpass', 3800, 160, .7, .4, .9 * k, { rev: .5 * k }); this.tone('sine', 130, 34, .35, .7 * k); for (let i = 0; i < 6; i++) this.tone('triangle', rand(700, 3400), rand(400, 2400), rand(.06, .22), .09 * k, { at: this.ctx?.currentTime + rand(0, .22), rev: .5 }); }
  horn(s = .5) { const f = 300 + Math.floor(s * 5) * 38; for (const q of [f, f * 1.26]) this.tone('square', q, q, .34, .05, { a: .02, rev: .4 }); }
  rocket() { this.nz('bandpass', 700, 3800, .8, .55, .75, { a: .02, rev: .5 }); this.nz('lowpass', 1800, 120, .7, .3, .7); this.tone('sawtooth', 210, 60, .3, .22); }
  transform(up = true) { const t = this.ctx?.currentTime, n = 9; for (let i = 0; i < n; i++) { const k = up ? i / n : 1 - i / n, at = t + i * .095 + rand(.02), f = 240 + k * 820; this.tone('square', f, f * rand(1.2, 1.7), .07, .11, { at, rev: .3 }); this.nz('bandpass', 1400 + k * 2600, 500, 4, .07, .5, { at, rev: .3 }); } this.tone('sawtooth', up ? 70 : 300, up ? 420 : 60, .95, .20, { a: .1, rev: .5 }); this.nz('lowpass', 1600, 90, .8, .4, .9, { at: t + .86, rev: .7 }); this.tone('sine', 120, 38, .4, .8, { at: t + .86 }); }
  /** The engine is one steady voice: two saws for the car, roaring air for the jet. */
  engine(on, k = 0, jet = 0) {
    if (!this.on) return; const c = this.ctx; if (!this.en) { const E = this.en = {}, n = c.createBufferSource(); E.lp = c.createBiquadFilter(); E.lp.type = 'lowpass'; E.lp.Q.value = 3; E.g = c.createGain(); E.g.gain.value = 0; E.lp.connect(E.g).connect(this.sfx); E.o = ['sawtooth', 'square'].map((w, i) => { const o = c.createOscillator(); o.type = w; o.detune.value = i * 9; o.connect(E.lp); o.start(); return o; }); n.buffer = this.noise; n.loop = true; E.bp = c.createBiquadFilter(); E.bp.type = 'bandpass'; E.bp.Q.value = .5; E.ng = c.createGain(); E.ng.gain.value = 0; n.connect(E.bp).connect(E.ng).connect(this.sfx); n.start(); }
    const E = this.en, t = c.currentTime, r = this.rate(), gear = jet ? k : k < .22 ? k / .22 : k < .5 ? .35 + (k - .22) / .28 * .65 : .5 + (k - .5) * .7, f = (jet ? 58 + k * 60 : 44 + gear * 92) * r; E.o[0].frequency.setTargetAtTime(f, t, .05); E.o[1].frequency.setTargetAtTime(f * .5, t, .05); E.lp.frequency.setTargetAtTime(260 + gear * 1300 * r, t, .06); E.g.gain.setTargetAtTime(on ? (jet ? .05 : .09 + .06 * gear) : 0, t, .06); E.bp.frequency.setTargetAtTime((500 + k * 1500) * r, t, .1); E.ng.gain.setTargetAtTime(on && jet ? .16 + .30 * k : 0, t, .1);
  }
  hurt() { this.tone('sawtooth', 140, 60, .22, .38); this.nz('bandpass', 1400, 300, 1, .16, .4); }
  dash() { this.nz('bandpass', 500, 4200, .9, .26, .5, { a: .05, rev: .3 }); }
  focus(on) { if (on) { this.tone('sine', 420, 52, .9, .55, { rev: .6 }); this.nz('bandpass', 5000, 180, 1.4, .9, .32, { rev: .6 }); } else { this.tone('sine', 60, 480, .35, .3); this.nz('bandpass', 260, 4200, 1.4, .32, .25); } }
  warn(p) { this.tone('square', 1480, 1480, .05, .045 * this.fall(p) + .008); }
  breakUp() { this.boom(1.1); for (let i = 0; i < 26; i++) this.tone(i % 2 ? 'square' : 'sine', rand(300, 4200), rand(100, 5200), rand(.05, .2), .05, { at: this.ctx?.currentTime + i * .05, rev: .8 }); }
  roar(k = 1) { this.tone('sawtooth', 74, 31, 2.4 * k, .5, { a: .25, rev: .9 }); this.tone('sawtooth', 111, 44, 2.1 * k, .28, { a: .2, rev: .9 }); this.tone('sine', 52, 24, 2.8 * k, .8, { a: .1 }); this.nz('bandpass', 420, 110, 1.2, 2.2 * k, .7, { a: .3, rev: .9 }); }
  pick(n) { [0, 4, 7, 12].forEach((k, i) => this.tone('sine', 660 * 2 ** ((k + n % 5) / 12), 660 * 2 ** ((k + n % 5) / 12), .22, .12, { at: this.ctx?.currentTime + i * .055, rev: .6 })); }
  rail() { this.nz('bandpass', 1800, 5200, 2.4, .3, .4, { rev: .3 }); this.tone('triangle', 880, 1320, .3, .12, { rev: .6 }); }
  grind(s) { if ((this.gr = (this.gr || 0) + 1) % 2) return; this.nz('bandpass', 1500 + s * 55, 1300 + s * 60, 5, .085, .11); }
  solo() { const n = [0, 3, 5, 0, 3, 6, 5, 0, 3, 5, 3, 0], t0 = this.ctx?.currentTime + .1; n.forEach((k, i) => { const f = 146.8 * 2 ** (k / 12), at = t0 + [0, .22, .44, .78, 1, 1.18, 1.32, 1.68, 1.9, 2.12, 2.42, 2.64][i]; this.tone('sawtooth', f, f * .995, .26, .13, { at, rev: .35 }); this.tone('square', f * 1.498, f * 1.49, .24, .07, { at, rev: .35 }); }); }
  jelly(s) { const f = 520 / s ** .5; this.tone('sine', f * .7, f * 1.9, .34, .42, { rev: .5 }); this.tone('triangle', f * 2.8, f * 4.2, .20, .10, { rev: .8, at: this.ctx?.currentTime + .05 }); }
  bell() { [0, 7, 12, 16, 19].forEach((k, i) => this.tone('sine', 293.7 * 2 ** (k / 12), 293.7 * 2 ** (k / 12) * .998, 2.6 - i * .3, .13, { at: this.ctx?.currentTime + i * .16, rev: 1 })); }
  gate(k) { this.tone('triangle', 520 + 520 * k, 780 + 780 * k, .16, .22, { rev: .5 }); this.nz('bandpass', 900, 5200, 1, .2, .22); }
  ui() { this.tone('sine', 880, 1320, .08, .12); }
  /** called every frame */
  tick(speed) {
    if (!this.on || this.ctx.state !== 'running') return; const c = this.ctx, now = c.currentTime, ts = clamp(G.ts, .12, 1); if (this.en && (G.state !== 'play' || !G.cars?.ride)) this.engine(0);
    this.lp.frequency.setTargetAtTime(G.state === 'play' ? 260 + 8800 * ts * ts : 900, now, .08); this.wg.gain.setTargetAtTime(clamp(speed / 95, 0, 1) ** 1.4 * .5, now, .1); this.wf.frequency.setTargetAtTime(240 + speed * 14, now, .1);
    const spb = 60 / 122 / 4 / (.55 + .45 * ts); if (this.next < now - .3) this.next = now + .05;
    while (this.next < now + .12) { this.seq(this.step++, this.next, spb); this.next += spb; }
  }
  seq(s, t, d) {
    const i = s % 16, bar = Math.floor(s / 16), h = this.heat, root = [38, 38, 34, 36][Math.floor(bar / 2) % 4], hz = n => 440 * 2 ** ((n - 69) / 12), M = { music: 1, at: t };
    const D = { ...M, to: this.duck };
    if (h > .3 && i % 4 === 0) { this.tone('sine', 155, 41, .26, .95, { ...M, to: this.mus }); this.nz('highpass', 3000, 6000, 1, .015, .2, { ...M, to: this.mus }); this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(.25, t); this.duck.gain.linearRampToValueAtTime(1, t + d * 3.2); }
    if (h > .55 && i % 8 === 4) this.nz('bandpass', 1900, 1100, .7, .17, .62, { ...M, to: this.mus, rev: .22 });
    if (h > .3 && i % 2 === (h > .7 ? 0 : 1) || (h > .7 && i % 4 === 2)) this.nz('highpass', 8200, 9000, 1, i % 4 === 2 ? .09 : .03, .13, { ...M, to: this.mus });
    const pat = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1][i]; if (pat) { const c = this.ctx, f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 7; const cut = 170 + h * 900 + 260 * Math.sin(s * .098); f.frequency.setValueAtTime(cut * 2.4, t); f.frequency.exponentialRampToValueAtTime(cut * .55, t + d * 1.3); f.connect(this.duck); const n = root + (i === 11 ? 12 : i === 13 ? 3 : 0); this.tone('sawtooth', hz(n), hz(n), d * 1.25, .30 + h * .1, { ...M, to: f }); this.tone('square', hz(n - 12) * 1.004, hz(n - 12), d * 1.2, .17, { ...M, to: f }); }
    if (i === 0 && bar % 2 === 0) for (const n of [root + 24, root + 31, root + 36, root + 39]) this.tone('sawtooth', hz(n) * rand(.997, 1.003), hz(n), d * 30, .021, { ...D, a: d * 9, rev: .8 });
    if (h > .5 || bar % 4 > 1) { const arp = [0, 7, 12, 15, 19, 15, 12, 7][(s >> 1) % 8]; if (i % 2 === 0) this.tone('triangle', hz(root + 36 + arp), hz(root + 36 + arp), d * 1.6, .035 + .03 * h, { ...D, rev: .55 }); }
  }
}
