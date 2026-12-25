const test = require('node:test')
const assert = require('node:assert/strict')
const { evaluateForecast } = require('../src/views/powerForecast/metrics')

function sample(overrides = {}) {
  return {
    predicted_power: [11, 16, 20],
    real_power: [10, 18, null],
    point_times: ['2025-01-01T10:00:00', '2025-01-01T10:15:00', '2025-01-01T10:30:00'],
    compare_length: 2,
    future_points: 1,
    align_note: '已按首列时间对齐',
    ...overrides
  }
}

test('uses only measured timestamps in the comparison window', () => {
  const result = evaluateForecast(sample({ real_power: [10, 18, 100] }))
  assert.deepEqual(result.errors, [1, -2, null])
  assert.deepEqual(result.actual, [10, 18, null])
  assert.equal(result.mae, 1.5)
  assert.equal(result.rmse, Math.sqrt(2.5))
  assert.equal(result.peak, 1)
  assert.equal(result.count, 2)
})

test('retains zero and skips blanks, invalid strings and non-finite measurements', () => {
  for (const value of ['', ' ', false, null, 'NR', '0x10', Infinity, NaN]) {
    const result = evaluateForecast(sample({ predicted_power: ['0', 11, 15], real_power: [0, value, null] }))
    assert.deepEqual(result.errors, [0, null, null])
    assert.equal(result.mae, 0)
    assert.equal(result.peak, 0)
  }
})

test('never guesses timestamp alignment from equal vector sizes', () => {
  for (const fields of [
    { point_times: null }, { point_times: ['2025-01-01T10:00:00'] },
    { real_power: [10] }, { compare_length: 3 }, { future_points: -1 },
    { align_note: '按行号对齐前 2 行' }, { align_note: '', excel_meta: {} }
  ]) {
    const result = evaluateForecast(sample(fields))
    assert.equal(result.count, 0)
    assert.equal(result.mae, null)
    assert.equal(result.rmse, null)
    assert.ok(result.note)
  }
})

test('excludes duplicate and invalid timestamps without shifting remaining measurements', () => {
  const duplicate = ['2025-01-01T10:00:00Z', '2025-01-01T11:00:00+01:00', null]
  assert.equal(evaluateForecast(sample({ point_times: duplicate })).count, 0)
  const result = evaluateForecast(sample({ point_times: ['2025-02-30T11:00:00', '2025-01-01T10:15:00', null] }))
  assert.deepEqual(result.errors, [null, -2, null])
  assert.equal(result.mae, 2)
})

test('handles empty and future-only results; accepts an explicitly bounded measured prefix', () => {
  assert.equal(evaluateForecast({}).count, 0)
  assert.equal(evaluateForecast(sample({ future_points: 3, compare_length: 0 })).count, 0)
  assert.equal(evaluateForecast(sample({ real_power: [10, 18] })).count, 2)
})
