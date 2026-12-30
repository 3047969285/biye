const { shapes } = require('./region')
const { catalogue, modelOf } = require('./catalogue')

function unique(values, message) {
  const matches = [...new Set(values.filter(Boolean))]
  if (matches.length > 1) throw Error(message)
  return matches[0]
}

function scopeFor(a, text, modelIds) {
  const region = unique(shapes.filter(s => s.label && text.includes(s.label)).map(s => s.name), '请一次选择一个省份')
  const city = unique(a.records.map(r => r.city).filter(c => c && text.includes(c.replace(/市$/, ''))), '请指定一个城市')
  const site = unique(a.records.map(r => r.site).filter(s => s && text.includes(s)), '请指定一个场站')
  if (!site && /[\u4e00-\u9fa5]{2,}变电站/.test(text) && !/(这个|当前|该|对应|所在|进入|打开)变电站/.test(text))
    throw Error('未找到指定场站')
  if (!city && /[\u4e00-\u9fa5]{2}市/.test(text) && !/城市|省市/.test(text)) throw Error('未找到指定城市')
  const explicit = region || city || site || /全网|全国/.test(text)
  const modelSet = modelIds && new Set(modelIds)
  let rows = modelSet ? a.records.filter(r => modelSet.has(r.d.deviceId)) : a.records
  const filter = {
    region: explicit ? region : a.filterKey, city: explicit ? city : a.city, site: explicit ? site : a.site
  }
  const direct = rows.filter(({ d }) => [d.deviceName, d.deviceNo, d.deviceId, d.model, d.deviceModel]
    .some(v => v && text.includes(String(v))))
  if ((direct.length || modelSet) && !explicit) Object.assign(filter, { region: '', city: '', site: '' })
  const code = text.match(/\bDEV-[a-z0-9-]+/i)?.[0]
  if (code && !direct.some(r => r.d.deviceNo === code)) throw Error('未找到指定设备编号')
  if (!modelSet && !direct.length && /[a-z]{2,}\d+[-/][a-z0-9/-]+/i.test(text)) throw Error('未找到指定设备型号')
  const kind = unique(catalogue.filter(entry => entry[2].test(text.replace('风力发电机', '风机')))
    .map(entry => entry[0]), '请一次指定一种设备')
  rows = (direct.length ? direct : rows).filter(r => (!filter.region || filter.region === (r.region || 'unknown')) &&
    (!filter.city || filter.city === r.city) && (!filter.site || filter.site === r.site) && (!kind || modelOf(r.d) === kind))
  if (city || site) {
    filter.region = region || unique(rows.map(r => r.region), '同名地点，请补充省份')
    if (site) filter.city = city || unique(rows.map(r => r.city), '同名场站，请补充城市')
  }
  const ids = new Set(rows.map(r => r.d.deviceId))
  const alertId = unique([...text.matchAll(/(?:告警\s*#?|#)\s*(\d+)/g)].map(m => m[1]), '请一次指定一条告警')
  const keyword = !alertId && text.match(/高压套管|低压套管|套管|绕组|振动|温度|油温|过热|电压|电流|风速|轴承/)?.[0]
  const events = a.events.filter(e => ids.has(e.d.deviceId) && (!alertId || String(e.alert.alertId) === alertId) &&
    (!keyword || (e.alert.alertType + ' ' + e.alert.alertMessage).includes(keyword)))
  return { rows, filter, events, explicit, named: !!(direct.length || modelSet || kind), alertId }
}

function ranked(events, scores, byHealth = false) {
  const score = e => scores.get(String(e.d.deviceId)) ?? 101
  return events.slice().sort((x, y) => {
    const severity = Number(y.alert.alertLevel) - Number(x.alert.alertLevel)
    const health = score(x) - score(y)
    return (byHealth ? health || severity : severity || health) ||
      String(y.alert.triggeredTime || '').localeCompare(String(x.alert.triggeredTime || '')) ||
      Number(y.alert.alertId) - Number(x.alert.alertId)
  })
}

function selectAlert(a, scope, text) {
  if (!a.monitor || a.delayed || !a.fleet) throw Error('告警不可用，请核对权限或等待同步')
  let events = scope.events
  if (scope.alertId && !scope.explicit && !scope.named)
    events = a.events.filter(e => String(e.alert.alertId) === scope.alertId)
  const highest = /最严重|最高|最危险|最低|第一|最紧急|最差/.test(text)
  if (!highest && !scope.explicit && !scope.named && !scope.alertId && a.expanded && a.bound) {
    events = events.filter(e => e.d === a.device && (a.focusedId == null || a.focusedId === e.alert.alertId))
  }
  if (!events.length) throw Error('当前范围内没有匹配的未关闭告警')
  if (events.length > 1 && !highest) throw Error('有多条匹配告警，请指定告警编号或说“最严重的”')
  return ranked(events, a.scores, /健康|风险最高/.test(text))[0]
}

function partIndex(parts, text, linked) {
  const compact = s => s.replace(/\s/g, '')
  const exact = parts.filter(p => p.name && compact(text).includes(compact(p.name)))
  const term = !exact.length && text.match(/高压套管|低压套管|套管|铁芯|绕组|油箱|风扇|叶片|转子|散热器|轴承|绝缘子|母线/)?.[0]
  const candidates = exact.length ? exact : term ? parts.filter(p => p.name?.includes(term)) : []
  if (candidates.length > 1 && linked && candidates.includes(linked)) return parts.indexOf(linked)
  if (candidates.length > 1) throw Error('零件不唯一，请指定完整名称')
  if (term && !candidates.length) throw Error('该模型未找到指定零件')
  return parts.indexOf(candidates[0])
}

function newAlerts(events, old) {
  const known = new Map((old || []).map(r => [r.alertId, Number(r.alertLevel)]))
  return events.filter(e => (known.get(e.alert.alertId) || 0) < Number(e.alert.alertLevel))
}

module.exports = { newAlerts, scopeFor, ranked, selectAlert, partIndex }
