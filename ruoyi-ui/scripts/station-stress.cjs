const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
const { ATLAS_USER: user, ATLAS_PASSWORD: pwd, ATLAS_URL: base = 'http://127.0.0.1:18080' } = process.env
assert.ok(user && pwd, 'Provide ATLAS_USER and ATLAS_PASSWORD for a local test account')
const seconds = Number(process.argv[2] || 0)
assert.ok(Number.isFinite(seconds) && seconds >= 0)
function instrument() {
  window.deltas = []
  window.lost = 0
  window.paints = 0
  // Count frames with a real WebGL submission, even if a stale image remains visible.
  const proto = WebGL2RenderingContext.prototype
  const clear = proto.clear
  let lastPaint
  proto.clear = function (mask) {
    if (lastPaint !== last && this.canvas.closest('.machine')) {
      lastPaint = last
      window.paints++
    }
    return clear.call(this, mask)
  }
  document.addEventListener(
    'webglcontextlost',
    (e) => {
      if (!e.target.closest('.earth')) lost++
    },
    true
  )
  new MutationObserver(() => {
    if (window.begin && !window.controls && document.querySelector('.sim')) {
      window.controls = performance.now() - window.begin
    }
  }).observe(document, { childList: true, subtree: true })
  let last
  function tick(t) {
    if (last) deltas.push(t - last)
    last = t
    requestAnimationFrame(tick)
  }
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('button')?.innerText.includes('三维场站')) {
        if (!window.begin) {
          deltas.length = 0
          last = undefined
          window.paints = 0
        }
        window.begin = performance.now()
        requestAnimationFrame(() => {
          window.next = performance.now() - begin
        })
      }
    },
    true
  )
  requestAnimationFrame(tick)
}
function measurements(p, width, cpu, errors) {
  return async function check(phase) {
    const data = await p.evaluate(() => {
      const a = deltas.splice(0).sort((a, b) => a - b),
        e = document.querySelector('.machine canvas:not(.previous)'),
        g = e.getContext('webgl2'),
        c = document.createElement('canvas')
      c.width = c.height = 80
      const ctx = c.getContext('2d')
      ctx.drawImage(e, 0, 0, 80, 80)
      const cover = ctx.getImageData(0, 0, 80, 80).data.filter((x, i) => i % 4 === 3 && x > 0).length
      const paints = window.paints
      window.paints = 0
      return {
        paints,
        next: Math.round(window.next),
        n: a.length,
        p95: +a[Math.floor(0.95 * a.length)]?.toFixed(1),
        max: +a.at(-1)?.toFixed(1),
        slow: a.filter((d) => d > 34).length,
        size: [e.width, e.height],
        cover,
        lost,
        blank: g.isContextLost(),
        scroll: document.body.scrollWidth,
      }
    })
    console.log(width, cpu, phase, JSON.stringify(data), errors)
    assert.ok(data.cover > 350 && !data.blank && data.lost === 0 && data.scroll <= width)
    if (phase !== 'end') assert.ok(data.paints > 10, 'Station renderer stalled')
    assert.deepEqual(errors, [])
  }
}

async function soak(p, c, tap, check, seconds) {
  const start = Date.now()
  let i = 0
  let baseline
  const sample = async () => {
    await c.send('HeapProfiler.collectGarbage')
    const h = await c.send('Runtime.getHeapUsage'),
      d = await c.send('Memory.getDOMCounters')
    const heap = h.usedSize / 1048576
    console.log('sample', {
      switches: i,
      seconds: Math.round((Date.now() - start) / 1000),
      heapMB: Math.round(heap),
      nodes: d.nodes,
      listeners: d.jsEventListeners,
    })
    if (!baseline) baseline = { heap, ...d }
    assert.ok(
      heap < baseline.heap + 32 &&
        d.nodes < baseline.nodes + 1500 &&
        d.jsEventListeners < baseline.jsEventListeners + 250,
      'Check resource growth'
    )
  }
  await sample()
  while (Date.now() - start < seconds * 1000) {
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
      await sample()
    }
  }
  await sample()
  await check('end')
}

async function test(width, height, cpu, seconds) {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const p = await b.newPage({ viewport: { width, height } })
    const c = await p.context().newCDPSession(p)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 90)))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 95))
    })
    await p.goto(base + '/login')
    await p.locator('.login-form input[type=text]').first().fill(user)
    await p.locator('.login-form input[type=password]').fill(pwd)
    await p.locator('.login-form button').first().click()
    await p.waitForURL((u) => u.pathname != '/login')
    await c.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    await p.addInitScript(instrument)
    await p.goto(base + '/operations')
    await p.locator('.earth').click()
    const tap = (s) => p.locator('.switch button').filter({ hasText: s }).click()
    await tap('三维场站')
    await p.locator('.sim').waitFor()
    console.log('controlsMs', await p.evaluate(() => Math.round(window.controls)))
    const check = measurements(p, width, cpu, errors)
    await p.waitForTimeout(2100)
    await check('cold')
    await p.waitForTimeout(3500)
    await check('live')
    if (process.env.ATLAS_SHOTS) await p.screenshot({ path: process.env.ATLAS_SHOTS + width + '.png' })
    if (seconds && process.env.ATLAS_MONITOR === '1') {
      await require('./station-endurance.cjs').endurance(p, c, tap, check, seconds)
    } else if (seconds) await soak(p, c, tap, check, seconds)
  } finally {
    await b.close()
  }
}
;(async () => {
  for (const cfg of seconds
    ? [[1440, 900, 1, +seconds]]
    : [
        [1440, 900, 1],
        [3840, 2160, 1],
        [1280, 720, 4],
      ])
    await test(...cfg)
})().catch((e) => {
  console.log(e.message.slice(0, 400))
  process.exitCode = 1
})
