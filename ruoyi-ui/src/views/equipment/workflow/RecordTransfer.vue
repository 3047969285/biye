<template>
  <el-dialog :title="isAlert ? '关联故障' : '关联维护'" :visible.sync="visible" append-to-body
    width="min(560px, 94vw)" :close-on-click-modal="false" :show-close="!saving" :close-on-press-escape="!saving">
    <section v-loading="busy" class="transfer">
      <el-alert v-if="error" type="warning" :closable="false" :title="error" />
      <template v-else-if="source">
        <strong>{{ source.deviceName || source.deviceNo || source.deviceId }}</strong>
        <p>{{ isAlert ? '告警' : '故障' }} #{{ source[kind + 'Id'] }} · {{ states[kind][source.status] || '状态未知' }}</p>
        <p>{{ source.alertMessage || source.faultDescription || '暂无描述' }}</p>
        <div v-for="item in links" :key="item.faultId || item.recordId" class="linked">
          <el-tag size="small">{{ states[target][item.status] || '状态未知' }}</el-tag>
          {{ isAlert ? '故障 #' + item.faultId : '维护 #' + item.recordId }}
          <p>{{ item.faultDescription || item.description }}</p>
          <p v-if="item.resolutionNotes">处理说明 · {{ item.resolutionNotes }}</p>
        </div>
        <el-form v-if="creatable" :model="form" label-position="top" size="small">
          <el-form-item v-if="isAlert" label="故障代码" required>
            <el-input v-model.trim="form.code" maxlength="20" placeholder="填写现场核实的故障代码" />
          </el-form-item>
          <el-form-item :label="isAlert ? '故障发现时间' : '计划维护时间'" required>
            <el-date-picker v-model="form.date" type="datetime" value-format="yyyy-MM-dd HH:mm:ss"
              placeholder="选择日期和时间" style="width:100%" />
          </el-form-item>
          <el-form-item :label="isAlert ? '故障描述' : '纠正性维护计划'" required>
            <el-input v-model="form.description" type="textarea" :rows="3" maxlength="2000" />
          </el-form-item>
          提交后{{ isAlert ? '故障进入待处理' : '维护进入安排中' }}，原记录状态保持不变。
        </el-form>
        <p v-else-if="!links.length">暂无关联记录。请核实来源状态和新增权限。</p>
      </template>
    </section>
    <div slot="footer" class="actions">
      <el-button size="small" :disabled="busy" @click="refresh">重新核对</el-button>
      <el-button v-if="links.length" size="small" :disabled="busy" @click="goToList">查看设备记录</el-button>
      <el-button v-if="creatable" size="small" type="primary" :disabled="busy" :loading="saving"
        @click="submit">{{ isAlert ? '登记故障' : '安排维护' }}</el-button>
    </div>
  </el-dialog>
</template>

<script>
import { getAlertRecord } from '@/api/equipment/alertRecord'
import { getFaultRecord, listFaultRecordByDeviceId, addFaultRecord } from '@/api/equipment/faultRecord'
import { listMaintenanceRecordByDeviceId, addMaintenanceRecord } from '@/api/equipment/maintenanceRecord'
import { checkPermi } from '@/utils/permission'
import { states, routes, draftFor, reference, mayCreate, related } from './rules'

export default {
  name: 'RecordTransfer',
  props: { kind: { type: String, required: true } },
  data() {
    return {
      states, visible: false, busy: false, saving: false, error: '', row: null, source: null,
      links: [], form: { date: null, code: '', description: '' }, revision: 0
    }
  },
  computed: {
    isAlert() { return this.kind === 'alert' },
    target() { return this.isAlert ? 'fault' : 'maintenance' },
    creatable() {
      return !this.error && this.permitted('add', this.target) && mayCreate(this.kind, this.source, this.links)
    }
  },
  methods: {
    permitted(action, entity) {
      return checkPermi(['equipment:' + entity + 'Record:' + action])
    },
    show(row) {
      if (this.saving) return
      this.row = row
      this.source = null
      this.links = []
      this.form = { date: null, code: '', description: '' }
      this.visible = true
      this.refresh()
    },
    async inspect(row) {
      if (!this.permitted('query', this.kind) || !this.permitted('list', this.target)) {
        throw new Error('无权查询关联数据')
      }
      reference(this.kind, row)
      const id = this.kind + 'Id'
      const read = this.isAlert ? getAlertRecord : getFaultRecord
      const list = this.isAlert ? listFaultRecordByDeviceId : listMaintenanceRecordByDeviceId
      const { data } = await read(row[id])
      if (!data || data[id] !== row[id] || !data.deviceId || data.deviceId !== row.deviceId) {
        throw new Error('来源记录已变化')
      }
      const response = await list(encodeURIComponent(data.deviceId))
      return { source: data, links: related(this.kind, data, response.data) }
    },
    async refresh() {
      const token = ++this.revision
      this.busy = true
      this.error = ''
      try {
        const result = await this.inspect(this.row)
        if (token === this.revision) Object.assign(this, result)
      } catch (e) {
        if (token === this.revision) this.error = '无法核对来源和关联记录，请重试。'
      } finally {
        if (token === this.revision) this.busy = false
      }
    },
    async submit() {
      if (!this.creatable || this.busy) return
      let payload
      try {
        payload = draftFor(this.kind, this.source, this.form)
      } catch (e) {
        return this.$modal.msgWarning(e.message)
      }
      this.saving = this.busy = true
      try {
        const latest = await this.inspect(this.row)
        Object.assign(this, latest)
        if (!this.creatable) return this.$modal.msgWarning('来源状态或关联记录已变化，请重新核对')
        await (this.isAlert ? addFaultRecord : addMaintenanceRecord)(payload)
        this.$emit('saved')
        await this.refresh()
        if (!this.error && !this.creatable) this.$modal.msgSuccess('已登记，原记录仍需独立核实')
        else this.error = '已提交，暂未核实新记录，请先回查，勿重复登记。'
      } catch (e) {
        this.error = '未能确认提交结果，请先重新核对，勿重复登记。'
      } finally {
        this.saving = this.busy = false
      }
    },
    goToList() {
      this.visible = false
      this.$router.push({ path: routes[this.target], query: { deviceId: this.row.deviceId } })
    }
  }
}
</script>

<style scoped>
.transfer { min-height: 92px; overflow-wrap: anywhere; }
.linked { border-left: 3px solid #d27a32; background: #faf7f2; padding: 12px; margin-bottom: 14px; }
.linked p { margin-bottom: 0; }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.actions .el-button { margin: 0; }
</style>
