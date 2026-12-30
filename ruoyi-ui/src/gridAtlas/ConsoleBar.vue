<template>
  <section class="console-bar" :class="{ planning: busy }" aria-label="AI 控制中心" @keydown.stop @keydown.esc="cancel">
    <div class="result" v-if="status || rows.length || help">
      <div class="notice" role="status">
        <span>{{ status || '试试这些指令' }}</span>
        <button v-if="!busy" @click="cancel" aria-label="收起结果">×</button>
      </div>
      <div v-if="advice" class="advice">{{ advice }}</div>
      <template v-if="help">
        <button v-for="q in examples" :key="q" class="choice" @click="run(q)">{{ q }} ↗</button>
      </template>
      <button v-for="row in rows" :key="row.alert.alertId" class="event-row" :disabled="busy" @click="locate(row)">
        <span>{{ row.d.deviceName || row.d.deviceNo }} · {{ row.alert.alertType }} #{{ row.alert.alertId }}</span>
        <b>{{ atlas.score(row.d) }} ↗</b>
      </button>
    </div>
    <form @submit.prevent="run(input)">
      <button type="button" class="spark" :data-phase="phase" :title="'AI · ' + phase" @click="help = !help" :disabled="busy" aria-label="指令示例">
        <svg viewBox="-22 -22 44 44" width="38" height="38" fill="none" stroke="currentColor" aria-hidden="true">
          <circle r="19" opacity=".44" stroke-dasharray="1 3" stroke-width="2.8"/>
          <circle class="scan" r="15.5" stroke-dasharray="27 6 4 12" stroke-width="2"/>
          <ellipse v-for="a in [0,60,120]" :key="a" :transform="'rotate('+a+')'" rx="5" ry="12" />
          <circle r="3" fill="currentColor"/>
        </svg> AI
      </button>
      <input v-model="input" maxlength="240" aria-label="AI 控制指令" placeholder="定位最严重的告警…" :disabled="busy" />
      <button v-if="voice" type="button" aria-label="本机语音输入" :disabled="busy" @click="dictate">
        <i :class="listening ? 'el-icon-video-pause' : 'el-icon-microphone'" />
      </button>
      <PatrolPanel ref="background" :atlas="atlas" :busy="busy" @draft="atlas.patrolDraft = $event" @forecast="forecast" />
      <button v-if="patrol" class="watch" type="button" @click="run('停止巡检')" :disabled="busy">巡检中</button>
      <button v-if="busy" key="stop" type="button" class="send" @click.prevent.stop="cancel" aria-label="停止执行">■</button>
      <button v-else key="send" type="submit" class="send" aria-label="执行指令" :disabled="!input.trim()">↑</button>
    </form>
  </section>
</template>
<script>
import PatrolPanel from './PatrolPanel'
import { planCommand } from '@/api/equipment/insight'
import { analyzeAlert } from '@/api/equipment/alertOrder'
import { newAlerts, ranked } from './commandScope'
import { execute, snapshot } from './executePlan'

export default {
  components: { PatrolPanel },
  props: { atlas: { type: Object, required: true } },
  data: () => ({
    analyzing: false, voice: false, listening: false, advice: '', input: '', status: '', busy: false, help: false, rows: [], patrol: false,
    examples: ['全网风险排名', '定位最严重的告警', '拆解并旋转', '查类似故障并准备工单', '生成本周运维报告', '开启自动巡检']
  }),
  computed: {
    phase() {
      if (this.listening) return '听写'
      if (this.busy) return this.analyzing ? '分析' : '思考'
      if (this.atlas.monitor && !this.atlas.delayed && this.atlas.levels[2].count) return '预警'
      return '待机'
    }
  },
  watch: {
    'atlas.fleet'(next, old) {
      this.rows = []
      this.advice = ''
      if (!this.patrol) return
      if (this.busy) {
        if (!this.pending) this.pending = { old }
        return
      }
      this.refresh(next, old)
    }
  },
  async mounted() {
    document.addEventListener('visibilitychange', this.resume)
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Speech?.available || !('processLocally' in Speech.prototype)) return
    try {
      const state = await Speech.available({ langs: ['zh-CN'], processLocally: true })
      if (!this._isDestroyed && state === 'available') this.voice = true
    } catch { this.voice = false }
  },
  beforeDestroy() {
    document.removeEventListener('visibilitychange', this.resume)
    this.cancel()
  },
  methods: {
    async forecast(id) {
      if (this.busy) return
      const controller = this.controller = new AbortController()
      this.busy = true
      try {
        this.analyzing = true
        await execute(this, '全网', { steps: ['预测'], modelIds: [id] }, controller.signal)
      } catch (error) {
        if (!controller.signal.aborted) this.status = error.message
      } finally {
        if (this.controller === controller) this.busy = false
      }
    },
    dictate() {
      if (this.listening) return this.recognition.stop()
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
      const mic = new Speech()
      this.recognition = mic
      mic.processLocally = true
      mic.lang = 'zh-CN'
      mic.onresult = e => {
        if (this.recognition === mic) this.input = (this.input + e.results[0][0].transcript).slice(0, 240)
      }
      mic.onend = () => { if (this.recognition === mic) this.listening = false }
      mic.onerror = () => { if (this.recognition === mic) this.status = '本机听写不可用，请使用文字输入' }
      try {
        mic.start()
        this.listening = true
      } catch { mic.onerror() }
    },
    resume() {
      if (!document.hidden && this.deferred && this.deferred === this.rows[0]) this.review(this.deferred)
    },
    refresh(next, old) {
      if (!next) {
        this.status = '巡检暂停 · 正在重连'
        return
      }
      const fresh = newAlerts(this.atlas.events, old)
      if (!fresh.length) {
        this.status = '巡检中 · 暂无新增或升级'
        return
      }
      this.rows = ranked(fresh, this.atlas.scores).slice(0, 5)
      this.status = old ? '新增或升级 ' + fresh.length + ' 条告警' : '已恢复巡检 · 当前告警'
      this.review(this.rows[0])
    },
    review(row) {
      clearTimeout(this.timer)
      if (!row || !this.patrol) return
      this.timer = setTimeout(async () => {
        if (!this.patrol || this.rows[0] !== row) return
        this.deferred = document.hidden ? row : null
        if (document.hidden) return
        try {
          const { data } = await analyzeAlert(row.alert, '')
          if (this.patrol && this.rows[0] === row && data?.cause)
            this.advice = '#' + row.alert.alertId + ' 整机初判 · ' + data.cause
        } catch {
          if (this.rows[0] === row) this.advice = '研判暂不可用'
        }
      }, 900)
    },
    cancel() {
      clearTimeout(this.timer)
      this.advice = ''
      const mic = this.recognition
      this.recognition = null
      this.listening = false
      mic?.abort()
      this.pending = this.deferred = null
      this.controller?.abort()
      this.controller = null
      this.rows = []
      this.status = this.busy ? '已停止后续步骤' : ''
      this.busy = this.help = false
    },
    locate(row) {
      if (!this.atlas.events.some(e => e.alert === row.alert && e.d === row.d)) return this.cancel()
      this.previous = snapshot(this.atlas)
      this.atlas.trace(row.alert)
      this.cancel()
    },
    async run(raw) {
      const text = raw.trim()
      if (!text || this.busy || this.listening || !this.atlas.ready) return
      const a = this.atlas
      this.$refs.background.open = false
      const context = () => [a.device, a.focusedId, a.expanded, a.expanded && a.kind, a.filterKey, a.city, a.site,
        a.expanded && a.$refs.model?.current, a.expanded && a.$refs.model?.sub]
      const start = context()
      const controller = new AbortController()
      this.controller = controller
      this.advice = ''
      this.busy = true
      this.help = false
      this.rows = []
      this.analyzing = false
      this.status = '正在理解指令…'
      try {
        const { data } = await planCommand(text, controller.signal)
        if (controller.signal.aborted) return
        if (context().some((x, i) => x !== start[i])) throw Error('视图已切换，请重新发送')
        this.analyzing = true
        await execute(this, text, data, controller.signal)
        if (!controller.signal.aborted) this.input = ''
      } catch (error) {
        if (!controller.signal.aborted) this.status = error.message || '未完成，请重新描述目标'
      } finally {
        if (this.controller === controller) {
          this.busy = false
          if (this.pending && this.patrol) this.refresh(this.atlas.fleet, this.pending.old)
          this.pending = null
        }
      }
    }
  }
}
</script>
<style scoped>
.console-bar {
  position: absolute;
  z-index: 6;
  left: 50%;
  transform: translateX(-50%);
  bottom: 14px;
  width: min(490px, 46%);
  color: #edfaff;
  font-size: 16px;
  line-height: 1.5;
}
form, .result {
  background: linear-gradient(115deg,#0b3755f7,#061d3afc 70%);
  border: 1px solid #3b8daa;
  box-shadow: 0 8px 24px #010f2990, inset 0 1px #9ff8ff21;
  border-radius: 24px;
  padding: 6px 8px;
}
form, .notice, .event-row { display: flex; align-items: center; gap: 8px; }
button, input { background: none; border: 0; color: inherit; font: inherit; }
button { cursor: pointer; padding: 6px 9px; }
button:hover, b, .spark, .watch { color: var(--mint); }
button:disabled { opacity: .55; cursor: default; }
input { flex: 1; min-width: 0; font-size: 16px; }
input::placeholder { color: #a2bfdc; }
.spark { font-weight: 700; border-right: 1px solid #39627e; }
.send { background: #83fbe1; color: #032239; border-radius: 50%; width: 36px; height: 36px; padding: 0; font-size: 22px; }
.send:hover { color: #042944; background: #bdfff6; }
.result { padding: 10px 16px; margin-bottom: 8px; max-height: 36vh; overflow: auto; border-radius: 16px; }
.notice, .event-row { justify-content: space-between; }
.event-row { width: 100%; padding: 10px 0; text-align: left; border-top: 1px solid #305271; }
.event-row span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
b { white-space: nowrap; }
.advice { margin: 4px 0 8px; color: #96f0e9; }
.choice { color: #abd5ff; }
@media(max-width: 900px) { .console-bar { width: min(480px, 94%); position: relative; bottom: auto; margin: 10px 0; } }
.console-bar { width:min(570px,46%); bottom:2.6vh; }
form {
  border:1px solid #319cc9;
  border-radius:10px;
  background:linear-gradient(110deg,#09365af5,#061a35fa 40%,#072445fa);
  box-shadow:0 0 25px #008bce47, inset 0 0 22px #06549e38;
  padding:9px;
}
form:focus-within { border-color:#6cf8ed; }
form:before { content:""; position:absolute; bottom:0; left:33%; right:33%; height:2px; background:#6ff9ff; box-shadow:0 0 9px #1cd7ff; }
.spark { display:flex; align-items:center; gap:8px; padding-inline:6px 15px; font:700 20px/1 Arial; color:#76f6ff; }
input { font-size:clamp(16px,1.3vw,22px); padding:0 5px; }
.send { border-radius:5px; color:#07213d; font-weight:bold; }
.send:disabled { opacity:.8; }
.result { border-radius:10px; background:#061a33fa; }
@media(prefers-reduced-motion:no-preference) {
  .planning form:before { animation:progress 1s ease-in-out infinite alternate; }
  @keyframes progress { from { transform:translateX(-82%); } to { transform:translateX(82%); } }
}
@media(max-width:900px) {
  .console-bar { position:relative; width:min(520px,100%); bottom:auto; margin:10px 0 14px; }
  form { padding:6px; gap:4px; }
  .spark { gap:4px; padding-inline:4px 8px; font-size:16px; }
  .spark svg { width:22px; }
  input { font-size:15px; }
}

.spark svg { filter:drop-shadow(0 0 5px currentColor); }
.spark[data-phase="预警"] { color:#ffb561; }
.spark[data-phase="分析"], .spark[data-phase="听写"] { color:#64ffbf; }
@media (prefers-reduced-motion: no-preference) {
  .scan { animation: core 15s linear infinite; }
  .planning .scan { animation-duration:1.3s; }
  .spark[data-phase="分析"] .scan { animation-direction:reverse; }
  .spark[data-phase="预警"] svg { animation: warning 1.6s ease-in-out alternate infinite; }
}
@keyframes warning { to { opacity:.66; } }
@keyframes core { to { transform:rotate(360deg); } }
</style>
