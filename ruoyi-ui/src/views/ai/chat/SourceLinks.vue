<template>
  <div v-if="refs.length" class="manual-links">
    <button v-for="ref in refs" :key="ref.id + ref.seq" type="button" :disabled="loading"
            class="manual-link" @click.stop="show(ref)">
      <i class="el-icon-document" /> {{ ref.label }} ↗
    </button>
    <el-dialog v-if="page" :visible.sync="visible" :title="page.title" append-to-body
               width="min(850px, 94vw)" @closed="page = null">
      <div class="manual-page">
        <strong>{{ page.location }}</strong>
        <blockquote v-if="page.image">{{ page.body }}</blockquote>
        <img v-if="page.image" :src="'data:image/jpeg;base64,' + page.image" :alt="page.location" />
        <div v-else class="sheet">
          <div v-for="(row,i) in page.content.split('\n')" :key="i" :class="{ selected: i > 0 }">{{ row }}</div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>
<script>
import { references } from './citations'
import { readSource } from '@/api/ai/chat'
export default {
  props: { text: String },
  data: () => ({ visible: false, page: null, loading: false }),
  computed: {
    refs() { return references(this.text) }
  },
  methods: {
    async show(ref) {
      this.loading = true
      try {
        const result = await readSource(ref.id, ref.seq)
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
.manual-page { margin-top: -16px; max-height: 63vh; overflow: auto; overscroll-behavior: contain; overflow-wrap: anywhere; }
.manual-page strong { color: #146984; }
.manual-page blockquote, .sheet div { margin: 12px 0; padding: 12px; line-height: 1.75; background: #f3f7f9; white-space: pre-wrap; }
.manual-page blockquote, .sheet .selected { background: #e3f6fc; border-left: 3px solid #1988ad; }
.manual-page img { width: 100%; border: 1px solid #d7e1e5; }
</style>
