// Freshness is a display policy. No engineering thresholds are inferred from readings.
export function sampleState(row, disconnected = false) {
  if (disconnected) return {label:'连接中断',color:0x85929a}
  if (!row?.observed) return {label:'无采样',color:0x85929a}
  if (!(row.age >= 0 && row.age <= 120)) return {label:'历史采样',color:0x85929a}
  const status = Number(row.status)
  return {
    label:['未知','正常','警告','故障','离线'][status] || '未知',
    color:[null,0x32ddac,0xffbb38,0xff5032][status] || 0x85929a,
    active:status === 1 || status === 2,
    rpm:row.rpm == null ? null : Number(row.rpm)
  }
}
