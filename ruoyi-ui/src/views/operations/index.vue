<template>
  <main class="ops">
    <Atlas ref="atlas" :revision="revision" @changed="orderChanged" :sources="sources" :reading="sources.reading" :alerts="openAlerts" :fleet="fleet" :delayed="delayed" :monitor="monitor" :diagnose="can('ai:chat:list') && can('equipment:device:query')" :devices="devices" :device="device" :ready="ready" :normal="normal" :busy="busy"
           @report="showReport" @pick="pick" @refresh="reload" @analysis="analysis" />
    <section ref="analysis" class="analysis">
      <div class="section-title">
        <h2>运维分析</h2>
        <button class="back-atlas" @click="scrollToSection($refs.atlas.$el)">返回大屏 ↑</button>
        <small>{{ updated ? '更新于 ' + updated : '等待读取' }}</small>
      </div>
      <p v-if="notice" role="alert">{{ notice }}</p>
      <template v-if="devices.length">
        <nav>
          <el-select v-model="id" filterable placeholder="选择设备" @change="changeRecord">
            <el-option v-for="d in devices" :key="d.deviceId" :label="(d.deviceName || '未命名') + ' · ' + (d.deviceNo || d.deviceId)" :value="String(d.deviceId)" />
          </el-select>
          <button v-if="device" class="trace" @click="$refs.atlas.showRecord(device, true)">三维定位 ↗</button>
          <span v-if="device">{{ device.location || '位置未登记' }} · {{ device.statusName || '状态未知' }}</span>
          <el-radio-group v-model="mode" size="small">
            <el-radio-button label="date">日报</el-radio-button>
            <el-radio-button label="week">周报</el-radio-button>
            <el-radio-button label="month">月报</el-radio-button>
          </el-radio-group>
          <el-date-picker :key="mode" v-model="dates[mode]" :type="mode === 'week' ? 'date' : mode" size="small" :editable="false" :clearable="false"
                          :value-format="mode === 'month' ? 'yyyy-MM' : 'yyyy-MM-dd'" />
          <el-button type="primary" size="small" :disabled="busy || !hasData" @click="preview=true">查看报告</el-button>
        </nav>
        <div v-if="device" v-loading="busy" class="panels">
          <article class="events">
            <h2>事件趋势 <small>{{ period }} · 按{{ mode !== 'date' ? '日' : '小时' }}</small></h2>
            <div class="totals">
              <div v-for="t in report.totals" :key="t.key">
                <span><i :class="t.key" />{{ t.title }}</span>
                <strong>{{ t.available ? t.count : '—' }}</strong>
                <small>{{ t.available ? (t.key === 'maintenance' ? '已完成 ' : '已解决 ') + t.completed : '不可用' }}</small>
              </div>
            </div>
            <div v-if="report.max" class="bars">
              <div v-for="(b,j) in report.bins" :key="b.label" :title="describe(b)">
                <i v-for="(t,k) in report.totals" :key="t.key" :class="t.key" :style="{height: 100 * b.counts[k] / report.max + '%'}" />
                <small v-if="j%4===0">{{ b.label }}</small>
              </div>
            </div>
            <p v-else>{{ hasData ? '本期暂无事件记录' : '暂无可用数据' }}</p>
          </article>
          <article>
            <h2>未解决告警 <small>全部日期 · {{ openAlerts ? openAlerts.length + ' 条' : '不可用' }}</small></h2>
            <p v-if="!openAlerts || !openAlerts.length">{{ openAlerts ? '暂无未解决告警' : '未能读取告警记录' }}</p>
            <div v-for="a in (openAlerts || []).slice(0,4)" :key="a.alertId" class="alarm">
              <div>{{ a.alertType || '告警 #' + a.alertId }}<small>{{ alertTime(a) || '时间未知' }}</small></div>
              <button v-if="alertDay(a)" :disabled="busy || !hasData" class="day-report" @click="selectDay(a)">当日报告</button>
              <button class="trace" @click="$refs.atlas.trace(a)">{{ states.alert[a.status] }} · 定位 ↗</button>
            </div>
            <router-link v-if="can('ai:chat:list') && can('equipment:device:query')" :to="link('/ai-chat')">AI 诊断 ↗</router-link>
          </article>
          <article>
            <h2>风电功率 <small>最新可比点</small></h2>
            <template v-if="point">
              <div class="totals">
                <div>实测 kW<strong>{{ point.actual }}</strong></div>
                <div>预测 kW<strong>{{ point.predicted }}</strong></div>
                <div>MAE · kW<strong>{{ point.mae }}</strong></div>
              </div>
              <small>{{ point.time }} · 误差统计覆盖 {{ point.count }} 个有效点</small>
            </template>
            <p v-else>暂无可比数据</p>
            <router-link v-if="can('power:forecast:list')" :to="link('/power-forecast')">预测与误差 ↗</router-link>
          </article>
          <article>
            <h2>处置流程 <small>当前设备</small></h2>
            <div class="steps">
              <template v-for="(t,k) in report.totals">
                <router-link v-if="permitted(t.key)" :key="t.key" :to="link(routes[t.key])">0{{ k+1 }}　{{ ['确认告警','登记故障','跟踪维护'][k] }} ↗</router-link>
              </template>
            </div>
          </article>
        </div>
      </template>
    </section>
    <el-dialog append-to-body custom-class="grid-report-dialog" title="运维报告预览" :visible.sync="preview" width="min(720px, 94vw)">
      <pre class="ops-report">{{ text }}</pre>
      <el-button type="primary" :disabled="busy || !hasData" @click="download">下载 TXT</el-button>
    </el-dialog>
  </main>
</template>
<script>
import {listDeviceStatus} from '@/api/equipment/deviceStatus'
import {reading, locate} from '@/gridAtlas/links'
import { modelOf } from '@/gridAtlas/catalogue'
import Atlas from '@/gridAtlas/Atlas'
import { getDeviceDashboardData } from '@/api/equipment/device'
import socket from '@/utils/websocket'
import { subscribeAlerts } from '@/gridAtlas/live'
import { activeAlerts, listAlertRecordByDeviceId } from '@/api/equipment/alertRecord'
import { listFaultRecordByDeviceId } from '@/api/equipment/faultRecord'
import { listMaintenanceRecordByDeviceId } from '@/api/equipment/maintenanceRecord'
import { getWindForecastLatest } from '@/api/windForecast'
import { checkPermi } from '@/utils/permission'
import { states, routes } from '../equipment/workflow/rules'
import { evaluateForecast } from '../powerForecast/metrics'
import { weekOf, businessTime, periodReport, reportText } from './report'

const readers = { alert: listAlertRecordByDeviceId, fault: listFaultRecordByDeviceId, maintenance: listMaintenanceRecordByDeviceId }
const now = () => businessTime(Date.now())
export default {
  name: 'Operations',
  components: { Atlas },
  data() {
    const today = now().slice(0, 10)
    return {
      revision: 0, fleet: null, delayed: false, states, routes, devices: [], id: '', sources: {}, point: null, mode: 'date',
      dates: { date: today, week: today, month: today.slice(0, 7) }, notice: '', updated: '',
      preview: false, busy: false, ready: false, version: 0
    }
  },
  computed: {
    monitor() { return this.can('equipment:device:list') && this.permitted('alert') },
    normal() { return this.devices.filter(d => Number(d.status) === 1).length },
    device() { return this.devices.find(d => String(d.deviceId) === this.id) },
    period() { return this.mode === 'week' ? weekOf(this.dates.week) : this.dates[this.mode] },
    report() { return periodReport(this.sources, this.period) },
    hasData() { return this.report.totals.some(t => t.available) },
    text() { return this.device && this.preview ? reportText(this.device, this.period, this.report, states, this.updated) : '' },
    openAlerts() {
      if (this.fleet) return this.fleet.filter(a => String(a.deviceId) === this.id)
      if (this.monitor) return null
      return this.sources.alert && this.sources.alert.filter(a => [1,3].includes(Number(a.status)))
        .sort((a,b) => (businessTime(b.triggeredTime) || '').localeCompare(businessTime(a.triggeredTime) || ''))
    }
  },
  created() {
    this.reload()
    this.timer = setInterval(() => {
      if (!document.hidden && !this.busy && !this.preview && this.device) this.readDevice(true)
    }, 60000)
  },
  beforeDestroy() {
    this.version++
    clearInterval(this.timer)
    this.stopAlerts?.()
  },
  methods: {
    can(permission) { return checkPermi([permission]) },
    permitted(key) { return this.can('equipment:' + key + 'Record:list') },
    link(path) { return { path, query: { deviceId: this.id } } },
    describe(bin) {
      return bin.label + (this.mode === 'date' ? ' 时　' : ' 日　') +
        this.report.totals.map((t,i) => t.title + (t.available ? bin.counts[i] : '不可用')).join(' / ')
    },
    orderChanged() {
      socket.dispatch({ type: 'alerts_changed' })
      if (this.device && !this.busy) this.readDevice(true)
    },
    async fetchFleet() {
      const devices = this.devices
      const snapshot = await activeAlerts()
      if (this.devices !== devices || !Array.isArray(snapshot.data)) return snapshot
      const known = new Set(devices.map(d => String(d.deviceId)))
      if (snapshot.data.some(a => !known.has(String(a.deviceId)))) {
        // 新投运设备首次告警时批量补齐台账，保留当前选中设备。
        const result = await getDeviceDashboardData(true)
        if (result.code !== 200 || !Array.isArray(result.data?.devices)) throw Error()
        if (this.devices === devices) this.devices = result.data.devices
      }
      this.revision++
      return snapshot
    },
    async reload() {
      const version = ++this.version
      this.busy = true
      this.stopAlerts?.()
      this.fleet = null
      this.delayed = false
      this.devices = []
      this.sources = {}
      this.ready = false
      this.updated = this.notice = ''
      try {
        const { code, data } = await getDeviceDashboardData(true)
        if (version !== this.version) return
        if (code !== 200 || !data || data.error || !Array.isArray(data.devices)) throw Error()
        this.devices = data.devices
        if (this.monitor) {
          this.stopAlerts = subscribeAlerts(socket, this.fetchFleet, (rows, delayed) => {
            this.fleet = rows
            this.delayed = delayed
          })
        }
        this.ready = true
        const first = this.devices.find(d => modelOf(d) && locate(d.location).region) || this.devices[0]
        this.id = String(this.$route.query.deviceId || first?.deviceId || '')
        if (this.device) return this.readDevice()
        this.id = ''
        this.notice = this.devices.length ? '指定设备不在列表中，请重新选择' : '暂无在册设备'
      } catch {
        if (version === this.version) this.notice = '设备列表读取失败，请刷新重试'
      }
      if (version === this.version) this.busy = false
    },
    showReport({ mode, day, id, done }) {
      if (this.busy || !this.hasData || this.id !== id) return done(false)
      this.mode = mode
      this.dates[mode] = mode === 'month' ? day.slice(0, 7) : day
      this.preview = true
      done(true)
    },
    alertTime(a) { return businessTime(a.triggeredTime) },
    alertDay(a) { return this.alertTime(a)?.slice(0,10) },
    selectDay(a) {
      const day=this.alertDay(a)
      if(!day || this.busy || !this.hasData) return
      this.mode='date'
      this.dates.date=day
      this.preview=true
    },
    scrollToSection(el) {
      el.scrollIntoView({block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
    },
    analysis() {
      this.scrollToSection(this.$refs.analysis)
    },
    pick(device) {
      if (this.device === device) return
      this.id = String(device.deviceId)
      this.select()
    },
    changeRecord() {
      this.select()
      this.$refs.atlas.showRecord(this.device)
    },
    select() {
      this.notice = ''
      this.$router.replace(this.link('/operations'))
      this.readDevice()
    },
    async readDevice(background = false) {
      const id = this.id
      const version = ++this.version
      this.busy = true
      if (!background) {
        this.sources = {}
        this.point = null
        this.updated = ''
      }
      const sources = {}
      const tasks = Object.keys(readers).filter(this.permitted).map(async key => {
        try {
          const { code, data } = await readers[key](encodeURIComponent(id))
          if (code === 200 && Array.isArray(data) && data.every(r => r && String(r.deviceId) === id)) sources[key] = data
        } catch { /* A missing category stays unavailable. */ }
      })
      if(this.can('equipment:status:list')){
        tasks.push(listDeviceStatus({deviceId:id,pageNum:1,pageSize:1}).then(result=>{
          sources.reading=reading(result,id)
        }).catch(()=>{ sources.reading=null }))
      }
      const [point] = await Promise.all([this.readPower(id), ...tasks])
      if (version !== this.version) return
      this.sources = sources
      this.point = point
      this.updated = now()
      this.busy = false
    },
    async readPower(id) {
      if (!this.can('power:forecast:list')) return null
      try {
        const { data, code } = await getWindForecastLatest(id)
        if (code !== 200 || !data || String(data.queryDeviceId) !== id || !data.prediction) return null
        const m = evaluateForecast(data.prediction)
        if (!m.count) return null
        const times = data.prediction.point_times
        const index = m.errors.reduce((best, error, i) => {
          if (error == null) return best
          return best < 0 || Date.parse(times[i]) > Date.parse(times[best]) ? i : best
        }, -1)
        return { time: times[index], count: m.count, mae: m.mae.toFixed(2),
          predicted: m.predicted[index].toFixed(2), actual: m.actual[index].toFixed(2) }
      } catch { return null }
    },
    download() {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob(['\ufeff', this.text], { type: 'text/plain;charset=utf-8' }))
      link.download = '运维报告-' + this.period + '.txt'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }
  }
}
</script>
<style lang="scss" scoped>
.ops {
  background: radial-gradient(ellipse 72vw 78vh at 80% 100vh,#0c2854,transparent 85%),#040918;
  color: #e9f6ff;
  min-height: 100vh;
  padding: 0 max(3.5vw, 16px) 36px;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  nav, .totals, .alarm, .steps, h2, .section-title {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
  }
  nav { margin-bottom: 18px; }
  nav .el-radio-group, h2 small { margin-left: auto; }
  .analysis {min-height:calc(100svh - 36px)}
  .section-title { padding: 28px 0 20px; justify-content: space-between; }
  .section-title h2 { margin: 0; font-size: 24px; }
  ::v-deep .overline { color:#79e6ef; font: 12px monospace; letter-spacing: .16em }
  ::v-deep nav .el-input__inner, ::v-deep nav .el-radio-button__inner {
    background:#10203b !important; color:#cde5ff !important; border-color:#31527b !important;
  }
  ::v-deep nav .is-active .el-radio-button__inner, ::v-deep nav .el-button--primary {
    background:#abf4ff !important; border-color:#abf4ff !important; color:#062747 !important; box-shadow:none !important;
  }
  article a { color: #97eaff; font-weight: 600; padding: 8px 0; display: inline-block; }
  a:hover { text-decoration: underline; }
  nav .el-date-editor { width: 142px; }
  .panels { display: grid; grid-template-columns: minmax(0,1.5fr) minmax(0,1fr); gap: 16px; }
  article { padding: 22px; border-radius: 20px; background: linear-gradient(125deg,#112547bf,#08152bd9); border:1px solid #a2ceff24; overflow-wrap: anywhere; }
  h2 { font-size: 19px; margin: 0 0 18px; }
  small { display: block; font-size: 13px; color: #9dbddb; line-height: 1.6; font-weight: 400; }
  p { color: #a7c6e7; padding: 12px 0; }
  strong { display: block; font-size: 30px; margin: 6px 0; }
  .totals { justify-content: space-between; gap: 8px; margin-bottom: 12px; }
  .totals i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; }
  .alert { background: #e27b3f; }
  .fault { background: #bb94fa; }
  .maintenance { background: #29cdbb; }
  .bars {
    height: 120px;
    display: flex;
    gap: 1%;
    border-bottom: 1px solid #ccd6d3;
    margin: 14px 0 32px;
    background: repeating-linear-gradient(#23466b 0 1px, transparent 1px 30px);
    div { flex: 1; display: flex; flex-direction: column-reverse; position: relative; }
    div:hover { background: #17363012; }
    small { position: absolute; top: 100%; white-space: nowrap; }
  }
  .alarm {
    justify-content: space-between;
    padding: 9px 0;
    border-top: 1px solid #23466b;
    .trace {font-size:15px;color:#ffb677;background:none;border:0;cursor:pointer}
  }
  .steps { margin-bottom: 16px; }
  .events strong {font-size:clamp(32px,3vw,80px);font-weight:500}
  nav ::v-deep .el-input__inner,nav ::v-deep .el-button {border-radius:40px!important;height:40px}
  nav ::v-deep .el-radio-button__inner {padding:12px 16px}
  nav ::v-deep .el-radio-button:first-child .el-radio-button__inner {border-radius:32px 0 0 32px}
  nav ::v-deep .el-radio-button:last-child .el-radio-button__inner {border-radius:0 32px 32px 0}
  @media(prefers-reduced-motion:no-preference) {
    .bars i {transition:height .55s cubic-bezier(.2,.75,.15,1)}
    article {transition:border-color .35s}
    article:hover {border-color:#9cecff55}
  }
}
.ops {
  .section-title {border-top:1px solid #48d4f440}
  .section-title h2 {font-size:clamp(32px,3.1vw,90px);letter-spacing:-.045em}
  .section-title small {margin-left:auto}
  .back-atlas, nav .trace, .day-report {background:#132746;border:1px solid #96caff38;color:#b3edff;padding:.5em .76em;border-radius:48px;font:inherit;cursor:pointer}
  .day-report {margin-left:auto}
  .day-report:disabled {opacity:.5;cursor:default}
  .back-atlas:hover,nav .trace:hover,.day-report:enabled:hover {background:#10547a}
  @media(min-width:951px){
    .panels {grid-template-columns:minmax(0,1.18fr) minmax(0,1fr)}
    .panels,nav,.section-title {font-size:clamp(17px,1.04vw,29px)}
    .panels article {padding:clamp(22px,1.9vw,52px)}
    .panels h2 {font-size:1.23em}
    .panels small,.section-title small,.alarm .trace {font-size:.9em}
    .bars {height:clamp(140px,19vh,340px)}
    nav ::v-deep .el-button,nav ::v-deep .el-input__inner,nav ::v-deep .el-radio-button__inner {font-size:16px}
    nav .el-date-editor {width:180px}
  }
}
.ops-report { font-size:18px;white-space: pre-wrap; max-height: 54vh; overflow: auto; font-family:inherit; line-height: 1.8; }
.ops {
  @media(max-width: 880px) {
    .panels { grid-template-columns: 1fr; }

    nav { gap: 10px; }
    nav .el-radio-group { margin-left: 0; }
    nav .el-select { width: 100%; }
    article { padding: 16px; }
    strong { font-size: 23px; }
    .steps { gap: 10px; }
    .bars small { font-size: 11px; }
  }
}
</style>

<style>
.grid-report-dialog.el-dialog {background:#09162e!important;border:1px solid #51ebff66;border-radius:12px;box-shadow:0 16px 80px #00122688}
.grid-report-dialog .el-dialog__header,.grid-report-dialog .el-dialog__body {background:transparent!important;color:#e4f4ff!important}
.el-dialog.grid-report-dialog .el-dialog__header :is(.el-dialog__title,.el-dialog__close) {font-size:22px;color:#b5efff!important}
.grid-report-dialog .el-dialog__body {color:#e4f4ff;padding-top:12px}
.grid-report-dialog .ops-report {border-top:1px solid #55dbff40;padding-top:15px;margin:0 0 16px}
.el-dialog.grid-report-dialog .el-dialog__body .el-button.el-button--primary {background:#a5f1ff!important;color:#031f33!important;border:none;font-size:17px}
</style>
