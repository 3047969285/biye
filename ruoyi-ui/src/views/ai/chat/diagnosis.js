const limit = 5
const sources = [
  {
    key: 'alertRecord', label: '告警', prefix: 'A', id: 'alertId', time: 'triggeredTime',
    statuses: ['已触发', '已解决', '已确认'],
    detail: row => /^[1-9]$/.test(String(row.alertLevel)) ? '级别 ' + row.alertLevel : ''
  },
  {
    key: 'faultRecord', label: '故障', prefix: 'F', id: 'faultId', time: 'detectedTime',
    statuses: ['待处理', '已解决', '处理中'],
    detail: row => labelFor(['紧急', '严重', '一般', '轻微'], row.faultLevel)
  },
  {
    key: 'maintenanceRecord', label: '维护', prefix: 'M', id: 'recordId', time: 'maintenanceDate',
    statuses: ['已完成', '安排中', '进行中', '已取消'],
    detail: row => labelFor(['预防性', '纠正性', '预测性', '紧急'], row.maintenanceType)
  }
]

function labelFor(labels, value) {
  return /^[1-9]$/.test(String(value)) ? labels[Number(value) - 1] : ''
}

function summarize(source, row, index) {
  const date = row[source.time]
  const status = labelFor(source.statuses, row.status) || '状态未知'
  return {
    ref: source.prefix + (index + 1),
    id: row[source.id],
    time: typeof date === 'string' ? date : '',
    fact: [source.detail(row), status].filter(Boolean).join(' · ')
  }
}

async function readGroup(source, id, api, can) {
  const group = { label: source.label, records: [], note: '无查看权限' }
  if (!can('equipment:' + source.key + ':list')) return group
  try {
    const result = await api[source.key]({ deviceId: id, pageNum: 1, pageSize: limit })
    const { rows, total } = result
    if (result.code !== 200 || !Array.isArray(rows) || !Number.isSafeInteger(total) || total < rows.length) {
      return { ...group, note: '响应异常' }
    }
    const sample = rows.slice(0, limit)
    if (sample.some(row => !row || row.deviceId !== id || !/^\d+$/.test(String(row[source.id])))) {
      return { ...group, note: '记录归属或编号异常' }
    }
    const records = sample.map((row, index) => summarize(source, row, index))
    return { ...group, records, note: total ? '展示 ' + records.length + ' / ' + total + ' 条' : '暂无记录' }
  } catch {
    return { ...group, note: '读取失败' }
  }
}

async function loadDiagnosis(id, api, can, current) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return { error: '设备编号无效' }
  if (!can('ai:chat:list') || !can('equipment:device:query')) return { error: '无设备诊断查看权限' }
  const error = '无法核实设备信息，请检查设备和访问权限'
  try {
    const response = await api.getDevice(id)
    if (!current() || response.code !== 200 || !response.data || response.data.deviceId !== id) return { error }
    const groups = await Promise.all(sources.map(source => readGroup(source, id, api, can)))
    return { name: response.data.deviceName || id, groups }
  } catch {
    return { error }
  }
}

function makeDraft(groups) {
  if (!groups.some(group => group.records.length)) return ''
  const evidence = groups.map(group => {
    const facts = group.records.map(row => row.ref + ' ' + row.fact)
    return group.label + '（' + group.note + '）' + facts.join('，')
  })
  return [
    '请评估同一设备的运维记录。每类仅取列表前 5 条，顺序不代表发生顺序，未提供时间和原因。',
    ...evidence,
    '按编号引用证据，区分已知事实、待验证假设和缺失信息。列出优先核实项，避免推断因果或给出现场操作指令。'
  ].join('\n')
}

module.exports = { loadDiagnosis, makeDraft }
