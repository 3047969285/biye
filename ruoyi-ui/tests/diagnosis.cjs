const test = require('node:test')
const assert = require('node:assert/strict')
const { loadDiagnosis, makeDraft } = require('../src/views/ai/chat/diagnosis')

const id = 'DEV-123'
const allow = () => true
const getDevice = async () => ({ code: 200, data: { deviceId: id, deviceName: '本地名称' } })
const page = rows => ({ code: 200, rows, total: rows.length })

test('缺少设备或对话权限、非法参数均不请求设备信息', async () => {
  let calls = 0
  const api = { getDevice: () => calls++ }
  for (const value of [undefined, '', ['id'], '../other', 'a?b']) {
    assert.ok((await loadDiagnosis(value, api, allow, allow)).error)
  }
  for (const denied of ['ai:chat:list', 'equipment:device:query']) {
    assert.ok((await loadDiagnosis(id, api, key => key !== denied, allow)).error)
  }
  assert.equal(calls, 0)
})

test('详情错配或路由已切换，停止查询关联记录', async () => {
  let calls = 0
  const api = { getDevice, alertRecord: () => calls++ }
  assert.ok((await loadDiagnosis('another', api, allow, allow)).error)
  assert.ok((await loadDiagnosis(id, api, allow, () => false)).error)
  assert.equal(calls, 0)
})

test('各列表独立授权，部分失败保留已核实结果且不将未知当成零条', async () => {
  let deniedCalls = 0
  const api = {
    getDevice,
    alertRecord: async () => { throw new Error('内部错误') },
    faultRecord: async query => {
      assert.deepEqual(query, { deviceId: id, pageNum: 1, pageSize: 5 })
      return page([{ deviceId: id, faultId: 443, status: 1, faultLevel: '2' }])
    },
    maintenanceRecord: () => deniedCalls++
  }
  const { groups } = await loadDiagnosis(id, api, key => key !== 'equipment:maintenanceRecord:list', allow)
  assert.equal(deniedCalls, 0)
  assert.deepEqual(groups.map(group => group.note), ['读取失败', '展示 1 / 1 条', '无查看权限'])
  assert.match(makeDraft(groups), /F1 严重 · 待处理/)
})

test('错配记录、空列表、异常响应都不产生可发送的草稿', async () => {
  const api = {
    getDevice,
    alertRecord: () => page([{ deviceId: 'other', alertId: 123 }]),
    faultRecord: () => page([]),
    maintenanceRecord: () => ({ code: 403 })
  }
  const { groups } = await loadDiagnosis(id, api, allow, allow)
  assert.deepEqual(groups.map(group => group.note), ['记录归属或编号异常', '暂无记录', '响应异常'])
  assert.equal(makeDraft(groups), '')
})

test('列表采样有界，可本地核对编号与时间，草稿仅保留受控的状态和分类', async () => {
  const row = {
    deviceId: id, alertId: 8701, triggeredTime: '2026-06-01', alertMessage: '原始备注',
    maintenanceType: 2, recordId: 9989, performedBy: '经办人', status: 1
  }
  const api = {
    getDevice,
    alertRecord: () => page(Array.from({ length: 6 }, (_, index) => ({ ...row, alertId: row.alertId + index }))),
    faultRecord: () => page([{ ...row, faultId: 9001, faultLevel: '外部内容' }]),
    maintenanceRecord: () => page([row])
  }
  const { groups } = await loadDiagnosis(id, api, allow, allow)
  const draft = makeDraft(groups)
  assert.equal(groups[0].records[0].id, 8701)
  assert.equal(groups[0].records[0].time, '2026-06-01')
  assert.equal(groups[0].records.length, 5)
  assert.match(draft, /A5 已触发/)
  assert.match(draft, /M1 纠正性 · 已完成/)
  assert.doesNotMatch(draft, /本地名称|DEV-123|8701|9989|9001|2026|经办人|原始备注|外部内容|A6/)
})
