<template>
  <section class="insight">
    <nav>
      <button v-if="canTrend" :aria-pressed="tab === 'trend'" @click="open('trend')">故障预测</button>
      <button :aria-pressed="tab === 'cases'" @click="open('cases')">故障知识库</button>
    </nav>
    <div v-if="tab" class="results" aria-live="polite">
      <p v-if="loading">读取中…</p>
      <button v-else-if="error" @click="load">读取失败 · 重试</button>
      <template v-else-if="tab === 'cases'">
        <p v-if="!rows.length">暂无匹配的已解决案例</p>
        <template v-else>
          <input type="search" v-model.trim="query" placeholder="搜索近期案例" aria-label="搜索近期案例" />
          <details v-for="item in matches" :key="item.id">
            <summary>{{ item.localMatch ? '本机' : '同类' }} · {{ item.title || '告警 #' + item.id }}</summary>
            <time>{{ item.closed }} · #{{ item.id }}</time>
            <p>{{ item.outcome }}</p>
          </details>
          <p v-if="!matches.length">无匹配结果</p>
        </template>
      </template>
      <template v-else-if="rows.length">
        <p>下一周期 · {{ nextTime }}</p>
        <div class="metric" v-for="r in rows" :key="r.metric">
          <span>{{ r.metric }}</span>
          <svg viewBox="0 0 80 26" aria-hidden="true"><polyline :points="line(r.history)" /></svg>
          <span
            >{{ r.last }} → <b>{{ +r.next.toFixed(3) }}</b> {{ r.unit }}</span
          >
        </div>
        <button v-if="diagnose && !advice" :disabled="thinking" @click="predict">
          {{ thinking ? '研判中…' : retry ? 'AI 不可用 · 重试' : 'AI 风险研判' }}
        </button>
        <template v-if="advice">
          <b>潜在风险</b>
          <p>{{ advice.cause }}</p>
          <b>核查建议</b>
          <p>{{ advice.plan }}</p>
        </template>
      </template>
      <p v-else>近期连续采样不足</p>
    </div>
  </section>
</template>
<script>
import { checkPermi } from '@/utils/permission'
import { lookup, forecast } from '@/api/equipment/insight'
export default {
  props: { deviceId: String, alert: Object, part: String, diagnose: Boolean },
  data: () => ({
    canTrend: checkPermi(['equipment:status:list']),
    tab: '',
    query: '',
    rows: [],
    loading: false,
    error: false,
    advice: null,
    retry: false,
    thinking: false,
    version: 0
  }),
  computed: {
    nextTime() {
      const point = this.rows[0]
      const time = new Date(point.sampledAt + point.horizonSeconds * 1000)
      return time.toLocaleTimeString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' })
    },
    matches() {
      return this.rows.filter((r) => [r.title, r.outcome].some((v) => v?.includes(this.query)))
    }
  },
  mounted() {
    document.addEventListener('visibilitychange', this.resume)
  },
  beforeDestroy() {
    document.removeEventListener('visibilitychange', this.resume)
    this.version++
    clearTimeout(this.timer)
  },
  methods: {
    resume() {
      if (this.tab && !document.hidden && !this.loading) this.load()
    },
    open(tab) {
      this.tab = tab === this.tab ? '' : tab
      this.query = ''
      this.load()
    },
    async load() {
      clearTimeout(this.timer)
      const version = ++this.version
      if (!this.tab) return
      this.loading = true
      this.error = this.retry = this.thinking = false
      this.advice = null
      const params = { deviceId: this.deviceId }
      if (this.tab === 'cases' && this.alert)
        Object.assign(params, { alertId: this.alert.alertId, part: this.part })
      try {
        const { data } = await lookup(this.tab, params)
        if (version !== this.version) return
        if (!Array.isArray(data)) throw Error()
        this.rows = data
        if (this.tab === 'trend' && !data.length) {
          this.timer = setTimeout(this.resume, 60000)
        } else if (this.tab === 'trend') {
          const expires = data[0].sampledAt + data[0].horizonSeconds * 1000
          this.timer = setTimeout(() => {
            if (document.hidden) this.rows = []
            else this.load()
          }, Math.max(5000, expires - Date.now()))
        }
      } catch {
        if (version === this.version) this.error = true
      } finally {
        if (version === this.version) this.loading = false
      }
    },
    async predict() {
      if (this.thinking) return
      const version = this.version
      this.thinking = true
      try {
        const { data } = await forecast(this.deviceId, this.rows[0].sampledAt)
        if (!data?.cause || !data?.plan) throw Error()
        if (this.version === version) this.advice = data
      } catch {
        if (this.version === version) this.retry = true
      } finally {
        if (this.version === version) this.thinking = false
      }
    },
    line(values) {
      const min = Math.min(...values)
      const span = Math.max(...values) - min
      return values
        .map((v, i) => [(i * 80) / (values.length - 1), span ? 24 - (22 * (v - min)) / span : 13].join(','))
        .join(' ')
    }
  }
}
</script>
<style scoped>
.insight {
  width: 100%;
  margin: 10px 0;
  font-size: clamp(16px, 1.15vw, 23px);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
nav,
.metric {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
button,
input {
  background: #0c2b49;
  border: 1px solid #376183;
  padding: 7px 10px;
  color: #d7eeff;
  border-radius: 9px;
  font: inherit;
}
button,
summary {
  cursor: pointer;
}
button[aria-pressed='true'],
b {
  color: #7ff9e1;
  border-color: #65e4ce;
}
input {
  width: 100%;
}
.results {
  margin: 12px 0;
  padding-left: 10px;
  border-left: 2px solid #36849e;
}
.metric,
details {
  margin: 9px 0;
}
svg {
  width: 21%;
  fill: none;
  stroke: #71eadb;
  stroke-width: 2;
}
p {
  margin: 5px 0 10px;
}
time {
  color: #a7c9e3;
}
</style>
