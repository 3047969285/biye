const { province } = require('./region')
const { businessTime } = require('../views/operations/report')

function locate(value) {
  const region = province(value)
  const raw = String(value || '')
    .replace(/^中国[\s/·-]*/, '')
    .trim()
  let rest = region
    ? raw.slice(
        raw.startsWith(region) ? region.length : region.replace(/(壮族|回族|维吾尔)?自治区$|特别行政区$|省$|市$/, '').length
      )
    : raw
  rest = rest.replace(/^[\s/·-]+/, '')
  const city = /^(北京市|天津市|上海市|重庆市)$/.test(region)
    ? region
    : (rest.match(/^([^/·\s]{1,12}?(?:市|自治州|地区|盟))/) || [])[1] || ''
  if (city && rest.startsWith(city)) rest = rest.slice(city.length)
  const site =
    (rest.replace(/^[\s/·-]+/, '').match(/^(.{1,36}?(?:变电站|发电厂|风电场|光伏电站|储能站|换流站|配电站))/) || [])[1] || ''
  return { region, city, site }
}

const fields = [
  ['temperature', '温度', '°C'],
  ['voltage', '电压', 'V'],
  ['current', '电流', 'A'],
  ['vibration', '振动', 'mm/s']
]
function reading(result, id) {
  const row = result && result.code === 200 && result.rows && result.rows[0]
  if (!row || String(row.deviceId) !== String(id) || !businessTime(row.timestamp)) return null
  const metrics = fields.map(([key, label, unit]) => {
    const value = row[key]
    const valid = typeof value === 'number' || (typeof value === 'string' && /^[-+]?\d+(\.\d+)?$/.test(value))
    return { label, unit, value: valid && Number.isFinite(Number(value)) ? String(value) : '—' }
  })
  return { time: businessTime(row.timestamp), metrics }
}

function namedPart(alert, parts) {
  if (!alert || ![1, 3].includes(Number(alert.status))) return -1
  const text = String(alert.alertType || '') + ' ' + String(alert.alertMessage || '')
  const matches = parts.filter((p) => text.includes(p.name))
  return matches.length === 1 ? parts.indexOf(matches[0]) : -1
}

module.exports = { locate, reading, namedPart }
