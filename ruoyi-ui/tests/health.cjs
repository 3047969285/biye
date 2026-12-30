const { test } = require('node:test')
const assert = require('node:assert/strict')
const { healthIndex } = require('../src/gridAtlas/health.js')
test('告警健康分按设备去重，断线、退役和未知等级不报满分', () => {
  const devices = [1, 2, 3, 4].map((status) => ({ deviceId: String(status), status }))
  const one = { deviceId: '1', alertId: 12, alertLevel: 3 }
  const rows = [
    one,
    one,
    { deviceId: '1', alertId: 14, alertLevel: 2 },
    { deviceId: '2', alertId: 15, alertLevel: null }
  ]
  const scores = healthIndex(devices, rows)
  assert.equal(scores.get('1'), 35)
  assert.equal(scores.get('2'), undefined)
  assert.equal(scores.get('4'), undefined)
  assert.equal(healthIndex(devices, null).size, 0)
  assert.equal(healthIndex(devices, []).get('1'), 100)
})
