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
  assert.equal(catalogue.length, 4)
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
