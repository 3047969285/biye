<template>
  <main class="ops">
    <header>
      <router-link to="/index">← 设备概览</router-link>
      <span>智能电网　/　运维大屏</span>
      <small>{{ updated ? '设备明细 ' + updated + ' · 每分钟刷新' : '等待读取' }}</small>
      <el-button size="small" icon="el-icon-refresh" :loading="busy" @click="reload">刷新</el-button>
    </header>
    <section class="fleet">
      <div><span>在册设备</span><strong>{{ ready ? devices.length : '—' }}</strong> 台</div>
      <div><span>正常运行</span><strong>{{ ready ? normal : '—' }}</strong> 台</div>
      <div class="types">
        <span>设备类型分布</span>
        <div v-for="[name, count] in types" :key="name" class="type">
          <b>{{ name }}</b><div><i :style="{width: count / devices.length * 100 + '%'}"/></div>{{ count }}
        </div>
      </div>
    </section>
    <p v-if="notice" role="alert">{{ notice }}</p>
    <template v-if="devices.length">
      <nav>
        <el-select v-model="id" filterable placeholder="选择设备" @change="select">
          <el-option v-for="d in devices" :key="d.deviceId" :label="(d.deviceName || '未命名') + ' · ' + (d.deviceNo || d.deviceId)" :value="String(d.deviceId)" />
        </el-select>
        <span v-if="device">{{ device.location || '位置未登记' }} · {{ device.statusName || '状态未知' }}</span>
        <el-radio-group v-model="mode" size="small">
          <el-radio-button label="date">日报</el-radio-button>
          <el-radio-button label="month">月报</el-radio-button>
        </el-radio-group>
        <el-date-picker :key="mode" v-model="dates[mode]" :type="mode" size="small" :editable="false" :clearable="false"
                        :value-format="mode === 'month' ? 'yyyy-MM' : 'yyyy-MM-dd'" />
        <el-button type="primary" size="small" :disabled="busy || !hasData" @click="preview=true">查看报告</el-button>
      </nav>
      <div v-if="device" v-loading="busy" class="panels">
        <article class="events">
          <h2>运维事件趋势 <small>{{ period }} · 按{{ mode === 'month' ? '日' : '小时' }}</small></h2>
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
          <p v-else>{{ hasData ? '本期可用数据中暂无可绘制的事件' : '暂无可用数据' }}</p>
          <small>仅统计可读取的记录，按发生日期归档。无日期不计入，无时刻不绘入小时图。</small>
        </article>
        <article>
          <h2>未解决告警 <small>全部日期 · {{ openAlerts ? openAlerts.length + ' 条' : '不可用' }}</small></h2>
          <p v-if="!openAlerts || !openAlerts.length">{{ openAlerts ? '暂无未解决告警' : '未能读取告警记录' }}</p>
          <div v-for="a in (openAlerts || []).slice(0,4)" :key="a.alertId" class="alarm">
            <div>{{ a.alertType || '告警 #' + a.alertId }}<small>{{ a.triggeredTime || '时间未知' }}</small></div>
            <b>{{ states.alert[a.status] }}</b>
          </div>
          <router-link v-if="can('ai:chat:list') && can('equipment:device:query')" :to="link('/ai-chat')">结合历史记录生成 AI 诊断草稿 ↗</router-link>
        </article>
        <article>
          <h2>风电功率 <small>最近一次可比点</small></h2>
          <template v-if="point">
            <div class="totals">
              <div>实测 kW<strong>{{ point.actual }}</strong></div>
              <div>预测 kW<strong>{{ point.predicted }}</strong></div>
              <div>MAE · kW<strong>{{ point.mae }}</strong></div>
            </div>
            <small>{{ point.time }} · 误差统计覆盖 {{ point.count }} 个有效点</small>
          </template>
          <p v-else>本设备暂无可核对的功率数据</p>
          <router-link v-if="can('power:forecast:list')" :to="link('/power-forecast')">查看预测曲线与误差 ↗</router-link>
        </article>
        <article>
          <h2>处置流程 <small>当前设备</small></h2>
          <div class="steps">
            <template v-for="(t,k) in report.totals">
              <router-link v-if="permitted(t.key)" :key="t.key" :to="link(routes[t.key])">0{{ k+1 }}　{{ ['确认告警','登记故障','跟踪维护'][k] }} ↗</router-link>
            </template>
          </div>
          <small>在记录行核对来源与处理状态，确认完成后再结案。</small>
        </article>
      </div>
    </template>
    <el-dialog append-to-body title="运维报告预览" :visible.sync="preview" width="min(720px, 94vw)">
      <pre class="ops-report">{{ text }}</pre>
      <el-button type="primary" :disabled="busy || !hasData" @click="download">下载 TXT</el-button>
    </el-dialog>
  </main>
</template>
<script>
import { getDeviceDashboardData } from '@/api/equipment/device'
import { listAlertRecordByDeviceId } from '@/api/equipment/alertRecord'
import { listFaultRecordByDeviceId } from '@/api/equipment/faultRecord'
import { listMaintenanceRecordByDeviceId } from '@/api/equipment/maintenanceRecord'
import { getWindForecastLatest } from '@/api/windForecast'
import { checkPermi } from '@/utils/permission'
import { states, routes } from '../equipment/workflow/rules'
import { evaluateForecast } from '../powerForecast/metrics'
import { businessTime, periodReport, reportText } from './report'

const readers = { alert: listAlertRecordByDeviceId, fault: listFaultRecordByDeviceId, maintenance: listMaintenanceRecordByDeviceId }
const now = () => businessTime(Date.now())
export default {
  name: 'Operations',
  data() {
    const today = now().slice(0, 10)
    return {
      states, routes, devices: [], id: '', sources: {}, point: null, mode: 'date',
      dates: { date: today, month: today.slice(0, 7) }, notice: '', updated: '',
      preview: false, busy: false, ready: false, version: 0
    }
  },
  computed: {
    normal() { return this.devices.filter(d => Number(d.status) === 1).length },
    types() {
      const types = new Map()
      this.devices.forEach(d => {
        const name = d.deviceType || '未分类'
        types.set(name, (types.get(name) || 0) + 1)
      })
      return Array.from(types).sort((a,b) => b[1] - a[1])
    },
    device() { return this.devices.find(d => String(d.deviceId) === this.id) },
    period() { return this.dates[this.mode] },
    report() { return periodReport(this.sources, this.period) },
    hasData() { return this.report.totals.some(t => t.available) },
    text() { return this.device && this.preview ? reportText(this.device, this.period, this.report, states, this.updated) : '' },
    openAlerts() {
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
  },
  methods: {
    can(permission) { return checkPermi([permission]) },
    permitted(key) { return this.can('equipment:' + key + 'Record:list') },
    link(path) { return { path, query: { deviceId: this.id } } },
    describe(bin) {
      return bin.label + (this.mode === 'date' ? ' 时　' : ' 日　') +
        this.report.totals.map((t,i) => t.title + (t.available ? bin.counts[i] : '不可用')).join(' / ')
    },
    async reload() {
      const version = ++this.version
      this.busy = true
      this.devices = []
      this.ready = false
      this.updated = this.notice = ''
      try {
        const { code, data } = await getDeviceDashboardData()
        if (version !== this.version) return
        if (code !== 200 || !data || data.error || !Array.isArray(data.devices)) throw Error()
        this.devices = data.devices
        this.ready = true
        this.id = String(this.$route.query.deviceId || (this.devices[0] || {}).deviceId || '')
        if (this.device) return this.readDevice()
        this.id = ''
        this.notice = this.devices.length ? '指定设备不在列表中，请重新选择' : '暂无在册设备'
      } catch {
        if (version === this.version) this.notice = '设备列表读取失败，请刷新重试'
      }
      if (version === this.version) this.busy = false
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
  background: #f1f3ef;
  color: #173630;
  min-height: 100vh;
  padding: 18px max(4vw, 16px) 36px;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  header, nav, .fleet, .totals, .alarm, .steps, h2, .type {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
  }
  header, nav { margin-bottom: 18px; }
  header span { font-weight: 700; }
  header small, nav .el-radio-group, h2 small { margin-left: auto; }
  a { color: #a64211; font-weight: 600; padding: 8px 0; display: inline-block; }
  a:hover { text-decoration: underline; }
  .fleet {
    background: linear-gradient(108deg,#103e36,#19594e);
    color: #f4fff8;
    padding: 24px 4%;
    border-radius: 16px;
    gap: 7%;
    margin-bottom: 24px;
    span { display: block; color: #bce1d7; }
    strong { font-size: clamp(36px,4vw,64px); display: inline-block; }
  }
  .types { flex: 1; min-width: 200px; max-height: 130px; overflow: auto; }
  .type {
    margin-top: 10px;
    flex-wrap: nowrap;
    b { width: 32%; overflow-wrap: anywhere; font-weight: 400; }
    div { background: #ffffff25; flex: 1; border-radius: 6px; }
    i { display: block; height: 7px; background: #f5b66b; border-radius: 6px; }
  }
  nav .el-date-editor { width: 142px; }
  .panels { display: grid; grid-template-columns: minmax(0,1.5fr) minmax(0,1fr); gap: 16px; }
  article { padding: 22px; border-radius: 14px; background: white; overflow-wrap: anywhere; }
  h2 { font-size: 19px; margin: 0 0 18px; }
  small { display: block; font-size: 13px; color: #556d67; line-height: 1.6; font-weight: 400; }
  p { color: #6b706d; padding: 12px 0; }
  strong { display: block; font-size: 30px; margin: 6px 0; }
  .totals { justify-content: space-between; gap: 8px; margin-bottom: 12px; }
  .totals i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; }
  .alert { background: #e27b3f; }
  .fault { background: #914768; }
  .maintenance { background: #228470; }
  .bars {
    height: 120px;
    display: flex;
    gap: 1%;
    border-bottom: 1px solid #ccd6d3;
    margin: 14px 0 32px;
    background: repeating-linear-gradient(#e7eeeb 0 1px, transparent 1px 30px);
    div { flex: 1; display: flex; flex-direction: column-reverse; position: relative; }
    div:hover { background: #17363012; }
    small { position: absolute; top: 100%; white-space: nowrap; }
  }
  .alarm {
    justify-content: space-between;
    padding: 9px 0;
    border-top: 1px solid #e7eeeb;
    b { font-size: 14px; color: #a64211; }
  }
  .steps { margin-bottom: 16px; }
}
.ops-report { white-space: pre-wrap; max-height: 54vh; overflow: auto; font: inherit; line-height: 1.8; }
.ops {
  @media(max-width: 880px) {
    .panels { grid-template-columns: 1fr; }
    .types { flex-basis: 100%; margin-top: 16px; }
    header, nav { gap: 10px; }
    nav .el-radio-group, header small { margin-left: 0; }
    nav .el-select { width: 100%; }
    article { padding: 16px; }
    strong { font-size: 23px; }
    .steps { gap: 10px; }
    .bars small { font-size: 11px; }
  }
}
</style>
