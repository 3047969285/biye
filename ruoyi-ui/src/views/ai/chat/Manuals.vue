<template>
  <div v-if="local" class="manuals">
    <input ref="pick" hidden multiple type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" @change="upload" />
    <el-button type="primary" plain icon="el-icon-upload2" size="small" :loading="busy" @click="$refs.pick.click()">
      {{ busy ? '正在入库 ' + progress : '批量上传 PDF、Word、Excel' }}
    </el-button>
    <div class="notice" role="status">{{ notice }}</div>
    <div v-if="failures.length" class="issues">
      <div v-for="(item,i) in failures" :key="i">{{ item }}</div>
    </div>
    <div class="files">
      <div v-for="file in files" :key="file.id" class="manual-row">
        <div>
          <b>{{ file.title }}</b>
          <div v-if="file.models || file.components" class="tags">
            {{ [file.models, file.components].filter(Boolean).join(' · ').replace(/\?/g, '型号待核对') }}
          </div>
          <div>{{ file.parts }} 个片段<span v-if="file.skipped"> · {{ file.skipped }} 页未识别</span></div>
        </div>
        <el-button type="text" class="remove" :disabled="busy" @click="remove(file)">删除</el-button>
      </div>
    </div>
    <div v-if="files.some(f => /\.xlsx?$/i.test(f.title))" class="notice">公式仅取已保存的缓存值，可能缺失或过期。</div>
  </div>
</template>
<script>
import { deleteDocument, localKnowledge, listManuals, uploadManual } from '@/api/ai/chat'
export default {
  data: () => ({ files: [], notice: '', failures: [], progress: '', local: false, busy: false }),
  async mounted() {
    try {
      this.local = (await localKnowledge()).data.ragMode === 'local_bge'
      if (this.local) await this.reload()
    } catch {
      this.local = false
    }
  },
  methods: {
    async reload() {
      if (this.local) this.files = (await listManuals()).data.items
    },
    async upload(event) {
      const batch = Array.from(event.target.files)
      event.target.value = ''
      if (!batch.length || this.busy) return
      this.failures = []
      this.busy = true
      this.$emit('busy', true)
      let added = 0
      let duplicates = 0
      try {
        for (const [n, file] of batch.entries()) {
          if (this.stopped) break
          this.progress = (n + 1) + ' / ' + batch.length
          this.notice = file.name
          if (!file.size || file.size > 10485760 || !/\.(pdf|docx?|xlsx?)$/i.test(file.name)) {
            this.failures.push(file.name + ' · 格式或大小无效，最大 10 MB')
            continue
          }
          try {
            const { data } = await uploadManual(file)
            if (data.duplicate) duplicates++
            else added++
          } catch {
            this.failures.push(file.name + ' · 导入失败')
          }
        }
        this.notice = batch.length === 1 && duplicates ? '该文件已入库'
          : '新增 ' + added + ' · 重复 ' + duplicates + ' · 失败 ' + this.failures.length
        if (!this.stopped) await this.reload()
      } finally {
        this.busy = false
        this.$emit('busy', false)
      }
    },
    async remove(file) {
      try {
        await this.$confirm('删除《' + file.title + '》的原文与索引？历史引用将失效。', '删除资料')
        await deleteDocument(file.id)
        this.notice = ""
        await this.reload()
      } catch {
        return
      }
    }
  },
  beforeDestroy() { this.stopped = true; this.$emit('busy', false) }
}
</script>
<style scoped>
.manuals { margin-bottom: 16px; }
.manuals > button { width: 100%; }
.notice { color: #587084; line-height: 1.7; font-size: 13px; }
.tags, .issues { font-size: 13px; max-height: 70px; overflow: auto; color: #136284; overflow-wrap: anywhere; }
.issues { color: #a64c22; }
.files { max-height: 170px; overflow: auto; }
.manual-row { display: flex; align-items: center; justify-content: space-between; padding: 9px 0; gap: 10px; color: #637487; border-bottom: 1px solid #e2e7ee; overflow-wrap: anywhere; line-height: 1.6; }
.manual-row b { color: #344960; }
.remove { color: #b74431; }
</style>
