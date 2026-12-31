const assert = require('node:assert/strict')
const { memory } = require('./station-memory.cjs')

function sampler(browser, c, { start, wall, elapsed }, counter) {
  let previous = start
  let baseline
  return async (switches) => {
    const metrics = await memory(browser)
    const { usedSize } = await c.send('Runtime.getHeapUsage')
    await c.send('HeapProfiler.collectGarbage')
    const retained = await c.send('Runtime.getHeapUsage')
    const { nodes, jsEventListeners } = await c.send('Memory.getDOMCounters')
    const now = performance.now()
    const row = {
      at: new Date().toISOString(),
      elapsed: elapsed(),
      gap: (now - previous) / 1000,
      switches,
      heapMiB: usedSize / 1048576,
      retainedMiB: retained.usedSize / 1048576,
      nodes,
      jsEventListeners,
      ...metrics,
    }
    console.log('memory', JSON.stringify(row))
    previous = now
    counter.samples++
    baseline ||= row
    assert.ok(row.gap < 100 && Math.abs(Date.now() - wall - (now - start)) < 30000, 'Discontinuous sampling')
    assert.equal(row.gpuPid, baseline.gpuPid, 'GPU process restarted')
    assert.ok(row.retainedMiB < baseline.retainedMiB + 48, 'Unexpected retained heap growth')
    assert.ok(
      nodes < baseline.nodes + 3000 && jsEventListeners < baseline.jsEventListeners + 500,
      'Unexpected DOM growth'
    )
    assert.ok(
      row.gpuAllocatedMiB < baseline.gpuAllocatedMiB + 512 &&
        row.chromeSumRssMiB < baseline.chromeSumRssMiB + 1536,
      'Resource growth'
    )
  }
}

// Use both clocks. A time correction, reboot, long sleep or tab stall cannot
// turn a partial run into a full-duration pass.
async function endurance(p, c, tap, check, seconds) {
  const browser = await p.context().browser().newBrowserCDPSession()
  const start = performance.now()
  const wall = Date.now()
  const elapsed = () => (performance.now() - start) / 1000
  const counter = { samples: 0 }
  const sample = sampler(browser, c, { start, wall, elapsed }, counter)
  await sample(0)
  let i = 0
  while (elapsed() < seconds || Date.now() - wall < seconds * 1000) {
    await p
      .locator('.sim button')
      .nth(1 + (i % 3))
      .click()
    await p.waitForTimeout(2000)
    if (++i % 5 === 0) {
      await tap('三维设备')
      await p.waitForTimeout(1000)
      await tap('三维场站')
      await p.locator('.sim').waitFor()
      await p.waitForTimeout(1300)
      await check('return')
      if (i % 25 === 0) await sample(i)
    }
  }
  await check('end')
  await sample(i)
  console.log(
    'duration-complete',
    JSON.stringify({
      seconds: elapsed(),
      wallSeconds: (Date.now() - wall) / 1000,
      switches: i,
      samples: counter.samples,
    })
  )
}
module.exports = { endurance }
