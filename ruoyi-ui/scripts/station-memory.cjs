const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const run = promisify(execFile)
const assert = require('node:assert/strict')
const mib = (bytes) => Math.round((bytes / 1048576) * 100) / 100

// Restrict the trace to memory counters. Never record page traffic or screenshots.
async function gpuDump(session, gpuPid) {
  let bytes
  function collect({ value }) {
    for (const event of value) {
      if (event.pid !== gpuPid) continue
      const attr = event.args?.dumps?.allocators?.gpu?.attrs?.size
      if (attr?.units === 'bytes') bytes = Number.parseInt(attr.value, 16)
    }
  }
  session.on('Tracing.dataCollected', collect)
  try {
    await session.send('Tracing.start', { categories: '-*,disabled-by-default-memory-infra' })
    try {
      const result = await session.send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' })
      assert.ok(result.success, 'Chrome memory dump failed')
    } finally {
      const complete = new Promise((resolve) => session.once('Tracing.tracingComplete', resolve))
      await session.send('Tracing.end')
      await complete
    }
    assert.ok(bytes > 0, 'No GPU allocation counter')
    return mib(bytes)
  } finally {
    session.off('Tracing.dataCollected', collect)
  }
}

async function systemGraphics() {
  if (process.platform !== 'darwin') return null
  const { stdout } = await run('/usr/sbin/ioreg', ['-r', '-c', 'IOAccelerator', '-l'], {
    maxBuffer: 8 * 1024 * 1024,
  })
  const match = stdout.match(/"In use system memory"=(\d+)/)
  return match ? mib(Number(match[1])) : null
}

async function memory(session) {
  const { processInfo } = await session.send('SystemInfo.getProcessInfo')
  const gpu = processInfo.find((p) => p.type.toLowerCase() === 'gpu')
  assert.ok(gpu, 'Missing GPU process')
  const pids = processInfo.map((p) => p.id).join(',')
  const { stdout } = await run('ps', ['-o', 'pid=,rss=', '-p', pids])
  const rows = stdout
    .trim()
    .split('\n')
    .map((row) => row.trim().split(/\s+/).map(Number))
  const gpuRow = rows.find(([pid]) => pid === gpu.id)
  assert.ok(gpuRow && rows.every(([, rss]) => Number.isFinite(rss)))
  return {
    gpuPid: gpu.id,
    gpuAllocatedMiB: await gpuDump(session, gpu.id),
    gpuProcessRssMiB: mib(gpuRow[1] * 1024),
    chromeSumRssMiB: mib(rows.reduce((sum, [, rss]) => sum + rss, 0) * 1024),
    systemGraphicsMiB: await systemGraphics(),
  }
}

module.exports = { memory }
