const catalogue = [
  ['wind', '风力发电机组', /风力|风机|风电|wind turbine/i],
  ['transformer', '油浸式变压器', /变压器|主变|transformer/i],
  ['cabinet', '低压配电柜', /配电柜|低压开关柜|GGD|switchboard/i],
  ['generator', '同步发电机', /发电机|alternator|generator/i]
]

function modelOf(device) {
  if (!device) return null
  for (const field of [device.deviceType, device.deviceName]) {
    const match = catalogue.find((entry) => entry[2].test(field || ''))
    if (match) return match[0]
  }
  return null
}

module.exports = { catalogue, modelOf }
