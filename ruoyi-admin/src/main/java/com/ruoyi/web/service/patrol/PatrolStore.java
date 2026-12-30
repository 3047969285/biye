package com.ruoyi.web.service.patrol;

import com.ruoyi.system.service.impl.PatrolSignals.Signal;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PatrolStore {
    private final JdbcTemplate db;

    public PatrolStore(JdbcTemplate db) {
        this.db = db;
    }

    /** 共享时钟只允许一次扫描，工作进程中断后自动到期。 */
    public boolean acquire(String token) {
        return db.update("""
            update atlas_patrol_clock set owner_id=?,due=date_add(now(),interval 120 second)
            where id=1 and due<=now()
            """, token) == 1;
    }

    @Transactional
    public boolean publish(String token, PatrolScan.Snapshot snapshot, long elapsed) {
        if (db.update("""
            update atlas_patrol_clock set owner_id=null, checked_at=now(), scans=scans+1,
            devices=?,estimated=?,elapsed_ms=?,due=date_add(now(),interval 30 second)
            where id=1 and owner_id=? and due>now()
            """, snapshot.devices(), snapshot.estimated(), elapsed, token) != 1) return false;
        Map<String,String> active = new HashMap<>();
        db.query("select live_key,signature from atlas_patrol_event where closed_at is null",
            (org.springframework.jdbc.core.RowCallbackHandler) r -> active.put(r.getString(1), r.getString(2)));
        boolean changed = false;
        for (Signal item : snapshot.signals()) {
            String signature = UUID.nameUUIDFromBytes(item.toString().getBytes(StandardCharsets.UTF_8)).toString();
            String old = active.remove(item.key());
            if (signature.equals(old)) continue;
            changed = true;
            if (old == null) {
                db.update("""
                    insert into atlas_patrol_event(live_key,device_id,alert_id,severity,title,evidence,peers,peer_id,signature,sampled_at)
                    values(?,?,?,?,?,?,?,?,?,?)
                    """, item.key(), item.device(), item.alert(), item.level(), item.title(), item.evidence(),
                    item.peers(), item.peerId(), signature, item.sampled());
            } else {
                db.update("""
                    update atlas_patrol_event set device_id=?,severity=?,title=?,evidence=?,peers=?,peer_id=?,signature=?,sampled_at=?,
                    cause=null,plan=null,reasoning=null,review_token=null,attempts=0,next_try=now(),changed_at=now()
                    where live_key=?
                    """, item.device(), item.level(), item.title(), item.evidence(), item.peers(), item.peerId(), signature, item.sampled(), item.key());
            }
        }
        for (String key : active.keySet()) {
            db.update("""
                update atlas_patrol_event set live_key=null,closed_at=now(),review_token=null,next_try=null
                where live_key=?
                """, key);
        }
        report(snapshot);
        return changed || !active.isEmpty();
    }

    /** 按库内自然日保存最后一次快照及当天累计，跨日保留历史。 */
    private void report(PatrolScan.Snapshot snapshot) {
        int alerts = 0, urgent = 0;
        for (var item : snapshot.signals()) {
            if (item.alert() != null) alerts++;
            if (item.level() == 3) urgent++;
        }
        db.update("""
            insert into atlas_patrol_report
            (report_day,generated_at,scans,devices,estimated,alerts,forecasts,urgent,repairs,finished,opened,highlights)
            select curdate(),now(),1,?,?,?,?,?,
                count(*),coalesce(sum(m.status=1),0),
                (select count(*) from atlas_patrol_event where opened_at>=curdate()),?
            from eq_maintenance_record m where m.maintenance_date>=curdate() and m.maintenance_date<=now()
            on duplicate key update generated_at=now(),scans=scans+1,devices=values(devices),
                estimated=values(estimated),alerts=values(alerts),forecasts=values(forecasts),urgent=values(urgent),
                repairs=values(repairs),finished=values(finished),opened=values(opened),highlights=values(highlights)
            """, snapshot.devices(), snapshot.estimated(), alerts, snapshot.signals().size()-alerts, urgent,
            snapshot.signals().stream().sorted(Comparator.comparingInt(Signal::level).reversed()).limit(10)
                .map(s -> s.device() + " · " + s.title() + " · " + s.evidence() + " " + s.peers())
                .collect(java.util.stream.Collectors.joining("\n")));
    }

    public record Work(long id, String token, String device, String title, int severity, Long peerId, Long alarm, String evidence) {}

    /** 领取一条风险，不持有事务等待大模型。挂起任务在租期后可被其他实例重新领取。 */
    @Transactional
    public Work claim() {
        var rows = db.query("""
            select id,device_id,title,severity,peer_id,alert_id,evidence from atlas_patrol_event
            where closed_at is null and next_try<=now()
            order by severity desc,next_try,id limit 1 for update skip locked
            """, (r, i) -> new Work(r.getLong(1), UUID.randomUUID().toString(), r.getString(2), r.getString(3),
                r.getInt(4), r.getObject(5, Long.class), r.getObject(6, Long.class), r.getString(7)));
        if (rows.isEmpty()) return null;
        var job = rows.getFirst();
        db.update("""
            update atlas_patrol_event set review_token=?,next_try=date_add(now(),interval 90 second),
            attempts=least(attempts+1,10) where id=?
            """, job.token(), job.id());
        return job;
    }

    public boolean complete(Work job, String cause, String plan, String explanation) {
        return db.update("""
            update atlas_patrol_event set cause=?,plan=?,reasoning=?,review_token=null,next_try=null
            where id=? and review_token=? and closed_at is null and
            (alert_id is null or exists(select 1 from eq_alert_record a
             where a.alert_id=atlas_patrol_event.alert_id and a.device_id=atlas_patrol_event.device_id and a.status in(1,3)))
            """, cause, plan, explanation, job.id(), job.token()) == 1;
    }

    public void retry(Work job) {
        db.update("""
            update atlas_patrol_event set review_token=null,
            next_try=timestampadd(second,least(900,15*power(2,attempts)),now())
            where id=? and review_token=?
            """, job.id(), job.token());
    }
}
