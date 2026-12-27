// The rounds: fight the bots, then the hunter they were buying time for. Three times over, and after that the giant.
import * as T from 'three';
import { G, U, clamp, lerp, rand, wrapD } from './shared.js';
import { SITES, floorAt, inside } from './world.js';
import { spotNear, wipeBullets } from './foes.js';
import { ICE } from './fx.js';
const V3 = T.Vector3, UP = new V3(0, 1, 0);

/** need: how many bots, live: how many at once, kinds: who comes, sky: who comes when he is up in the air. */
export const ROUNDS = [
  { need: 10, live: 4, kinds: ['gun', 'blade', 'gun', 'blade', 'blade'], sky: 'drone', boss: 'kuroha', call: 'Fight the bots', hunt: 'Kuroha is hunting you', beat: 'Kuroha is down', music: 6 },
  { need: 15, live: 5, kinds: ['crawl', 'stalk', 'crawl', 'stalk', 'crawl'], sky: 'drone', boss: 'tetsu', call: 'New bots. Some climb, some vanish.', hunt: 'Tetsu is hunting you', beat: 'Tetsu is down', music: 9 },
  { need: 20, live: 6, kinds: ['guard', 'heavy', 'bomber', 'guard', 'stalk', 'bomber'], sky: 'bomber', boss: 'warden', call: 'Heavy bots. Get behind their shields.', hunt: 'The Warden is hunting you', beat: 'The Warden is down', music: 7 },
];
const NUM = ['One', 'Two', 'Three'];
export const POWERS = ['Your third slash throws a blade wave.', 'Slow motion lasts almost twice as long.', 'Super speed runs straight through enemies.', 'Reflected bullets split between targets.', 'Every kill heals you.'];
const GIFT = ['New power: your third slash throws a blade wave', 'New powers: longer slow-mo, boost through bots', 'New powers: bullets split, kills heal you'], COUNT = [0, 1, 3, 5];

export class Director {
  constructor(scene, foes) {
    this.foes = foes; this.scene = scene; this.anchors = SITES.anchors.map(() => ({ state: 'idle', t: 0, alive: false })); this.boss = null; this.round = 0; this.wins = 0; this.set('ready');
    G.spawnDrones = n => { const c = this.boss?.center; if (c) for (let i = 0; i < n; i++) { const q = rand(6.283); foes.spawn('drone', c.x + Math.cos(q) * 7, c.y + 6, c.z + Math.sin(q) * 7, null); } };
  }
  get R() { return ROUNDS[this.round]; }
  /** How many powers he has. */
  get done() { return this.stage === 'end' || this.stage === 'giant' ? 5 : COUNT[Math.min(this.round, 3)]; }
  get calm() { return this.stage === 'end' || this.stage === 'roam'; }
  /** The player asks for the fight: the rounds start, or go on where they stopped. */
  hunt() { if (this.stage !== 'roam' && this.stage !== 'end' && this.stage !== 'ready') return false; this.round = Math.min(this.round, 2); this.set('bots'); return true; }
  set(s) { this.stage = s; this.t = 0; this.told = false; this.kills = s === 'bots' ? 0 : this.kills || 0; this.amb = .2; }
  /** Called when play begins. */
  begin() { if (this.stage !== 'ready') return; this.round = Math.min(this.round, 2); this.set(G.autoHunt ? 'bots' : 'roam'); /* the city is quiet until he asks for the hunt */ }
  tell(t, s) { if (!this.told) { this.told = true; G.banner(t, s, 3.5); } }

  // ---------- bots ----------
  spawnBot(R, calm) {
    const P = G.player, f = this.foes, high = P.st === 'fly' || P.st === 'wall' || P.st === 'rail' || P.p.y - P.b.hy - floorAt(P.p.x, P.p.z, P.p.y) > 9 || !!G.cars?.ride && P.speed > 30, lead = P.speed > 14 ? .9 : 0; let kind = R.kinds[Math.floor(rand(R.kinds.length) * .999)];
    if (kind !== R.sky && !high) { const q = spotNear(calm ? 24 : 15, 34, { arc: 1.3, lead, yaw: P.speed > 14 ? Math.atan2(-P.v.x, -P.v.z) : P.yaw }); if (q) return !!f.spawn(kind, ...q, null); } if (!high && kind !== R.sky && this.amb > -.6) return false; // look for ground a little longer first
    for (let i = 0; i < 8; i++) { const q = P.yaw + rand(-1.1, 1.1), r = rand(22, 34), x = P.p.x + P.v.x * lead - Math.sin(q) * r, z = P.p.z + P.v.z * lead - Math.cos(q) * r, y = P.p.y + rand(4, 11); if (!inside(x, y, z)) return !!f.spawn(R.sky, x, y, z, null); } return false;
  }
  bots(dt, R, live, left, calm) {
    const P = G.player, foes = this.foes; let n = 0;
    for (const e of foes.all) { if (!e.alive || e.boss) continue; n++; const dx = e.center.x - P.p.x, dy = e.center.y - P.p.y, dz = e.center.z - P.p.z, far = Math.hypot(dx, dz) > 62 || Math.abs(dy) > (e.type === 'drone' ? 40 : 17); e.lost = far ? (e.lost || 0) + dt : 0; if (e.lost > (calm ? 5 : 2.2)) { e.drop(); n--; this.amb = Math.min(this.amb, .1); } } // whoever is left behind comes back beside him
    this.amb -= dt; if (this.amb > 0 || P.dead || n >= Math.min(live, left)) return n; if (this.spawnBot(R, calm)) this.amb = calm ? rand(4, 7) : n < 2 ? .35 : rand(.7, 1.5); return n;
  }
  /** Every bot he cuts down is one closer to the hunter. */
  killed(e) {
    if (e === this.boss) return this.bossDown(e); if (this.stage !== 'bots' || e.boss) return; this.kills = Math.min(this.R.need, this.kills + 1); G.onCount?.(this.kills, this.R.need); const left = this.R.need - this.kills; if (left === 5) G.snd.ready?.(this.R.music)?.catch?.(() => {}); if (left > 0) return;
    this.set('hunt'); for (const q of this.foes.all) if (q.alive && !q.boss) q.hurt(99, q.center.clone().sub(e.center).setY(.3).normalize(), 'crack'); wipeBullets();
  }

  // ---------- hunters ----------
  arrive() {
    const P = G.player, id = this.R.boss, big = id === 'warden', b = this.boss = this.foes[id], q = spotNear(big ? 11 : 9, big ? 20 : 15, { arc: .7, tol: 12, pad: big ? 1.3 : .8 }) || spotNear(6, 22, { arc: 3, tol: 40, up: 5 }) || [P.p.x, floorAt(P.p.x, P.p.z, P.p.y), P.p.z - 9]; b.arrive(...q); G.snd.bossIn(); G.snd.boss(this.R.music); G.onArrive?.(id, b);
  }
  bossDown(e) {
    this.boss = null; const c = e.center, R = this.R, i = this.round; U.uBreaks.value[i].set(c.x, c.y - (e.b?.hy || 1), c.z, 1); this.crack = { i, t: 0 }; G.fx.ring(c.clone(), UP, 40, ICE, 1.3); G.fx.burst(c, 150, 26, ICE, { life: 2, s0: .06, s1: .34, g: 3 }); G.fx.light(c, 11, .7); G.shake = 1.2; G.hitstop = .12; G.slowT = 1.3; G.player.hp = G.maxHp(); G.player.addFocus(100); wipeBullets();
    for (const q of this.foes.all) if (q.alive && q !== e) q.hurt(99, q.center.clone().sub(c).setY(.3).normalize(), 'crack'); [[0, 1], [2, 3], [4]][i].forEach(k => { this.anchors[k].state = 'done'; this.anchors[k].t = 0; }); this.beat = R.beat; this.gift = GIFT[i]; this.round++; this.set('clear'); G.save(); G.onBeat?.(R.boss);
  }
  giant() { this.set('giant'); this.foes.clear(); this.boss = null; }
  giantDown() { this.wins++; this.round = 0; this.set('end'); G.save(); G.onWin(); }
  /** The menu can send him straight to the giant; the round waits. */
  hold() { this.foes.clear(); this.boss = null; if (this.stage === 'boss' || this.stage === 'hunt') this.set('hunt'); else if (this.stage === 'bots') { const k = this.kills; this.set('bots'); this.kills = k; } }

  update(dt) {
    const P = G.player, foes = this.foes; if (G.climb?.busy) { if (!this.held) { this.held = true; this.hold(); wipeBullets(); } G.snd.heat = lerp(G.snd.heat, .95, 1 - Math.exp(-1.2 * dt)); return; } this.held = false; this.t += dt; if (this.crack) { const k = this.crack; k.t += dt; U.uBreaks.value[k.i].w = Math.min(80, 1 + k.t * 34); if (k.t > 3) this.crack = null; }
    if (G.sun?.on) { G.snd.heat = lerp(G.snd.heat, G.sun.alive ? 1 : .3, 1 - Math.exp(-1.2 * dt)); return; } let heat = .35;
    if (this.stage === 'bots') { this.tell(`Round ${NUM[this.round].toLowerCase()}`, this.R.call); heat = .75; if (this.t > 1.6) this.bots(dt, this.R, this.R.live + G.diff.extra, this.R.need - this.kills, false); }
    else if (this.stage === 'hunt') { heat = .9; if (this.t > .9 && !P.dead) this.tell(this.R.hunt, "You can't outrun this one"); if (this.t > 1.5 && !P.dead) { this.arrive(); this.set('boss'); } }
    else if (this.stage === 'boss') { heat = 1; if (!this.boss?.alive && this.boss?.st === 'off') this.arrive(); }
    else if (this.stage === 'clear') { heat = .5; if (this.t > .7) this.tell(this.beat, this.gift); if (this.t > 5) { if (this.round >= 3) this.giantDown(); /* the last hunter was the end of it */ else this.set('bots'); } }
    else if (this.stage === 'giant') { heat = .8; if (this.t > .3 && !P.dead) { this.tell('Ashmaw has found you', G.inp?.thumbs ? 'Get on a roof. Defense stops his fire.' : 'Get on a roof. He follows wherever you go.'); if (this.t > 1.2 && !P.dead && !G.sun.on) { if (G.cars?.ride && P.speed > 60) return; G.sun.start(true); G.onGiant?.(); } } }
    else if (this.stage === 'end' || this.stage === 'roam') heat = clamp(P.speed / 60, .12, .45); // nobody comes for him
    G.snd.heat = lerp(G.snd.heat, heat, 1 - Math.exp(-1.2 * dt));
  }
  /** He died. The round goes on where it stopped. */
  fell() { if (this.stage === 'bots' || this.stage === 'end') { this.foes.clear(); this.amb = 1.4; } else if (this.boss?.alive) { const b = this.boss; b.hp = Math.min(b.max, b.hp + b.max * .08); } }
  markers() { if (this.boss?.alive) return [{ p: this.boss.center, boss: true }]; if (this.stage === 'bots') return this.foes.all.filter(e => e.alive && !e.boss).map(e => ({ p: e.center, bot: true })); return []; }
  goal() { const r = `Round ${this.round + 1} of 3`; return this.stage === 'roam' ? 'Free roam' : this.stage === 'end' ? 'The city is yours' : this.stage === 'bots' ? `${r}: ${this.kills} of ${this.R.need} bots` : this.stage === 'hunt' || this.stage === 'boss' ? `${r}: beat ${this.foes[this.R.boss].name.split(',')[0]}` : this.stage === 'clear' ? `Round ${this.round} of 3 complete` : this.stage === 'giant' ? 'Last fight: Ashmaw' : ''; }
  save() { return { round: this.stage === 'end' ? 0 : this.round, wins: this.wins }; }
  restore(d) { this.wins = d.wins || 0; this.round = clamp(d.round | 0, 0, 2); /* Ashmaw never opens a game: whoever stopped in front of him meets the last hunter again first */ for (let i = 0; i < [0, 2, 4, 5][this.round]; i++) { this.anchors[i].state = 'done'; this.anchors[i].t = 9; } }
}
