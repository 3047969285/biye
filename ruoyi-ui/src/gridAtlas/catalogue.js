const catalogue = [
  ['wind', '风力发电机组', /风力|风机|风电|wind turbine/i],
  ['transformer', '油浸式变压器', /变压器|主变|transformer/i],
  ['cabinet', '低压配电柜', /配电柜|低压开关柜|GGD|switchboard/i],
  ['generator', '同步发电机', /发电机|alternator|generator/i],
  ['tower', '输电铁塔', /输电铁塔|杆塔|铁塔/],
  ['gis', 'GIS 组合电器', /GIS|气体绝缘组合电器/i],
  ['instrument', '电流互感器', /电流互感器/],
  ['arrester', '避雷器', /避雷器/],
  ['solar', '光伏组件', /光伏组件|光伏板|太阳能板/],
  ['storage', '储能电池柜', /储能柜|储能电池|电池簇/],
  ['breaker', '断路器', /断路器/],
  ['disconnect', '隔离开关', /隔离开关|隔离刀闸/]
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
