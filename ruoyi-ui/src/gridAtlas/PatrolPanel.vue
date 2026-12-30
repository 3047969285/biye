<template>
  <div v-if="data && data.enabled" class="patrol-control">
    <button class="beacon" type="button" :class="{ urgent: newRisk }" @click="toggle" :aria-expanded="open">
      <i /> {{ online ? '巡检 ' + data.total : '巡检延迟' }}
    </button>
    <section v-if="open" class="board" aria-label="后台巡检" @wheel.stop>
      <header>
        <button type="button" :class="{ selected: !daily }" @click="daily = false">后台巡检</button>
        <button type="button" :class="{ selected: daily }" @click="reports">巡检日报</button>
        <button type="button" @click="open = false" aria-label="关闭巡检面板">×</button>
      </header>
      <div v-if="!online" role="alert">巡检结果已过期，请检查服务</div>
      <div v-if="error" role="alert">{{ error }}</div>
      <template v-if="daily">
        <article v-for="item in days" :key="item.day">
          <b>{{ item.day }} · {{ item.scans }} 轮</b>
          <p>设备 {{ item.devices }}　可预测 {{ item.estimated }}　新增风险 {{ item.opened }}</p>
          <p>告警 {{ item.alerts }}　紧急 {{ item.urgent }}　趋势预警 {{ item.forecasts }}</p>
          <p>按维护日期完成 {{ item.finished }} / {{ item.repairs }}　{{ item.generatedAt.slice(-8) }}</p>
          <details><summary>重点风险</summary><p class="highlights">{{ item.highlights || '暂无风险详情' }}</p></details>
          <button type="button" @click="download(item)">下载日报 TXT ↓</button>
        </article>
      </template>
      <template v-else>
        <div class="meters">
          <div><b>{{ data.clock.devices }}</b>监测设备</div>
          <div><b>{{ data.clock.estimated }}</b>有效趋势</div>
          <div><b>{{ data.clock.scans }}</b>巡检轮次</div>
        </div>
        <p class="checked">{{ data.clock.checked || '首次巡检中' }}</p>
        <p v-if="online && !data.total">当前没有未关闭告警或规则预警</p>
        <article v-for="row in data.rows" :key="row.id">
          <button class="summary" type="button" @click="select(row)">
            <strong :class="{ hot: row.severity === 3 }">{{ row.alertId ? '#' + row.alertId : '趋势' }}</strong>
            <span>{{ row.deviceName }} · {{ row.title }}</span>
            {{ selected === row.id ? '−' : '+' }}
          </button>
          <div v-if="selected === row.id" class="expanded">
            <p>{{ row.evidence }} {{ row.sampled }}</p>
            <p v-if="row.peers">10 分钟内关联告警 · {{ row.peers }}</p>
            <p>{{ row.cause || (row.attempts > 1 ? 'AI 正在重试' : '等待 AI 研判') }}</p>
            <p v-if="row.plan">{{ row.plan }}</p>
            <details v-if="row.reasoning"><summary>研判依据</summary>{{ row.reasoning }}</details>
            <div class="actions">
              <button type="button" :disabled="!online || busy" @click="locate(row)">三维定位 ↗</button>
              <button type="button" @click="load(row,'memory')">设备档案</button>
              <button v-if="row.alertId && row.plan" type="button" :disabled="!online" @click="load(row,'draft')">工单草稿</button>
            </div>
            <div v-if="draft && draft.signature === row.signature" class="inset">
              <b>待核对 · {{ draft.title }} #{{ draft.alertId }}</b>
              <p>{{ draft.cause }} · {{ draft.plan }}</p>
              <p v-if="draft.crew && draft.crew.length">推荐 {{ draft.crew[0].name }} · 同类 {{ draft.crew[0].experience }} 单 · 待办 {{ draft.crew[0].pending }}</p>
              <button type="button" :disabled="!online || busy" @click="locate(row,true)">去核对工单 ↗</button>
            </div>
            <div v-if="memory" class="inset">
              <b>近期故障 · {{ memory.faults.length }}</b>
              <p v-for="f in memory.faults" :key="'f'+f.id">{{ f.occurred }} {{ f.detail }} {{ f.outcome }}</p>
              <b>近期完工 · {{ memory.repairs.length }}</b>
              <p v-for="r in memory.repairs" :key="'r'+r.id">#{{ r.id }} {{ r.occurred }} {{ r.outcome || '无维修备注' }}</p>
              <b>最近巡检记录</b>
              <p v-for="(h,i) in memory.history" :key="i">{{ h.occurred }} {{ h.title }} · {{ h.ended ? '已退出巡检' : '跟踪中' }} · {{ h.reviews }} 次反馈</p>
            </div>
            <div v-if="canReview" class="actions">
              <button v-for="(label, key) in feedback" :key="key" type="button" :aria-pressed="row.verdict === key"
                :disabled="saving || !online" @click="review(row,key)">{{ label }}</button>
            </div>
          </div>
        </article>
        <footer v-if="data.total > 12">
          <button type="button" :disabled="page === 1" @click="move(-1)">上一页</button>
          {{ page }}
          <button type="button" :disabled="page * 12 >= data.total" @click="move(1)">下一页</button>
        </footer>
      </template>
    </section>
  </div>
</template>
<script>
import Message from 'element-ui/lib/message'
import socket from '@/utils/websocket'
import { lookup, reviewPatrol } from '@/api/equipment/insight'
import { checkPermi } from '@/utils/permission'
import { required, fresh, watchPatrol, patrolReport } from './patrol'
export default {
  props: { atlas: Object, busy: Boolean },
  data: () => ({
    data: null, days: [], daily: false, online: false, newRisk: false, open: false, page: 1,
    selected: null, draft: null, memory: null, error: '', saving: false,
    canReview: checkPermi(['equipment:maintenanceRecord:edit']),
    feedback: { confirmed: '符合', false_alarm: '误报', uncertain: '待核实' }
  }),
  mounted() {
    if (required.every(p => checkPermi([p])))
      this.feed = watchPatrol(socket, page => lookup('patrol', { page }), this.publish, () => this.page)
  },
  beforeDestroy() { this.feed?.dispose() },
  methods: {
    publish(data) {
      this.online = fresh(data?.clock)
      if (!data) {
        this.reset()
        this.days = []
        this.data = null
        return
      }
      if (data.enabled) {
        if (this.page > 1 && (this.page - 1) * 12 >= data.total) return this.move(1 - this.page)
        if (this.draft && !data.rows.some(r => r.id === this.draft.id && r.signature === this.draft.signature &&
            r.cause === this.draft.cause && r.plan === this.draft.plan)) this.draft = null
        const prior = new Set(this.data?.rows?.map(r => r.signature) || [])
        const high = data.rows.find(r => r.severity === 3 && !prior.has(r.signature))
        if (high && this.page === 1 && !this.open) {
          this.newRisk = true
          if (this.data && !this.muted) Message.warning('紧急巡检提醒 · ' + high.deviceName + ' · ' + high.title)
        }
        if (this.selected && !data.rows.some(r => r.id === this.selected && prior.has(r.signature))) this.reset()
      }
      this.data = data
    },
    reset() {
      this.version = null
      this.selected = this.memory = this.draft = null
      this.error = ''
    },
    toggle() {
      this.open = !this.open
      this.newRisk = false
      if (this.open) this.feed.refresh()
    },
    move(delta) {
      this.reset()
      this.page += delta
      this.feed.refresh()
    },
    select(row) {
      const next = this.selected !== row.id
      this.reset()
      if (next) this.selected = row.id
    },
    download(item) {
      const url = URL.createObjectURL(new Blob([patrolReport(item)], { type: 'text/plain;charset=utf-8' }))
      const link = document.createElement('a')
      link.download = '全网巡检-' + item.day + '.txt'
      link.href = url
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    async reports() {
      this.daily = true
      this.error = ''
      try { this.days = (await lookup('patrol/reports')).data }
      catch { this.error = '日报读取失败' }
    },
    async load(row, kind) {
      this.error = ''
      this.draft = this.memory = null
      const version = this.version = Symbol()
      try {
        const { data } = await lookup('patrol/' + row.id + '/' + kind)
        if (this.selected === row.id && version === this.version) this[kind] = data
      } catch { this.error = '状态已变化，请刷新' }
    },
    async review(row, key) {
      if (this.saving) return
      this.saving = true
      try {
        await reviewPatrol(row, key)
        await this.feed.refresh()
        Message.success('已记录复核反馈')
      } finally { this.saving = false }
    },
    locate(row, useDraft = false) {
      if (this.atlas.$refs.care?.editing) return Message.warning('请先处理正在填写的工单')
      if (row.alertId) {
        if (useDraft && (!this.draft || this.draft.id !== row.id || this.draft.signature !== row.signature))
          return Message.warning('草稿已变化，请刷新')
        const event = this.atlas.events.find(e => e.alert.alertId === row.alertId && e.d.deviceId === row.deviceId)
        if (!event || event.alert.alertType !== row.title || Number(event.alert.alertLevel) !== row.severity || this.atlas.delayed)
          return Message.warning('告警已变化，请刷新')
        this.atlas.trace(event.alert)
        if (useDraft) this.$emit('draft', this.draft)
      } else {
        this.$emit('forecast', row.deviceId)
      }
      this.open = false
    }
  }
}
</script>
<style scoped>
.highlights { white-space: pre-line; overflow-wrap: anywhere; }
.patrol-control { color: #e0f5ff; }
button { cursor: pointer; color: inherit; background: transparent; font: inherit; border: none; padding: 6px; }
button:hover, button.selected, button[aria-pressed=true], strong { color: #83fbe1; }
button:disabled { opacity: .45; cursor: default; }
.beacon { white-space: nowrap; font-size: 15px; }
.beacon i { display:inline-block; width:8px; height:8px; border-radius:50%; background:#83fbe1; }
.urgent i { background:#ff9960; box-shadow:0 0 10px #ff9767; }
.board {
  position:absolute; bottom: calc(100% + 8px); left:0; right:0; z-index:2; max-height:60vh;
  overflow:auto; overscroll-behavior:contain; padding:0 16px 14px; border-radius:18px;
  background:#061e39fa; border:1px solid #397898; box-shadow:0 7px 22px #030c2090;
}
header, footer, .summary, .actions { display:flex; align-items:center; gap:8px; }
header { position:sticky; top:0; background:#061e39; font-size:18px; padding:8px 0; z-index:1; }
header button:last-child { margin-left:auto; }
article { border-top:1px solid #204968; padding:8px 0; overflow-wrap:anywhere; }
.summary { text-align:left; width:100%; }
.summary span { flex:1; }
.hot { color:#ffa778; }
p, details { color:#b6d5ea; font-size:15px; margin:6px 0; }
summary { cursor:pointer; }
.actions { flex-wrap:wrap; margin:10px 0; }
.actions button { border:1px solid #376383; border-radius:9px; }
.inset { background:#11365a; border-radius:10px; padding:12px; max-height:24vh; overflow:auto; }
.beacon { display:flex; align-items:center; gap:6px; padding-inline:10px; font-weight:600; }
.board {
  text-align:left; scrollbar-width:thin; scrollbar-color:#26799b transparent;
  background:linear-gradient(150deg,#0a3153fa,#041328fc 58%); border-radius:8px;
  box-shadow:inset 0 1px #4ce2fa80,0 14px 45px #010a19b0;
}
header { background:linear-gradient(90deg,#082a48,#082039); border-bottom:1px solid #264d72; margin-inline:-16px; padding-inline:12px; }
header .selected { color:#80f6fc; position:relative; font-weight:600; }
header .selected:after { position:absolute; content:""; bottom:-8px; left:4px; right:4px; height:2px; background:#6bf4ff; }
.meters { display:flex; justify-content:space-between; margin:18px 0 12px; }
.meters div { flex:1; color:#a6cde7; text-align:center; font-size:15px; }
.meters div + div { border-left:1px solid #265477; }
.meters b { display:block; font:600 32px/1.25 "DIN Alternate",Arial,sans-serif; color:#a9fff8; }
.checked { text-align:center; font-variant-numeric:tabular-nums; margin-bottom:12px; }
.expanded { border-left:2px solid #48dbff; background:#09457232; padding:6px 12px; }
.summary { padding:10px 0; line-height:1.45; }
.summary strong { min-width:45px; }
.actions button[aria-pressed=true] { background:#0f485c; border-color:#6ceadd; }
@media(min-width:1001px) {
  .board {
    left:auto; right:calc(50% - 48vw); width:clamp(334px,30vw,530px);
    bottom:72px; max-height:calc(84svh - 90px);
  }
}
@media(prefers-reduced-motion:no-preference) {
  .board { animation:open-board .28s ease-out; }
  @keyframes open-board { from { opacity:0; transform:translateY(12px); } }
}
@media(max-width:600px) {
  .beacon { padding-inline:4px; font-size:14px; }
  .board { max-height:65svh; }
}
</style>
