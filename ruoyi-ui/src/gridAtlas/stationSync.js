import { checkPermi } from '@/utils/permission'
import request from '@/utils/request'
import { assigned } from './placements'
import { modelOf } from './catalogue'
import { sampleState } from './sampleState'

export const atlasPost = (path,data) => request({
  url:'/equipment/atlas/'+path, method:'post', data, headers:{repeatSubmit:false}
})

export default {
  data: () => ({ snapshots:[], syncing:false, disconnected:false }),
  computed:{
    canAssign() { return checkPermi(['equipment:device:edit']) },
    targets() {
      if (!this.$store.getters.id || !checkPermi(['equipment:device:list'])) return '[]'
      const devices = this.bindingKey ? this.regional : this.shown ? [this.shown] : []
      return JSON.stringify(devices.map(d => String(d.deviceId)))
    },
    bindings() {
      if (!this.bindingKey) return new Map()
      return assigned(this.regional,this.snapshots.map(s => [s.id,s.slot]),modelOf)
    },
    legacy() {
      if (!this.bindingKey) return []
      try {
        const saved = JSON.parse(localStorage.getItem(this.bindingKey) || '[]')
        return [...assigned(this.regional,saved,modelOf)].filter(([id]) => !this.bindings.has(id))
      } catch { return [] }
    },
    currentSample() {
      return this.snapshots.find(s => s.id === String(this.shown?.deviceId))
    },
    indicators() {
      const result = []
      for (const row of this.snapshots) {
        const slot = this.bindings.get(row.id)
        if (this.kind === 'yard' ? slot : (!this.expanded || this.bound) && row === this.currentSample)
          result.push({slot,...sampleState(row,this.disconnected)})
      }
      return result
    }
  },
  watch:{
    targets:{immediate:true,handler() {
      this.snapshots = []
      this.refreshStation()
    }}
  },
  mounted() { document.addEventListener('visibilitychange', this.refreshStation) },
  beforeDestroy() {
    clearTimeout(this._poll)
    this._ticket = null
    document.removeEventListener('visibilitychange', this.refreshStation)
  },
  methods:{
    async refreshStation() {
      clearTimeout(this._poll)
      const ticket = this._ticket = {}
      const ids = JSON.parse(this.targets)
      if (document.hidden || !ids.length || this._isDestroyed) return
      try {
        const rows = []
        for (let i=0; i<ids.length; i+=256) {
          const result = await atlasPost('state',ids.slice(i,i+256))
          if (ticket !== this._ticket) return
          rows.push(...result.data)
        }
        this.snapshots = rows
        this.disconnected = false
      } catch {
        if (ticket === this._ticket) this.disconnected = true
      } finally {
        if (ticket === this._ticket) this._poll = setTimeout(this.refreshStation,this.disconnected ? 15000 : 3000)
      }
    },
    async assign(id,slot) {
      const device = this.regional.find(d => String(d.deviceId) === id)
      if (!device || this.syncing) return
      this.syncing = true
      try {
        await atlasPost('slot',{id,slot,previous:this.bindings.get(id) || '',location:device.location})
      } catch { /* request reports the conflict */ }
      finally {
        await this.refreshStation()
        this.syncing = false
      }
    }
  }
}
