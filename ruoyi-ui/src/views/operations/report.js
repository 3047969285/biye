// Use the business date as returned for local SQL timestamps. Absolute timestamps
// are converted to the same China Standard Time calendar as the operations UI.
const categories = [
  { key: 'alert', title: '告警', time: 'triggeredTime', field: 'alertType', id: 'alertId', closed: 2 },
  { key: 'fault', title: '故障', time: 'detectedTime', field: 'faultCode', id: 'faultId', closed: 2 },
  { key: 'maintenance', title: '维护', time: 'maintenanceDate', field: 'maintenanceType', id: 'recordId', closed: 1 }
]

function businessTime(value) {
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\d(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?)?$/.test(value)) {
    const date = new Date(value.slice(0, 10))
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value.slice(0, 10)) return null
    return value.replace('T', ' ').slice(0, 19)
  }
  if (typeof value !== 'number' && !(typeof value === 'string' && /T.*(Z|[+-]\d\d:\d\d)$/.test(value))) return null
  const d = new Date(new Date(value).getTime() + 28800000)
  return Number.isFinite(+d) ? d.toISOString().slice(0, 19).replace('T', ' ') : null
}

function periodReport(sources, period) {
  const weekly = period.includes(' ~ ')
  const monthly = period.length === 7
  const [year, month] = period.split('-').map(Number)
  const days = weekly ? 7 : monthly ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 24
  const bins = Array.from({ length: days }, (_, i) => ({ label: weekly
    ? new Date(Date.parse(period.slice(0, 10)) + i * 86400000).toISOString().slice(5, 10)
    : String(monthly ? i + 1 : i).padStart(2, '0'), counts: [0, 0, 0] }))
  const events = []
  const totals = categories.map((category, index) => {
    const rows = sources[category.key]
    if (!Array.isArray(rows)) return { ...category, available: false }
    let count = 0
    let completed = 0
    let excluded = 0
    let untimed = 0
    for (const row of rows) {
      const time = businessTime(row[category.time])
      if (!time) { excluded++; continue }
      const day = time.slice(0, 10)
      if (weekly ? day < period.slice(0, 10) || day > period.slice(-10) : !time.startsWith(period)) continue
      const bin = weekly ? (Date.parse(day) - Date.parse(period.slice(0, 10))) / 86400000 : monthly ? Number(time.slice(8, 10)) - 1 : Number(time.slice(11, 13))
      if (!weekly && !monthly && time.length === 10) untimed++
      else bins[bin].counts[index]++
      count++
      if (Number(row.status) === category.closed) completed++
      const label = category.key === 'maintenance'
        ? ['未知', '预防性', '纠正性', '预测性', '紧急'][row.maintenanceType] : row[category.field]
      events.push({ time, key: category.key, type: category.title, id: row[category.id], label: label || '未分类', status: row.status })
    }
    return { ...category, available: true, count, completed, excluded, untimed }
  })
  events.sort((a, b) => b.time.localeCompare(a.time))
  const max = bins.reduce((m, b) => Math.max(m, b.counts.reduce((n, v) => n + v, 0)), 0)
  return { totals, events, bins, max }
}

function reportText(device, period, report, states, generated) {
  const lines = [
    '设备运维' + (period.includes(' ~ ') ? '周报' : period.length === 7 ? '月报' : '日报') + '  ' + period,
    '设备  ' + (device.deviceName || '未命名') + '  /  ' + (device.deviceNo || device.deviceId),
    '位置  ' + (device.location || '未登记') + '    当前状态  ' + (device.statusName || '未知'),
    '数据读取时间  ' + generated, '',
    '按触发、发现及维护日期归档。解决及完成数取读取时状态，不代表期内结案数。'
  ]
  for (const t of report.totals) {
    const finish = t.key === 'maintenance' ? '完成' : '解决'
    lines.push(t.title + '  ' + (t.available
      ? t.count + ' 条，已' + finish + ' ' + t.completed + ' 条，日期无效未归期 ' + t.excluded + ' 条'
      : '数据不可用，未统计'))
  }
  lines.push('', '时间 / 类型 / 记录编号 / 分类 / 当前状态')
  for (const e of report.events) {
    lines.push([e.time, e.type, e.id ?? '—', String(e.label).replace(/[\r\n]+/g,' '), states[e.key][e.status] || '未知'].join(' / '))
  }
  return lines.join('\r\n')
}

function weekOf(day) {
  const date = new Date(day)
  const monday = +date - (date.getUTCDay() + 6) % 7 * 86400000
  return [monday, monday + 6 * 86400000].map(t => new Date(t).toISOString().slice(0, 10)).join(' ~ ')
}

module.exports = { weekOf, businessTime, periodReport, reportText, categories }
