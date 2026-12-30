import request from '@/utils/request'

const base = '/equipment/insight/'
export function lookup(path, params) {
  return request({ url: base + path, method: 'get', params, timeout: 9000 })
}

export function forecast(deviceId, sampledAt) {
  return request({
    url: base + 'forecast',
    method: 'post',
    params: { deviceId, sampledAt },
    timeout: 30000,
    headers: { repeatSubmit: false }
  })
}

export function assign(alert, recordId, username) {
  return request({
    url: base + encodeURIComponent(alert.alertId) + '/assign',
    method: 'post',
    data: { deviceId: alert.deviceId, recordId, username }
  })
}

export function askPart(data, signal) {
  return request({
    url: base + 'ask', method: 'post', data, signal,
    timeout: 60000, headers: { repeatSubmit: false }
  })
}

export function planCommand(text, signal) {
  return request({
    url: base + 'plan', method: 'post', data: { text }, signal,
    timeout: 40000, headers: { repeatSubmit: false }
  })
}

export function reviewPatrol(row, verdict) {
  return request({
    url: base + 'patrol/' + encodeURIComponent(row.id) + '/feedback',
    method: 'post', data: { signature: row.signature, verdict }
  })
}
