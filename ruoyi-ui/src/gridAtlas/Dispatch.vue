<template>
  <div class="dispatch">
    <button v-if="!rows" :disabled="busy" @click="load">{{ busy ? '查询中…' : '智能派单' }}</button>
    <template v-else>
      <label v-for="(person, i) in rows" :key="person.username">
        <input type="radio" v-model="selected" :value="person.username" :disabled="busy" />
        <b v-if="!i">推荐</b> {{ person.name }} · {{ person.username }}
        <span
          >{{ person.team ? '同部门 · ' : '' }}同类 {{ person.experience }} 单 · 待办 {{ person.pending }}</span
        >
      </label>
      <button v-if="rows.length" :disabled="busy || !selected" @click="submit">确认派单</button>
      <button v-else :disabled="busy" @click="load">暂无候选 · 刷新</button>
      <button :disabled="busy" @click="rows = null">收起</button>
    </template>
  </div>
</template>
<script>
import { lookup, assign } from '@/api/equipment/insight'
export default {
  props: { alert: Object, recordId: Number },
  data: () => ({ busy: false, rows: null, selected: '' }),
  methods: {
    async load() {
      if (this.busy) return
      this.busy = true
      try {
        const { data } = await lookup(encodeURIComponent(this.alert.alertId) + '/crew', {
          deviceId: this.alert.deviceId
        })
        this.rows = data
        this.selected = data[0]?.username || ''
      } catch {
        this.rows = null
      } finally {
        this.busy = false
      }
    },
    async submit() {
      if (this.busy || !this.selected) return
      this.busy = true
      try {
        await assign(this.alert, this.recordId, this.selected)
        this.$emit('changed')
      } catch {
        this.rows = null
        this.$emit('refresh')
      } finally {
        this.busy = false
      }
    }
  }
}
</script>
<style scoped>
button {
  font: inherit;
  cursor: pointer;
  padding: 7px 12px;
  color: #84f3df;
  border: 1px solid #338c91;
  background: #0c3046;
  border-radius: 9px;
  margin: 4px 6px 4px 0;
}
label {
  display: block;
  cursor: pointer;
  padding: 7px 0;
}
span {
  display: block;
  font-weight: 400;
  color: #b0cee8;
}
b {
  color: #7ff9e1;
}
</style>
