const test = require('node:test')
const assert = require('node:assert/strict')
const { periodReport, businessTime, reportText } = require('../src/views/operations/report')
const input = { alert: [
  { triggeredTime: '2024-02-29 23:59:55', status: 2, alertId: 19 },
  { triggeredTime: '2024-03-01 00:00:00', status: 1 }, { triggeredTime: '2024-02-31' }
], maintenance: [{ maintenanceDate: '2024-02-29', status: 1 }] }
test('闰月与缺失分项', () => {
  const r=periodReport(input, '2024-02')
  assert.equal(r.bins.length,29)
  assert.deepEqual(r.bins[28].counts,[1,0,1])
  assert.equal(r.totals[0].completed,1)
  assert.equal(r.totals[0].excluded,1)
  assert.equal(r.totals[1].available,false)
  assert.equal(r.totals[2].count,1)
})
test('日报剔除跨日记录，无时刻的维护不强放零点',()=>{
  const r=periodReport(input,'2024-02-29')
  assert.equal(r.events.length,2)
  assert.deepEqual(r.bins[23].counts,[1,0,0])
  assert.equal(r.totals[2].untimed,1)
  assert.equal(businessTime('2024-02-29T16:00:00Z'),'2024-03-01 00:00:00')
  assert.equal(businessTime(null),null)
  const txt=reportText({deviceNo:'A'},'2024-02-29',r,{alert:{2:'已解决'},maintenance:{1:'已完成'}},'test')
  assert.match(txt,/故障  数据不可用/)
  assert.match(txt,/19 .*已解决/)
  assert.doesNotMatch(txt,/2024-03-01/)
})
