// The clips the scenes need (sitting, talking), without any mesh: they play on the same skeleton as the fighter.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample } from '@gltf-transform/functions';
import fs from 'fs';
const [,, src, out, ...KEEP] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src);
for (const a of doc.getRoot().listAnimations()) {
  if (!KEEP.includes(a.getName())) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); continue; }
  for (const c of a.listChannels()) { const p = c.getTargetPath(), n = c.getTargetNode()?.getName() || ''; if (p === 'scale' || (p === 'translation' && !/hips|root/.test(n))) { const s = c.getSampler(); c.dispose(); if (s && !s.listParents().some(x => x.propertyType === 'AnimationChannel')) s.dispose(); } }
}
await doc.transform(resample({ tolerance: .0012 }));
// plain numbers: { clip: { d, t: { node: [path, times, values] } } } with values rounded, packed as base64 of 16-bit
const o = {}; for (const a of doc.getRoot().listAnimations()) { const T = {}; let d = 0; for (const c of a.listChannels()) { const s = c.getSampler(), t = s.getInput().getArray(), v = s.getOutput().getArray(), p = c.getTargetPath(), n = c.getTargetNode().getName(); d = Math.max(d, t[t.length - 1]); const k = p === 'rotation' ? 32767 : 10000; T[n + (p === 'rotation' ? '.quaternion' : '.position')] = [Buffer.from(new Uint16Array(Array.from(t, x => Math.round(x * 1000))).buffer).toString('base64'), Buffer.from(new Int16Array(Array.from(v, x => Math.round(Math.max(-3.2, Math.min(3.2, x)) * k))).buffer).toString('base64')]; } o[a.getName()] = { d: +d.toFixed(3), T }; }
fs.writeFileSync(out, JSON.stringify(o)); console.log(out, fs.statSync(out).size, Object.entries(o).map(([n, a]) => n + ' ' + a.d + ' s, ' + Object.keys(a.T).length + ' tracks').join('; '));
