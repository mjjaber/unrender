"""The quiet piece of the scenes: soft electric keys and a warm pad. No drums, no hiss. python3 room.py"""
import os
from synth import *
import pyloudnorm as ln
OUT = os.environ.get('OUT', '../../site/assets/sound/')
BPM = 76.; beat = 60 / BPM; bars = 14; n = int((bars * 4 * beat + 3) * SR); mix = np.zeros((2, n)); wet = np.zeros((2, n))
def put(x, t, g=1., p=0., w=.35):
    x = pan(x, p) if x.ndim == 1 else x * 1.; i = int(t * SR); x = x[:, :n - i] * g; mix[:, i:i + x.shape[1]] += x; wet[:, i:i + x.shape[1]] += x * w
def key(m, d, v=1.):
    k = int(d * SR); t = np.arange(k) / SR; f = hz(m); trem = 1 + .10 * np.sin(2 * np.pi * 4.6 * t)
    x = np.sin(2 * np.pi * f * t + (.9 * v) * np.exp(-t / .22) * np.sin(2 * np.pi * f * t)) + .16 * np.exp(-t / .05) * np.sin(2 * np.pi * f * 7 * t) * v + .22 * np.sin(4 * np.pi * f * t) * np.exp(-t / .5)
    return lp(x * np.minimum(1, t / .006) * np.exp(-t / (1.5 * 2 ** ((60 - m) / 24))) * np.minimum(1, (k - np.arange(k)) / (.12 * SR)) * trem, 2600) * v
# Dmaj9, Bm9, Gmaj9, A6sus: the same four, coming back a little fuller each time
CH = [[38, 57, 61, 64, 66], [35, 57, 61, 62, 66], [31, 55, 59, 62, 66], [33, 55, 59, 62, 64]]
ME = {4: [(0, 78, 1.5), (1.5, 76, .5), (2, 73, 2)], 5: [(0, 74, 1), (1, 73, 1), (2, 69, 2)], 6: [(0, 71, 1.5), (1.5, 74, .5), (2, 78, 2)], 7: [(0, 76, 3)], 8: [(0, 78, 1), (1, 81, 1), (2, 80, .5), (2.5, 81, 1.5)], 9: [(0, 78, 1.5), (1.5, 76, .5), (2, 74, 2)], 10: [(0, 74, 1), (1, 76, 1), (2, 78, 1), (3, 81, 1)], 11: [(0, 76, 4)]}
for b in range(bars):
    c = CH[b % 4] if b < 12 else CH[0]; t = b * 4 * beat
    if b < 13:
        put(lp(sine(hz(c[0]), int(3.8 * beat * SR)) * env(int(3.8 * beat * SR), .03, 2.5, .2, .4), 500), t, .34, 0, .1)
        put(pad(c[1:], int(4.6 * beat * SR), 900, .9, 1.2, .1, .09) if b < 12 else pad(c[1:], int(7 * beat * SR), 800, .9, 3, .1, .09), t, .15 if b >= 2 else .10, 0, .5)
        for i, m in enumerate(c[1:]): put(key(m, 3.2 * beat, .75), t + i * .035 + R.uniform(0, .012), .17, -.3 + i * .2)
        for q, i in ((1.5, 2), (2.5, 3), (3.5, 1)) if b % 2 or b > 3 else ((2.5, 3),): put(key(c[1 + i] + (12 if q == 2.5 and b > 3 else 0), 1.6 * beat, .55), t + q * beat + R.uniform(-.01, .014), .13, .35 - q * .15)
    for q, m, l in ME.get(b, []): put(key(m, l * beat + 1.0, .9), t + q * beat + R.uniform(0, .014), .20, .12, .55)
y = mix + reverb(wet, 2.6, hi=4200) * .55; y = np.stack([lp(hp(c, 45), 7000) for c in y]); y *= db(-18 - ln.Meter(SR).integrated_loudness(y.T)); y = limit(y, .8); k = int(2.5 * SR); y[:, -k:] *= np.linspace(1, 0, k) ** 1.4
write(OUT + 'room.mp3', y, 96); print('room', round(n / SR, 1), 's', os.path.getsize(OUT + 'room.mp3') // 1024, 'KB', round(ln.Meter(SR).integrated_loudness(y.T), 1), 'LUFS')
