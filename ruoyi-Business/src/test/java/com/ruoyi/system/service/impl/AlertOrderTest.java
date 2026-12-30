package com.ruoyi.system.service.impl;

import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.domain.dto.AlertAction;
import com.ruoyi.system.mapper.AlertOrderMapper;
import java.io.InputStream;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSessionFactory;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.Before;
import org.junit.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.Assert.*;

/** 使用真实映射验证告警工单事务和设备隔离 */
public class AlertOrderTest {
    private SqlSessionFactory factory;
    private JdbcTemplate db;
    private final AtomicInteger notifications = new AtomicInteger();
    private final AlertAction draft = new AlertAction("A", "高压套管组", "核对历史趋势", true, null, null);

    @Before
    public void setup() throws Exception {
        JdbcDataSource ds = new JdbcDataSource();
        ds.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        Configuration cfg = new Configuration(new Environment("test", new JdbcTransactionFactory(), ds));
        String path = "mapper/system/AlertOrderMapper.xml";
        try (InputStream xml = Resources.getResourceAsStream(path)) {
            new XMLMapperBuilder(xml, cfg, path, cfg.getSqlFragments()).parse();
        }
        factory = new SqlSessionFactoryBuilder().build(cfg);
        db = new JdbcTemplate(ds);
        db.execute("create table eq_device(device_id varchar primary key,device_type varchar)");
        db.execute("create table eq_alert_record(alert_id bigint primary key,device_id varchar,status int,"
            + "alert_type varchar,alert_message varchar,alert_level int,triggered_time timestamp,"
            + "resolved_time timestamp, resolved_by bigint,resolution_notes varchar)");
        db.execute("create table eq_maintenance_record(record_id bigint auto_increment primary key,"
            + "device_id varchar,status int,maintenance_type int,maintenance_date timestamp,remark varchar,"
            + "description varchar,create_by varchar,performed_by varchar,technician_notes varchar,update_by varchar)");
        db.execute("insert into eq_device values ('A','变压器')");
        db.execute("insert into eq_alert_record(alert_id,device_id,status,alert_type,triggered_time)"
            + " values(11,'A',1,'高压套管组温度异常',current_timestamp)");
    }

    private long create(AlertAction action) {
        try (var session = factory.openSession(false)) {
            var service = new AlertOrderService(session.getMapper(AlertOrderMapper.class),
                event -> notifications.incrementAndGet());
            long id = service.create(11L, action, "user").getRecordId();
            session.commit();
            return id;
        }
    }

    @Test
    public void concurrentCreationAndCompletion() {
        var a = CompletableFuture.supplyAsync(() -> create(draft));
        var b = CompletableFuture.supplyAsync(() -> create(draft));
        assertEquals(a.join(), b.join());
        assertEquals(1, notifications.get());
        assertEquals(1, db.queryForObject("select count(*) from eq_maintenance_record", Integer.class).intValue());
        assertEquals(3, db.queryForObject("select status from eq_alert_record", Integer.class).intValue());
        try (var session = factory.openSession(false)) {
            var service = new AlertOrderService(session.getMapper(AlertOrderMapper.class),
                event -> notifications.incrementAndGet());
            assertThrows(ServiceException.class, () -> service.finish(11L,
                new AlertAction("A", null, null, false, 99L, "已核实"), "user", 7L));
            assertThrows(ServiceException.class, () -> service.finish(11L,
                new AlertAction("A", null, null, false, a.join(), " "), "user", 7L));
            service.finish(11L, new AlertAction("A", null, null, false, a.join(), "现场已复核"), "user", 7L);
            session.commit();
        }
        assertEquals(2, notifications.get());
        assertEquals(2, db.queryForObject("select status from eq_alert_record", Integer.class).intValue());
        assertEquals("user", db.queryForObject("select performed_by from eq_maintenance_record where status=1", String.class));
        assertThrows(ServiceException.class, () -> create(draft));
    }

    @Test
    public void wrongDeviceOrMissingConfirmation() {
        assertThrows(ServiceException.class, () -> create(new AlertAction("B", "", "", true, null, null)));
        assertThrows(ServiceException.class, () -> create(new AlertAction("A", "", "", false, null, null)));
        assertThrows(ServiceException.class, () -> create(new AlertAction("A", "转子", "", true, null, null)));
        assertEquals(0, notifications.get());
    }
}
