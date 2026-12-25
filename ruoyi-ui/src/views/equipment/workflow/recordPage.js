import { routes, originOf, resolutionError, reference } from './rules'
import { checkPermi } from '@/utils/permission'
import { getAlertRecord, updateAlertRecord } from '@/api/equipment/alertRecord'

export default function recordPage(kind) {
  return {
    data() {
      return { confirming: false, saving: false, listVersion: 0 }
    },
    created() {
      this.applyDeviceLink(this.$route)
    },
    watch: {
      $route(to) {
        if (to.path !== routes[kind]) return
        this.applyDeviceLink(to)
        this.getList()
      }
    },
    methods: {
      originOf,
      applyDeviceLink(route) {
        const id = route.query.deviceId
        if (typeof id !== 'string' || !id.trim()) return
        this.queryParams.deviceId = id
        this.queryParams.pageNum = 1
        if (kind === 'alert') this.queryParams.status = null
        if (kind === 'fault') this.queryParams.faultCode = null
      },
      can(action, target = kind) {
        return checkPermi(['equipment:' + target + 'Record:' + action])
      },
      viewOrigin(row) {
        const from = originOf(row.remark)
        if (from && this.can('list', from.kind)) {
          this.$router.push({ path: routes[from.kind], query: { deviceId: row.deviceId } })
        }
      },
      async confirmAlert(row) {
        if (this.confirming || row.status !== 1 || !this.can('edit') || !this.can('query')) return
        this.confirming = true
        try {
          reference('alert', row)
          await this.$modal.confirm('确认已收到告警 #' + row.alertId + '？确认后仍需核实和处理。')
          const { data } = await getAlertRecord(row.alertId)
          if (!data || data.alertId !== row.alertId || data.status !== 1 || data.deviceId !== row.deviceId) {
            this.$modal.msgWarning('记录已变化，请查看最新状态')
          } else {
            await updateAlertRecord({ alertId: row.alertId, status: 3 })
            this.$modal.msgSuccess('告警已确认')
          }
          this.getList()
        } catch (e) {
          if (e !== 'cancel' && e !== 'close') this.$modal.msgWarning('未能确认处理结果，请刷新核实')
        } finally {
          this.confirming = false
        }
      },
      async saveRecord(add, update, id) {
        if (this.saving || !this.can(id == null ? 'add' : 'edit')) return
        this.saving = true
        try {
          const valid = await this.$refs.form.validate().catch(() => false)
          if (!valid) return
          const problem = resolutionError(kind, this.form)
          if (problem) return this.$modal.msgWarning(problem)
          await (id == null ? add : update)(this.form)
          this.open = false
          this.$modal.msgSuccess(id == null ? '新增成功' : '修改成功')
          this.getList()
        } catch (e) {
          this.$modal.msgWarning('保存结果未确认，请刷新列表核实后再操作')
        } finally {
          this.saving = false
        }
      }
    }
  }
}
