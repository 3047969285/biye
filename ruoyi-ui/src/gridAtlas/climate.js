// The atlas covers China. Keep all clients on the same national civil time (UTC+8).
export function conditions(rows,disconnected,now = Date.now()) {
  const date = new Date((rows[0]?.clock && !disconnected ? rows[0].clock*1000 : now)+8*3600000)
  const minute = date.getUTCHours()*60+date.getUTCMinutes()
  let latest
  if (!disconnected) for (const row of rows) {
    if (row.weatherAge == null || row.weatherAge < 0 || row.weatherAge > 3600 || !(row.weather || row.rain > 0)) continue
    if (!latest || row.weatherAge < latest.weatherAge) latest = row
  }
  const weather = latest?.weather || (latest?.rain > 0 ? '降水' : '')
  const cloud = latest?.rain > 0 || /阴|降水|雨|雪|雾|霾|暴|rain|snow|fog|overcast/i.test(weather)
    ? 1 : /云|cloud/i.test(weather) ? .55 : 0
  const wet = latest?.rain > 0 || /雨|雪|rain|snow/i.test(weather)
  return {minute,weather,cloud,wet}
}
