package com.ruoyi.web.service.patrol;

import com.ruoyi.system.domain.EqDeviceRule;
import com.ruoyi.web.service.AlertDiagnosis;
import com.ruoyi.system.mapper.EqDeviceRuleMapper;
import com.ruoyi.system.service.impl.PatrolSignals;
import com.ruoyi.system.service.impl.PatrolSignals.*;
import com.ruoyi.system.service.impl.Trend;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PatrolScan {
    public record Snapshot(int devices, int estimated, List<Signal> signals) {}
    private final JdbcTemplate db;
    private final EqDeviceRuleMapper rules;

    public PatrolScan(JdbcTemplate db, EqDeviceRuleMapper rules) {
        this.db = db;
        this.rules = rules;
    }

    /** 单次一致性读取，每台运行或故障设备最多读取最新 24 个点，不扫描历史明细。 */
    @Transactional(readOnly = true)
    public Snapshot collect() {
        var alarms = db.query("""
            select a.alert_id,a.device_id,coalesce(a.alert_level,0),coalesce(a.alert_type,'未分类告警'),
                   unix_timestamp(a.triggered_time),trim(d.location),a.alert_message
            from eq_alert_record a join eq_device d on d.device_id=a.device_id
            where a.status in (1,3) order by a.alert_id desc
            """, (r, i) -> new Alarm(r.getLong(1), r.getString(2), r.getInt(3), r.getString(4),
                r.getLong(5) * 1000, r.getString(6), AlertDiagnosis.symptomTags(r.getString(4), r.getString(7))));
        var lines = db.query("select upstream,downstream,line_name from atlas_patrol_line order by upstream,downstream,line_name",
            (r, i) -> new Link(r.getString(1), r.getString(2), r.getString(3)));
        var signals = PatrolSignals.correlate(alarms, lines);
        var grouped = rules.selectEqDeviceRuleList(new EqDeviceRule()).stream().filter(r -> r.getDeviceId() != null)
            .collect(Collectors.groupingBy(EqDeviceRule::getDeviceId));
        Map<String, List<Trend.Sample>> samples = new HashMap<>();
        db.query("""
            select d.device_id,unix_timestamp(s.timestamp),s.temperature,s.vibration,s.current,s.status
            from eq_device d left join lateral (
                select timestamp,temperature,vibration,current,status,status_id from eq_device_status
                where device_id=d.device_id order by timestamp desc,status_id desc limit 24
            ) s on true where d.status in (1,3) order by d.device_id,s.timestamp desc,s.status_id desc
            """, (RowCallbackHandler) r -> {
            var rows = samples.computeIfAbsent(r.getString(1), k -> new ArrayList<>());
            if (r.getObject(2) == null) return;
            long time = r.getLong(2) * 1000;
            rows.add(r.getInt(6) == 4 ? new Trend.Sample(time, null, null, null) :
                new Trend.Sample(time, r.getObject(3, Double.class), r.getObject(4, Double.class), r.getObject(5, Double.class)));
        });
        int estimated = 0;
        long now = System.currentTimeMillis();
        for (var entry : samples.entrySet()) {
            var trends = Trend.fit(entry.getValue(), now);
            if (trends.isEmpty()) continue;
            estimated++;
            signals.addAll(PatrolSignals.forecast(entry.getKey(), trends, grouped.getOrDefault(entry.getKey(), List.of())));
        }
        return new Snapshot(samples.size(), estimated, signals);
    }
}
