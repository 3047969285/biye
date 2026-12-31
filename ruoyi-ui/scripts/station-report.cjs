// Read a single uninterrupted run. A partial log is useful but never passes.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const lines = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n')
const records = (name) =>
  lines.filter((s) => s.startsWith(name + ' ')).map((s) => JSON.parse(s.slice(name.length + 1)))
const samples = records('memory')
assert.ok(samples.length)
const first = samples[0]
const last = samples.at(-1)
console.log(
  'UTC',
  first.at,
  last.at,
  'samples',
  samples.length,
  'seconds',
  last.elapsed,
  'switches',
  last.switches
)
const median = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)]
const summary = {}
for (const field of [
  'heapMiB',
  'retainedMiB',
  'chromeSumRssMiB',
  'gpuProcessRssMiB',
  'gpuAllocatedMiB',
  'systemGraphicsMiB',
  'nodes',
  'jsEventListeners',
  'gap',
]) {
  const values = samples.map((r) => r[field])
  if (field === 'systemGraphicsMiB' && values.every((n) => n === null)) continue
  assert.ok(values.every(Number.isFinite), field)
  summary[field] = {
    first: values[0],
    peak: Math.max(...values),
    last: values.at(-1),
    first30Median: median(values.slice(0, 30)),
    last30Median: median(values.slice(-30)),
  }
}
console.table(summary)
const [end, ...extra] = records('duration-complete')
assert.ok(end && !extra.length, 'Incomplete or multiple runs')
assert.equal(end.samples, samples.length)
assert.equal(end.switches, last.switches)
assert.ok(end.seconds >= 86400 && end.wallSeconds >= 86400 && last.elapsed >= 86400)
assert.equal(first.switches, 0)
assert.ok(first.elapsed < 100)
for (let i = 1; i < samples.length; i++) {
  const a = samples[i - 1],
    b = samples[i]
  assert.equal(b.gpuPid, first.gpuPid)
  assert.ok(b.elapsed >= a.elapsed && b.elapsed - a.elapsed < 100)
  assert.ok(b.switches >= a.switches && b.switches - a.switches <= 25)
  assert.ok(Math.abs((Date.parse(b.at) - Date.parse(first.at)) / 1000 - (b.elapsed - first.elapsed)) < 30)
}
const frames = lines
  .filter((s) => s.includes(' return {'))
  .map((s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)))
assert.equal(frames.length, Math.floor(last.switches / 5))
assert.ok(frames.every((f) => !f.lost && !f.blank && f.paints > 10 && f.cover > 350))
console.log({
  returns: frames.length,
  peakFrameMs: Math.max(...frames.map((f) => f.max)),
  over34ms: frames.reduce((sum, f) => sum + f.slow, 0),
})
