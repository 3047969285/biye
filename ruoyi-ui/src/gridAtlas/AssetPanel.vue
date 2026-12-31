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
      <button v-if="row.model" :disabled="busy" @click="open('model')">查看装配模型 ↗</button>
      <button v-if="row.source" :disabled="busy" @click="open('source')">预览工程图 ↗</button>
      <template v-if="row.slot">
        <button v-if="chosen && chosen !== row.displayRevision" v-hasPermi="['equipment:device:edit']"
          :disabled="busy" @click="apply(chosen)">应用到场站机位</button>
        <button v-if="row.displayRevision" v-hasPermi="['equipment:device:edit']"
          :disabled="busy" @click="apply('')">恢复通用模型</button>
      </template>
      <label v-hasPermi="['equipment:device:edit']">
        {{ busy ? '处理中…' : '上传 GLB / STEP / CAD' }}
        <input type="file" hidden :disabled="busy" accept=".glb,.step,.stp,.dxf,.dwg" @change="upload" />
      </label>
    </details>
  </section>
</template>
<script>
import Message from 'element-ui/lib/message'
import MessageBox from 'element-ui/lib/message-box'
import 'element-ui/lib/theme-chalk/message-box.css'
import request from '@/utils/request'
import { saveAs } from 'file-saver'
import { atlasPost } from './stationSync'
import { sampleState } from './sampleState'
export default {
  props:{ row:Object, offline:Boolean },
  data:()=>({ busy:false, chosen:'' }),
  watch:{
    'row.revision'() { this.chosen = '' },
    'row.original'() { this.chosen = '' }
  },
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
      if (file.size > 8388608) return Message.warning('文件不能超过 8 MiB')
      const model = /\.glb$/i.test(file.name)
      const previous = model ? this.row.revision : this.row.original
      this.busy = true
      try {
        if (model) (await import('./assetPreview')).checkAsset(await file.arrayBuffer())
        if (previous) await MessageBox.confirm('替换该设备已有的'+(model?'装配模型':'源图纸')+'？')
        const data = new FormData()
        data.append('file',file)
        data.append('id',this.row.id)
        data.append('previous',previous || '')
        await atlasPost('asset',data)
        this.$emit('refresh')
      } catch (err) { if (err instanceof Error) Message.warning(err.message) }
      finally { this.busy = false }
    },
    async apply(revision) {
      this.busy = true
      try {
        await atlasPost('display',{id:this.row.id,previous:this.row.displayRevision || '',revision})
        this.$emit('refresh')
        Message.success(revision ? '已应用到场站' : '已恢复通用模型')
      } catch { /* request displays server errors */ }
      finally { this.busy = false }
    },
    async open(key) {
      this.busy = true
      this.chosen = ''
      const field = key === 'model' ? 'revision' : 'original'
      const rev = this.row[field]
      try {
        const [lib,bytes] = await Promise.all([import('./assetPreview'),this.bytes(key)])
        if (this._isDestroyed || rev !== this.row[field]) return
        const asset = await lib.preview(bytes,this.row[key])
        if (this._isDestroyed || rev !== this.row[field]) return asset.dispose()
        if (asset.root.userData.skipped) Message.warning('已略过 '+asset.root.userData.skipped+' 个未支持的图元')
        const extent = asset.bounds.getSize(asset.bounds.min.clone())
        if (Math.min(extent.x,extent.y,extent.z) > extent.length()*1e-6 && !asset.root.userData.skipped) this.chosen = rev
        else if (!asset.root.userData.skipped) Message.info('平面图仅供预览')
        this.$emit('asset',asset)
      } catch {
        Message.warning('未能解析有效几何体，请检查文件和格式')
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
