package com.ruoyi.web.controller.equipment;

import com.ruoyi.common.core.controller.BaseController;
import com.ruoyi.common.core.domain.AjaxResult;
import com.ruoyi.common.core.domain.BaseEntity;
import com.ruoyi.common.utils.SecurityUtils;
import com.ruoyi.system.service.impl.DispatchService;
import com.ruoyi.web.service.patrol.PatrolWorker;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/equipment/insight/patrol")
@PreAuthorize("@ss.hasPermi('ai:chat:list') and @ss.hasPermi('equipment:device:list')"
    + " and @ss.hasPermi('equipment:device:query') and @ss.hasPermi('equipment:alertRecord:list')"
    + " and @ss.hasPermi('equipment:status:list') and @ss.hasPermi('equipment:deviceRule:list')"
    + " and @ss.hasPermi('equipment:faultRecord:list') and @ss.hasPermi('equipment:maintenanceRecord:list')")
public class PatrolController extends BaseController {
    private final JdbcTemplate db;
    private final Optional<PatrolWorker> worker;
    private final DispatchService dispatch;

    public PatrolController(JdbcTemplate db, Optional<PatrolWorker> worker, DispatchService dispatch) {
        this.db = db;
        this.worker = worker;
        this.dispatch = dispatch;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public AjaxResult board(@RequestParam(value="page", defaultValue="1") int page) {
        if (worker.isEmpty()) return success(Map.of("enabled", false));
        if (page < 1 || page > 100000) return error("页码无效");
        var clock = db.queryForMap("""
            select scans,devices,estimated,elapsed_ms as elapsed,cast(checked_at as char) as checked,
            timestampdiff(second,checked_at,now()) as age from atlas_patrol_clock where id=1
            """);
        var rows = db.queryForList("""
            select e.id,e.signature,e.device_id as deviceId,d.device_name as deviceName,e.alert_id as alertId,
            e.severity,e.title,e.evidence,e.peers,e.cause,e.plan,e.reasoning,e.attempts,f.verdict,
            cast(from_unixtime(e.sampled_at/1000) as char(19)) as sampled,cast(e.changed_at as char) as updated
            from atlas_patrol_event e join eq_device d on d.device_id=e.device_id
            left join atlas_patrol_feedback f on f.event_id=e.id and f.signature=e.signature and f.user_id=?
            where e.closed_at is null order by e.severity desc,e.changed_at desc,e.id desc limit 12 offset ?
            """, getUserId(), (page-1)*12);
        int total = db.queryForObject("select count(*) from atlas_patrol_event where closed_at is null", Integer.class);
        return success(Map.of("enabled", true, "clock", clock, "rows", rows, "total", total));
    }

    @GetMapping("/reports")
    public AjaxResult reports() {
        if (worker.isEmpty()) return error("未启用后台巡检");
        return success(db.queryForList("""
            select cast(report_day as char) as day,cast(generated_at as char) as generatedAt,scans,devices,estimated,
            alerts,forecasts,urgent,repairs,finished,opened,highlights from atlas_patrol_report order by report_day desc limit 31
            """));
    }

    /** 只在当前操作者具备派单权限时读取其数据范围内的推荐人，不保存推荐人身份。 */
    @GetMapping("/{id}/draft")
    public AjaxResult draft(@PathVariable("id") long id) {
        if (worker.isEmpty()) return error("未启用后台巡检");
        var rows = db.queryForList("""
            select e.id,e.device_id as deviceId,e.alert_id as alertId,e.signature,e.title,e.evidence,e.peers,e.plan,e.cause
            from atlas_patrol_event e join eq_alert_record a on a.alert_id=e.alert_id and a.device_id=e.device_id
            where e.id=? and e.closed_at is null and a.status in (1,3) and e.plan is not null
            and e.title=coalesce(a.alert_type,'未分类告警') and e.severity=coalesce(a.alert_level,0)
            and exists (select 1 from atlas_patrol_clock where id=1 and checked_at>=now()-interval 90 second)
            """, id);
        if (rows.isEmpty()) return error("告警已变化或研判尚未完成");
        var row = rows.getFirst();
        if (SecurityUtils.hasPermi("system:user:list") && SecurityUtils.hasPermi("equipment:maintenanceRecord:edit")) {
            row.put("crew", dispatch.preview(new BaseEntity(), (String)row.get("deviceId")));
        }
        return success(row);
    }

    @GetMapping("/{id}/memory")
    public AjaxResult memory(@PathVariable("id") long id) {
        if (worker.isEmpty()) return error("未启用后台巡检");
        var rows = db.queryForList("select device_id from atlas_patrol_event where id=?", String.class, id);
        if (rows.isEmpty()) return error("事件不存在");
        String device = rows.getFirst();
        var faults = db.queryForList("""
            select fault_id as id,cast(detected_time as char) as occurred,left(fault_description,100) as detail,
            left(resolution_notes,100) as outcome from eq_fault_record where device_id=?
            order by detected_time desc,fault_id desc limit 5
            """, device);
        var repairs = db.queryForList("""
            select record_id as id,cast(maintenance_date as char) as occurred,left(technician_notes,140) as outcome
            from eq_maintenance_record where device_id=? and status=1 order by maintenance_date desc,record_id desc limit 5
            """, device);
        var history = db.queryForList("""
            select e.title,cast(e.opened_at as char) as occurred,cast(e.closed_at as char) as ended,
            (select count(*) from atlas_patrol_feedback f where f.event_id=e.id) as reviews
            from atlas_patrol_event e where e.device_id=? order by e.opened_at desc,e.id desc limit 10
            """, device);
        return success(Map.of("faults", faults, "repairs", repairs, "history", history));
    }

    public record Feedback(String signature, String verdict) {}

    @PostMapping("/{id}/feedback")
    @Transactional
    public AjaxResult feedback(@PathVariable("id") long id, @RequestBody Feedback input) {
        if (worker.isEmpty() || !SecurityUtils.hasPermi("equipment:maintenanceRecord:edit"))
            return error("无复核权限");
        if (input.verdict() == null || !Set.of("confirmed", "false_alarm", "uncertain").contains(input.verdict()))
            return error("复核值无效");
        var versions = db.queryForList("""
            select signature from atlas_patrol_event where id=? and closed_at is null for update
            """, String.class, id);
        if (versions.isEmpty() || !versions.getFirst().equals(input.signature())) return error("事件已变化，请刷新");
        db.update("""
            insert into atlas_patrol_feedback(event_id,signature,user_id,verdict) values(?,?,?,?)
            on duplicate key update verdict=values(verdict),reviewed_at=now()
            """, id, input.signature(), getUserId(), input.verdict());
        db.update("""
            update atlas_patrol_event set next_try=now(),review_token=null,attempts=0 where id=?
            """, id);
        return success();
    }
}
