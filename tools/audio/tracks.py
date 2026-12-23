"""Six original tracks for the game. python3 tracks.py [number ...]"""
import sys, os
from synth import *
OUT = os.environ.get('OUT', '../../site/assets/sound/')
LV = {'x': 0, 'X': 2, 'o': -5, '-': -11}
def hits(s, bus, snd, bar, pat, g=0., p=None):
    for i, c in enumerate(pat):
        if c in LV: x = snd[R.integers(len(snd))] if isinstance(snd, list) else snd; s.put(bus, x, bar, i * 16 / len(pat), g + LV[c] + R.uniform(-.7, .7), p if p is None or not isinstance(p, tuple) else R.uniform(*p))
def four(s, K, bars, pat='x...x...x...x...', g=0.):
    for b in bars:
        for i, c in enumerate(pat):
            if c in LV: s.kick(K, b, i, g + LV[c])
def roll(s, snd, b0, b1, g=-9):
    """A snare roll that gets tighter up to the drop."""
    n = b1 - b0; st_ = 0
    while st_ < n * 16: k = st_ / (n * 16); s.put('drum', snd, b0, st_, g - 9 * (1 - k)); st_ += 4 if k < .5 else 2 if k < .75 else 1
def ev(s, bars, pat, roots, vel=None):
    """pat: [(step, length, offset, velocity)]; roots: midi per bar, repeating."""
    return [(s.t(b, st_), ln_ * s.q, roots[i % len(roots)] + o, v) for i, b in enumerate(bars) for st_, ln_, o, v in pat]
def rb(*a): return [b for x in a for b in range(*x)]

def neon(out):  # driving techno, F minor
    s = Song(128, 56, 'Neon Arteries', 29); K = kick('techno'); C = clap(); H = [hat(.020, 1, v) for v in range(3)]; O = hat(.085); RD = ride(); SH = shaker(); SN = snare(210, .09)
    four(s, K, rb((0, 23), (32, 54))); four(s, K, [23, 54, 55], 'x...x...x.......'); four(s, K, [28, 29], 'x...x...x...x...', -3)
    for b in rb((2, 24), (32, 54)): hits(s, 'hat', O, b, '..x...x...x...x.', -13, .15)
    for b in rb((4, 24), (30, 54)): hits(s, 'hat', H, b, 'x-o-x-oox-o-x-oo', -19, (-.5, .5)); hits(s, 'hat', SH, b, '-o-o-o-o-o-o-o-o', -21, -.3)
    for b in rb((8, 24), (32, 52)): hits(s, 'drum', C, b, '....x.......x...', -6)
    for b in rb((16, 24), (40, 52)): hits(s, 'hat', RD, b, 'x...x...x...x...', -19, .35)
    for b in (11, 15, 19, 35, 39, 43, 47): hits(s, 'drum', SN, b, '.............-oo', -11)
    prog = [29, 29, 25, 27]; pat = [(1, .9, 0, .75), (2, .9, 0, 1), (3, .9, 0, .85), (5, .9, 0, .75), (6, .9, 12, .8), (7, .9, 0, .85), (9, .9, 0, .75), (10, .9, 0, 1), (11, .9, 7, .7), (13, .9, 0, .75), (14, .9, 12, .9), (15, .9, 10, .8)]
    E = ev(s, range(0, 16), pat, [29]) + ev(s, range(16, 24), pat, prog) + ev(s, range(28, 32), pat, [25, 27]) + ev(s, range(32, 56), pat, prog); p, g, v, on = line(E, s.n)
    x = saw(hz(p)) + .7 * saw(hz(p + .09)) + .6 * square(hz(p - 12)); cut = s.curve([(0, 160), (4, 260), (8, 750), (16, 950), (24, 420), (28, 300), (32, 1100), (48, 1300), (56, 200)]) * (.55 + v * .6) * (1 + 2.6 * np.exp(-on / .055)); x = sat(lp4(x * .5, cut, 1.5), 2.4) * g * np.exp(-on / .16) * v; s.B('bass')[:] += wide(x, 7, .25); s.B('sub')[:] += st(sine(hz(p)) * g * np.exp(-on / .14) * v * .75)
    CH = {29: [53, 56, 60, 63, 67], 25: [49, 53, 56, 60, 65], 27: [51, 55, 58, 62, 65]}
    for i, b in enumerate(rb((4, 24), (32, 52))):
        c = CH[prog[b % 4]] if b >= 16 else CH[29]; soft = b < 8
        for q, l in ((3, 1.6), (6, 1.8), (11, 1.6), (14, 1.4)): s.put('stab', supersaw(c, int(l * s.q * SR), .13, 5, 700 if soft else 1500, 1.1, 0, 900 if soft else 3600, .06) * env(int(l * s.q * SR), .002, .13, .1, .02), b, q, -9)
    for i, b in enumerate(range(24, 32)): s.put('pad', pad(CH[prog[i // 2 % 4]], int(16 * s.q * SR * 1.05), 900 + i * 260, .08, .1), b, 0, -7)
    for b in rb((20, 32), (40, 54)):
        c = CH[prog[b % 4]] if b < 24 or b >= 32 else CH[prog[(b - 24) // 2 % 4]]; A = [c[0], c[2], c[1] + 12, c[2] + 12, c[0] + 12, c[3], c[2] + 12, c[1] + 12]
        for i in range(16): s.put('arp', pluck(A[i % 8] + 12 * (i % 5 == 4), int(1.7 * s.q * SR), 700, 2600 + 2200 * ((b % 8) / 8), .05, 1.3, .05, .12), b, i, -15 - 2 * (i % 2), .55 * (-1) ** i)
    M = [[(0, 3, 72), (3, 3, 75), (6, 6, 77), (12, 2, 75), (14, 2, 72)], [(0, 3, 70), (3, 3, 72), (6, 6, 68), (12, 4, 67)], [(0, 3, 68), (3, 3, 72), (6, 6, 77), (12, 4, 79)], [(0, 6, 75), (6, 4, 79), (10, 3, 82), (13, 3, 79)]]
    for b in range(32, 48):
        for a, l, m in M[b % 4]: n = int(l * s.q * SR * .96); s.put('lead', supersaw([m, m - 12], n, .19, 7, 4800, .8, 0, 2500, .15) * env(n, .006, .5, .55, .03), b, a, -8)
    for b in (4, 28): s.put('fx', riser(4 * 16 * s.q, 260, 6500, 53), b, 0, -13)
    roll(s, SN, 30, 32); 
    for b in (8, 32): s.put('fx', impact(29), b, 0, -7); s.put('fx', crash(), b, 0, -14)
    for b in (16, 40, 48): s.put('fx', crash(), b, 0, -16); s.put('fx', down(3.2), b, 0, -17)
    for k, d in (('bass', .55), ('sub', .75), ('stab', .8), ('pad', .75), ('lead', .55), ('arp', .5), ('fx', .35)): s.duck(k, d)
    s.B('dly')[:] += pingpong(s.B('arp') * db(-5) + s.B('lead') * db(-13) + s.B('stab') * db(-14), s.q * 3); s.send('lead', g=-15); s.send('stab', g=-15); s.send('arp', g=-13); s.send('pad', g=-10); s.send('drum', g=-19)
    return s.master(out, mix={'kick': -1, 'bass': -5.5, 'sub': -7, 'hat': 2})

def growl(m, d, rate, bpm, a='o', b='a', dr=4., bend=0.):
    n = int(d * SR); t = np.arange(n) / SR; k = .5 - .5 * np.cos(2 * np.pi * rate * bpm / 60 * t); f = hz(m + bend * (t / d) ** 2); ph = np.cumsum(f) / SR
    x = np.sin(2 * np.pi * ph + (.8 + 5.5 * k) * np.sin(2 * np.pi * ph * 2)) + .7 * saw(f, ph=0) * (.4 + k); x = sat(x, dr); y = formant(x, a, b, k, 4) * .75 + lp(x, 220 + 3600 * k ** 1.5, 1.6) * .75; y = sat(hp(y, 95), 2.2); e = env(n, .004, 9, 1, .02)
    return wide(y * e, 8, .35), sine(f) * e
def chrome(out):  # slow, heavy, half-time bass music, E minor
    s = Song(105, 44, 'Chrome Teeth', 28); K = kick('mid'); C = clap(.85); SN = snare(175, .17); H = [hat(.018, 1, v) for v in range(3)]; O = hat(.10); MT = [metal(260 + 60 * i, .22, i) for i in range(4)]
    A, B_ = 'x.....x...x.....', 'x..x..x...x..x..'
    for b in rb((0, 20), (26, 43)): four(s, K, [b], 'x.........x.....' if b < 4 else (B_ if b % 4 == 3 else A)); hits(s, 'drum', SN, b, '........x.......', -3); hits(s, 'drum', C, b, '........x.......', -7)
    for b in rb((2, 20), (24, 43)):
        hits(s, 'hat', H, b, 'x.o.x.o.x.o.x.oo' if b % 2 else 'x.o.x.oox.o.x.o.', -16, (-.4, .4))
        if b % 4 == 3: hits(s, 'hat', H, b, '................' + '........' + 'x-o-o-x-', -17, .3)
        if b >= 8: hits(s, 'hat', O, b, '....x.......x...', -16, -.2); hits(s, 'perc', MT, b, '...x.......o..o.', -15, (-.7, .7))
    P = [[(0, 3, 0, 1, 'o', 'a', 0), (3, 2.6, 0, 2, 'u', 'a', 0), (6, 1.6, 12, 4, 'e', 'i', 0), (10, 1.8, 0, 4, 'o', 'e', 0), (12, 3.6, 3, 3, 'a', 'o', -5)],
         [(0, 3, 0, 1, 'o', 'a', 0), (3, 1.4, 12, 1, 'i', 'a', 0), (5, 2.6, 0, 3, 'u', 'e', 0), (9, 1.5, 0, 2, 'o', 'a', 0), (11, 1.5, 1, 2, 'o', 'a', 0), (13, 2.8, 0, 6, 'a', 'i', 0)],
         [(0, 3, 0, 1, 'o', 'a', 0), (3, 2.6, 0, 2, 'u', 'a', 0), (6, 1.6, 12, 4, 'e', 'i', 0), (10, 1.8, -2, 4, 'o', 'e', 0), (12, 3.6, -4, 2, 'a', 'u', 0)],
         [(0, 5.6, -5, 3, 'u', 'a', 0), (6, 1.5, 7, 2, 'i', 'e', 0), (9, 1.4, 1, 2, 'o', 'a', 0), (11, 1.4, 1, 4, 'o', 'i', 0), (13, 2.8, 0, 1, 'a', 'o', -12)]]
    for b in rb((4, 20), (26, 42)):
        for st_, l, o, r, a, c, bend in P[b % 4]: x, y = growl(28 + o, l * s.q, r, s.bpm, a, c, 4 if b < 12 else 6.5, bend); s.put('bass', x, b, st_, -7); s.put('sub', y, b, st_, -5)
    CH = [[52, 59, 64, 67, 71], [52, 59, 64, 67, 72], [48, 55, 64, 67, 71], [47, 54, 59, 65, 69]]
    for b in range(0, 44): s.put('pad', pad(CH[b // 2 % 4], int(16 * s.q * SR * 1.06), 700 if b < 20 or b > 26 else 1700, .1, .15, .13), b, 0, -15 if b >= 4 and not 20 <= b < 26 else -8)
    for b in rb((0, 4), (12, 26), (34, 44)):
        c = CH[b // 2 % 4]
        for i, k in enumerate([1, 3, 2, 4, 3, 1, 4, 2, 1, 3, 4, 3, 2, 4, 3, 2]): s.put('arp', pluck(c[k] + 12, int(1.6 * s.q * SR), 600, 2400 + 1800 * (b % 4) / 3, .045, 1.8, .06, .10), b, i, -15 - 3 * (i % 2), .6 * (-1) ** (i // 2))
    L = [(0, 6, 76), (6, 2, 79), (8, 5, 78), (13, 3, 71), (16, 6, 74), (22, 2, 76), (24, 8, 71), (32, 6, 76), (38, 2, 79), (40, 5, 83), (45, 3, 81), (48, 8, 77), (56, 8, 78)]
    for b0 in (20, 34, 38):
        for a, l, m in L: n = int(l * s.q * SR * .97); t = np.arange(n) / SR; x = saw(hz(m + .12 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / .3))) + saw(hz(m - 11.93), n) * .7; s.put('lead', wide(lp(sat(x * .5, 2), 2600 + 1500 * np.exp(-t / .2), 1.1) * env(n, .012, .8, .6, .05), 13, .5), b0, a, -10)
    s.put('fx', riser(2 * 16 * s.q, 200, 5200, 52), 2, 0, -13); s.put('fx', riser(3 * 16 * s.q, 200, 6000, 52), 23, 0, -12); roll(s, SN, 24, 26, -8)
    for b in (4, 26): s.put('fx', impact(28), b, 0, -4); s.put('fx', crash(1.6), b, 0, -13)
    for b in (12, 20, 34, 42): s.put('fx', impact(28), b, 0, -9); s.put('fx', crash(1.4), b, 0, -15)
    for k, d in (('bass', .8), ('sub', .8), ('pad', .7), ('arp', .4), ('lead', .4)): s.duck(k, d, s.q * 2.2)
    s.B('dly')[:] += pingpong(s.B('arp') * db(-4) + s.B('lead') * db(-9) + s.B('perc') * db(-8), s.q * 3, .5); s.send('drum', g=-14); s.send('lead', g=-10); s.send('arp', g=-11); s.send('pad', g=-9); s.send('perc', g=-8)
    return s.master(out, rev=2.8, mix={'bass': -1.5, 'sub': -3, 'kick': 0, 'hat': 1})

def zero(out):  # drum and bass, D minor
    s = Song(174, 72, 'Zero Hour', 26); K = kick('dnb'); SN = snare(205, .12, 1.1); G = snare(230, .05, .7) * .6; H = [hat(.016, 1, v) for v in range(4)]; O = hat(.07); RD = ride(); SH = shaker()
    for b in rb((8, 32), (40, 70)): four(s, K, [b], 'x.........x.....' if b % 4 < 3 else 'x..x......x...o.'); hits(s, 'drum', SN, b, '....x.......x...', -3); hits(s, 'drum', G, b, '.......-.-.....-' if b % 2 else '.......-.o....-.', -7, (-.2, .2))
    for b in rb((4, 32), (38, 72)): hits(s, 'hat', H, b, 'x-o-x-o-x-ooxo-o', -17, (-.5, .5)); hits(s, 'hat', SH, b, 'o-x-o-x-o-x-o-x-', -19, .3)
    for b in rb((16, 32), (48, 70)): hits(s, 'hat', RD, b, 'x...x...x...x...' if b < 48 else 'x.x.x.x.x.x.x.x.', -20, -.3)
    pr = [26, 26, 22, 21]; a = [(0, 3.7, 0, 1), (6, 1.8, 0, .9), (8, 1.8, 12, .7), (10, 5.6, 0, 1)]; c = [(0, 1.8, 0, 1), (3, 2.6, 3, .9), (6, 3.6, 0, 1), (10, 2.8, 12, .8), (13, 2.8, 5, .9)]
    E = []
    for b in rb((8, 32), (40, 72)): E += ev(s, [b], c if b % 4 == 3 or (b >= 48 and b % 2) else a, [pr[b // 2 % 4]])
    p, g, v, on = line(E, s.n, .012); t = np.arange(s.n) / SR; q = saw(hz(p + 12 - .16)) + saw(hz(p + 12 + .17)) + .8 * saw(hz(p + .05)); q2 = saw(hz(p + 12 - .21)) + saw(hz(p + 12 + .13)) + .8 * saw(hz(p - .06)); w = 1 + .75 * np.sin(2 * np.pi * t / (s.q * 32)); cut = s.curve([(0, 300), (8, 700), (16, 1100), (32, 500), (40, 1000), (48, 1500), (68, 1300), (72, 300)]) * w * (1 + .9 * np.exp(-on / .08))
    for i, x in enumerate((q, q2)): x = sat(x * .45, 2.6); s.B('bass')[i] += sat(hp(lp(x, cut, 1.5) + bp(x, cut * 2.1, 3) * .5, 90), 1.8) * g * v
    s.B('sub')[:] += st(sat(sine(hz(p + (np.asarray(p) < 24) * 0)), 1.5) * g * v)
    CH = [[50, 57, 62, 65, 69], [50, 57, 60, 65, 69], [46, 53, 58, 62, 69], [45, 52, 57, 61, 64]]
    for b in range(0, 72, 2): n = int(32 * s.q * SR * 1.05); s.put('pad', pad(CH[b // 2 % 4], n, 1100 if b < 8 else 1900 if 32 <= b < 40 else 1000, .15, .2, .2), b, 0, -7 if b < 8 or 32 <= b < 40 else -14)
    for b in rb((0, 8), (16, 40), (56, 72)):
        c = CH[b // 2 % 4]; seq = [4, 2, 3, 1, 4, 3, 2, 4, 1, 3, 4, 2, 3, 4, 2, 1]
        for i in range(0, 16, 1): 
            if i % 4 != 3: s.put('arp', fmbell(c[seq[i]] + 12, int(2.6 * s.q * SR), 2, 1.6, .16) * .5 + pluck(c[seq[i]] + 12, int(2.6 * s.q * SR), 900, 2600, .05, 1.2, .05, .10) * .7, b, i, -14 - 2 * (i % 2), .6 * (-1) ** i)
    L = [[(0, 12, 74), (12, 4, 72), (16, 12, 69), (28, 4, 72)], [(0, 12, 77), (12, 4, 76), (16, 16, 74)], [(0, 12, 77), (12, 4, 79), (16, 10, 81), (26, 6, 77)], [(0, 14, 76), (14, 6, 73), (20, 12, 76)]]
    for b in rb((40, 72)):
        if b % 2 == 0 and b < 70:
            for a, l, m in L[b // 2 % 4]: n = int(l * s.q * SR * .98); s.put('lead', supersaw([m, m + 7 if m not in (73, 76) else m + 3], n, .2, 7, 3800, .8, 0, 2000, .2) * env(n, .01, .9, .6, .06), b, a, -11)
    for i, b in enumerate((22, 26, 30, 54, 62)): x, _ = growl(38 + (0, 3, -2, 5, 0)[i], 4 * s.q, 6, 87, 'e', 'i', 7, 7); s.put('fx', x, b, 12, -10)
    s.put('fx', riser(4 * 16 * s.q, 300, 7000, 50), 4, 0, -12); s.put('fx', riser(4 * 16 * s.q, 300, 7000, 50), 36, 0, -11); roll(s, SN, 6, 8, -10); roll(s, SN, 37, 40, -8)
    for b in (8, 40): s.put('fx', impact(26), b, 0, -5); s.put('fx', crash(1.4), b, 0, -12)
    for b in (16, 24, 32, 48, 56, 64): s.put('fx', crash(), b, 0, -14)
    for k, d in (('bass', .5), ('sub', .65), ('pad', .5), ('lead', .3)): s.duck(k, d, s.q * 2.5)
    s.B('dly')[:] += pingpong(s.B('arp') * db(-4) + s.B('lead') * db(-11), s.q * 6, .42); s.send('arp', g=-9); s.send('lead', g=-10); s.send('pad', g=-8); s.send('drum', g=-17)
    return s.master(out, rev=2.4, mix={'bass': -6, 'sub': -5, 'kick': 1, 'drum': 1, 'hat': 2})

def acid(s, seq, bars, cut, res=9., oc=0, dr=3.5):
    """The squelchy one: (offset, accent, slide) per step, None is a rest."""
    E, acc = [], np.zeros(s.n); gl = np.zeros(s.n)
    for b in bars:
        for i, q in enumerate(seq[b % len(seq)]):
            if q is None: continue
            o, a, sl = q; E.append((s.t(b, i), s.q * (1.08 if sl else .56), s.root + 12 + oc + o, 1 if a else .68)); j = int(s.t(b, i) * SR); acc[j:j + int(s.q * SR)] = a
    p, g, v, on = line(E, s.n, .016); x = saw(hz(p)) * .8 + square(hz(p), None, .5) * .25; f = cut * (1 + (3.2 + 3 * acc) * np.exp(-on / (.11 - .04 * acc))); y = lp(lp(x, f * 1.2, .8), f, res * (.6 + .4 * acc), 1.2); return sat(hp(y, 70) * g * v, dr)
def rain(out):  # acid techno, A minor
    s = Song(136, 60, 'Acid Rain', 33); K = kick('techno'); C = clap(1.1); H = [hat(.018, 1, v) for v in range(3)]; O = hat(.075); RD = ride(); SN = snare(220, .08); TM = [tom(f) for f in (92, 116, 146)]; MT = [metal(420, .12, 5), metal(530, .10, 6)]
    four(s, K, rb((0, 27), (36, 58))); four(s, K, [27, 58, 59], 'x...x...x.......')
    for b in rb((2, 28), (32, 58)): hits(s, 'hat', O, b, '..x...x...x...x.', -13, .1)
    for b in rb((6, 28), (30, 58)): hits(s, 'hat', H, b, 'x-xox-xox-xox-xo', -19, (-.5, .5))
    for b in rb((8, 28), (36, 56)): hits(s, 'drum', C, b, '....x.......x...', -6); hits(s, 'perc', MT, b, '..x..o....x..o..' if b % 2 else '.....x..o....x.o', -17, (-.7, .7))
    for b in rb((20, 28), (44, 56)): hits(s, 'hat', RD, b, 'x.x.x.x.x.x.x.x.', -21, -.3)
    for b in (7, 15, 19, 23, 39, 43, 47, 51): hits(s, 'drum', TM, b, '..........x.xx.x', -10, (-.5, .5))
    n0, n1 = None, [(0, 1, 0), (0, 0, 0), (3, 0, 1), (0, 0, 0), (12, 1, 1), (0, 0, 0), (-2, 0, 0), (0, 0, 1), (6, 1, 1), (5, 0, 0), (0, 0, 0), (3, 0, 0), (0, 1, 0), (7, 0, 1), (10, 0, 1), (12, 1, 0)]; n2 = [(0, 1, 0), None, (0, 0, 0), (12, 1, 1), (10, 0, 0), None, (0, 0, 1), (3, 0, 0), (0, 1, 0), (0, 0, 0), (15, 1, 1), (12, 0, 0), None, (6, 0, 1), (5, 1, 1), (3, 0, 0)]
    cut = s.curve([(0, 130), (8, 330), (16, 600), (24, 950), (28, 1300), (30, 380), (36, 700), (44, 1100), (52, 1500), (60, 200)]) * (1 + .3 * np.sin(np.arange(s.n) / SR * 2 * np.pi / (s.q * 48)))
    s.B('acid')[:] += wide(acid(s, [n1, n1, n1, n2], range(0, 60), cut), 9, .3)
    h1 = [(12, 1, 0), None, None, (15, 0, 1), (12, 0, 0), None, (19, 1, 1), (18, 0, 0), None, (12, 0, 0), None, (24, 1, 1), (22, 0, 0), None, (15, 0, 1), (17, 0, 0)]; s.B('acid2')[:] += np.stack([acid(s, [h1], rb((20, 28), (44, 56)), cut * 1.2, 7, 0, 2.5) * w for w in (.45, 1)])
    pt = [(2, 1.7, 0, 1), (6, 1.7, 0, 1), (10, 1.7, 0, 1), (14, 1.7, 0, 1)]; E = ev(s, rb((0, 28), (32, 60)), pt, [33, 33, 33, 33, 29, 29, 31, 31]); p, g, v, on = line(E, s.n); x = lp4(saw(hz(p)) + square(hz(p - 12)), 210 * (1 + 2.5 * np.exp(-on / .05)), 1.1); s.B('bass')[:] += st(sat(x, 2) * g * np.exp(-on / .22)); s.B('sub')[:] += st(sine(hz(p)) * g * np.exp(-on / .2))
    CH = {33: [57, 60, 64, 67, 71], 29: [53, 57, 60, 64, 67], 31: [55, 59, 62, 65, 69]}; RO = [33, 33, 33, 33, 29, 29, 31, 31]
    for b in rb((12, 28), (36, 58)):
        for q in ((3, 10) if b % 2 == 0 else (3, 6, 13)): n = int(1.5 * s.q * SR); s.put('stab', supersaw(CH[RO[b % 8]], n, .12, 5, 900, 1.4, 0, 3800, .05) * env(n, .002, .10, .05, .02), b, q, -11)
    for i, b in enumerate(range(28, 36)): s.put('pad', pad(CH[RO[i]], int(16 * s.q * SR * 1.05), 800 + 330 * i, .08, .1), b, 0, -6)
    for b in range(44, 56):
        for a, l, m in [[(0, 6, 76), (6, 6, 79), (12, 4, 81)], [(0, 10, 84), (10, 6, 83)], [(0, 6, 79), (6, 6, 76), (12, 4, 74)], [(0, 16, 76)]][b % 4]: n = int(l * s.q * SR * .97); s.put('lead', supersaw([m, m - 12], n, .2, 7, 4200, .8, 0, 1800, .2) * env(n, .008, .7, .5, .04), b, a, -11)
    s.put('fx', riser(4 * 16 * s.q, 260, 6500, 57), 32, 0, -12); s.put('fx', riser(2 * 16 * s.q, 260, 6000), 6, 0, -13); roll(s, SN, 34, 36)
    for b in (8, 36): s.put('fx', impact(33), b, 0, -7); s.put('fx', crash(), b, 0, -13)
    for b in (16, 20, 28, 44, 52): s.put('fx', crash(), b, 0, -15); s.put('fx', down(3), b, 0, -17)
    for k, d in (('acid', .5), ('acid2', .4), ('bass', .85), ('sub', .9), ('stab', .7), ('pad', .8), ('lead', .5)): s.duck(k, d)
    s.B('dly')[:] += pingpong(s.B('stab') * db(-4) + s.B('acid2') * db(-6) + s.B('lead') * db(-12) + s.B('perc') * db(-7), s.q * 3, .48); s.send('stab', g=-10); s.send('acid', g=-20); s.send('acid2', g=-12); s.send('lead', g=-12); s.send('pad', g=-9); s.send('perc', g=-10); s.send('drum', g=-18)
    return s.master(out, mix={'acid': -9.5, 'acid2': -14, 'bass': -5, 'sub': -5, 'kick': 0, 'hat': 2})

def night(out):  # dark synthwave anthem, C sharp minor
    s = Song(122, 52, 'Night Circuit', 25); K = kick('techno'); SN = snare(180, .16, 1.1); H = [hat(.020, 1, v) for v in range(3)]; O = hat(.09); TM = [tom(f) for f in (165, 130, 98, 78)]
    gate = reverb(SN, 1.4)[:, :int(.27 * SR)] * .9; gate[:, -900:] *= np.linspace(1, 0, 900); SG = np.pad(SN, ((0, 0), (0, max(0, gate.shape[1] - SN.shape[1])))); SG[:, :gate.shape[1]] += gate
    four(s, K, rb((0, 23), (28, 51))); four(s, K, [23, 51], 'x...x...x.......')
    for b in rb((4, 24), (28, 50)): hits(s, 'drum', SG, b, '....x.......x...', -4)
    for b in rb((2, 24), (26, 51)): hits(s, 'hat', H, b, 'x-o-x-o-x-o-x-oo', -17, (-.4, .4)); hits(s, 'hat', O, b, '..x...x...x...x.', -15, .2)
    for b in (7, 15, 23, 27, 35, 43): [s.put('drum', TM[i // 2 % 4], b, 8 + i, -8, -.5 + i * .14) for i in (0, 1, 2, 3, 4, 6, 7)]
    pr = [25, 21, 28, 23]; pat = [(i, .85, (0, 0, 12, 0)[i % 4] if i % 8 != 7 else 7, 1 if i % 4 == 0 else .8) for i in range(16)]; E = ev(s, rb((0, 24), (28, 52)), pat, pr); p, g, v, on = line(E, s.n)
    x = saw(hz(p + 12 - .06)) + saw(hz(p + 12 + .06)) + square(hz(p), None, .5) * .8; cut = s.curve([(0, 260), (4, 700), (8, 1200), (24, 500), (28, 1300), (44, 1800), (52, 250)]) * (.5 + .6 * v) * (1 + 2.2 * np.exp(-on / .06)); s.B('bass')[:] += wide(sat(lp4(x * .45, cut, 1.3), 2.6) * g * np.exp(-on / .2) * v, 6, .3); s.B('sub')[:] += st(sine(hz(p + 12 * (p < 24))) * g * np.exp(-on / .18))
    CH = [[49, 56, 61, 64, 68], [45, 52, 57, 61, 64], [52, 56, 59, 64, 68], [47, 54, 59, 63, 66]]
    for b in range(0, 52):
        n = int(16 * s.q * SR * 1.02); big = 8 <= b < 24 or 28 <= b < 48; s.put('pad', supersaw(CH[b % 4], n, .15, 7, 2600 if big else 900 + 200 * (b % 8), .7) * env(n, .02, 9, 1, .05), b, 0, -8 if big else -9)
    for b in rb((4, 28), (36, 52)):
        c = CH[b % 4]
        for i, k in enumerate([1, 2, 3, 4, 3, 2, 4, 3, 1, 2, 4, 3, 2, 3, 4, 2]): s.put('arp', pluck(c[k] + 12, int(1.8 * s.q * SR), 900, 3000, .06, 1.4, .06, .13), b, i, -15 - 2 * (i % 2), .6 * (-1) ** i)
    L1 = [[(0, 3, 73), (3, 3, 76), (6, 4, 80), (10, 6, 78)], [(0, 3, 76), (3, 3, 73), (6, 6, 76), (12, 4, 78)], [(0, 6, 80), (6, 4, 83), (10, 6, 80)], [(0, 6, 78), (6, 4, 75), (10, 6, 71)]]; L2 = [[(0, 3, 73), (3, 3, 76), (6, 4, 80), (10, 6, 85)], [(0, 6, 83), (6, 6, 80), (12, 4, 81)], [(0, 6, 80), (6, 4, 83), (10, 3, 88), (13, 3, 87)], [(0, 10, 83), (10, 3, 78), (13, 3, 80)]]
    E = [(s.t(b, a), l * s.q * .97, m, 1) for b in rb((12, 24), (28, 48)) for a, l, m in (L2 if b % 8 > 3 else L1)[b % 4]]; p, g, v, on = line(E, s.n, .022); t = np.arange(s.n) / SR; vb = .16 * np.sin(2 * np.pi * 5.4 * t) * np.clip(on / .35 - .4, 0, 1)
    for i, dt in enumerate((-.08, .08)): x = saw(hz(p + vb + dt)) + saw(hz(p + vb - dt * 1.6)) * .8 + square(hz(p + vb - 12), None, .35) * .5; s.B('lead')[i] += lp(sat(x * .4, 1.8), 3400 + 2200 * np.exp(-on / .15), 1) * g * (.6 + .4 * np.exp(-on / .4))
    s.B('lead')[:] *= db(-11); s.put('fx', riser(4 * 16 * s.q, 260, 6500, 49), 4, 0, -14); s.put('fx', riser(4 * 16 * s.q, 260, 7000, 49), 24, 0, -12); roll(s, SN, 26, 28)
    for b in (8, 28): s.put('fx', impact(25), b, 0, -7); s.put('fx', crash(1.4), b, 0, -12)
    for b in (4, 12, 16, 20, 24, 32, 36, 40, 44, 48): s.put('fx', crash(), b, 0, -15)
    for k, d in (('bass', .6), ('sub', .75), ('pad', .78), ('arp', .4), ('lead', .3)): s.duck(k, d)
    s.B('dly')[:] += pingpong(s.B('lead') * db(-7) + s.B('arp') * db(-6), s.q * 3, .42); s.send('lead', g=-9); s.send('arp', g=-11); s.send('pad', g=-14); s.send('drum', g=-18)
    return s.master(out, mix={'bass': -5, 'sub': -7, 'kick': 0, 'hat': 1.5, 'lead': 1.5, 'pad': -1})

def choir(ch, n, a, b, sweep=True):
    x = supersaw(ch, n, .14, 5, 6000, .7); k = np.linspace(0, 1, n) if sweep else np.full(n, .5); return np.stack([formant(c, a, b, k, 5) + lp(c, 420) * .4 for c in x])
def iron(out):  # hard industrial techno for the giant, D phrygian
    s = Song(150, 64, 'Iron Choir', 26); K = kick('hard'); C = clap(.9); SN = snare(170, .12, 1.2); H = [hat(.016, 1, v) for v in range(3)]; O = hat(.07); RD = ride(); MT = [metal(210 + 50 * i, .3, i + 9) for i in range(4)]
    four(s, K, rb((0, 27), (36, 63))); four(s, K, [27, 63], 'x...x...x.x.x...')
    rum = lp4(reverb(st(K), 1.1, lo=30, hi=400).mean(0), 130, 1.0)[:int(.4 * SR)]; rum /= np.abs(rum).max()
    for b in rb((0, 28), (36, 64)):
        for q in (0, 4, 8, 12): s.put('rum', rum, b, q + 1, -4)
        hits(s, 'hat', O, b, '..x...x...x...x.', -13, .1)
    for b in rb((4, 28), (32, 64)): hits(s, 'hat', H, b, 'x-o-x-o-x-o-x-oo', -18, (-.5, .5)); hits(s, 'perc', MT, b, '...x..x....x.o..' if b % 2 else 'o.....x...x....x', -13, (-.8, .8))
    for b in rb((8, 28), (36, 64)): hits(s, 'drum', C, b, '....x.......x...', -5)
    for b in rb((16, 28), (44, 64)): hits(s, 'hat', RD, b, 'x...x...x...x...', -18, -.3)
    ro = [26, 26, 27, 26, 26, 26, 24, 27]; pt = [(2, 1.5, 0, 1), (3, .9, 0, .7), (6, 1.5, 0, 1), (7, .9, 12, .7), (10, 1.5, 0, 1), (11, .9, 0, .7), (14, .9, 1, 1), (15, .9, 0, .8)]
    E = ev(s, rb((4, 28), (36, 64)), pt, ro); p, g, v, on = line(E, s.n); x = saw(hz(p + 12)) + square(hz(p + 12.08), None, .4) + np.sin(2 * np.pi * np.cumsum(hz(p + 12)) / SR + 4 * np.exp(-on / .06) * np.sin(2 * np.pi * np.cumsum(hz(p + 12)) / SR * 1.5)); cut = s.curve([(0, 300), (8, 900), (28, 1500), (36, 1100), (52, 2000), (64, 500)]) * (1 + 1.8 * np.exp(-on / .05)); s.B('bass')[:] += wide(sat(lp(sat(x * .5, 4), cut, 1.6), 2.5) * g * v * np.exp(-on / .2), 8, .3); s.B('sub')[:] += st(sine(hz(p + 12)) * g * np.exp(-on / .15) * .8)
    CH = [[50, 57, 62, 65], [50, 57, 62, 65], [51, 58, 63, 67], [50, 57, 62, 66]]
    for b in rb((8, 36), (44, 64)):
        if b % 2 == 0: n = int(32 * s.q * SR * 1.03); s.put('choir', choir(CH[b // 2 % 4], n, 'o', 'a') * env(n, .12, 9, 1, .2), b, 0, -7 if b < 28 or b >= 36 else -2)
    al = [(0, 2, 74), (2, 2, 75), (4, 2, 74), (6, 2, 72), (8, 2, 74), (10, 1, 75), (11, 1, 75), (12, 2, 79), (14, 2, 75)]; a2 = [(0, 2, 74), (2, 2, 75), (4, 2, 74), (6, 2, 72), (8, 3, 69), (11, 3, 70), (14, 2, 72)]
    for b in rb((16, 28), (36, 60)):
        for a, l, m in (a2 if b % 4 == 3 else al): n = int(l * s.q * SR * .9); t = np.arange(n) / SR; x = saw(hz(m - 12 + 2 * np.exp(-t / .018))) + saw(hz(m - 11.9), n) + square(hz(m - 24), n, .3); s.put('lead', wide(sat(bp(sat(x * .5, 3), 900 + 1700 * np.exp(-t / .09), 1.3) * 1.6, 2) * env(n, .003, .16, .25, .02), 10, .5), b, a, -12)
    for b in range(44, 60):
        c = CH[b // 2 % 4]
        for i in range(16):
            if i % 4: s.put('arp', pluck(c[(i * 3) % 4] + 12, int(1.4 * s.q * SR), 700, 2600, .04, 1.8, .06, .09), b, i, -15, .6 * (-1) ** i)
    s.put('fx', riser(4 * 16 * s.q, 200, 6000, 50), 4, 0, -12); s.put('fx', riser(4 * 16 * s.q, 200, 7000, 50), 32, 0, -10); roll(s, SN, 33, 36, -7)
    for b in (8, 36): s.put('fx', impact(26), b, 0, -4); s.put('fx', crash(1.6), b, 0, -12)
    for b in (0, 16, 28, 44, 52): s.put('fx', impact(26), b, 0, -9); s.put('fx', crash(), b, 0, -14)
    for i, b in enumerate((28, 30, 32, 34)): s.put('fx', metal(120, 1.2, 30 + i), b, 0, -7); s.put('fx', tom(62), b, 0, -5); s.put('fx', tom(62), b, 6, -7); s.put('fx', tom(55), b, 12, -6)
    for k, d in (('bass', .7), ('sub', .8), ('rum', .95), ('choir', .75), ('lead', .4), ('arp', .4)): s.duck(k, d)
    s.B('dly')[:] += pingpong(s.B('lead') * db(-9) + s.B('arp') * db(-6) + s.B('perc') * db(-8), s.q * 3, .42); s.send('lead', g=-12); s.send('choir', g=-7); s.send('perc', g=-9); s.send('arp', g=-11); s.send('drum', g=-17)
    return s.master(out, rev=3.0, mix={'kick': -1.5, 'rum': -7, 'bass': -7, 'sub': -7, 'choir': 1, 'hat': 2})

ALL = [neon, chrome, zero, rain, night, iron]
if __name__ == '__main__':
    for i in map(int, sys.argv[1:] or range(1, 7)): ALL[i - 1](f'{OUT}track{i}.mp3')
