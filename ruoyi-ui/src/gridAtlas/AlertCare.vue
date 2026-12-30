<template>
  <section class="care" aria-label="告警诊断与工单">
    <header v-if="diagnose">AI 研判 · {{ part || '整机' }}</header>
    <strong>{{ alert.alertType }} · #{{ alert.alertId }}</strong>
    <div v-if="draft && !order" class="advice">
      <b>巡检草稿 · {{ draft.evidence }}</b>
      <p>{{ draft.cause }}</p>
      <p>{{ draft.plan }}</p>
      <p v-if="draft.peers">{{ draft.peers }}</p>
    </div>
    <div v-else-if="advice" class="advice">
      <b>可能原因</b>
      <p>{{ advice.cause }}</p>
      <b>处理建议</b>
      <p>{{ advice.plan }}</p>
    </div>
    <p v-else-if="thinking" role="status">正在分析告警…</p>
    <button v-else-if="diagnose" @click="analyze">诊断不可用 · 重试</button>
    <template v-if="readable">
      <button v-if="failed" @click="sync">工单待核实 · 重新查询</button>
      <p v-else-if="!ready">正在核对工单…</p>
      <template v-else-if="order">
        <strong>工单 #{{ order.recordId }} · {{ states[order.status] }}</strong>
        <p v-if="order.performedBy">执行人 · {{ order.performedBy }}</p>
        <Dispatch ref="dispatch"
          v-else-if="canDispatch && !editing"
          :key="order.recordId"
          :alert="alert"
          :record-id="order.recordId"
          @refresh="sync"
          @changed="assigned"
        />
        <button v-if="canFinish && !editing" class="primary" @click="editing = true">
          {{ order.status === 1 ? '复核并解决告警' : '提交处理结果' }}
        </button>
        <form v-if="editing && canFinish" @submit.prevent="finish">
          <textarea
            v-model.trim="outcome"
            required
            rows="3"
            maxlength="1000"
            aria-label="实际处理结果"
            placeholder="填写实际处理结果与复核结论"
          />
          <button class="primary" :disabled="saving || reading || !outcome">
            {{ order.status === 1 ? '确认解决告警' : '完工并解决告警' }}
          </button>
          <button type="button" :disabled="saving" @click="editing = false">取消</button>
        </form>
      </template>
      <button v-else-if="canCreate" class="primary" :disabled="thinking || saving || reading" @click="create">
        {{ saving ? '正在建单…' : Number(alert.status) === 1 ? '确认告警并建单' : '生成运维工单' }}
      </button>
    </template>
  </section>
</template>
<script>
import Message from 'element-ui/lib/message'
import { analyzeAlert, currentOrder, createOrder, finishOrder } from '@/api/equipment/alertOrder'
import { lookup } from '@/api/equipment/insight'
import { checkPermi } from '@/utils/permission'
import { states } from '../views/equipment/workflow/rules'
const can = (key) => checkPermi(['equipment:' + key])
export default {
  components: { Dispatch: () => import('./Dispatch') },
  props: { draft: Object, alert: Object, part: String, diagnose: Boolean, revision: Number },
  data: () => ({
    states: states.maintenance,
    advice: null,
    thinking: false,
    order: null,
    reading: false,
    ready: false,
    failed: false,
    editing: false,
    saving: false,
    outcome: ''
  }),
  computed: {
    readable() {
      return can('maintenanceRecord:list')
    },
    canCreate() {
      return can('maintenanceRecord:add') && (Number(this.alert.status) === 3 || can('alertRecord:edit'))
    },
    canDispatch() {
      return (
        this.order.status === 2 &&
        Number(this.alert.status) === 3 &&
        can('maintenanceRecord:edit') &&
        checkPermi(['system:user:list'])
      )
    },
    canFinish() {
      return Number(this.alert.status) === 3 && can('maintenanceRecord:edit') && can('alertRecord:edit')
    }
  },
  created() {
    this.sync()
    if (this.diagnose && !this.draft) this.analyze()
  },
  beforeDestroy() {
    this.dead = true
  },
  watch: { revision: 'sync' },
  methods: {
    assigned() {
      this.sync()
      this.$emit('changed')
    },
    async analyze() {
      if (this.thinking) return
      this.thinking = true
      try {
        const { data } = await analyzeAlert(this.alert, this.part)
        if (!this.dead && data?.cause && data?.plan) this.advice = data
      } catch {
        this.advice = null
      } finally {
        this.thinking = false
      }
    },
    accept(row) {
      if (row && (row.deviceId !== this.alert.deviceId || !row.recordId || ![1, 2, 3].includes(row.status)))
        throw Error()
      if (this.order?.recordId !== row?.recordId || (this.order?.status !== row?.status && row?.status === 1)) {
        this.editing = false
        this.outcome = ''
      }
      this.order = row || null
      this.ready = true
      this.failed = false
    },
    async sync() {
      if (!this.readable || this.dead || this.saving) return
      if (this.reading) {
        this.queued = true
        return
      }
      this.reading = true
      try {
        const { data } = await currentOrder(this.alert)
        if (!this.dead) this.accept(data)
      } catch {
        this.failed = true
      } finally {
        this.reading = false
        if (this.queued) {
          this.queued = false
          this.sync()
        }
      }
    },
    async create() {
      if (this.saving || this.order || this.thinking || this.reading) return
      this.saving = true
      try {
        const draft = this.draft
        if (draft) {
          const { data: current } = await lookup('patrol/' + draft.id + '/draft')
          if (this.dead || draft !== this.draft || current.signature !== draft.signature ||
              current.cause !== draft.cause || current.plan !== draft.plan || current.alertId !== this.alert.alertId ||
              current.deviceId !== this.alert.deviceId) {
            Message.warning('巡检草稿已更新，请重新核对')
            return
          }
        }
        const advice = this.draft ? { cause: this.draft.cause,
          plan: [this.draft.plan, this.draft.evidence, this.draft.peers].filter(Boolean).join(' · ') } : this.advice
        const { data } = await createOrder(this.alert, this.part, advice)
        if (!data) throw Error()
        this.accept(data)
        this.$emit('changed')
      } catch {
        this.failed = true
      } finally {
        this.saving = false
      }
    },
    async finish() {
      if (!this.outcome || !this.order || this.saving || this.reading) return
      this.saving = true
      try {
        await finishOrder(this.alert, this.order.recordId, this.outcome)
        Message.success('处理结果已保存，告警已解决')
        this.$emit('changed')
        this.editing = false
        this.ready = false
      } catch {
        this.failed = true
      } finally {
        this.saving = false
      }
    }
  }
}
</script>
<style scoped>
.care {
  font-size: clamp(16px, 1.16vw, 23px);
  width: 100%;
  line-height: 1.48;
  overflow-wrap: anywhere;
}
header {
  color: #85f9e9;
  font-weight: 600;
  font-size: 1.18em;
  margin-bottom: 12px;
}
.advice {
  max-height: 32vh;
  overflow: auto;
  padding-right: 8px;
}
b {
  color: #b3d9fa;
  font-weight: 500;
}
p {
  margin: 3px 0 12px;
}
strong {
  display: block;
  color: #ffca8c;
  margin: 12px 0;
}
button,
textarea {
  background: #0d2b49;
  color: #cfedff;
  border: 1px solid #427699;
  border-radius: 12px;
  font: inherit;
  padding: 9px 12px;
  cursor: pointer;
  margin: 4px 0;
}
textarea {
  width: 100%;
  resize: vertical;
  cursor: text;
}
.primary {
  background: #7af6df;
  color: #06203a;
  font-weight: 600;
  border: 0;
  width: 100%;
}
button:disabled {
  opacity: 0.65;
  cursor: wait;
}
@media (max-width: 950px) {
  .care {
    max-width: 100%;
  }
  .advice {
    max-height: 21vh;
  }
}
</style>
