<template>
  <details class="record">
    <summary>监测与检修</summary>
    <strong>{{ device.deviceNo || device.deviceId }} · {{ device.statusName || '状态未知' }}</strong>
    <template v-if="sources.reading">
      <time>采样 {{ sources.reading.time }}</time>
      <div class="samples">
        <span v-for="m in sources.reading.metrics" :key="m.label">{{ m.label }} <b>{{ m.value }}{{ m.value === '—' ? '' : m.unit }}</b></span>
      </div>
    </template>
    <p v-else>{{ busy ? '读取中…' : '暂无可用采样' }}</p>
    <section v-for="event in recent" :key="event.key">
      <b>{{ event.label }}</b> {{ event.title }}
      <time v-if="event.time">{{ event.time }} · {{ event.state }}</time>
    </section>
  </details>
</template>
<script>
import { businessTime, categories } from '../views/operations/report'
import { states } from '../views/equipment/workflow/rules'
export default {
  props: { device:Object, sources:Object, busy:Boolean },
  computed: {
    recent() {
      return categories.slice(1).map(({key,time,field,title}) => {
        const rows = this.sources[key]
        let latest, stamp
        for (const row of rows || []) {
          if (String(row.deviceId) !== String(this.device.deviceId)) continue
          const when = businessTime(row[time])
          if (when && (!stamp || when > stamp)) {
            latest = row
            stamp = when
          }
        }
        const empty = !rows ? (this.busy ? '读取中…' : '数据不可用') : '暂无有效记录'
        const value = latest && latest[field]
        const label = key === 'maintenance' ? ['','预防性','纠正性','预测性','紧急'][Number(value)] : ''
        return {key,label:'最近'+title,title:latest ? label || value || '未分类' : empty,
          state:latest && (states[key][latest.status] || '状态未知'),time:stamp}
      })
    }
  }
}
</script>
<style scoped>
.record { color:#d7e7f6; font-size:clamp(16px,1.08vw,24px); margin:1.3vh 0; overflow-wrap:anywhere; }
summary { cursor:pointer; color:#82e8d8; }
time,strong { display:block; margin-top:.6em; }
time { color:#aac6de; }
.samples { display:grid; gap:.5em; margin:1em 0; }
.samples span { display:flex; justify-content:space-between; }
.samples b { color:#87f1dc; }
section { padding:.7em 0; border-top:1px solid #96b1c932; }
</style>
