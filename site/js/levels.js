// The other levels of the Skywalls. Each one is built around a single idea, and the last one uses them all.
import { G, wrapD } from './shared.js';
import { level, KIT } from './climb.js';
const { way, wall, face, drop, ring, hoop, onWall, pad, TH } = KIT;

/** A new stretch that starts at u, v of this one. dir: 1 turns left, -1 right, 0 goes on. */
const on = (F, u, v, dir, stage) => { const p = F.at(u, v, 0), N = way(p.x, p.z, dir ? dir * F.lx : F.dx, dir ? dir * F.lz : F.dz, stage); if (F.s !== undefined) N.s = F.s + u; return N; };
/** A platform given by the way it lies on: hu along it, hv across. */
const deck = (F, u, v, y, hu, hv, N, name = '', tip = '', o = {}) => { const p = F.at(u, v, y); return pad(p.x, p.z, y, F.dx ? hu : hv, F.dx ? hv : hu, N, name, tip, o); };
const at = (F, u, v, y) => F.at(u, v, y);

// ---------- 2. Slipstream: green strips throw him forward, twice as fast ----------
level({ id: 'slip', name: 'Slipstream', line: 'Hit the green. You go twice as fast, and the gaps grow with you.', par: 52, silver: 1.45, track: 4, sky: 3, tint: [.35, 1, .60], cols: [[.35, 1, .60], [.28, .88, 1], [.74, 1, .38]] }, () => {
  const A = way(160, 800, 1, 0, 0); deck(A, 0, 0, 140, 14, 14, A, 'Slipstream', 'Run over the green. Then jump.');
  wall(A, 1, 18, 130, 133, 32, { bo: [[60, 102, 9, 25]], path: [[8, 14], [60, 17], [108, 17]] });
  wall(A, -1, 155, 312, 136, 34, { bo: [[104, 150, 10, 26]], path: [[20, 13], [104, 18], [150, 18]] });
  wall(A, 1, 334, 500, 139, 38, { hot: [[92, 106, -1, 14]], bo: [[116, 150, 17, 34]], path: [[18, 14], [60, 16], [92, 23], [150, 25]] });
  wall(A, -1, 524, 666, 145, 34, { hot: [[88, 100, 18, 35]], path: [[44, 16], [88, 10], [122, 14]] });
  const B = on(A, 720, 0, 1, 1); deck(A, 713, 0, 152, 40, 17, B, 'The long gap', 'It only works at full speed.');
  wall(B, 1, 30, 142, 145, 32, { bo: [[62, 106, 9, 25]], path: [[10, 14], [62, 17], [110, 17]] });
  wall(B, -1, 168, 324, 148, 36, { hot: [[78, 90, 19, 37]], bo: [[100, 138, 8, 24]], path: [[30, 16], [78, 11], [100, 15], [138, 16]] });
  wall(B, 1, 376, 530, 150, 38, { hot: [[68, 78, -1, 13, 12, 4]], bo: [[98, 132, 14, 30]], path: [[16, 16], [68, 21], [132, 22]] });
  face(B, 612, -15, 15, 144, 96, { bo: [[5, 25, 26, 44]], hot: [[0, 15, 62, 67]], path: [[15, 14], [15, 46], [23, 62], [22, 90]] });
  const C = on(B, 637, 0, 1, 2); deck(B, 636, 0, 238, 21, 19, C, 'All green', 'Do not slow down now.');
  wall(C, 1, 34, 150, 231, 32, { bo: [[60, 108, 9, 25]], path: [[8, 14], [60, 17], [108, 17]] });
  wall(C, -1, 176, 334, 234, 36, { hot: [[82, 92, -1, 13, 12, 3.6]], bo: [[108, 142, 13, 29]], path: [[24, 16], [82, 20], [142, 21]] });
  wall(C, 1, 386, 540, 237, 36, { hot: [[62, 72, 21, 37]], bo: [[88, 130, 8, 24]], path: [[14, 15], [62, 12], [88, 15], [130, 17]] });
  wall(C, -1, 594, 700, 234, 34, { bo: [[52, 98, 8, 26]], path: [[24, 15], [98, 17]] });
  deck(C, 800, 0, 238, 50, 21, on(C, 800, 0, 0, 1), 'End of the line');
});

// ---------- 3. Corkscrew: round and round the inside of square towers ----------
/** Four walls that face each other, with a long wall that leads in. turn: 1 goes round to the left, -1 to the right. Lights wind up the inside. */
function tube(F, u, ext, y0, h, stage, { turn = 1, R = 15, door = 11, gate = 29, rise = 10, hot = () => [], bo = () => [] } = {}) {
  const c = F.at(u + ext + R, turn * (R - 9), 0), W = []; let d = [F.dx, F.dz]; const side = -turn, E = 2 * TH;
  for (let i = 0; i < 4; i++) {
    const D = way(c.x, c.z, d[0], d[1], stage), u0 = i ? i % 2 ? -R : -R - E : -R - ext, u1 = i % 2 ? R : R + E, off = -R - u0, L = [];
    for (let n = 0; ; n++) { const y = 11 + rise * (n * 4 + i); if (y > h - 5) break; for (const s of [6, 15, 24]) if (i < 3 || s < 2 * R - door) L.push([off + s, y + rise * s / 30]); }
    if (!i) for (let s = 6; s < off; s += 8) L.push([s, 9]);
    const o = { g: R, cork: 1, hot: hot(i, off), bo: bo(i, off), lights: L }; for (const k of ['hot', 'bo']) if (!o[k].length) delete o[k];
    if (i < 3) W.push(wall(D, side, u0, u1, y0, h, o)); else { W.push(wall(D, side, -R, R - door, y0, h, o)); W.push(wall(D, side, R - door, R, y0 + gate, h - gate, { g: R, cork: 1, lights: [] })); }
    W[i].line = [11 + rise * i - rise * off / 30, rise / 30, rise * 4]; d = [turn * D.lx, turn * D.lz];
  }
  return { W, x: c.x, z: c.z, top: y0 + h };
}
level({ id: 'cork', name: 'Corkscrew', line: 'Run round the inside of the towers. The corners carry you up.', par: 36, silver: 1.5, track: 7, sky: 2, tint: [.80, .56, 1], cols: [[.62, .60, 1], [.92, .50, 1], [1, .52, .78]] }, () => {
  const A = way(120, 930, 0, -1, 0); deck(A, 0, 0, 160, 13, 13, A, 'Corkscrew', 'Follow the wall in, and push up it a little.');
  const t1 = tube(A, 16, 40, 152, 84, 0), B = way(t1.x, t1.z, 0, -1, 1); deck(B, 0, 0, t1.top + 1, 8, 8, B, 'The other way round', 'Follow the lights. The red is off their line.', { low: 200 });
  const t2 = tube(B, 25, 40, t1.top - 8, 100, 1, { turn: -1, hot: (i, o) => i === 1 ? [[2, 26, 34, 38], [2, 26, 78, 82]] : i === 2 ? [[2, 26, 42, 46]] : [] }), C = way(t2.x, t2.z, 0, -1, 2); deck(C, 0, 0, t2.top + 1, 8, 8, C, 'Faster', 'Green in a corner. Hold on.', { low: t1.top - 26 });
  const t3 = tube(C, 25, 40, t2.top - 8, 112, 2, { rise: 11, bo: (i, o) => i === 0 ? [[o + 1, o + 29, 42, 58]] : i === 2 ? [[2, 30, 60, 78]] : [], hot: (i, o) => i === 1 ? [[2, 28, 41, 45], [2, 28, 88, 92]] : [] }), D = way(t3.x, t3.z, 0, -1, 0); deck(D, 0, 0, t3.top + 1, 9, 9, D, 'The eye of the needle', '', { low: t2.top - 26 });
});

// ---------- 4. Slingshot: rings that throw him across the city ----------
level({ id: 'sling', name: 'Slingshot', line: 'Jump through a ring and it throws you across the city.', par: 38, silver: 1.5, track: 2, sky: 0, tint: [1, .72, .30], cols: [[1, .70, .30], [1, .52, .40], [1, .84, .45]] }, () => {
  const A = way(60, 0, 1, 0, 0); deck(A, 0, 0, 150, 13, 13, A, 'Slingshot', 'Jump off the wall, through the ring.');
  wall(A, 1, 18, 100, 143, 30, { path: [[8, 13], [70, 16]] }); const W2 = wall(A, -1, 270, 370, 176, 32, { path: [[14, 15], [86, 18]] }); ring(at(A, 122, 0, 161), W2, 14, 16, 2);
  const B = on(A, 580, 60, 1, 1), W3 = wall(B, -1, 40, 140, 236, 32, { hot: [[46, 56, 15, 33]], path: [[14, 15], [46, 9], [86, 14]] }), R3 = at(A, 500, 34, 236); hoop(at(A, 394, 0, 196), R3, 1.5, { yaw: A.yaw - .3 }); ring(R3, W3, 14, 16, 1.6, { stage: 1 });
  const C = on(B, 200, 0, 0, 2); deck(B, 192, 0, 244, 24, 15, C, 'Up', 'The next ring throws you very high.', { low: 214 });
  wall(C, 1, 32, 112, 237, 32, { path: [[8, 14], [76, 17]] });
  // round the top of the spire
  const H = way(600, 298, -1, 0, 0), W5 = wall(H, -1, 0, 92, 366, 32, { path: [[16, 16], [76, 17]] }), Up = at(C, 134, 0, 257), E1 = at(C, 134 + 105, -6, 382); hoop(Up, E1, 2.5, { stage: 2, yaw: C.yaw }); ring(E1, W5, 14, 16, 1.5, { stage: 2 });
  const I = way(446, 300, 0, 1, 1), W6 = wall(I, -1, 6, 96, 376, 32, { hot: [[40, 50, -1, 13]], path: [[14, 15], [44, 21], [80, 18]] }), F1 = at(H, 118, 0, 386); ring(F1, W6, 14, 16, 1.5, { r: 9 });
  const J = way(518, 358, 0, 1, 2), G1 = at(I, 120, 0, 396), G2 = at(I, 150, 50, 412); hoop(G1, G2, 1.3, { stage: 1, r: 9, yaw: I.yaw + .8 }); hoop(G2, at(J, 0, 0, 431), 1.7, { stage: 2, yaw: Math.atan2(-(518 - G2.x), -(358 - G2.z)) });
  deck(J, 0, 0, 427, 15, 15, J, 'Above the spire');
});

// ---------- 5. Outrun: the city is deleted behind him ----------
level({ id: 'outrun', name: 'Outrun', line: 'Something deletes the city behind you. Do not stop.', par: 55, silver: 1.35, track: 9, sky: 2, night: 1, tint: [1, .46, .40], chase: { v: 32, gap: 60 }, cols: [[1, .62, .34], [1, .50, .56], [.95, .56, .90], [1, .78, .50]] }, () => {
  const g = 8, A = way(320, 720, 0, -1, 0); A.s = 0; deck(A, 0, 0, 150, 13, 12, A, 'Outrun', 'It starts when you do.');
  wall(A, 1, 18, 112, 143, 30, { g, path: [[8, 14], [80, 16]] }); wall(A, -1, 92, 196, 146, 30, { g, hot: [[60, 70, -1, 12]], path: [[30, 13], [60, 19], [88, 17]] }); wall(A, 1, 176, 280, 149, 30, { g, hot: [[58, 68, 15, 31]], path: [[30, 15], [58, 9], [90, 13]] }); wall(A, -1, 260, 350, 152, 30, { g, bo: [[34, 66, 8, 24]], path: [[26, 14], [76, 17]] }); wall(A, 1, 372, 444, 152, 30, { g, path: [[34, 15], [60, 16]] });
  const B = on(A, 480, 0, -1, 1); deck(A, 478, 0, 156, 24, 15, B, 'Right', 'Keep going.');
  wall(B, 1, 24, 118, 149, 30, { g, hot: [[56, 66, -1, 12, 10, 3]], path: [[8, 14], [56, 19], [84, 17]] }); wall(B, -1, 98, 200, 152, 32, { g, hot: [[56, 64, 15, 33], [82, 90, -1, 13]], path: [[28, 15], [58, 9], [72, 12], [84, 20], [94, 20]] }); wall(B, 1, 180, 282, 156, 30, { g, bo: [[40, 76, 8, 24]], path: [[26, 15], [90, 17]] }); wall(B, -1, 310, 440, 158, 30, { g, hot: [[58, 68, -1, 11], [92, 102, 16, 31]], path: [[34, 15], [60, 18], [94, 9], [118, 13]] });
  const C = on(B, 480, 0, -1, 2); deck(B, 477, 0, 162, 24, 15, C, '', '');
  wall(C, -1, 24, 120, 155, 30, { g, path: [[8, 14], [88, 16]] }); wall(C, 1, 100, 170, 158, 30, { g, hot: [[42, 50, -1, 13]], path: [[30, 15], [44, 20], [60, 18]] }); wall(C, -1, 150, 222, 161, 30, { g, hot: [[40, 48, 15, 31]], path: [[28, 15], [42, 9], [62, 12]] }); wall(C, 1, 204, 276, 164, 30, { g, hot: [[38, 46, -1, 13]], path: [[26, 15], [40, 20], [60, 18]] }); wall(C, -1, 256, 352, 167, 30, { g, bo: [[36, 74, 8, 24]], path: [[24, 14], [84, 17]] }); wall(C, 1, 384, 444, 168, 30, { g, path: [[28, 15], [50, 16]] });
  const D = on(C, 480, 0, -1, 3); deck(C, 477, 0, 172, 24, 15, D, 'Last stretch', 'Faster.');
  wall(D, 1, 24, 130, 165, 30, { g, bo: [[56, 96, 8, 24]], path: [[8, 14], [98, 17]] }); wall(D, -1, 158, 280, 168, 32, { g, hot: [[52, 62, -1, 13, 10, 2.6]], bo: [[82, 114, 12, 28]], path: [[20, 15], [54, 21], [114, 20]] }); wall(D, 1, 320, 400, 170, 30, { g, bo: [[36, 72, 8, 24]], path: [[16, 15], [72, 17]] });
  deck(D, 455, 0, 174, 34, 18, on(D, 455, 0, 0, 0), 'Out of reach');
});

// ---------- 6. Over the Edge: straight up one side, straight down the other ----------
/** A thin tower: run up the near side, over the top and down the far side, to a floor at V2. */
function tower(F, u, V, H, V2, { up = {}, down = {}, depth = 16, v = 0, tail = 52, cut } = {}) {
  face(F, u, v - 12, v + 12, V - 14, H + 16, up); const u2 = u + 2 * TH + depth + 2 * TH, y = V + H, m = u + 2 * TH + depth / 2; deck(F, m, v, y, depth / 2, 12, F, '', '', { low: V2 - 24 });
  if (cut) { const [a, b, dv] = cut; drop(F, u2, v - 12, v + 12, a, y - a, down); drop(F, u2, v + dv - 12, v + dv + 12, V2 - 2, b - V2 + 2, down.b || {}); } else drop(F, u2, v - 12, v + 12, V2 - 2, y - V2 + 2, down); return u2;
}
level({ id: 'edge', name: 'Over the Edge', line: 'Straight up one side, straight down the other. Jump the red.', par: 53, silver: 1.5, track: 0, sky: 0, falls: true, tint: [.40, .80, 1], cols: [[.40, .80, 1], [.52, .62, 1], [.36, 1, .88], [1, .74, .52]] }, () => {
  const A = way(60, 900, 1, 0, 0), floor = (u, V, N, n, t) => deck(N, u + 25, 0, V, 25, 14, N, n, t, { spot: N.at(u + 14, 0, V) }); deck(A, 0, 0, 140, 20, 14, A, 'Over the Edge', 'Run up it, over it, and down the other side.');
  let u = tower(A, 34, 140, 84, 140, { up: { path: [[12, 18], [12, 92]] }, down: { path: [[12, 72], [12, 12]] } });
  const B = on(A, 0, 0, 0, 1); floor(u, 140, B, 'Red bars', 'On the way down, jump over them.');
  u = tower(B, u + 62, 140, 124, 146, { up: { hot: [[0, 13, 40, 45], [11, 24, 72, 77], [0, 13, 104, 109]], path: [[14, 18], [18, 40], [18, 50], [6, 72], [6, 82], [18, 104], [16, 132]] }, down: { hot: [[-1, 25, 74, 79], [-1, 25, 28, 33]], path: [[12, 112], [12, 12]] } });
  const C = on(A, 0, 0, 0, 2); floor(u, 146, C, 'Green goes up', 'And down. Even faster.');
  u = tower(C, u + 62, 146, 156, 150, { up: { hot: [[0, 11, 38, 43], [13, 24, 66, 71]], bo: [[4, 20, 88, 124]], path: [[12, 16], [18, 38], [18, 46], [6, 66], [6, 76], [12, 90], [12, 160]] }, down: { bo: [[4, 20, 108, 132]], hot: [[-1, 25, 78, 83], [-1, 12, 40, 45]], path: [[12, 140], [12, 60], [19, 44], [18, 12]] } });
  const D = on(A, 0, 0, 0, 3); floor(u, 150, D, 'The missing piece', 'Halfway down there is no wall. Steer left.');
  u = tower(D, u + 62, 150, 176, 154, { cut: [252, 226, 14], up: { hot: [[0, 15, 48, 53], [9, 24, 84, 89], [0, 8, 128, 133, 16, 3.6]], path: [[12, 18], [20, 46], [20, 58], [4, 82], [5, 96], [12, 116], [12, 180]] }, down: { path: [[12, 62], [16, 6]], b: { hot: [[-1, 25, 28, 33]], path: [[8, 66], [10, 12]] } } });
  const E = on(A, 0, 8, 0, 0); floor(u, 154, E, 'All the way up', 'The highest one. There is no other side.');
  face(E, u + 62, -14, 14, 140, 206, { hot: [[0, 16, 38, 43], [12, 28, 68, 73], [0, 9, 172, 177, 19, 3.4]], bo: [[4, 24, 92, 122]], path: [[14, 18], [22, 37], [22, 48], [6, 66], [6, 78], [14, 94], [14, 198]] });
  deck(E, u + 62 + 2 * TH + 20, 0, 344, 20, 17, E, 'On top of it all');
});

// ---------- 7. Rush Hour: walls that drive ----------
/** A row of trains that come round again and again. */
const line = (F, side, u, y0, h, n, len, A_, T, o = {}) => { for (let i = 0; i < n; i++) wall(F, side, u - len / 2, u + len / 2, y0, h, { mv: { k: 'l', A: A_, T, p: i / n + (o.p || 0) }, path: [[8, h * .5], [len - 8, h * .5]], ...o }); };
level({ id: 'rush', name: 'Rush Hour', line: 'These walls are trains. Catch one, and jump before it goes.', par: 36, silver: 1.55, track: 5, sky: 1, tint: [1, .84, .32], cols: [[1, .84, .32], [.42, .82, 1], [1, .56, .34]] }, () => {
  const A = way(40, 330, 0, 1, 0); deck(A, 0, 0, 150, 14, 14, A, 'Rush Hour', 'Jump onto a train. It takes you along.');
  wall(A, 1, 18, 92, 143, 30, { path: [[8, 14], [62, 16]] }); line(A, -1, 188, 144, 30, 4, 66, 138, 9.5);
  wall(A, 1, 232, 330, 146, 32, { hot: [[62, 72, -1, 13]], path: [[30, 15], [62, 21], [84, 19]] });
  const B = on(A, 390, 0, 1, 1); deck(A, 384, 0, 154, 24, 15, B, 'Express', 'Both tracks are moving. Stay on them.');
  line(B, 1, 187, 147, 30, 4, 66, 135, 7); line(B, -1, 201, 150, 30, 4, 66, 150, 7.8, { p: .12 }); wall(B, 1, 360, 440, 153, 30, { bo: [[30, 66, 8, 24]], path: [[24, 14], [66, 17]] });
  const C = on(B, 536, 0, -1, 2); deck(B, 530, 0, 160, 34, 17, C, 'Going down, going up', 'These ones never stop.');
  wall(C, -1, 32, 112, 152, 30, { mv: { k: 'y', A: 8, T: 4.6, p: 0 }, path: [[8, 14], [60, 16]] }); wall(C, 1, 90, 170, 155, 30, { mv: { k: 'n', A: 5, T: 4, p: .3 }, path: [[24, 14], [60, 16]] }); wall(C, -1, 146, 226, 158, 30, { mv: { k: 'y', A: 8, T: 4.2, p: .5 }, path: [[24, 14], [60, 16]] }); wall(C, 1, 202, 290, 161, 30, { hot: [[52, 62, 15, 31]], path: [[24, 15], [54, 9], [74, 12]] });
  deck(C, 336, 0, 166, 22, 17, on(C, 336, 0, 0, 0), 'Last stop');
});

// ---------- 8. The Long Way Up: all of it, one after the other, to a second crown ----------
level({ id: 'long', name: 'The Long Way Up', line: 'Green, trains, towers, rings. All of it, up to a second crown.', par: 60, silver: 1.5, track: 8, sky: 3, crown: 1, falls: true, tint: [1, .86, .55], cols: [[.35, 1, .60], [1, .84, .32], [.80, .56, 1], [.40, .80, 1], [1, .62, .34]] }, () => {
  const A = way(220, 880, 1, 0, 0); deck(A, 0, 0, 160, 14, 14, A, 'The Long Way Up', 'You know all of it by now.');
  wall(A, 1, 18, 130, 153, 32, { bo: [[60, 102, 9, 25]], path: [[8, 14], [60, 17], [108, 17]] });
  wall(A, -1, 155, 326, 156, 34, { hot: [[100, 110, -1, 13]], path: [[20, 14], [100, 20], [142, 17]] });
  wall(A, 1, 304, 420, 159, 32, { path: [[30, 14], [94, 17]] });
  const B = on(A, 640, 50, 1, 1); ring(at(A, 444, 0, 180), wall(B, -1, 30, 140, 214, 32, { path: [[14, 15], [80, 17]] }), 14, 16, 2.2);
  line(B, 1, 236, 217, 30, 4, 66, 138, 9.5); wall(B, -1, 288, 396, 220, 32, { hot: [[66, 76, -1, 13]], path: [[34, 15], [66, 21], [90, 19]] });
  const C = on(B, 456, 0, 0, 2); deck(B, 450, 0, 228, 22, 15, C, 'Round and round', 'And out at the top.', { low: 206 });
  const t = tube(C, 19, 40, 220, 88, 2), D = way(t.x, t.z, 0, -1, 3); deck(D, 0, 0, 309, 8, 8, D, 'Over', 'Up it, over it, down it.', { low: 262 });
  const u = tower(D, 30, 309, 96, 300, { up: { hot: [[0, 13, 40, 45]], path: [[12, 18], [18, 40], [18, 50], [12, 64], [12, 104]] }, down: { hot: [[-1, 25, 40, 45]], path: [[12, 88], [12, 12]] } });
  const E = on(D, 0, 0, 0, 4); deck(E, u + 25, 0, 300, 25, 14, E, 'The second crown', 'It is right above you. Run.', { spot: E.at(u + 14, 0, 300) });
  wall(E, 1, u + 67, u + 181, 293, 32, { bo: [[56, 98, 8, 24]], path: [[8, 14], [98, 17]] });
  wall(E, -1, u + 211, u + 372, 296, 34, { hot: [[100, 110, -1, 13, 12, 3.4]], path: [[24, 15], [100, 20], [124, 18]] });
  wall(E, 1, u + 350, u + 446, 299, 32, { path: [[28, 15], [72, 17]] });
  hoop(at(E, u + 470, 0, 319), at(E, u + 640, 0, 406), 2.4, { stage: 4, r: 9, yaw: E.yaw }); deck(E, u + 640, 0, 402, 18, 18, on(E, u + 640, 0, 0, 1), 'The second crown');
});

// ---------- 9. Updraft: a staircase of walls, and every flight ends straight up ----------
level({ id: 'updraft', name: 'Updraft', line: 'Three flights of walls. Each one ends in a climb straight up.', par: 57, silver: 1.5, track: 3, sky: 1, falls: true, tint: [.36, .80, 1], cols: [[.36, .80, 1], [.62, .50, 1], [1, .44, .86]] }, () => {
  let F = way(700, 60, 1, 0, 0), y = 150; deck(F, 0, 0, y, 17, 17, F, 'Updraft', 'Run the walls, then straight up the last one.'); const N_ = ['Second flight', 'Third flight', 'Top of the stairs'], T_ = ['The other side now.', 'Do not look down.', ''];
  for (let k = 0; k < 3; k++) { const m = k % 2 ? -1 : 1;
    wall(F, m, 30, 142, y - 7, 32, { bo: [[62, 106, 9, 25]], path: [[10, 14], [62, 17], [110, 17]] });
    wall(F, -m, 168, 324, y - 4, 36, { hot: [[78, 90, 19, 37]], bo: [[100, 138, 8, 24]], path: [[30, 16], [78, 11], [100, 15], [138, 16]] });
    wall(F, m, 376, 530, y - 2, 38, { hot: [[68, 78, -1, 13, 12, 4]], bo: [[98, 132, 14, 30]], path: [[16, 16], [68, 21], [132, 22]] });
    face(F, 612, -15, 15, y - 8, 96, { bo: [[5, 25, 26, 44]], hot: k ? [[0, 15, 62, 67], [15, 30, 80, 85]] : [[0, 15, 62, 67]], path: k ? [[15, 14], [15, 46], [23, 62], [8, 80], [15, 90]] : [[15, 14], [15, 46], [23, 62], [22, 90]] });
    const N = on(F, 637, 0, m, (k + 1) % 3); y += 86; deck(F, 636, 0, y, 21, 19, N, N_[k], T_[k]); F = N; }
});

// ---------- 10. Spindle: five towers, one on top of the other ----------
level({ id: 'spindle', name: 'Spindle', line: 'Five towers, each one higher. Round and round, all the way up.', par: 52, silver: 1.5, track: 6, sky: 0, tint: [.72, .44, 1], cols: [[.72, .44, 1], [.36, .72, 1], [1, .40, .84]] }, () => {
  let F = way(800, 600, 0, -1, 0), top = 160; deck(F, 0, 0, 160, 13, 13, F, 'Spindle', 'Five towers. The way out is always at the top.');
  const hotA = i => i === 1 ? [[2, 26, 34, 38], [2, 26, 78, 82]] : i === 2 ? [[2, 26, 42, 46]] : [], S = [[84, {}], [100, { turn: -1, hot: hotA }], [112, { rise: 11, bo: (i, o) => i === 0 ? [[o + 1, o + 29, 42, 58]] : i === 2 ? [[2, 30, 60, 78]] : [], hot: i => i === 1 ? [[2, 28, 41, 45], [2, 28, 88, 92]] : [] }], [100, { turn: -1, hot: hotA }], [112, { rise: 11, bo: (i, o) => i === 0 ? [[o + 1, o + 29, 42, 58]] : i === 2 ? [[2, 30, 60, 78]] : [], hot: i => i === 1 ? [[2, 28, 41, 45], [2, 28, 88, 92]] : [] }]];
  const N_ = ['Two', 'Three', 'Four', 'Five', 'The point of the spindle']; let prev = 160;
  S.forEach(([h, o], k) => { const t = tube(F, k ? 25 : 16, 40, top - 8, h, k % 3, o), N = way(t.x, t.z, 0, -1, (k + 1) % 3); deck(N, 0, 0, t.top + 1, k === 4 ? 9 : 8, k === 4 ? 9 : 8, N, N_[k], '', { low: prev - 26 }); prev = top; top = t.top; F = N; });
});

// ---------- 11. Sheer: nothing but straight up ----------
level({ id: 'sheer', name: 'Sheer', line: 'Three cliffs of light, one on top of the other. Straight up.', par: 31, silver: 1.5, track: 1, sky: 2, falls: true, tint: [1, .40, .84], cols: [[1, .40, .84], [.36, .80, 1], [.66, .46, 1]] }, () => {
  const A = way(140, 420, 1, 0, 0); deck(A, 0, 0, 140, 20, 14, A, 'Sheer', 'Run at the wall and keep going up.'); let u = 34, V = 140;
  const U_ = [[124, { hot: [[0, 13, 40, 45], [11, 24, 72, 77], [0, 13, 104, 109]], path: [[14, 18], [18, 40], [18, 50], [6, 72], [6, 82], [18, 104], [16, 132]] }, 'Higher', 'Green goes up fast.'], [156, { hot: [[0, 11, 38, 43], [13, 24, 66, 71]], bo: [[4, 20, 88, 124]], path: [[12, 16], [18, 38], [18, 46], [6, 66], [6, 76], [12, 90], [12, 160]] }, 'Highest', 'The red moves on this one.'], [176, { hot: [[0, 15, 48, 53], [9, 24, 84, 89], [0, 8, 128, 133, 16, 3.6]], path: [[12, 18], [20, 46], [20, 58], [4, 82], [5, 96], [12, 116], [12, 180]] }, 'Nothing above you', '']];
  U_.forEach(([H, up, n, t], k) => { const N = on(A, 0, 0, 0, (k + 1) % 3); face(N, u, -12, 12, V - 14, H + 16, up); deck(N, u + 2 * TH + 20, 0, V + H, 20, 14, N, n, t, { low: V - 24 }); u += 2 * TH + 40 + 14; V += H; });
});
