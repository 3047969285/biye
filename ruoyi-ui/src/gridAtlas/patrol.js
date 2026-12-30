const required = ['ai:chat:list', 'equipment:device:list', 'equipment:device:query',
  'equipment:alertRecord:list', 'equipment:status:list', 'equipment:deviceRule:list',
  'equipment:faultRecord:list', 'equipment:maintenanceRecord:list']

function fresh(clock) {
  return !!clock?.checked && Number.isFinite(clock.age) && clock.age >= 0 && clock.age <= 90
}

// WebSocket 只提供失效信号。合并突发消息，断网或隐藏后仍可通过下一次读取恢复。
function watchPatrol(socket, read, publish, page) {
  let stopped = false
  let busy = false
  let pending = false
  let timer
  function schedule(delay) {
    clearTimeout(timer)
    if (!stopped && !document.hidden) timer = setTimeout(refresh, delay)
  }
  async function refresh() {
    if (stopped || document.hidden) return
    if (busy) {
      pending = true
      return
    }
    busy = true
    const requested = page()
    try {
      const response = await read(requested)
      if (!stopped && requested === page()) publish(response.data)
    } catch {
      if (!stopped) publish(null)
    } finally {
      busy = false
      schedule(pending ? 100 : 30000)
      pending = false
    }
  }
  function notify(data) {
    if (data?.type === 'socket_ready' || data?.type === 'patrol_changed') schedule(250)
  }
  function visible() { schedule(0) }
  socket.addHandler(notify)
  document.addEventListener('visibilitychange', visible)
  schedule(0)
  return {
    refresh,
    dispose() {
      stopped = true
      clearTimeout(timer)
      socket.removeHandler(notify)
      document.removeEventListener('visibilitychange', visible)
    }
  }
}
module.exports = { required, fresh, watchPatrol }

function patrolReport(day) {
  return [
    '全网巡检日报 · ' + day.day,
    '快照时间 ' + day.generatedAt + '　累计巡检 ' + day.scans + ' 轮',
    '监测设备 ' + day.devices + ' 台　可预测 ' + day.estimated + ' 台',
    '当日新增巡检事件 ' + day.opened + ' 条',
    '快照未关闭告警 ' + day.alerts + ' 条　紧急 ' + day.urgent + ' 条　趋势预警 ' + day.forecasts + ' 条',
    '按维护日期归档 ' + day.repairs + ' 条　快照时已完成 ' + day.finished + ' 条',
    '', '重点风险（按等级取前十项）', day.highlights || '本次快照暂无风险详情',
    '', '趋势预警不是已发生故障。同站和线路时间关联不证明因果。'
  ].join('\n')
}
module.exports.patrolReport = patrolReport
