"""Every sound effect, several takes each, packed into one file. python3 sfx.py"""
import json, os, sys
from synth import *
import synth
OUT = os.environ.get('OUT', '../../site/assets/sound/')
N = lambda d: int(d * SR)
def e(d, a, k, hold=0.): t = T(d); return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a - hold) / k)
def sweep(d, f0, f1, c=1.): k = np.linspace(0, 1, N(d)) ** c; return f0 * (f1 / f0) ** k
def nz(d): return noise(N(d))
def mono(x): return x.mean(0) if x.ndim == 2 else x
def room(x, sec=.7, g=.25, tail=.5, hi=3800): y = np.concatenate([x, np.zeros(N(tail))]); return y + mono(reverb(y, sec, hi=hi)) * g
def mix(*L):
    n = max(int(at * SR) + len(x) for x, at, g in L); o = np.zeros(n)
    for x, at, g in L: i = int(at * SR); o[i:i + len(x)] += x * g
    return o
def grit(x, bits=5, hold=6): y = np.repeat(x[::hold], hold)[:len(x)]; y = fit(y, len(x)); s = 2 ** bits; return np.round(y * s) / s
def thump(f0, f1, d, k): return sat(sine(sweep(d, f0, f1, .45)) * e(d, .001, k), 1.8)
def modes(fs, d, k, tilt=.5): x = np.zeros(N(d)); t = T(d); [x.__iadd__(sine(f * R.uniform(.985, 1.015), N(d), R.random()) * np.exp(-t / (k / (1 + i * tilt))) / (1 + i * .45)) for i, f in enumerate(fs)]; return x
def chips(n, d, lo, hi, k=.012):
    """Little falling pieces: glass, stone or data, depending on the pitch."""
    o = np.zeros(N(d + .2))
    for _ in range(n): f = np.exp(R.uniform(np.log(lo), np.log(hi))); q = R.uniform(.4, 1.6) * k; x = sine(f, N(q * 7)) * e(q * 7, .0006, q); i = int(R.random() ** 1.6 * d * SR); o[i:i + len(x)] += x[:len(o) - i] * R.uniform(.15, 1)
    return o
def air(d, f0, f1, f2, q=1.3, body=.5):
    """A blade or a body moving through air: soft, low, never a hiss."""
    n = N(d); k = np.linspace(0, 1, n); f = np.interp(k, [0, .45, 1], [f0, f1, f2]); w = np.sin(np.pi * k ** .75) ** 2; x = bp(nz(d), f, q) + bp(nz(d), f * .5, 1) * body; return lp(x * w, 5200) * 1.5
def growl_(d, f0, f1, vow, rough=26):
    n = N(d); k = np.linspace(0, 1, n); f = np.interp(k, [0, .18, .6, 1], [f0 * .8, f1, f0, f0 * .6]) * (1 + .03 * lp(nz(d), 14) * 20); x = saw(f) + .7 * saw(f * 1.012) + .8 * square(f * .5, None, .4); am = .55 + .45 * np.sin(2 * np.pi * np.cumsum(rough * (1 + .5 * np.sin(k * 7))) / SR); x = sat(x * am * .6 + nz(d) * .25 * am, 2.6); y = formant(x, vow[0], vow[1], np.sin(k * np.pi), 3.5) * .8 + lp(x, 260) * .9; return y * np.clip(np.sin(np.pi * k ** .55), 0, 1)

S = {}
def s(name, g=1.):
    def d(f): S[name] = (f, g); return f
    return d
@s('swing', .55)
def _(): return [mix((air(.26, 380 * p, 1700 * p, 520 * p), 0, 1), (modes([2380 * p, 3520 * p], .26, .05) * np.sin(np.pi * np.linspace(0, 1, N(.26))), .02, .05)) for p in (1, .86, 1.14, .94, 1.06)]
@s('hit', .95)
def _(): return [mix((thump(190 * p, 48, .22, .06), 0, 1.0), (lp(nz(.12), sweep(.12, 4800, 500)) * e(.12, .001, .022), 0, .9), (sat(bp(nz(.1), 1150 * p, 1.2) * e(.1, .001, .02), 3), .004, .5), (grit(saw(sweep(.12, 720 * p, 90)) * e(.12, .001, .035), 4, 9), .012, .22), (chips(5, .09, 1600, 4200), .02, .10)) for p in (1, .88, 1.1, .96, 1.2)]
@s('kill', .95)
def _(): return [room(mix((thump(170 * p, 38, .4, .11), 0, 1), (lp(nz(.3), sweep(.3, 5200, 260)) * e(.3, .001, .06), 0, .8), (grit(saw(sweep(.38, 900 * p, 48)) * e(.38, .002, .12), 4, 12), .02, .32), (chips(26, .34, 900, 4600, .016), .03, .16)), .8, .22, .35) for p in (1, .9, 1.12)]
@s('clang', .62)
def _(): return [room(mix((modes([f * p for f in (1240, 1873, 2690, 3470, 4390)], .7, .17, .6), 0, .42), (thump(240, 80, .12, .03), 0, .5), (bp(nz(.03), 3000, .8) * e(.03, .0006, .006), 0, .7)), .9, .3, .4) for p in (1, 1.09, .92, 1.17)]
@s('shot', .7)
def _(): return [room(mix((lp(nz(.16), sweep(.16, 4200, 300)) * e(.16, .0008, .028), 0, 1), (thump(260 * p, 60, .14, .032), 0, .9), (grit(saw(sweep(.1, 1400 * p, 160)) * e(.1, .001, .025), 5, 5), 0, .25)), .6, .22, .3) for p in (1, .9, 1.1)]
@s('whiz', .45)
def _(): return [bp(nz(.24), sweep(.24, 1900 * p, 620 * p), 3.5) * np.sin(np.pi * np.linspace(0, 1, N(.24)) ** .6) ** 2 * 2.2 for p in (1, .85, 1.15)]
@s('jump', .5)
def _(): return [mix((air(.24, 220, 620 * p, 300), 0, 1), (sine(sweep(.2, 120 * p, 260 * p)) * e(.2, .02, .06), 0, .35)) for p in (1, .9, 1.12)]
@s('foot', .5)
def _(): return [mix((lp(nz(.07), 1100 * p) * e(.07, .001, .013), 0, .9), (sine(sweep(.09, 135 * p, 70)) * e(.09, .001, .022), 0, .9), (bp(nz(.03), 2100 * p, 1.4) * e(.03, .001, .006), .004, .20)) for p in (1, .87, 1.12, .94, 1.06, .8)]
@s('land', .9)
def _(): return [mix((thump(130 * p, 36, .36, .09), 0, 1), (lp(nz(.3), sweep(.3, 1500, 180)) * e(.3, .001, .06), 0, .9), (chips(8, .22, 300, 1300, .012), .03, .2)) for p in (1, .88, 1.1)]
@s('boom', 1.)
def _(): return [room(mix((thump(95 * p, 26, 1.5, .42), 0, 1.15), (sat(lp(nz(1.4), sweep(1.4, 3600, 90, .5), .8) * e(1.4, .003, .32), 2.4), 0, .85), (lp(nz(.09), 6000) * e(.09, .0008, .018), 0, .6), (lp(chips(22, .9, 160, 900, .02), 1600), .08, .4)), 1.8, .32, .9, 2400) for p in (1, .86, 1.12)]
@s('crumble', 1.)
def _():
    o = []
    for p in (1, .88):
        d = 3.6; L = [(lp(nz(d), sweep(d, 700, 90, .8)) * e(d, .15, 1.1), 0, .8), (sine(48 * p + 3 * lp(nz(d), 5) * 30, N(d)) * e(d, .2, 1.2), 0, .7), (thump(90, 26, 1.2, .35), 0, .9)]
        for i in range(24): q = R.uniform(.10, .3); L.append((lp(nz(q), R.uniform(300, 1300)) * e(q, .001, q * .22) + thump(R.uniform(70, 150), 40, q, q * .25) * .7, .15 + 2.7 * R.random() ** 1.2, R.uniform(.25, .85)))
        o.append(room(mix(*L), 1.6, .28, .5, 2200))
    return o
@s('door', .7)
def _(): return [mix((thump(150, 62, .16, .04), 0, 1), (lp(nz(.12), 1900) * e(.12, .001, .022), 0, .8), (bp(nz(.05), 1700, 2) * e(.05, .001, .012), .09, .5))]
@s('skid', .35)
def _(): return [(bp(nz(.26), 1150 * p, 5) * 2 + bp(nz(.26), 1720 * p, 7) * 1.2) * np.sin(np.pi * np.linspace(0, 1, N(.26))) for p in (1, .9, 1.1)]
@s('crash', .95)
def _(): return [room(mix((thump(150 * p, 34, .5, .13), 0, 1), (sat(lp(nz(.5), sweep(.5, 4600, 240)) * e(.5, .001, .10), 2), 0, .85), (modes([f * p for f in (310, 487, 733, 1190, 1780)], .7, .16), 0, .35), (chips(28, .5, 1300, 4800, .014), .03, .22)), 1.0, .22, .4) for p in (1, .87, 1.14)]
@s('horn', .28)
def _(): return [lp(square(f, N(.4)) + square(f * 1.26, N(.4)), 1500) * e(.4, .015, .5, .3) * np.minimum(1, np.linspace(8, 0, N(.4))) for f in (277, 330, 370)]
@s('rocket', .8)
def _(): return [room(mix((lp(nz(.14), 3200) * e(.14, .001, .03), 0, .9), (thump(160, 48, .3, .08), 0, .8), (lp(bp(nz(.9), sweep(.9, 420 * p, 1300 * p, .5), .8), 2600) * e(.9, .03, .26), .01, 1.5), (saw(sweep(.7, 150 * p, 58)) * e(.7, .01, .2), 0, .16)), .9, .2, .3) for p in (1, .9)]
@s('hurt', .85)
def _(): return [mix((thump(150 * p, 46, .3, .075), 0, 1), (sat(bp(nz(.2), 620 * p, 1) * e(.2, .001, .04), 3), 0, .7), (grit(saw(sweep(.26, 420 * p, 70)) * e(.26, .002, .08), 4, 14), 0, .35)) for p in (1, .9, 1.1)]
@s('dash', .7)
def _(): return [mix((air(.36, 170, 760 * p, 240, .9, .9), 0, 1.0), (sine(sweep(.42, 210 * p, 44, .6)) * e(.42, .008, .12), 0, .8), (lp(saw(sweep(.3, 620 * p, 110)), 1500) * e(.3, .01, .07), 0, .16)) for p in (1, .9, 1.1)]
@s('focusOn', .85)
def _(): d = 1.3; return [room(mix((sine(sweep(d, 330, 36, .5)) * e(d, .004, .42), 0, .9), (lp(supersaw([53, 56, 60], N(d), .2, 5).mean(0) * e(d, .01, .5), sweep(d, 3200, 160, .6), 1.4), 0, .5), (lp(nz(d), sweep(d, 2600, 120, .6)) * e(d, .01, .3), 0, .4), (thump(80, 30, .6, .2), .02, .7)), 2.0, .4, .8)]
@s('focusOff', .6)
def _(): d = .55; k = np.linspace(0, 1, N(d)); return [mix((sine(sweep(d, 46, 260, 1.4)) * k ** 1.5 * np.minimum(1, (1 - k) * 12), 0, .7), (bp(nz(d), sweep(d, 200, 1900, 1.3), 1) * k ** 2.2 * np.minimum(1, (1 - k) * 10), 0, .8), (thump(140, 60, .2, .05), d - .03, .5))]
@s('warn', .30)
def _(): return [mix((fmbell(84 + p, N(.12), 2, 1.2, .05), 0, 1), (fmbell(91 + p, N(.16), 2, 1.2, .06), .055, .8)) for p in (0, -2)]
@s('shatter', .95)
def _(): return [room(mix((thump(110, 28, 1.1, .3), 0, 1), (sat(lp(nz(.8), sweep(.8, 5200, 200)) * e(.8, .001, .16), 2), 0, .7), (chips(90, 1.5, 700, 4600, .03), .02, .26), (grit(saw(sweep(1., 1300, 40)) * e(1., .004, .3), 4, 16), 0, .26)), 2.2, .4, 1.1)]
@s('roar', 1.)
def _(): return [room(mix((growl_(2.6, 52 * p, 92 * p, 'oa', 23), 0, 1.0), (growl_(2.5, 79 * p, 128 * p, 'ue', 31), .04, .45), (sine(sweep(2.6, 58 * p, 30)) * np.sin(np.pi * np.linspace(0, 1, N(2.6)) ** .6), 0, .7)), 2.6, .42, 1.2, 2600) for p in (1, .86)]
@s('snarl', .8)
def _(): return [room(mix((growl_(.8, 74 * p, 142 * p, 'oa', 34), 0, 1), (sine(sweep(.8, 80 * p, 38)) * np.sin(np.pi * np.linspace(0, 1, N(.8)) ** .6), 0, .6)), 1.2, .3, .5) for p in (1, .87, 1.15)]
@s('pick', .5)
def _(): return [room(mix(*[(fmbell(m, N(.6), 2, 1.1, .22), i * .06, .8) for i, m in enumerate((76, 80, 83, 88))]), 1.4, .35, .5)]
@s('rail', .45)
def _(): return [mix((air(.4, 420, 1500, 900), 0, .8), (modes([660, 991, 1322, 1985], .6, .2), 0, .25))]
@s('grind', .3)
def _(): return [(bp(nz(.13), 1350 * p, 3) * 1.6 + modes([890 * p, 1410 * p, 2230 * p], .13, .05) * .25) * e(.13, .01, .05) for p in (1, .93, 1.08, 1.02)]
@s('solo', .55)
def _():
    M = [0, 3, 5, 7, 10, 12, 10, 7, 12, 15, 17, 15]; A = [0, .22, .44, .66, .88, 1.1, 1.43, 1.65, 1.87, 2.09, 2.31, 2.64]; L = []
    for m, t in zip(M, A): n = N(.34); L.append((lp(sat((saw(hz(50 + m), n) + .7 * square(hz(50 + m + 7), n)) * .5, 5), 2600) * env(n, .003, .2, .5, .05), t, .5))
    return [room(mix(*L), 1.6, .3, .6)]
@s('jelly', .55)
def _(): return [mix((sine(sweep(.4, 210 * p, 520 * p, .6) * (1 + .05 * np.sin(np.arange(N(.4)) / SR * 80))) * e(.4, .01, .14), 0, .8), (sine(sweep(.3, 620 * p, 980 * p)) * e(.3, .01, .08), .05, .2)) for p in (1, .8)]
@s('bell', .5)
def _(): return [room(mix(*[(fmbell(m, N(2.2), 1.41, .8, .9), i * .17, .5) for i, m in enumerate((62, 69, 74, 78, 81))]), 2.8, .45, 1.)]
@s('gate', .5)
def _(): return [mix((fmbell(76, N(.4), 2, 1.4, .13), 0, .8), (fmbell(83, N(.5), 2, 1.4, .16), .05, .8), (air(.25, 300, 1300, 500), 0, .35))]
@s('ui', .35)
def _(): return [mix((fmbell(81, N(.12), 1, .6, .04), 0, 1), (fmbell(88, N(.14), 1, .6, .05), .04, .7))]
@s('blink', .7)
def _(): d = .34; k = np.linspace(0, 1, N(d)); return [mix((lp(saw(sweep(d, 90 * p, 900 * p, 1.6)) + square(sweep(d, 91 * p, 1350 * p, 1.6)), 2600) * k ** 1.6, 0, .30), (bp(nz(d), sweep(d, 300, 2200), 1.4) * k ** 2, 0, .9), (thump(190 * p, 42, .28, .07), d - .01, 1), (chips(14, .2, 1200, 4000), d, .14)) for p in (1, 1.15)]
@s('zap', .6)
def _(): return [mix((lp(saw(sweep(.22, 1500 * p, 140 * p, .5)), 3400) * e(.22, .001, .06), 0, .5), (thump(220, 70, .12, .03), 0, .6), (bp(nz(.1), 2400, 1.2) * e(.1, .001, .02), 0, .4)) for p in (1, .86, 1.12)]
@s('shield', .65)
def _(): return [room(mix((fmbell(62 + p, N(.4), 1.5, 3, .10), 0, .8), (thump(180, 60, .16, .04), 0, .7), (bp(nz(.08), 1500, 1.4) * e(.08, .001, .02), 0, .5)), .7, .2, .3) for p in (0, 3, -2)]
@s('spider', .5)
def _(): return [mix(*[(modes([1050 * p, 1730 * p, 2540 * p], .06, .012) + lp(nz(.06), 2400) * e(.06, .0006, .006), i * .042 + R.uniform(0, .008), R.uniform(.4, .8)) for i in range(5)]) for p in (1, .88, 1.1)]
def sting(ms, d, bass):
    L = [(impact(bass).mean(0), 0, .8)]
    for i, m in enumerate(ms): n = N(.17 if i < len(ms) - 1 else d); L.append((lp(sat(supersaw([m, m + 7, m - 12], n, .18, 5).mean(0) * 1.4, 2.2), 3000) * env(n, .003, .5 if n > N(.3) else .12, .25, .05), i * .175, .6))
    return room(mix(*L), 2.2, .3, .7)
@s('round', .8)
def _(): return [sting([53, 56, 60, 65], .9, 29)]
@s('boss', .95)
def _(): return [room(mix((impact(26).mean(0), 0, 1.), (lp(sat(supersaw([38, 45, 50], N(1.5), .2, 7).mean(0) * 1.5, 4), sweep(1.5, 2400, 260, .7), 1.3) * e(1.5, .004, .8), 0, .75), (lp(sat(supersaw([39, 46, 51], N(1.5), .2, 7).mean(0) * 1.5, 4), sweep(1.5, 2600, 200, .7), 1.3) * e(1.5, .004, .7), .62, .7), (impact(27).mean(0), .62, .7)), 2.4, .3, .6)]
@s('win', .85)
def _(): return [room(mix((impact(33).mean(0), 0, .7), *[(supersaw(c, N(d), .16, 7).mean(0) * env(N(d), .005, 1.2, .5, .1), t, .7) for c, t, d in (([57, 64, 69, 73], 0, .42), ([59, 66, 71, 74], .44, .42), ([64, 68, 71, 76], .88, .42), ([57, 64, 69, 76, 81], 1.32, 2.2))], *[(fmbell(m, N(.9), 2, 1.2, .3), 1.34 + i * .09, .35) for i, m in enumerate((81, 85, 88, 93))]), 2.4, .35, .9)]

PHONE = dict(hit=-10, kill=-9.5, clang=-11, shot=-13.5, swing=-15, boom=-9.5, crumble=-11, crash=-10.5, hurt=-12, land=-16, foot=-27, jump=-19, dash=-14, rocket=-12, roar=-10, snarl=-12, shatter=-10, focusOn=-12, focusOff=-16, boss=-10, round=-11, win=-10, blink=-14, zap=-14, shield=-14, door=-17, grind=-24, skid=-20, warn=-19, ui=-19, horn=-22, whiz=-17, spider=-21, pick=-15, bell=-15, gate=-15, rail=-18, solo=-12, jelly=-17)
def loud(x): w = int(.05 * SR); return 10 * np.log10(np.convolve(np.pad(x, (0, w)) ** 2, np.ones(w) / w, 'valid').max() + 1e-9)
def small(x, want):
    """Phone speakers play almost nothing below 350 Hz, so the weight of a sound is repeated as harmonics they can play."""
    f = 350.; hi = sg.sosfilt(sg.butter(4, f, 'hp', fs=SR, output='sos'), x); lo = x - hi; h = np.abs(lo).max() + 1e-6; har = lp(sg.sosfilt(sg.butter(4, f, 'hp', fs=SR, output='sos'), np.tanh(lo / h * 7) * h + np.abs(lo) * .6), 3200); up = hi + har * .5; g = db(want - loud(up)); y = lo * min(1, db(-3)) + up * g
    y = np.tanh(y * 1.05) / 1.05; return y * min(1, .95 / np.abs(y).max())

if __name__ == '__main__':
    synth.R = globals()['R']; GAP = .07; parts = [np.zeros(N(.12))]; click = np.zeros(N(.12)); click[:30] = .9; parts.append(click); at = .24; M = {}; rep = []
    for name, (f, g) in S.items():
        M[name] = []
        for x in f():
            x = mono(np.asarray(x, float)); x = x - x.mean(); x = lp(x, 9000, .6); q = np.abs(x); q = q.max(); x = small(x / q * g * .92, PHONE.get(name, -16)); k = np.nonzero(np.abs(x) > .0025)[0][-1] + 1; x = x[:k]; r = min(len(x), N(.012)); x[-r:] *= np.linspace(1, 0, r); M[name].append([round(at, 4), round(len(x) / SR, 4)]); parts += [x, np.zeros(N(GAP))]; at += (len(x) + N(GAP)) / SR
        P = np.abs(np.fft.rfft(x, 65536)) ** 2; fr = np.fft.rfftfreq(65536, 1 / SR); rep.append(f"{name} x{len(M[name])} {len(x) / SR:.2f}s c{(P * fr).sum() / P.sum():.0f}Hz hi{100 * P[fr > 5000].sum() / P.sum():.1f}%")
    y = np.concatenate(parts); os.makedirs(OUT, exist_ok=True); d = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', OUT + 'fx.mp3'], input=d, check=True); json.dump(M, open(OUT + 'fx.json', 'w'), separators=(',', ':')); print('\n'.join(rep)); print('total', round(len(y) / SR, 1), 's', sum(map(len, M.values())), 'takes', os.path.getsize(OUT + 'fx.mp3') // 1024, 'KB')
