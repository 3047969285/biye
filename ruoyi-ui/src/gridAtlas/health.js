// 告警维度的展示分。未知数据不参与评分，已停用、报废设备不参与排名。
export function healthIndex(devices, alerts) {
  const scores = new Map()
  if (!Array.isArray(alerts)) return scores
  for (const d of devices) {
    if ([1, 3].includes(Number(d.status))) scores.set(String(d.deviceId), 100)
  }
  const seen = new Set()
  for (const row of alerts) {
    const key = String(row.deviceId)
    if (!scores.has(key) || seen.has(row.alertId)) continue
    seen.add(row.alertId)
    const cost = [0, 10, 25, 40][Number(row.alertLevel)]
    if (!cost || row.alertId == null) scores.delete(key)
    else scores.set(key, Math.max(0, scores.get(key) - cost))
  }
  return scores
}
