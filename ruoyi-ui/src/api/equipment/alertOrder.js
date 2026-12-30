import request from '@/utils/request'

function endpoint(alert, action) {
  return '/equipment/alerts/' + encodeURIComponent(alert.alertId) + '/' + action
}

export function analyzeAlert(alert, part) {
  return request({
    url: endpoint(alert, 'diagnosis'),
    method: 'post',
    // 只读取诊断结果，允许失败后立即重试；写入工单仍使用默认防重提交。
    headers: { repeatSubmit: false },
    timeout: 30000,
    data: { deviceId: alert.deviceId, part }
  })
}

export function currentOrder(alert) {
  return request({
    url: endpoint(alert, 'order'),
    method: 'get',
    timeout: 9000,
    params: { deviceId: alert.deviceId }
  })
}

export function createOrder(alert, part, advice) {
  const summary = advice ? '可能原因 · ' + advice.cause + '\n核查建议 · ' + advice.plan : ''
  return request({
    url: endpoint(alert, 'order'),
    method: 'post',
    data: { deviceId: alert.deviceId, part, summary, confirm: Number(alert.status) === 1 }
  })
}

export function finishOrder(alert, recordId, outcome) {
  return request({
    url: endpoint(alert, 'finish'),
    method: 'post',
    data: { deviceId: alert.deviceId, recordId, outcome }
  })
}
