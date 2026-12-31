<template>
  <div class="alarm-list">
    <button class="bell" aria-haspopup="dialog" :class="{ hot: events.length || delayed }" @click="open()">
      <i class="el-icon-bell" /> {{ delayed ? '重连中' : loading ? '同步中' : '告警 ' + events.length }}
    </button>
    <dialog ref="drawer" :aria-label="heading" @click.self="$refs.drawer.close()" @close="closed">
      <section v-if="opened">
        <header>
          {{ heading }}{{ delayed || loading ? '' : ' · ' + rows.length }}
          <button aria-label="关闭告警" autofocus @click="$refs.drawer.close()">×</button>
        </header>
        <p v-if="delayed">告警暂不可用，正在重试</p>
        <p v-else-if="loading">同步中…</p>
        <p v-else-if="!rows.length">暂无未关闭告警</p>
        <button class="event" v-for="{ d, alert } in pageRows" :key="alert.alertId" @click="pick(alert)">
          <strong>{{ alert.alertType || '告警 #' + alert.alertId }} ↗</strong>
          <span>{{ d.deviceName || d.deviceNo || d.deviceId }} · {{ d.location || '待定位' }}</span>
          <span>{{ Number(alert.status) === 1 ? '已触发' : '已确认' }} · {{ alert.triggeredTime || '时间未知' }}</span>
        </button>
        <footer v-if="pages > 1">
          <button :disabled="page <= 1" @click="page--">上一页</button>
          {{ page }} / {{ pages }}
          <button :disabled="page >= pages" @click="page++">下一页</button>
        </footer>
      </section>
    </dialog>
  </div>
</template>
<script>
export default {
  props: { events: Array, loading: Boolean, delayed: Boolean },
  data: () => ({ page: 1, opened: false, deviceId:null }),
  computed: {
    heading() { return this.deviceId==null ? '全网告警' : '设备告警' },
    rows() {
      return this.deviceId==null ? this.events : this.events.filter(row=>String(row.d.deviceId)===String(this.deviceId))
    },
    pages() {
      return Math.max(1, Math.ceil(this.rows.length / 6))
    },
    pageRows() {
      return this.rows.slice((this.page - 1) * 6, this.page * 6)
    }
  },
  watch: {
    pages(n) {
      this.page = Math.min(n, this.page)
    }
  },
  methods: {
    closed() {
      this.opened = false
      this.$emit('hold', false)
    },
    open(deviceId=null) {
      this.deviceId=deviceId
      this.opened = true
      this.page = 1
      this.$nextTick(() => this.$refs.drawer?.showModal())
      this.$emit('hold', true)
    },
    pick(alert) {
      this.$refs.drawer.close()
      this.$emit('locate', alert)
    }
  }
}
</script>
<style scoped>
button {
  font: inherit;
  background: none;
  border: none;
  color: inherit;
  cursor: pointer;
}
.bell {
  white-space: nowrap;
  color: #80fde1;
  padding: 6px 0;
}
.hot,
.event strong {
  color: #ffba78;
}
dialog {
  background: #081f3d;
  color: #edf9ff;
  border: 1px solid #457493;
  border-radius: 20px;
  padding: 0;
  width: min(520px, 94vw);
  max-height: 85svh;
}
dialog::backdrop {
  background: #010e23ac;
}
section {
  padding: 20px;
}
header,
footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
header {
  position: sticky;
  top: 0;
  background: #081f3d;
  font-size: 26px;
  font-weight: 600;
  padding-bottom: 12px;
}
.event {
  display: grid;
  gap: 6px;
  text-align: left;
  border-top: 1px solid #34506d;
  width: 100%;
  padding: 15px 8px;
  font-size: 19px;
  overflow-wrap: anywhere;
}
.event:hover,
.event:focus-visible {
  background: #13395b;
}
.event span,
footer {
  font-size: 16px;
  color: #c0dbed;
}
button:disabled {
  opacity: 0.5;
}
@media (max-width: 1000px) {
  .bell {
    font-size: 16px;
  }
}
</style>
