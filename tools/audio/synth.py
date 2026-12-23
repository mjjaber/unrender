"""A small studio: oscillators, filters, drums, effects and mastering. Everything the game plays is made with this."""
import numpy as np, scipy.signal as sg, subprocess, os
from numba import njit
SR = 44100
R = np.random.default_rng(7)
hz = lambda n: 440.0 * 2 ** ((np.asarray(n, float) - 69) / 12)
db = lambda x: 10 ** (x / 20)
T = lambda d: np.arange(int(d * SR)) / SR

@njit(cache=True)
def _saw(f, p):
    o = np.empty(len(f))
    for i in range(len(f)):
        d = f[i] / 44100.0; v = 2 * p - 1
        if p < d: t = p / d; v -= t + t - t * t - 1
        elif p > 1 - d: t = (p - 1) / d; v -= t * t + t + t + 1
        o[i] = v; p += d
        if p >= 1: p -= 1
    return o
def saw(f, n=None, ph=None):
    f = np.full(n, float(f)) if np.isscalar(f) or np.ndim(f) == 0 else np.asarray(f, float)
    return _saw(f, R.random() if ph is None else ph)
def square(f, n=None, w=.5, ph=0.): return (saw(f, n, ph) - saw(f, n, (ph + w) % 1)) * .7
def sine(f, n=None, ph=0.):
    f = np.full(n, float(f)) if np.ndim(f) == 0 else np.asarray(f, float); return np.sin(2 * np.pi * (np.cumsum(f) / SR + ph))

@njit(cache=True)
def _svf(x, fc, q, mode, drive):
    a = b = 0.0; o = np.empty(len(x))
    for i in range(len(x)):
        g = np.tan(np.pi * min(max(fc[i], 15.0), 19000.0) / 44100.0); k = 1 / q[i]; a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
        u = np.tanh(x[i] * drive) / drive if drive > 0 else x[i]; v3 = u - b; v1 = a1 * a + a2 * v3; v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b
        o[i] = v2 if mode == 0 else (v1 * k if mode == 1 else u - k * v1 - v2)
    return o
def filt(x, fc, q=.707, mode='lp', drive=0.):
    if x.ndim == 2: return np.stack([filt(c, fc, q, mode, drive) for c in x])
    n = len(x); A = lambda v: np.full(n, float(v)) if np.ndim(v) == 0 else np.asarray(v, float)[:n]
    return _svf(x.astype(float), A(fc), A(q), {'lp': 0, 'bp': 1, 'hp': 2}[mode], float(drive))
lp = lambda x, fc, q=.707, d=0.: filt(x, fc, q, 'lp', d)
hp = lambda x, fc, q=.707: filt(x, fc, q, 'hp')
bp = lambda x, fc, q=1.: filt(x, fc, q, 'bp')
lp4 = lambda x, fc, q=.707, d=0.: lp(lp(x, fc, .6, d), fc, q)
noise = lambda n: R.uniform(-1, 1, n)
sat = lambda x, g: np.tanh(x * g) / np.tanh(g)
fold = lambda x, g: np.sin(x * g * np.pi / 2)

def env(n, a=.003, d=.2, s=0., r=.01, hold=None):
    """Attack, exponential decay to s, release at the end of the note."""
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)); q = np.maximum(0, t - a - (hold or 0)); e *= s + (1 - s) * np.exp(-q / max(d, 1e-4)); k = max(2, int(r * SR)); k = min(k, n); e[-k:] *= np.linspace(1, 0, k) ** 1.3; return e
def pan(x, p):
    a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)]) * 1.2
def st(x): return x if x.ndim == 2 else np.stack([x, x])
def wide(x, ms=11, k=.6):
    d = int(ms * SR / 1000); y = np.concatenate([np.zeros(d), x])[:len(x)]; return np.stack([x + y * k, x - y * k]) * .75
def fit(x, n):
    x = x[..., :n]; p = n - x.shape[-1]; return np.pad(x, [(0, 0)] * (x.ndim - 1) + [(0, p)]) if p > 0 else x

_ir = {}
def ir(sec, lo=260, hi=6500, pre=.012, seed=3):
    k = (sec, lo, hi, pre)
    if k not in _ir:
        r = np.random.default_rng(seed); n = int(sec * 1.25 * SR); t = np.arange(n) / SR; o = []
        for c in range(2):
            x = r.normal(size=n) * np.exp(-t * 6.9 / sec) * np.minimum(1, t / .02); x = hp(lp(x, hi * np.exp(-t / sec * 1.2) + 700), lo); o.append(np.concatenate([np.zeros(int(pre * SR) + c * 90), x])[:n])
        o = np.stack(o); _ir[k] = o / np.sqrt((o ** 2).sum(1)).mean()
    return _ir[k]
def reverb(x, sec=1.8, **k):
    x = st(x); h = ir(sec, **k); n = x.shape[1]; return np.stack([sg.fftconvolve(x[c], h[c])[:n] for c in range(2)])
def pingpong(x, sec, fb=.45, hi=4200, lo=300, n=8):
    x = st(x); m = x.mean(0); m = hp(lp(m, hi), lo); o = np.zeros_like(x); d = int(sec * SR)
    for i in range(1, n + 1):
        if d * i >= x.shape[1]: break
        o[i % 2, d * i:] += m[:-d * i] * fb ** (i - 1)
    return o

# ---------- drums ----------
def kick(kind='techno'):
    if kind == 'techno': n = int(.42 * SR); t = T(.42)[:n]; f = 47 + 175 * np.exp(-t / .026) + 900 * np.exp(-t / .0028); x = sine(f) * np.exp(-np.maximum(0, t - .05) / .105); g = 2.1
    elif kind == 'hard': n = int(.40 * SR); t = T(.40)[:n]; f = 46 + 190 * np.exp(-t / .034) + 1100 * np.exp(-t / .003); x = sine(f) * np.exp(-np.maximum(0, t - .10) / .11); g = 6.5
    elif kind == 'dnb': n = int(.26 * SR); t = T(.26)[:n]; f = 54 + 210 * np.exp(-t / .020) + 900 * np.exp(-t / .002); x = sine(f) * np.exp(-np.maximum(0, t - .035) / .055); g = 2.6
    else: n = int(.62 * SR); t = T(.62)[:n]; f = 41 + 150 * np.exp(-t / .034) + 700 * np.exp(-t / .003); x = sine(f) * np.exp(-np.maximum(0, t - .09) / .15); g = 2.8
    c = lp(hp(noise(n), 1800), 7500) * np.exp(-t / .004) * .22; x = sat(x, g) + c
    if kind == 'hard': x = lp(x, 6500 * np.exp(-t / .06) + 260) * 1.1
    x[-400:] *= np.linspace(1, 0, 400); return x
def clap(tone=1.):
    n = int(.34 * SR); t = T(.34)[:n]; e = np.zeros(n)
    for o, a in [(0, .7), (.011, .8), (.022, .9), (.034, 1)]: k = int(o * SR); e[k:] += a * np.exp(-t[:n - k] / (.0055 if o < .034 else .075))
    x = bp(noise(n), 1450 * tone, .8) * 1.6 + hp(lp(noise(n), 8000), 2600) * .28; return wide(sat(x * e, 1.4), 9, .45)
def snare(f=190, d=.13, nz=1.):
    n = int(.38 * SR); t = T(.38)[:n]; x = sine(f + f * 1.1 * np.exp(-t / .010)) * np.exp(-t / .075) * .95 + sine(f * 1.76, n) * np.exp(-t / .045) * .35; y = hp(lp(noise(n), 9000), 900) * np.exp(-t / d) * .75 * nz + bp(noise(n), 2100, .8) * np.exp(-t / .05) * .7 * nz; return st(sat(x, 1.8)) + wide(sat(y, 1.5), 7, .4)
def hat(d=.035, tone=1., v=0):
    n = int((d * 5 + .02) * SR); t = np.arange(n) / SR; x = sum(square(q * tone * 1.02 ** v, n, ph=R.random()) for q in (2050, 3070, 3690, 4110, 5280, 6630)) / 6; x = hp(x * .55 + noise(n) * .55, 7200, .8); x = lp(x, 13500); return x * np.exp(-t / d) * np.minimum(1, t / .0008)
def ride(): n = int(.55 * SR); t = T(.55)[:n]; x = sum(square(q, n, ph=R.random()) for q in (2630, 3510, 4380, 5270, 6890, 8110)) / 6; return lp(hp(x, 5200), 11000) * (np.exp(-t / .20) * .7 + np.exp(-t / .012) * .5)
def shaker(): n = int(.09 * SR); t = T(.09)[:n]; return lp(hp(noise(n), 5200), 11000) * np.exp(-((t - .03) / .018) ** 2)
def tom(f): n = int(.42 * SR); t = T(.42)[:n]; return sat(sine(f * (1 + .9 * np.exp(-t / .03))) * np.exp(-t / .13), 2) + bp(noise(n), 900, .7) * np.exp(-t / .02) * .4
def metal(f=310, d=.3, seed=0):
    r = np.random.default_rng(seed); n = int(d * 4 * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for m in (1, 1.51, 2.76, 3.42, 5.18, 6.71, 8.93): x += sine(f * m * r.uniform(.98, 1.02), n, r.random()) * np.exp(-t / (d / m ** .55)) / m ** .5
    return sat(x * .5 + bp(noise(n), 2600, .8) * np.exp(-t / .012) * .6, 1.6)
def crash(d=1.1): n = int(d * 2.6 * SR); t = np.arange(n) / SR; return np.stack([lp(hp(noise(n) * .8 + sum(square(q * (1 + .01 * c), n, ph=R.random()) for q in (2900, 3910, 5120, 6340)) * .12, 3200), 11500) * (np.exp(-t / (d * .42)) * .7 + np.exp(-t / .03) * .4) for c in range(2)])

# ---------- effects between sections ----------
def riser(sec, f0=300, f1=7000, tone=None):
    n = int(sec * SR); k = np.linspace(0, 1, n); x = np.stack([bp(noise(n), f0 * (f1 / f0) ** k, 1.1) for _ in range(2)]) * k ** 2.0
    if tone: x += st(lp(saw(hz(tone) * 2 ** (k ** 1.5 * 1.0)) + saw(hz(tone) * 1.007 * 2 ** (k ** 1.5 * 1.0)), 500 + 5000 * k ** 2)) * k ** 2.2 * .20
    return x * .8
def impact(root=29):
    n = int(2.6 * SR); t = T(2.6)[:n]; x = sat(sine(hz(root) + 90 * np.exp(-t / .05)) * np.exp(-t / .5), 2.4); y = lp(noise(n), 2400 * np.exp(-t / .22) + 90) * np.exp(-t / .5) * .8; z = st(x) * .9 + wide(y, 17, .7); return z * .6 + reverb(z, 2.6) * .8
def down(sec): n = int(sec * SR); k = np.linspace(0, 1, n); return np.stack([bp(noise(n), 5000 * (180 / 5000) ** k, .9) for _ in range(2)]) * (1 - k) ** 1.6 * .6

# ---------- tuned instruments ----------
def supersaw(notes, n, det=.16, v=7, cut=5200, q=.8, sub=0., fenv=0., fd=.2):
    """A wall of slightly mistuned saws, spread from left to right."""
    o = np.zeros((2, n)); t = np.arange(n) / SR; notes = np.atleast_1d(notes)
    for m in notes:
        for i in range(v): c = (i / (v - 1) - .5) * 2 if v > 1 else 0; o += pan(saw(hz(m + c * abs(c) ** .5 * det), n), c * .9 * (-1 if i % 2 else 1)) * (1 - .35 * abs(c))
        if sub: o += st(sine(hz(m - 12), n)) * sub * v * .4
    return filt(o / (v ** .5 * len(notes) ** .6) * .7, cut + fenv * np.exp(-t / fd), q)
def pluck(m, n, cut=900, amt=4200, fd=.07, q=1.6, det=.07, d=.18):
    t = np.arange(n) / SR; x = saw(hz(m - det), n) + saw(hz(m + det), n) + square(hz(m), n, .3) * .5; return lp4(x * .4, cut + amt * np.exp(-t / fd), q) * env(n, .002, d, 0, .01)
def fmbell(m, n, ratio=3.5, idx=2.5, d=.5): t = np.arange(n) / SR; f = hz(m); return np.sin(2 * np.pi * f * t + idx * np.exp(-t / (d * .4)) * np.sin(2 * np.pi * f * ratio * t)) * env(n, .002, d, 0, .02)
def pad(notes, n, cut=1400, a=.5, r=.6, move=.1, det=.12):
    t = np.arange(n) / SR; x = supersaw(notes, n, det, 5, cut * (1 + .35 * np.sin(2 * np.pi * move * t)), .7); e = np.minimum(1, t / a) * np.minimum(1, (n / SR - t) / r); return x * np.clip(e, 0, 1)
VOW = {'a': (730, 1090, 2440), 'o': (500, 850, 2300), 'u': (320, 750, 2200), 'e': (530, 1840, 2480), 'i': (300, 2240, 3000)}
def formant(x, a, b, k, q=5.5):
    """Bends a raw tone through mouth shapes a and b by k (0..1)."""
    o = np.zeros(len(x))
    for (f, g), w in zip(zip(VOW[a], VOW[b]), (1, .75, .35)): o += bp(x, f + (g - f) * k, q) * w
    return o * 2
def line(ev, n, glide=.0):
    """Turns [(start, length, midi, velocity)] in seconds into pitch, gate and velocity curves for one voice."""
    p = np.full(n, float(ev[0][2])); g = np.zeros(n); v = np.zeros(n); on = np.full(n, 9.0)
    for s, l, m, a in ev:
        i, j = int(s * SR), min(n, int((s + l) * SR)); p[i:] = m; g[i:j] = 1; v[i:] = a; on[i:] = np.arange(n - i) / SR
    if glide: a = np.exp(-1 / (glide * SR)); p = sg.lfilter([1 - a], [1, -a], p, zi=[p[0] * a])[0]
    k = int(.004 * SR); g = np.convolve(g, np.ones(k) / k)[:n]; return p, g, v, on

# ---------- the desk ----------
class Song:
    def __init__(s, bpm, bars, name, root):
        s.bpm, s.bars, s.name, s.root = bpm, bars, name, root; s.q = 60 / bpm / 4; s.n = int(bars * 16 * s.q * SR) + SR * 2; s.bus = {}; s.kicks = []; s.sw = 0
    def t(s, bar, step=0): return (bar * 16 + step + (s.sw if int(step) % 2 else 0)) * s.q
    def B(s, k): return s.bus.setdefault(k, np.zeros((2, s.n)))
    def put(s, k, x, bar, step=0, g=0., p=None):
        b = s.B(k); i = int(s.t(bar, step) * SR) if step is not None else int(bar * SR); x = pan(x, p) if p is not None and x.ndim == 1 else st(x); m = min(x.shape[1], s.n - i)
        if m > 0 and i >= 0: b[:, i:i + m] += x[:, :m] * db(g)
    def kick(s, x, bar, step, g=0.): s.put('kick', x, bar, step, g); s.kicks.append(int(s.t(bar, step) * SR))
    def duck(s, k, depth=.85, rel=None):
        """Everything on this bus makes room for the kick."""
        rel = int((rel or s.q * 3.3) * SR); c = 1 - depth * (1 - np.arange(rel) / rel) ** 1.8; e = np.ones(s.n)
        for i in s.kicks: j = min(s.n, i + rel); e[i:j] = np.minimum(e[i:j], c[:j - i])
        s.B(k)[:] *= e
    def send(s, k, to='rev', g=-10): s.B(to)[:] += s.B(k) * db(g)
    def curve(s, pts):
        """Automation from [(bar, value)], straight lines in between."""
        x = [int(s.t(b) * SR) for b, _ in pts]; return np.interp(np.arange(s.n), x, [v for _, v in pts])
    def master(s, path, lufs=-12.5, rev=2.2, mix={}, out=None):
        import pyloudnorm as ln
        if 'rev' in s.bus: s.bus['rev'] = reverb(s.bus['rev'], rev) * .9
        for k in ('bass', 'sub'):
            if k in s.bus: b = s.bus[k]; m = b.mean(0); low = lp(lp(m, 130), 130); s.bus[k] = b - np.stack([lp(lp(c, 130), 130) for c in b]) + low
        x = sum(b * db(mix.get(k, 0)) for k, b in s.bus.items()); x = np.stack([hp(c, 28) for c in x]); x = x / np.abs(x).max() * 1.0
        h = np.stack([hp(c, 7500, .6) for c in x]); x = x - h * .22   # nothing sharp on the ears
        g = db(lufs - ln.Meter(SR).integrated_loudness(x.T))
        for _ in range(3): y = limit(sat(x * g * .62, 1.0) / .62 * .80, .89); g *= db(np.clip(lufs - ln.Meter(SR).integrated_loudness(y.T), -4, 4))
        y = limit(sat(x * g * .62, 1.0) / .62 * .80, .89); e = int(s.bars * 16 * s.q * SR) + int(1.2 * SR); y = y[:, :e]; k = int(.012 * SR); y[:, :k] *= np.linspace(0, 1, k); k = int(1.6 * SR); y[:, -k:] *= np.linspace(1, 0, k) ** 1.5
        write(path, y); print(f"{s.name}: {y.shape[1] / SR:.0f}s, {ln.Meter(SR).integrated_loudness(y.T):.1f} LUFS, peak {np.abs(y).max():.2f}, limiter gain {20 * np.log10(g):.1f} dB"); return y

@njit(cache=True)
def _lim(p, thr, look, rel):
    n = len(p); g = np.ones(n); cur = 1.0
    for i in range(n):
        m = 0.0
        for j in range(i, min(n, i + look), 4):
            if p[j] > m: m = p[j]
        t = thr / m if m > thr else 1.0; cur = min(t, cur + (1 - cur) * rel) if t >= cur else cur + (t - cur) * .12; g[i] = min(cur, thr / p[i] if p[i] > thr else 1.0)
    return g
def limit(x, thr=.89, look=140, rel=.0006): x = st(x); return x * _lim(np.abs(x).max(0), thr, look, rel)
def write(path, x, kbps=128):
    x = st(x); d = (np.clip(x, -1, 1).T * 32767).astype('<i2').tobytes(); os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', path], input=d, check=True)
