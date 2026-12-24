// The weather of the simulation: calm natural skies that drift into one another, and one red sky that only means danger.
import { G, U, clamp, damp, lerp } from './shared.js';
// zenith, haze (away from the sun), glow (toward it), sunlight; rain and petals 0..1
export const SKIES = [
  { n: 'Golden hour', zen: [.022, .070, .096], haz: [.118, .180, .205], glo: [.375, .255, .165], sun: [1.00, .640, .360], rain: 0, petal: 1 },
  { n: 'Soft rain', zen: [.036, .054, .066], haz: [.128, .160, .160], glo: [.262, .262, .222], sun: [.56, .540, .440], rain: 1, petal: .15 },
  { n: 'Lilac hour', zen: [.034, .044, .104], haz: [.134, .136, .210], glo: [.40, .205, .235], sun: [.92, .580, .540], rain: 0, petal: .8 },
  { n: 'Blue dawn', zen: [.016, .056, .118], haz: [.075, .165, .235], glo: [.330, .300, .265], sun: [.86, .720, .580], rain: .12, petal: .6 },
];
const ALARM = { zen: [.0060, .0040, .0080], haz: [.032, .010, .018], glo: [.30, .026, .020], sun: [1, .17, .06], rain: .8, petal: 0 }, HOLD = 150, FADE = 22;
const VOID = { zen: [.010, .010, .020], haz: [.062, .046, .060], glo: [.30, .130, .085], sun: [1, .56, .34], rain: .5, petal: 0 };
export class Mood {
  constructor(i = 0) { this.i = i % SKIES.length; this.t = 0; this.k = 0; this.alarm = 0; this.rain = SKIES[this.i].rain; this.petal = SKIES[this.i].petal; this.fast = 1; this.write(); }
  get sky() { return SKIES[this.k > .5 ? (this.i + 1) % SKIES.length : this.i]; }
  /** Turns to the next sky now instead of in a couple of minutes. */
  next() { if (this.t < HOLD) { this.t = HOLD; this.fast = 5; } return SKIES[(this.i + 1) % SKIES.length].n; }
  /** Straight to one of the skies, for a scene or a level. */
  jump(i) { this.i = i % SKIES.length; this.t = this.k = 0; this.fast = 1; }
  update(dt, danger, night = 0) { this.night = damp(this.night || 0, night, 1, dt);
    this.t += dt * (this.t > HOLD ? this.fast : 1); this.k = clamp((this.t - HOLD) / FADE, 0, 1); if (this.k >= 1) { this.i = (this.i + 1) % SKIES.length; this.t = this.k = 0; this.fast = 1; }
    this.alarm = damp(this.alarm, danger, danger > this.alarm ? 1.1 : .55, dt); this.write();
  }
  write() {
    const A = SKIES[this.i], B = SKIES[(this.i + 1) % SKIES.length], k = this.k * this.k * (3 - 2 * this.k), a = this.alarm;
    for (const [u, f] of [['uZen', 'zen'], ['uHaz', 'haz'], ['uGlo', 'glo'], ['uSunC', 'sun']]) U[u].value.set(...[0, 1, 2].map(i => lerp(lerp(lerp(A[f][i], B[f][i], k), VOID[f][i], this.night || 0), ALARM[f][i], a)));
    U.uAlarm.value = a; this.rain = lerp(lerp(A.rain, B.rain, k), ALARM.rain, a); this.petal = lerp(lerp(A.petal, B.petal, k), 0, a); U.uRainK.value = this.rain;
  }
}
