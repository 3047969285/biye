<template>
  <section class="part-chat" @keydown.stop @wheel.stop>
    <details v-if="manuals.length" class="part-library">
      <summary>关联手册 · {{ manuals.length }}</summary>
      <SourceLinks :items="manuals" />
    </details>
    <button class="trigger" :aria-expanded="open" @click="toggle">
      <i class="el-icon-cpu" /> {{ open ? '收起问答' : '追问 AI' }}
    </button>
    <div v-if="open" class="dialogue">
      <div ref="log" class="log" aria-live="polite">
        <div v-for="(turn,n) in turns" :key="n">
          <strong>{{ turn.question }}</strong>
          <div>{{ turn.answer }}</div>
          <SourceLinks v-if="turn.citations" :answer="turn.answer" :text="turn.citations.join(' ')" />
          <details v-if="turn.evidence.length">
            <summary>查看依据 · {{ turn.evidence.length }}</summary>
            <div v-for="(item,i) in turn.evidence" :key="i" class="source">{{ item }}</div>
          </details>
        </div>
        <div v-if="busy">正在核对记录…</div>
      </div>
      <button v-if="!turns.length && !busy" class="hint" @click="ask('最近有相关告警或维修记录吗？')">查告警与维修 ↗</button>
      <form @submit.prevent="ask(draft)">
        <input ref="input" v-model="draft" maxlength="500" placeholder="询问这个零件…" aria-label="零件追问" />
        <button :disabled="busy || !draft.trim()" aria-label="发送追问">↑</button>
      </form>
    </div>
  </section>
</template>
<script>
import SourceLinks from '@/views/ai/chat/SourceLinks'
import { askPart, lookup } from '@/api/equipment/insight'
export default {
  components: { SourceLinks },
  props: { deviceId: String, part: String },
  data: () => ({ manuals: [], open: false, draft: '', busy: false, turns: [] }),
  mounted() {
    this.resize = new ResizeObserver(() => this.$emit('layout'))
    this.resize.observe(this.$el)
    this.timer = setTimeout(async () => {
      try {
        const { data } = await lookup('manuals', { deviceId: this.deviceId, part: this.part })
        this.manuals = data.items.map(item => ({
          ...item, label: (item.model || '通用参考') + ' · ' + item.label
        }))
      } catch {
        this.manuals = []
      }
    }, 120)
  },
  beforeDestroy() {
    clearTimeout(this.timer)
    this.resize.disconnect()
    if (this.controller) this.controller.abort()
  },
  methods: {
    toggle() {
      this.open = !this.open
      if (this.open) this.$nextTick(() => this.$refs.input.focus({ preventScroll: true }))
    },
    scroll() {
      this.$nextTick(() => {
        const log = this.$refs.log
        if (log) log.scrollTop = log.scrollHeight
        this.$emit('layout')
      })
    },
    async ask(text) {
      const question = text.trim()
      if (!question || this.busy) return
      this.busy = true
      this.draft = ''
      this.scroll()
      const previous = this.turns.slice(-2).map(item => item.question)
      this.controller = new AbortController()
      try {
        const { data } = await askPart({ deviceId: this.deviceId, part: this.part, question, previous }, this.controller.signal)
        this.turns = [...this.turns.slice(-9), { question, ...data }]
        return true
      } catch {
        if (!this.draft) this.draft = question
      } finally {
        this.busy = false
        this.scroll()
      }
    }
  }
}
</script>
<style scoped>
.part-library summary { cursor:pointer; font-size:16px; color:#bbd5e8; }
.part-library { max-height: 24vh; overflow-y: auto; scrollbar-width: thin; }
.part-chat ::v-deep .manual-link { color: #a9efff; border: 1px solid #235073; background: #092944; font-size: 14px; line-height: 1.45; }
.part-chat ::v-deep .manual-link:hover { background: #0a4268; }
.part-chat { margin: 10px 0; color: #e4f6ff; font-size: 15px; line-height: 1.6; }
.part-chat button { cursor: pointer; background: #0a3456; border: 1px solid #35799a; color: #83f6ff; border-radius: 9px; padding: 7px 12px; font: inherit; }
.part-chat button:hover { background: #15527a; }
.part-chat button:disabled { opacity: .55; }
.dialogue { margin-top: 8px; background: #031a34ed; border-radius: 10px; padding: 10px; }
.log { max-height: min(29vh,300px); overflow: auto; overscroll-behavior: contain; overflow-wrap: anywhere; white-space: pre-line; }
.log strong { display: block; color: #66deff; margin: 6px 0; }
.log details { cursor: pointer; color: #97c6e3; margin: 8px 0; }
.source { border-top: 1px solid #264566; padding: 6px 0; }
.part-chat form { display: flex; gap: 4px; margin-top: 8px; }
.part-chat input { min-width: 0; flex: 1; color: white; background: #0c2946; border: 1px solid #336388; padding: 8px; border-radius: 8px; }
</style>
