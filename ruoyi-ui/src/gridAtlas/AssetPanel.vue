<template>
  <section class="assets">
    <span :style="{color: tint}">{{ state.label }}</span>
    <time v-if="row.observed">{{ new Date(Number(row.observed)).toLocaleString() }}</time>
    <div v-if="metrics">{{ metrics }}</div>
    <details>
      <summary>模型资产</summary>
      <template v-for="key in ['model','source']">
        <button v-if="row[key]" :key="key" @click="download(key)">{{ row[key] }} ↓</button>
      </template>
      <button v-if="row.model" :disabled="busy" @click="open">查看装配模型 ↗</button>
      <label v-hasPermi="['equipment:device:edit']">
        {{ busy ? '处理中…' : '上传 GLB / STEP / CAD' }}
        <input type="file" hidden :disabled="busy" accept=".glb,.step,.stp,.dxf,.dwg" @change="upload" />
      </label>
    </details>
  </section>
</template>
<script>
import request from '@/utils/request'
import { saveAs } from 'file-saver'
import { atlasPost } from './stationSync'
import { sampleState } from './sampleState'
export default {
  props:{ row:Object, offline:Boolean },
  data:()=>({ busy:false }),
  computed:{
    state() { return sampleState(this.row,this.offline) },
    tint() { return '#'+this.state.color.toString(16).padStart(6,'0') },
    metrics() {
      return [['temperature','℃'],['power','kW'],['vibration','mm/s'],['rpm','rpm']]
        .filter(([k]) => this.row[k] != null).map(([k,u]) => this.row[k]+' '+u).join(' · ')
    }
  },
  methods:{
    bytes(key) {
      const revision = key === 'model' ? this.row.revision : this.row.original
      return request({url:'/equipment/atlas/asset',params:{id:this.row.id,revision},responseType:'arraybuffer'})
    },
    async download(key) {
      const name = this.row[key]
      saveAs(new Blob([await this.bytes(key)]),name)
    },
    async upload(e) {
      const file = e.target.files[0]
      e.target.value = ''
      if (!file) return
      if (file.size > 8388608) return this.$message.warning('文件不能超过 8 MiB')
      const model = /\.glb$/i.test(file.name)
      const previous = model ? this.row.revision : this.row.original
      this.busy = true
      try {
        if (model) (await import('./assetPreview')).checkAsset(await file.arrayBuffer())
        if (previous) await this.$confirm('替换该设备已有的'+(model?'装配模型':'源图纸')+'？')
        const data = new FormData()
        data.append('file',file)
        data.append('id',this.row.id)
        data.append('previous',previous || '')
        await atlasPost('asset',data)
        this.$emit('refresh')
      } catch (err) { if (err instanceof Error) this.$message.warning(err.message) }
      finally { this.busy = false }
    },
    async open() {
      this.busy = true
      const rev = this.row.revision
      try {
        const [lib,bytes] = await Promise.all([import('./assetPreview'),this.bytes('model')])
        if (this._isDestroyed || rev !== this.row.revision) return
        const asset = await lib.preview(bytes)
        if (this._isDestroyed || rev !== this.row.revision) return asset.dispose()
        this.$emit('asset',asset)
      } catch {
        this.$message.warning('无法预览，请检查 GLB 资源')
      } finally { this.busy = false }
    }
  }
}
</script>
<style scoped>
.assets { font-size:clamp(15px,1vw,22px); line-height:1.7; color:#cedeef; }
time { margin-left:.6em; }
summary,label,button { color:#8aedd9; cursor:pointer; overflow-wrap:anywhere; }
button { background:#17344b; border:1px solid #59829566; font:inherit; border-radius:8px; margin:6px 0; max-width:100%; }
button:hover { background:#1e4a5f; }
button,label { display:block; padding:.3em .65em; text-align:left; }
</style>
