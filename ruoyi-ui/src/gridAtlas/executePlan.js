import { businessTime } from '../views/operations/report'
import { modelOf } from './catalogue'
import { scopeFor, ranked, selectAlert, partIndex } from './commandScope'

const visual = ['拆解', '复位', '旋转', '停转', '内部', '透视', '剖切', '零件', '问答', '设备']
const order = ['工单', '派单', '完工']
const reports = { 日报: 'date', 周报: 'week', 月报: 'month' }
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

async function waitFor(job, read, timeout = 6000) {
  const end = Date.now() + timeout
  while (true) {
    job.check()
    const value = read()
    if (value) return value
    if (Date.now() > end) throw Error('等待超时，请核对当前页面')
    await pause(80)
  }
}

export function snapshot(a) {
  const { filterKey, city, site, type, device, expanded, sample, linked, focusedId } = a
  return { filterKey, city, site, type, device, expanded, sample, linked, focusedId }
}

function restore(a, previous) {
  if (!previous || !a.devices.includes(previous.device)) throw Error('没有可恢复的视图')
  const { device, focusedId, ...state } = previous
  if (focusedId != null) {
    const event = a.events.find(e => e.d === device && e.alert.alertId === focusedId)
    if (!event) throw Error('原告警已更新')
    a.trace(event.alert)
  } else {
    Object.assign(a, state, { preview: null, located: null, focusedId: null })
    a.$emit('pick', device)
  }
}

function targetDevice(a, scope) {
  if (!scope.rows.length) throw Error('当前范围内未找到设备')
  if (!scope.named && !scope.explicit && a.expanded && !a.bound)
    throw Error('当前为示意模型，请指定台账设备')
  if (!scope.named && !scope.explicit && scope.rows.some(r => r.d === a.device)) return a.device
  if (scope.rows.length !== 1) throw Error('请指定唯一设备名称或编号')
  return scope.rows[0].d
}

async function prepare(job, scope) {
  const { a, steps, text } = job
  const tracing = steps.includes('定位') || steps.some(s => order.includes(s))
  const event = tracing ? selectAlert(a, scope, text) : null
  const d = event?.d || targetDevice(a, scope)
  const expand = steps.some(s => visual.includes(s) || ['案例', '预测'].includes(s))
  if (expand && !modelOf(d)) throw Error('这台设备未绑定三维模型')
  if (event) {
    if (a.care?.id !== event.alert.alertId || a.device !== d || (steps.includes('定位') &&
        a.care.part !== (a.$refs.model.current?.name || ''))) a.trace(event.alert)
    job.event = event
  } else if (d !== a.device || (expand && (!a.bound || !a.expanded))) {
    if (scope.explicit || scope.named) {
      const location = scope.rows.find(row => row.d === d)
      Object.assign(a, { filterKey: location.region, city: location.city, site: location.site, type: '' })
    }
    a.preview = a.located = a.focusedId = null
    a.$emit('pick', d)
    if (expand || a.expanded) {
      a.linked = true
      a.sample = modelOf(d)
      a.expanded = true
    }
  }
  job.device = d
  job.expanded = a.expanded
  await a.$nextTick()
  if (event) await waitFor(job, () => a.care?.id === event.alert.alertId)
  if (expand) await waitFor(job, () => a.$refs.model?.parts.length && a.bound)
  job.check()
}

async function view(job, step) {
  const { a, text } = job
  const m = a.$refs.model
  if (['内部', '透视'].includes(step) && !m.hasInside) throw Error('当前模型没有内部视图')
  if (step === '拆解') m.display(1)
  if (step === '复位') m.display(2)
  if (step === '内部') m.display(3)
  if (step === '透视' || step === '剖切') m.inspect(step === '透视' ? 'glass' : 'cut')
  if (step === '旋转' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    throw Error('当前系统已启用减少动态效果')
  if (step === '旋转' || step === '停转') m.spinning = step === '旋转'
  if (step !== '零件' && step !== '问答') return
  const linked = job.event && a.care?.part === m.current?.name ? m.current : null
  const index = partIndex(m.parts, text, linked)
  if (index >= 0 && m.index !== index) m.focus(index)
  if (step === '零件' && !m.current) throw Error('请指定零件名称')
  if (step !== '问答') return
  m.wholeChat = !m.current
  await m.$nextTick()
  const chat = await waitFor(job, () => m.$refs.chat)
  if (chat.busy) throw Error('请等待当前回答完成')
  chat.open = true
  const cancel = () => chat.controller?.abort()
  job.signal.addEventListener('abort', cancel, { once: true })
  try {
    if (!await chat.ask(text) || chat !== m.$refs.chat) throw Error('问答未完成')
  } finally {
    job.signal.removeEventListener('abort', cancel)
  }
}

async function insight(job, step) {
  if (!job.a.monitor) throw Error('需要告警查询权限')
  const panel = await waitFor(job, () => job.a.$refs.insight)
  const tab = step === '案例' ? 'cases' : 'trend'
  if (tab === 'trend' && !panel.canTrend) throw Error('需要运行状态查询权限')
  if (panel.tab !== tab) panel.open(tab)
  await waitFor(job, () => !panel.loading, 11000)
  if (panel.error || panel.tab !== tab) throw Error('数据读取中断')
  if (tab === 'cases') return panel.rows.length + ' 条案例'
  if (!panel.rows.length) return '连续采样不足'
  if (!panel.advice) await panel.predict()
  return panel.advice ? '已研判趋势' : '已显示趋势，AI 研判不可用'
}

async function workflow(job, step) {
  const panel = await waitFor(job, () => job.a.$refs.care)
  if (step === '定位') return '告警 #' + panel.alert.alertId + ' · ' + (panel.part || '整机')
  if (!panel.readable) throw Error('需要维护记录查询权限')
  await waitFor(job, () => !panel.reading && !panel.thinking, 40000)
  if (panel.failed || !panel.ready || panel.dead) throw Error('工单状态待核实')
  if (!panel.order) {
    if (step === '完工' || !panel.canCreate) throw Error('暂无可操作工单')
    return panel.advice ? '待确认建单' : '诊断不可用，请人工核查'
  }
  if (step === '完工') {
    if (!panel.canFinish) throw Error('当前工单不可完工')
    panel.editing = true
    return '请填写实际结果并复核'
  }
  if (step === '派单' && panel.canDispatch && !panel.order.performedBy) {
    const dispatch = await waitFor(job, () => panel.$refs.dispatch)
    await dispatch.load()
    return dispatch.rows?.length ? '待确认派单' : '暂无可用推荐'
  }
  return '工单 #' + panel.order.recordId
}

function mapScope(a, filter) {
  a.expanded = false
  a.filter(filter.region || '')
  a.city = filter.city || ''
  a.site = filter.site || ''
  a.pickFirst()
}

async function runStep(job, step, scope) {
  const { a, bar } = job
  if (step === '全国') a.national()
  else if (step === '返回') restore(a, bar.previous)
  else if (step === '区域') mapScope(a, scope.filter)
  else if (step === '场站') {
    const record = scope.filter.site ? scope.rows[0] : scope.rows.find(r => r.d === a.device)
    if (!record?.site) throw Error('请指定有台账记录的场站')
    mapScope(a, record)
    a.openStation(record.site)
  } else if (['风险', '告警', '巡检', '停止巡检'].includes(step)) {
    const background = bar.$refs.background
    if (background?.data?.enabled && ['巡检', '停止巡检'].includes(step)) {
      background.muted = step === '停止巡检'
      background.open = !background.muted
      if (background.muted) return '本页已静音，后台继续巡检'
      if (job.text.includes('日报') || job.text.includes('报告')) await background.reports()
      else background.daily = false
      await background.feed.refresh()
      return background.online ? '后台巡检中' : '后台数据延迟'
    }
    if (step === '停止巡检') {
      bar.patrol = false
      bar.rows = []
      return step
    }
    if (!a.monitor || !a.fleet || a.delayed) throw Error('告警数据不可用')
    if (scope.explicit) mapScope(a, scope.filter)
    bar.patrol = step === '巡检' || bar.patrol
    const list = ranked(step === '巡检' ? a.events : scope.events, a.scores, step === '风险')
    const seen = new Set()
    bar.rows = list.filter(({ d }) => {
      if (step !== '风险') return true
      if (seen.has(d.deviceId)) return false
      seen.add(d.deviceId)
      return true
    }).slice(0, 5)
    if (step === '巡检') bar.review(bar.rows[0])
    return bar.rows.length ? '优先关注 ' + bar.rows.length + ' 条' : '未发现匹配告警'
  } else if (visual.includes(step)) await view(job, step)
  else if (step === '定位' || order.includes(step)) return workflow(job, step)
  else if (step === '案例' || step === '预测') return insight(job, step)
  else if (step === '分析') a.$emit('analysis')
  else if (step === '知识库') a.$router.push({ path: '/ai-chat', query: { mode: 'rag' } })
  else if (reports[step]) {
    await waitFor(job, () => !a.busy, 15000)
    const day = businessTime(Date.now()).slice(0, 10)
    const ok = await new Promise(done => bar.$emit('report', { mode: reports[step], day, id: String(a.device.deviceId), done }))
    if (!ok) throw Error('没有可用的报告数据')
  } else throw Error('不支持此操作')
  return step
}

export async function execute(bar, text, plan, signal) {
  const a = bar.atlas
  const scope = scopeFor(a, text, plan.modelIds)
  const steps = plan.steps.includes('巡检') && plan.steps.includes('日报') ? ['巡检'] : plan.steps.slice()
  if (scope.explicit && scope.filter.region && steps[0] === '全国') steps[0] = '区域'
  if (steps.includes('区域') && !scope.filter.region) throw Error('请指定省市')
  if (steps.some(s => ['返回', '全国', '知识库', '巡检', '停止巡检'].includes(s)) && steps.length !== 1)
    throw Error('请单独执行切换或巡检指令')
  if (steps.some(s => reports[s]) && /上周|昨天|昨日|上月|上个月|\d+月|\d+日/.test(text))
    throw Error('历史报告请在运维分析中选择日期')
  const before = snapshot(a)
  if (steps.some(s => order.includes(s)) && a.$refs.care?.editing)
    throw Error('请先处理正在填写的工单')
  const job = {
    a, text, steps, bar, signal,
    check() {
      if (signal.aborted || bar._isDestroyed) throw Error('已取消')
      if (this.device && (a.device !== this.device || this.expanded !== a.expanded)) throw Error('设备已切换')
      if (this.event && (!a.fleet || a.focusedId !== this.event.alert.alertId ||
          !a.events.some(e => e.d === this.device && e.alert === this.event.alert))) throw Error('告警已更新，请重试')
    }
  }
  const tools = steps.filter(s => !['全国', '返回', '巡检', '停止巡检', '区域', '场站', '风险', '告警', '知识库'].includes(s))
  if (tools.length && steps.includes('场站')) throw Error('请先进入场站，再选择设备')
  if (tools.length) await prepare(job, scope)
  const done = []
  for (const step of steps) {
    job.check()
    if (tools.length && ['区域', '风险', '告警'].includes(step)) continue
    bar.status = [...done, '正在执行' + step].join(' · ')
    const message = await runStep(job, step, scope)
    await a.$nextTick()
    job.check()
    if (!done.includes(message)) done.push(message)
  }
  bar.previous = before
  bar.status = done.join(' · ')
}
