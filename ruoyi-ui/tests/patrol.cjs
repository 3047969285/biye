const test = require('node:test')
const assert = require('node:assert/strict')
const { fresh, patrolReport, watchPatrol } = require('../src/gridAtlas/patrol')
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

test('后台心跳缺失、未来时间和超时均不误报在线', () => {
  assert.equal(fresh(null), false)
  for (const age of [null, NaN, -1, 91]) assert.equal(fresh({ checked: 'time', age }), false)
  assert.equal(fresh({ checked: 'time', age: 90 }), true)
})

test('日报包含时点、风险详情及判断边界', () => {
  const text = patrolReport({ day:'2026-01-01', generatedAt:'2026-01-01 12:30', scans:12,
    devices:3, estimated:1, opened:2, alerts:1, forecasts:1, urgent:0, repairs:3, finished:2, highlights:'温度复核' })
  for (const key of ['12:30', '温度复核', '可预测 1 台', '已完成 2 条', '不证明因果']) assert.ok(text.includes(key))
})

test('通知合并、切页拒绝旧响应、隐藏暂停、恢复同步与卸载', async () => {
  const doc = global.document
  let visibility, notify, complete, count = 0, page = 1
  const seen = []
  global.document = { hidden:true, addEventListener(k,fn){ visibility=fn }, removeEventListener(){ visibility=null } }
  const socket = { addHandler(fn){ notify=fn }, removeHandler(){ notify=null } }
  const feed = watchPatrol(socket, p => {
    count++
    if (count === 1) return new Promise(resolve => { complete = resolve })
    return Promise.resolve({data:p})
  }, d => seen.push(d), () => page)
  try {
    await feed.refresh()
    assert.equal(count,0)
    document.hidden=false
    visibility()
    await pause(20)
    page=2
    await feed.refresh()
    complete({data:1})
    await pause(160)
    assert.deepEqual(seen,[2])
    for(let i=0;i<8;i++) notify({type:'patrol_changed'})
    await pause(330)
    assert.equal(count,3)
    assert.deepEqual(seen,[2,2])
  } finally {
    feed.dispose()
    global.document=doc
  }
  assert.equal(notify,null)
  assert.equal(visibility,null)
})
