<template>
  <details v-if="rows.length" class="mapping">
    <summary>机位绑定</summary>
    <label v-for="row in rows" :key="row.id">
      <span>{{ row.title }}</span>
      <button v-if="legacy.some(pair => pair[0] === row.id)" :disabled="busy"
        @click="$emit('assign',row.id,legacy.find(pair => pair[0] === row.id)[1])">导入本机</button>
      <select :disabled="busy" :value="bindings.get(row.id) || ''" @change="$emit('assign', row.id, $event.target.value)">
        <option value="">未绑定</option>
        <option v-for="s in row.slots" :key="s.id" :value="s.id" :disabled="occupied.has(s.id) && bindings.get(row.id)!==s.id">
          {{ s.label }}
        </option>
      </select>
    </label>
  </details>
</template>
<script>
import { slots } from './placements'
import { modelOf } from './catalogue'
export default {
  props: { devices:Array, busy:Boolean, legacy:Array, bindings: Map },
  computed: {
    rows() {
      return this.devices.map(d => {
        const type = modelOf(d)
        return { id:String(d.deviceId), title:[d.deviceName,d.deviceNo || d.deviceId].filter(Boolean).join(' · '),
          slots:slots.filter(s => s.type === type) }
      }).filter(row => row.slots.length)
    },
    occupied() { return new Set(this.bindings.values()) }
  }
}
</script>
<style scoped>
.mapping { margin:16px 0; color:#8de9db; font-size:18px; }
.mapping summary { cursor:pointer; }
.mapping label { display:flex; align-items:center; justify-content:space-between; gap:1em; padding-top:12px; color:white; }
.mapping span { overflow-wrap:anywhere; }
.mapping select { background:#152e46; color:#ecf7ff; padding:8px; border:1px solid #7499b552; border-radius:8px; font:inherit; }
</style>
