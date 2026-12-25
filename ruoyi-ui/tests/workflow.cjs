// node --test tests/workflow.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const babel = require('@babel/core')

function readModule(file, imports = {}) {
  const location = path.join(__dirname, '../src/views/equipment/workflow', file)
  let source = fs.readFileSync(location, 'utf8')
  if (file.endsWith('.vue')) source = require('vue-template-compiler').parseComponent(source).script.content
  const result = babel.transformSync(source, {
    configFile: false,
    babelrc: false,
    plugins: [require('@babel/plugin-transform-modules-commonjs')]
  })
  const exports = {}
  new Function('exports', 'require', result.code)(exports, id => imports[id])
  return exports
}

const rules = readModule('rules.js')
const alert = { alertId: 124, deviceId: 'A', status: 3 }
const fault = { faultId: 54, deviceId: 'A', status: 1 }
const form = { date: '2025-01-01 10:10:00', code: 'W-04', description: '现场核查' }

test('登记和安排维护不继承严重度、不自动解决来源', () => {
  const data = rules.draftFor('alert', { ...alert, alertLevel: 3 }, form)
  assert.equal(data.status, 1)
  assert.equal(data.faultLevel, undefined)
  assert.equal(data.faultCode, 'W-04')
  assert.equal(rules.originOf(data.remark).id, '124')
  const plan = rules.draftFor('fault', fault, form)
  assert.equal(plan.maintenanceType, 2)
  assert.equal(plan.status, 2)
  assert.equal(rules.originOf(plan.remark).kind, 'fault')
  assert.equal(alert.status, 3)
  assert.equal(fault.status, 1)
})

test('匹配设备与来源编号，忽略相似编号和普通备注', () => {
  const remark = rules.reference('alert', alert)
  const item = { deviceId: 'A', remark }
  assert.deepEqual(rules.related('alert', alert, [
    item, { ...item, deviceId: 'B' }, { ...item, remark: remark + '0' },
    { ...item, remark: '说明' + remark }, { ...item, remark: remark.replace('124', '1240') }
  ]), [item])
  assert.throws(() => rules.related('alert', alert, null))
  assert.throws(() => rules.reference('alert', { alertId: '1/x' }))
})

test('已解决或未确认禁止转单；已有维护仅全部取消后允许重排', () => {
  for (const status of [1, 2]) assert.equal(rules.mayCreate('alert', { ...alert, status }, []), false)
  assert.equal(rules.mayCreate('alert', alert, [fault]), false)
  assert.equal(rules.mayCreate('fault', fault, [{ status: 1 }, { status: 4 }]), false)
  assert.equal(rules.mayCreate('fault', fault, [{ status: 4 }]), true)
  assert.equal(rules.mayCreate('fault', { ...fault, status: 2 }, []), false)
  assert.throws(() => rules.draftFor('alert', alert, { ...form, code: '  ' }))
  assert.throws(() => rules.draftFor('fault', fault, { ...form, date: '' }))
})

test('解决前核验时间和处理说明，维护完成必须填写执行人和描述', () => {
  const data = { status: 2, triggeredTime: form.date, resolvedTime: '2025-01-01 10:15:00', resolutionNotes: '已复测' }
  assert.equal(rules.resolutionError('alert', data), '')
  assert.ok(rules.resolutionError('alert', { ...data, resolutionNotes: ' ' }))
  assert.ok(rules.resolutionError('fault', { ...data, detectedTime: '2025-01-01 11:00:00' }))
  assert.ok(rules.resolutionError('maintenance', { status: 1, maintenanceDate: form.date }))
})

function harness(api) {
  const config = readModule('RecordTransfer.vue', {
    './rules': rules,
    '@/utils/permission': { checkPermi: () => true },
    '@/api/equipment/alertRecord': { getAlertRecord: async () => ({ data: alert }) },
    '@/api/equipment/faultRecord': api
  }).default
  const page = {
    ...config.data(), ...config.methods, source: alert, row: alert, kind: 'alert', form,
    $emit() {}, $modal: { msgWarning() {}, msgSuccess() {} }
  }
  for (const [key, get] of Object.entries(config.computed)) Object.defineProperty(page, key, { get })
  return page
}

test('提交前再次查询发现已有登记则取消写入', async () => {
  let writes = 0
  const page = harness({
    listFaultRecordByDeviceId: async () => ({ data: [rules.draftFor('alert', alert, form)] }),
    addFaultRecord: async () => { writes++ }
  })
  await page.submit()
  assert.equal(writes, 0)
  assert.equal(page.links.length, 1)
})

test('双击仅提交一次，写入后以实际回查的故障记录为准', async () => {
  const rows = []
  const page = harness({
    listFaultRecordByDeviceId: async () => ({ data: rows }),
    addFaultRecord: async data => { rows.push({ ...data, faultId: 98 }) }
  })
  await Promise.all([page.submit(), page.submit()])
  assert.equal(rows.length, 1)
  assert.equal(page.links[0].faultId, 98)
  assert.equal(page.creatable, false)
})

test('权限不足或回查失败时不允许重复登记', async () => {
  let writes = 0
  const page = harness({
    listFaultRecordByDeviceId: async () => ({ data: [] }),
    addFaultRecord: async () => { writes++ }
  })
  page.permitted = () => false
  await page.submit()
  assert.equal(writes, 0)
  page.permitted = () => true
  await page.submit()
  assert.ok(page.error)
  await page.submit()
  assert.equal(writes, 1)
})

test('告警确认仅提交主键和状态，拦截无权限、重复点击及已变化的记录', async () => {
  let allowed = false
  let server = { ...alert, status: 1 }
  const trigger = { ...server }
  const writes = []
  const mixin = readModule('recordPage.js', {
    './rules': rules,
    '@/utils/permission': { checkPermi: () => allowed },
    '@/api/equipment/alertRecord': {
      getAlertRecord: async () => ({ data: server }),
      updateAlertRecord: async data => writes.push(data)
    }
  }).default('alert')
  const page = {
    ...mixin.data(), ...mixin.methods,
    $modal: { confirm: async () => {}, msgWarning() {}, msgSuccess() {} },
    getList() {}, queryParams: { status: 1, pageNum: 9 }
  }
  page.applyDeviceLink({ query: { deviceId: 'A' } })
  assert.deepEqual(page.queryParams, { deviceId: 'A', pageNum: 1, status: null })
  await page.confirmAlert(trigger)
  assert.equal(writes.length, 0)
  allowed = true
  await Promise.all([page.confirmAlert(trigger), page.confirmAlert(trigger)])
  assert.deepEqual(writes, [{ alertId: 124, status: 3 }])
  server = { ...alert, status: 2 }
  await page.confirmAlert(trigger)
  assert.equal(writes.length, 1)
})
