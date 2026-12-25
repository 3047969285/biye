export const routes = {
  alert: '/data-acquisition/alert-record',
  fault: '/data-acquisition/fault-record',
  maintenance: '/data-acquisition/maintenance-record'
}

export const states = {
  alert: { 1: '已触发', 2: '已解决', 3: '已确认' },
  fault: { 1: '待处理', 2: '已解决', 3: '处理中' },
  maintenance: { 1: '已完成', 2: '安排中', 3: '进行中', 4: '已取消' }
}

// 记录主键来自后端，避免以设备名称、描述或相近的时间猜测关联关系。
export function reference(kind, source) {
  const id = source[kind + 'Id']
  if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) throw new Error('无效记录编号')
  if (kind !== 'alert' && kind !== 'fault') throw new Error('无效记录类别')
  return '[运维来源:' + (kind === 'alert' ? '告警' : '故障') + '#' + id + ']'
}

export function originOf(remark) {
  const match = /^\[运维来源:(告警|故障)#([1-9]\d*)\](?:\n|$)/.exec(remark || '')
  return match ? { kind: match[1] === '告警' ? 'alert' : 'fault', id: match[2], label: match[1] + ' #' + match[2] } : null
}

export function related(kind, source, rows) {
  if (!Array.isArray(rows) || !source.deviceId) throw new Error('无法核对同设备关联记录')
  const marker = reference(kind, source)
  return rows.filter(row => row.deviceId === source.deviceId && String(row.remark || '').split('\n')[0] === marker)
}

export function mayCreate(kind, source, links) {
  if (!source || !source.deviceId) return false
  if (kind === 'alert') return source.status === 3 && links.length === 0
  return kind === 'fault' && [1, 3].includes(source.status) && links.every(row => row.status === 4)
}

export function draftFor(kind, source, form) {
  const text = String(form.description || '').trim()
  if (!text || !form.date) throw new Error('请填写时间和说明')
  const data = { deviceId: source.deviceId, remark: reference(kind, source) }
  if (kind === 'fault') {
    return { ...data, maintenanceDate: form.date, description: text, maintenanceType: 2, status: 2 }
  }
  const faultCode = String(form.code || '').trim()
  if (!faultCode || faultCode.length > 20) throw new Error('故障代码须为 1 至 20 个字符')
  return { ...data, detectedTime: form.date, faultCode, faultDescription: text, status: 1 }
}

export function resolutionError(kind, form) {
  const start = kind === 'alert' ? form.triggeredTime : form.detectedTime
  if (kind === 'maintenance') {
    if (!form.maintenanceDate) return '请填写维护日期'
    if (form.status === 1 && (!String(form.performedBy || '').trim() || !String(form.description || '').trim())) {
      return '完成维护前请填写执行人员和维护描述'
    }
    return ''
  }
  if (!start) return kind === 'alert' ? '请填写告警时间' : '请填写故障发现时间'
  if (form.status !== 2) return form.resolvedTime ? '已有解决时间，请核实解决状态' : ''
  if (!form.resolvedTime || !String(form.resolutionNotes || '').trim()) return '解决前请填写解决时间和处理说明'
  if (String(form.resolvedTime) < String(start)) return '解决时间不能早于发生时间'
  return ''
}
