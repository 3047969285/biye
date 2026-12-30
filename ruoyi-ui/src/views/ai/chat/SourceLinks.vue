<template>
  <div v-if="refs.length" class="manual-links">
    <button v-for="ref in refs" :key="ref.id + ':' + ref.seq" type="button" :disabled="loading"
            class="manual-link" @click.stop="show(ref)">
      <i class="el-icon-document" /> {{ ref.label }} ↗
    </button>
    <el-dialog v-if="page" :visible.sync="visible" :title="page.title" append-to-body
               width="min(850px, 94vw)" @opened="locate" @closed="page = null">
      <div class="location">{{ page.location }} · {{ match.boxes.length ? '原页定位' : '原文片段' }}</div>
      <div ref="scroll" class="manual-page">
        <div v-if="!page.image || !match.boxes.length" class="sheet">{{ match.before }}<mark>{{ match.excerpt }}</mark>{{ match.after }}</div>
        <div v-if="page.image" class="drawing">
          <img :src="'data:image/jpeg;base64,' + page.image" :alt="page.location" @load="locate" />
          <mark v-for="(box,n) in match.boxes" :key="n" :style="box" />
        </div>
      </div>
      <div v-if="page.image && match.boxes.length" class="excerpt">{{ match.excerpt }}</div>
    </el-dialog>
  </div>
</template>
<script>
import { references, highlights } from './citations'
import { readSource } from '@/api/ai/chat'
export default {
  props: { text: String, items: Array, answer: String },
  data: () => ({ visible: false, page: null, match: null, loading: false }),
  computed: {
    refs() { return this.items || references(this.text) }
  },
  methods: {
    locate() {
      const pane = this.$refs.scroll
      const mark = pane && pane.querySelector('mark')
      if (mark) pane.scrollTop += mark.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight * 0.3
    },
    async show(ref) {
      this.loading = true
      try {
        const result = await readSource(ref.id, ref.seq)
        this.match = highlights(result.data, ref, this.answer || this.text)
        this.page = result.data
        this.visible = true
      } catch {
        this.page = null
      } finally {
        this.loading = false
      }
    }
  }
}
</script>
<style scoped>
.manual-links { display: flex; gap: 6px; flex-wrap: wrap; margin: 9px 0; }
.manual-link { text-align: left; color: #126884; background: #e6f6fa; border: 0; padding: 7px 9px; cursor: pointer; border-radius: 8px; overflow-wrap: anywhere; }
.manual-link:hover { text-decoration: underline; }
.location { margin: -16px 0 10px; color: #146984; font-weight: bold; }
.manual-page { max-height: 55vh; overflow: auto; overscroll-behavior: contain; overflow-wrap: anywhere; }
.drawing { position: relative; }
.drawing img { width: 100%; display: block; }
.drawing mark { position: absolute; background: #ffdc42; opacity: .65; mix-blend-mode: multiply; outline: 3px solid #ffdc42; }
.sheet, .excerpt { white-space: pre-wrap; line-height: 1.85; padding: 12px; background: #f3f7f9; }
.excerpt { max-height: 10vh; overflow: auto; border-left: 3px solid #1988ad; }
.sheet mark { background: #ffe27a; padding: 3px 0; }
</style>
