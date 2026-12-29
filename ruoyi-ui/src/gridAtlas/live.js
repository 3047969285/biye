// WebSocket 只负责通知。告警详情始终从鉴权接口读取。
export function subscribeAlerts(socket, read, publish) {
  let stopped = false
  let pending = false
  let again = false
  let timer
  let failures = 0
  let previous
  function schedule(delay) {
    clearTimeout(timer)
    if (!stopped && !document.hidden) timer = setTimeout(refresh, delay)
  }
  async function refresh() {
    if (stopped || document.hidden) return
    if (pending) {
      again = true
      return
    }
    pending = true
    try {
      const result = await read()
      if (stopped) return
      const rows = result.data
      if (
        result.code !== 200 ||
        !Array.isArray(rows) ||
        rows.some((a) => !a || a.alertId == null || a.deviceId == null || ![1, 3].includes(Number(a.status)))
      )
        throw Error()
      const key = JSON.stringify(rows)
      if (previous !== key || failures) publish(Object.freeze(rows), false)
      previous = key
      failures = 0
    } catch {
      if (stopped) return
      failures++
      publish(null, true)
    } finally {
      pending = false
      schedule(failures ? Math.min(60000, 5000 * failures) : again ? 150 : 15000)
      again = false
    }
  }
  function receive(data) {
    if (data?.type !== 'alerts_changed' && data?.type !== 'socket_ready') return
    if (pending) again = true
    else if (!failures || data.type === 'socket_ready') schedule(100)
  }
  function visible() {
    schedule(0)
  }
  socket.addHandler(receive)
  document.addEventListener('visibilitychange', visible)
  refresh()
  return () => {
    stopped = true
    clearTimeout(timer)
    socket.removeHandler(receive)
    document.removeEventListener('visibilitychange', visible)
  }
}

export function joinAlerts(rows, records) {
  const index = new Map(records.map((record) => [String(record.d.deviceId), record]))
  const events = []
  for (const alert of rows || []) {
    const record = index.get(String(alert.deviceId))
    if (record) events.push({ ...record, alert })
  }
  return events
}
