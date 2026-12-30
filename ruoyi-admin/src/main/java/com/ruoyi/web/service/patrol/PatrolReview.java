package com.ruoyi.web.service.patrol;

import com.ruoyi.system.mapper.InsightMapper;
import com.ruoyi.system.service.impl.Trend;
import com.ruoyi.web.service.AlertDiagnosis;
import com.thor.springai.service.AnswerClient;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class PatrolReview {
    private final JdbcTemplate db;
    private final AlertDiagnosis diagnosis;
    private final AnswerClient model;
    private final InsightMapper insights;
    private final PatrolStore store;

    public PatrolReview(JdbcTemplate db, AlertDiagnosis diagnosis, AnswerClient model, InsightMapper insights, PatrolStore store) {
        this.db = db;
        this.diagnosis = diagnosis;
        this.model = model;
        this.insights = insights;
        this.store = store;
    }

    public boolean review(PatrolStore.Work job) {
        var memory = db.queryForMap("""
            select count(*) as total,coalesce(sum(f.verdict='false_alarm'),0) as mistakes
            from atlas_patrol_event e join atlas_patrol_feedback f on e.id=f.event_id and e.signature=f.signature
            where e.device_id=? and e.title=?
            """, job.device(), job.title());
        String facts = (job.alarm() == null ? "趋势预警" : "告警等级" + job.severity())
            + (job.peerId() != null ? "，十分钟内有关联设备告警" : "，无已知关联告警")
            + "。同设备同类反馈" + memory.get("total") + "条，反馈误报" + memory.get("mistakes") + "条。";
        var options = job.peerId() != null ? List.of("关联", "趋势", "维修") : List.of("趋势", "维修");
        String choice = model.classifyLocally("选择优先核查的证据，只输出一个词：" + String.join("、", options)
            + "。关联告警优先关联，误报或重复故障优先维修，预测优先趋势。", facts).strip();
        String first = options.contains(choice) ? choice : options.getFirst();
        String result = switch (first) {
            case "关联" -> compare(job);
            case "维修" -> maintenance(job.device());
            default -> trend(job.device());
        };
        if (job.peerId() != null && !first.equals("关联")) result += "。关联复查：" + compare(job);
        if (first.equals("维修") && result.startsWith("暂无")) result += "。补查趋势：" + trend(job.device());
        if (!first.equals("维修")) result += "。复查维修：" + maintenance(job.device());
        String trace = facts + "优先核查" + first + " · " + result;
        var advice = diagnosis.patrol(job.title() + " " + job.evidence(), trace);
        return store.complete(job, advice.cause(), advice.plan(), trace);
    }

    private String compare(PatrolStore.Work job) {
        var rows = db.queryForList("""
            select other.device_id as peer,other.alert_level as severity,
            timestampdiff(second,source.triggered_time,other.triggered_time) as delta
            from eq_alert_record source join eq_alert_record other on other.alert_id=?
            where source.alert_id=? and source.device_id=? and source.status in(1,3) and other.status in(1,3)
            and source.device_id<>other.device_id
            and abs(timestampdiff(second,source.triggered_time,other.triggered_time))<=600
            """, job.peerId(), job.alarm(), job.device());
        if (rows.isEmpty()) return "关联告警已变化，等待下轮扫描";
        var peer = rows.getFirst();
        return "关联告警等级" + peer.get("severity") + "，相对时间差" + peer.get("delta")
            + "秒。当前设备：" + trend(job.device()) + "。关联设备：" + trend((String)peer.get("peer"))
            + "。时间邻近不证明因果";
    }

    private String trend(String device) {
        var rows = Trend.fit(insights.samples(device), System.currentTimeMillis());
        if (rows.isEmpty()) return "近期连续有效采样不足";
        return rows.stream().map(e -> e.metric() + (e.last() < e.next() ? "预计上升" :
            e.last() > e.next() ? "预计下降" : "预计持平")).collect(Collectors.joining("、"));
    }

    private String maintenance(String device) {
        var history = db.queryForMap("""
            select (select count(*) from eq_fault_record where device_id=? and detected_time>=now()-interval 90 day
                    and detected_time<=now()) as faults,
                   count(*) as repairs, max(maintenance_date) as lastRepair
            from eq_maintenance_record where device_id=? and status=1 and maintenance_date<=now()
            """, device, device);
        String facts = "近90天故障" + history.get("faults") + "条";
        if (history.get("lastRepair") == null) return "暂无完工记录，" + facts;
        Integer repeated = db.queryForObject("""
            select count(*) from eq_fault_record where device_id=? and detected_time>? and detected_time<=now()
            """, Integer.class, device, history.get("lastRepair"));
        return facts + "，累计完工" + history.get("repairs") + "次，最近维修日期后登记故障" + repeated + "条";
    }
}
