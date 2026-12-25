// predict.py returns a shared point_times axis for the two vectors. Never truncate
// unequal arrays to a common length or move observations across a missing point.
function power(value) {
  if (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) {
    value = Number(value)
  }
  return Number.isFinite(value) ? value : null
}

function timestamp(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value)
  if (!match) return null
  const date = new Date(match[1])
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== match[1]) return null
  const key = Date.parse(match[2] ? value : value + 'Z')
  return Number.isFinite(key) ? key : null
}

function comparisonIssue(data, total, limit, times, actual) {
  if (!actual.length) return '尚未收到实测功率，请检查功率表。'
  if (!Number.isInteger(limit) || limit < 0 || limit > total ||
      (data.future_points != null && data.future_points !== total - limit)) {
    return '预测窗口与未来点数不一致，暂停误差计算。'
  }
  if (!limit) return '此段仅有未来预测，暂不计算误差。'
  if (actual.length !== total && actual.length !== limit) return '实测序列长度不符，无法确认对应时刻。'
  if (!Array.isArray(times) || times.length !== total) return '缺少共同时间轴，暂不计算误差。'
  const note = data.align_note || ''
  if (note.includes('按行号') || (data.excel_meta && !note.includes('已按首列时间对齐') && !note.includes('已按首列时间交集'))) {
    return '无法确认两表按时间对齐，请核对首列采集时间后重新预测。'
  }
  return ''
}

function evaluateForecast(data) {
  const predicted = Array.isArray(data.predicted_power) ? data.predicted_power.map(power) : []
  const total = predicted.length
  const raw = Array.isArray(data.real_power) ? data.real_power : []
  const times = data.point_times || data.pointTimes
  const limit = data.compare_length ?? (total - (data.future_points ?? 0))
  const note = comparisonIssue(data, total, limit, times, raw)
  const actual = Array(total).fill(null)
  const errors = Array(total).fill(null)
  const result = { predicted, actual, errors, count: 0, peak: null, mae: null, rmse: null, limit: null, note }
  if (note) return result
  result.limit = limit
  const keys = times.slice(0, limit).map(timestamp)
  const counts = new Map()
  for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1)
  let absolute = 0
  let squares = 0
  keys.forEach((key, index) => {
    if (key == null || counts.get(key) !== 1) return
    actual[index] = power(raw[index])
    if (predicted[index] == null || actual[index] == null) return
    const error = predicted[index] - actual[index]
    if (!Number.isFinite(error * error)) return
    errors[index] = error
    result.count++
    absolute += Math.abs(error)
    squares += error * error
    if (result.peak == null || Math.abs(error) > Math.abs(errors[result.peak])) result.peak = index
  })
  if (result.count) {
    result.mae = absolute / result.count
    result.rmse = Math.sqrt(squares / result.count)
  }
  if (result.count < limit) {
    result.note = '已排除 ' + (limit - result.count) + ' 个缺测、数值无效或时刻异常的点。'
  }
  return result
}

module.exports = { evaluateForecast }
