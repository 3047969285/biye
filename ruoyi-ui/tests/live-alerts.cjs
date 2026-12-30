const { test } = require('node:test')
const assert = require('node:assert/strict')
const { subscribeAlerts, joinAlerts } = require('../src/gridAtlas/live.js')
const { corridors, circuitOf } = require('../src/gridAtlas/network.js')

test('同名站、多个告警及双路同时异常按设备关联，已移出台账的设备不显示', () => {
  const records = ['青岛市', '济南市'].map((city, i) => ({ city, site: '春风变电站', d: { deviceId: 'D' + i } }))
  const alerts = [
    { deviceId: 'D1', alertType: 'Ⅰ路异常' },
    { deviceId: 'D1', alertType: 'Ⅱ路异常' },
    { deviceId: 'D2' }
  ]
  const rows = joinAlerts(alerts, records)
  assert.deepEqual(
    rows.map((e) => e.city),
    ['济南市', '济南市']
  )
  assert.equal(
    rows.reduce((mask, e) => mask | circuitOf(e.alert), 0),
    3
  )
  const areas = ['甲', '乙', '丙'].map((name, i) => ({ name, point: [i, i] }))
  const links = corridors(areas, { 甲: 2, 乙: 1, 丙: 2 }, new Set(['乙', '甲']))
  assert.equal(links.filter((l) => l.alarm).length, 2)
})

test('刷新合并并发变更，断线重连、休眠恢复、失败重试及销毁不回写', async (t) => {
  const handlers = new Set()
  const socket = { addHandler: (fn) => handlers.add(fn), removeHandler: (fn) => handlers.delete(fn) }
  const notify = (type) => handlers.forEach((fn) => fn({ type }))
  const timers = new Map()
  let id = 0
  let visibility
  global.document = {
    hidden: false,
    addEventListener: (_, fn) => {
      visibility = fn
    },
    removeEventListener: () => {
      visibility = null
    }
  }
  t.after(() => {
    delete global.document
  })
  t.mock.method(global, 'setTimeout', (fn, ms) => {
    timers.set(++id, { fn, ms })
    return id
  })
  t.mock.method(global, 'clearTimeout', (key) => timers.delete(key))
  const tick = (ms) => {
    assert.equal(timers.size, 1)
    const [key, entry] = timers.entries().next().value
    assert.equal(entry.ms, ms)
    timers.delete(key)
    return entry.fn()
  }
  const pending = [],
    updates = []
  const stop = subscribeAlerts(
    socket,
    () => new Promise((resolve) => pending.push(resolve)),
    (rows, offline) => updates.push([rows, offline])
  )
  const ok = { code: 200, data: [{ deviceId: 'A', alertId: 1, status: 3 }] }
  for (let i = 0; i < 80; i++) notify('alerts_changed')
  assert.equal(pending.length, 1)
  pending.shift()(ok)
  await Promise.resolve()
  let next = tick(150)
  pending.shift()(ok)
  await next
  assert.equal(updates.length, 1)
  document.hidden = true
  visibility()
  assert.equal(timers.size, 0)
  document.hidden = false
  visibility()
  next = tick(0)
  pending.shift()({ code: 403 })
  await next
  assert.deepEqual(updates.at(-1), [null, true])
  notify('socket_ready')
  next = tick(100)
  pending.shift()({ code: 200, data: [] })
  await next
  assert.deepEqual(updates.at(-1), [[], false])
  next = tick(15000)
  stop()
  pending.shift()(ok)
  await next
  assert.equal(handlers.size + timers.size, 0)
  assert.equal(visibility, null)
  assert.equal(updates.length, 3)
})

test('有功潮流依采样正负定向，过期、未来、无功率和零功率不流动', () => {
  const { measuredLinks, visibleLinks } = require('../src/gridAtlas/network.js')
  const areas = [{name:'甲'}, {name:'乙'}]
  const records = areas.map((a,i) => ({d:{deviceId:String(i)},region:a.name,city:a.name}))
  const line = {upstream:'0',downstream:'1',mw:-4,rated:5,age:1000,alarm:1}
  const read = (patch={}, elapsed=0) => measuredLinks(areas,records,[{...line,...patch}],'',elapsed)[0]
  assert.equal(read().reverse,true)
  assert.equal(read().alarm,true)
  assert.ok(read().seconds < read({mw:1}).seconds)
  assert.equal(read({mw:1}).reverse,false)
  for (const invalid of [{age:-1},{age:null},{mw:null},{mw:0},{rated:0},{age:90000}]) {
    assert.equal(read(invalid).active,false)
  }
  assert.equal(read({},89000).alarm,false)
  assert.equal(read({downstream:'0'}),undefined)
  assert.equal(measuredLinks(areas,records,[line],'甲',0).length,0)
  const many = Array(500).fill({...line, age:null}).concat(line)
  const result = visibleLinks(measuredLinks(areas,records,many,'',0))
  assert.equal(result.length,7)
  assert.equal(result.at(-1).alarm,true)
  assert.equal(new Set(result.map(r => r.lane)).size,7)
})

test('线路快照跨过第500条，合并后发布，卸载后丢弃迟到响应', async t => {
  const { lineFeed } = require('../src/gridAtlas/lineFeed.js')
  const old = global.document
  global.document = { hidden:false, addEventListener(){}, removeEventListener(){} }
  t.after(() => { global.document = old })
  const seen = []
  const stop = lineFeed(async page => ({ data: page === 1 ? Array(500).fill({}) : [{ mw: 7 }] }), x => seen.push(x))
  await new Promise(resolve => setImmediate(resolve))
  stop()
  assert.equal(seen.length,1)
  assert.equal(seen[0].lines.length,501)
  assert.equal(seen[0].lines[500].mw,7)
  const cancel = lineFeed(async () => ({data:[]}), x => seen.push(x))
  cancel()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(seen.length,1)
})
