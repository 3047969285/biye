const test = require('node:test')
const assert = require('node:assert/strict')
const { scopeFor, selectAlert, partIndex, ranked, newAlerts } = require('../src/gridAtlas/commandScope')
const { weekOf, periodReport } = require('../src/views/operations/report')
const records = [
  { d: { deviceId: 'A', deviceName: '主变压器', deviceNo: 'DEV-001' }, region: '山东省', city: '青岛市', site: '联调变电站' },
  { d: { deviceId: 'B', deviceName: '配电柜' }, region: '江苏省', city: '南京市', site: '中心变电站' }
]
const events = records.map((r, i) => ({ ...r, alert: { alertId: 77+i, alertLevel: 2+i, alertType: i ? '过热' : '高压套管' } }))
const a = { records, events, fleet: events.map(e => e.alert), monitor: true, scores: new Map([['A', 10], ['B', 60]]) }
test('区域、站点和设备约束不外扩', () => {
  for (const q of ['山东', '青岛', '联调变电站', 'DEV-001', '主变']) {
    assert.deepEqual(scopeFor(a, q).rows, [records[0]])
  }
  assert.deepEqual(scopeFor(a, '陕西').events, [])
  for (const q of ['DEV-999', '不存在变电站', '青岛南京', '山东江苏']) assert.throws(() => scopeFor(a, q))
})
test('告警等级和健康分排序不同，不修改订阅顺序', () => {
  assert.equal(ranked(events, a.scores)[0].alert.alertId, 78)
  assert.equal(ranked(events, a.scores, true)[0].alert.alertId, 77)
  assert.equal(events[0].alert.alertId, 77)
  assert.deepEqual(newAlerts(events, a.fleet), [])
  assert.deepEqual(newAlerts(events, [{ alertId: 77, alertLevel: 1 }]), events)
})
test('告警歧义、过期和无权限时不默认选第一条', () => {
  const scope = scopeFor(a, '全网')
  assert.throws(() => selectAlert(a, scope, '安排维修'))
  assert.throws(() => selectAlert({ ...a, delayed: true }, scope, '最严重'))
  assert.throws(() => selectAlert({ ...a, monitor: false }, scope, '最严重'))
  assert.equal(selectAlert(a, scopeFor(a, '告警#77'), '定位').alert.alertId, 77)
  assert.equal(selectAlert(a, scopeFor(a, '高压套管'), '最严重').alert.alertId, 77)
})
test('同名部件不猜测，精确名称优先', () => {
  const parts = [{ name: '低压套管组' }, { name: '高压套管组' }]
  assert.equal(partIndex(parts, '查看高压套管'), 1)
  assert.throws(() => partIndex(parts, '套管'))
  assert.equal(partIndex(parts, '套管', parts[1]), 1)
  assert.throws(() => partIndex(parts, '看转子'))
})
test('跨年周报从周一到周日，时间按中国标准时间归档', () => {
  const period = weekOf('2025-01-01')
  assert.equal(period, '2024-12-30 ~ 2025-01-05')
  const report = periodReport({ alert: ['2024-12-29', '2024-12-30', '2025-01-05T15:59:59Z', '2025-01-05T16:00:00Z']
    .map(triggeredTime => ({ triggeredTime })) }, period)
  assert.deepEqual(report.bins.map(b => b.counts[0]), [1,0,0,0,0,0,1])
})
