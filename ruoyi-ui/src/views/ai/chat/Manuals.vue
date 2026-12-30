<template>
  <div v-if="local" class="manuals">
    <input ref="pick" hidden type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" @change="upload" />
    <el-button type="primary" plain icon="el-icon-upload2" size="small" :loading="busy" @click="$refs.pick.click()">
      {{ busy ? '解析并向量化中…' : '上传 PDF、Word、Excel' }}
    </el-button>
    <div class="notice" role="status">{{ notice }}</div>
    <div class="files">
      <div v-for="file in files" :key="file.id" class="manual-row">
        <div>
          <b>{{ file.title }}</b>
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
  data: () => ({ files: [], notice: '', local: false, busy: false }),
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
      const file = event.target.files[0]
      event.target.value = ''
      if (!file || this.busy) return
      if (!file.size || file.size > 10485760) return this.$message.warning('请选择非空文件，最大 10 MB')
      this.notice = ''
      this.busy = true
      this.$emit('busy', true)
      try {
        const { data } = await uploadManual(file)
        this.notice = data.duplicate ? '该文件已入库' : '已入库 · ' + data.parts + ' 个片段'
        await this.reload()
      } catch {
        await this.reload()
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
  beforeDestroy() { this.$emit('busy', false) }
}
</script>
<style scoped>
.manuals { margin-bottom: 16px; }
.manuals > button { width: 100%; }
.notice { color: #587084; line-height: 1.7; font-size: 13px; }
.files { max-height: 170px; overflow: auto; }
.manual-row { display: flex; align-items: center; justify-content: space-between; padding: 9px 0; gap: 10px; color: #637487; border-bottom: 1px solid #e2e7ee; overflow-wrap: anywhere; line-height: 1.6; }
.manual-row b { color: #344960; }
.remove { color: #b74431; }
</style>
