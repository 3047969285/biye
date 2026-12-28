const { test } = require('node:test')
const assert = require('node:assert/strict')
const { shapes, province } = require('../src/gridAtlas/region')
const { modelOf, catalogue } = require('../src/gridAtlas/catalogue')

test('每个有名称的省级区域均能识别，海域附图不作为设备分区', () => {
  assert.equal(shapes.filter((s) => s.name).length, 34)
  for (const { name, label, path, point } of shapes) {
    assert.ok(!path.includes('NaN') && path.startsWith('M') && point.every(Number.isFinite))
    if (!name) continue
    assert.equal(province(name + '变电站'), name)
    assert.equal(province(label + ' / 01'), name)
  }
})

test('不依据厂区、部门或相似地名臆造省份', () => {
  assert.equal(province('中国·山东省青岛市'), '山东省')
  assert.equal(province('广西壮族自治区南宁市'), '广西壮族自治区')
  for (const s of [null, '主厂房A区1层', '发电机房A区', '山东路', '北京路变电站', '']) assert.equal(province(s), '')
})

test('台账设备分类，风力发电机优先，未知类型保留空值', () => {
  assert.equal(catalogue.length, 12)
  for (const [name, type] of [
    ['主变压器1号', 'transformer'],
    ['配电柜', 'cabinet'],
    ['发电机', 'generator'],
    ['风力发电机', 'wind'],
    ['其他', null]
  ]) {
    assert.equal(modelOf({ deviceType: name }), type)
  }
  assert.equal(modelOf({ deviceName: '主变压器1号', deviceType: '配电柜' }), 'cabinet')
})

const { locate, reading, namedPart } = require('../src/gridAtlas/links')
test('位置层级不补造场站或城市', () => {
  assert.deepEqual(locate('山东省青岛市春风变电站 A 区'), { region: '山东省', city: '青岛市', site: '春风变电站' })
  assert.deepEqual(locate('主厂房A区'), { region: '', city: '', site: '' })
  assert.equal(locate('北京市/海淀变电站').site, '海淀变电站')
})
test('采样核对设备和时间，保留零值，缺失不补零', () => {
  const row = {
    deviceId: 'A',
    timestamp: '2026-12-25 10:20:35',
    temperature: '-2.5',
    voltage: null,
    current: 0,
    vibration: ' NaN'
  }
  const r = { code: 200, rows: [row] }
  assert.deepEqual(
    reading(r, 'A').metrics.map((m) => m.value),
    ['-2.5', '—', '0', '—']
  )
  assert.equal(reading(r, 'B'), null)
  row.timestamp = '2026-02-31'
  assert.equal(reading(r, 'A'), null)
})
test('告警文本只定位单一明确部件，已解决和歧义回到整机', () => {
  const parts = [{ name: '高压套管组' }, { name: '低压套管组' }]
  assert.equal(namedPart({ status: 1, alertType: '高压套管组温度' }, parts), 0)
  assert.equal(namedPart({ status: 3, alertMessage: '低压套管组' }, parts), 1)
  for (const alert of [
    { status: 2, alertType: '高压套管组' },
    { status: 1, alertType: '过热' },
    { status: 1, alertType: '低压套管组及高压套管组' }
  ]) {
    assert.equal(namedPart(alert, parts), -1)
  }
})

const { national, layers, division, standalone } = require('../src/gridAtlas/geography')
test('全国与各省的城市边界均能独立投影，直辖市等不请求缺失的下级图层', () => {
  assert.equal(national.length, shapes.length)
  assert.ok(!division(''))
  for (const area of national) {
    assert.ok(!area.path.includes('NaN'))
    if (!area.name || standalone.has(area.code)) continue
    assert.equal(division(area.name).properties.adcode, area.code)
    const children = require('../src/gridAtlas/cities/' + area.code + '.json')
    assert.ok(children.length)
    for (const child of layers(children)) {
      assert.equal(String(child.code).slice(0, 2), String(area.code).slice(0, 2))
      assert.ok(child.name && child.rings.length)
      assert.ok(child.point.every(Number.isFinite))
      assert.doesNotMatch(child.path, /NaN|Infinity/)
    }
    for (const f of children) assert.doesNotMatch(layers([f])[0].path, /NaN|Infinity/)
  }
})
