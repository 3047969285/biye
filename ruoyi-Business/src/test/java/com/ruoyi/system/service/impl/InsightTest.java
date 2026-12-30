package com.ruoyi.system.service.impl;

import com.ruoyi.common.core.domain.BaseEntity;
import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.mapper.AlertOrderMapper;
import com.ruoyi.system.mapper.InsightMapper;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.*;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.Before;
import org.junit.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.Assert.*;

/** 用真实映射验证派单范围与知识库 */
public class InsightTest {
    private SqlSessionFactory factory;
    private JdbcTemplate db;
    private final AtomicInteger notices = new AtomicInteger();

    /** 加载真实映射与隔离数据库 */
    @Before
    public void setup() throws Exception {
        var ds = new JdbcDataSource();
        ds.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        var cfg = new Configuration(new Environment("test", new JdbcTransactionFactory(), ds));
        for (String name : new String[]{"AlertOrder", "Insight"}) {
            String path = "mapper/system/" + name + "Mapper.xml";
            try (var xml = Resources.getResourceAsStream(path)) {
                new XMLMapperBuilder(xml, cfg, path, cfg.getSqlFragments()).parse();
            }
        }
        factory = new SqlSessionFactoryBuilder().build(cfg);
        db = new JdbcTemplate(ds);
        db.execute("create table eq_device(device_id varchar primary key,device_type varchar,department varchar)");
        db.execute("insert into eq_device values('A','主变','检修'),('B','主变','其他'),('C','风机','其他')");
        db.execute("create table eq_alert_record(alert_id bigint primary key,device_id varchar,status int,"
            + "alert_type varchar,alert_message varchar,alert_level int,triggered_time timestamp,"
            + "resolved_time timestamp,resolved_by bigint,resolution_notes varchar)");
        db.execute("insert into eq_alert_record values(1,'A',3,'过热','套管',2,current_timestamp,null,null,null)");
        db.execute("create table eq_maintenance_record(record_id bigint,device_id varchar,status int,"
            + "performed_by varchar,description varchar,remark varchar,update_by varchar,technician_notes varchar,maintenance_date timestamp)");
        db.execute("insert into eq_maintenance_record values(10,'A',2,null,'核对','[运维来源:告警#1]',null,null,null)");
    }

    /** 仅纳入有人工结论的同类记录 */
    @Test
    public void casesAndSamples() {
        db.execute("insert into eq_alert_record select 2,'B',2,'温度','套管',1,current_timestamp,current_timestamp,1,'已复核'");
        db.execute("insert into eq_alert_record select 3,'C',2,'过热','套管',1,current_timestamp,current_timestamp,1,'排除'");
        db.execute("create table eq_device_status(status_id int,device_id varchar,`timestamp` timestamp,"
            + "temperature decimal,vibration decimal,`current` decimal,status int)");
        for (int i = 0; i < 30; i++) {
            db.update("insert into eq_device_status values(?,'A',dateadd('minute',?,current_timestamp),?,null,0,1)", i,-i,i);
        }
        try (var s = factory.openSession()) {
            var mapper = s.getMapper(InsightMapper.class);
            assertEquals(1, mapper.cases("A", "过热", "套管").size());
            assertEquals("已复核", mapper.cases("A", "过热", "套管").getFirst().outcome());
            assertTrue(mapper.cases("A", "过热", "转子").isEmpty());
            var samples = mapper.samples("A");
            assertEquals(24, samples.size());
            assertEquals(0, samples.getFirst().temperature(), 0.01);
            assertEquals(60000, samples.getFirst().time() - samples.get(1).time());
        }
    }

    @Test public void invalidNewestSampleBlocksForecast() {
        db.execute("create table eq_device_status(status_id int,device_id varchar,`timestamp` timestamp,"
            + "temperature decimal,vibration decimal,`current` decimal,status int)");
        for (int i = 0; i < 7; i++)
            db.update("insert into eq_device_status values(?,'A',dateadd('minute',?,current_timestamp),20,2,4,?)",
                i, -i, i == 0 ? 4 : 1);
        try (var s = factory.openSession()) {
            var rows = s.getMapper(InsightMapper.class).samples("A");
            assertNull(rows.getFirst().temperature());
            assertNull(rows.getFirst().current());
            assertNull(rows.getFirst().vibration());
            assertTrue(Trend.fit(rows, System.currentTimeMillis()).isEmpty());
        }
    }

    /** 多端同时派发 */
    private boolean send(String user) {
        try (var s = factory.openSession(false)) {
            var mapper = s.getMapper(AlertOrderMapper.class);
            var service = new DispatchService(s.getMapper(InsightMapper.class), mapper,
                new AlertOrderService(mapper, e -> {}), e -> notices.incrementAndGet());
            service.assign(new BaseEntity(), 1L, new DispatchService.Assignment("A", 10L, user), "admin");
            s.commit();
            return true;
        } catch (ServiceException expected) {
            return false;
        }
    }

    /** 校验停用账号数据范围并发派工和幂等 */
    @Test
    public void dispatch() {
        db.execute("create table sys_user(user_id int,user_name varchar,nick_name varchar,dept_id int,status int,del_flag int)");
        db.execute("insert into sys_user values(1,'aa','甲',1,0,0),(2,'bb','乙',2,0,0),(3,'cc','丙',2,1,0)");
        db.execute("create table sys_dept as select 1 dept_id,'检修' dept_name,0 status,0 del_flag union all select 2,'其他',0,0");
        db.execute("create table sys_role as select 1 role_id,0 status,0 del_flag");
        db.execute("create table sys_user_role as select user_id,1 role_id from sys_user");
        db.execute("create table sys_role_menu as select 1 role_id,1 menu_id");
        db.execute("create table sys_menu as select 1 menu_id,0 status,'equipment:maintenanceRecord:edit' perms");
        db.execute("insert into eq_maintenance_record values(99,'B',1,'aa','历史',null,null,null,null)");
        try (var s = factory.openSession()) {
            var scope = new BaseEntity();
            var m = s.getMapper(InsightMapper.class);
            assertEquals(1, m.crew(scope,"A").getFirst().experience().intValue());
            scope.getParams().put("dataScope"," and d.dept_id = 2");
            assertEquals(1, m.crew(scope,"A").size());
            assertEquals("bb", m.crew(scope,"A").getFirst().username());
        }
        assertFalse(send("cc"));
        var first = CompletableFuture.supplyAsync(() -> send("aa"));
        var second = CompletableFuture.supplyAsync(() -> send("bb"));
        assertNotEquals(first.join(), second.join());
        assertTrue(send(first.join() ? "aa" : "bb"));
        assertEquals(1, notices.get());
        try (var s = factory.openSession()) {
            assertEquals(1, s.getMapper(AlertOrderMapper.class).finish(10L, "reviewer", "已复核"));
            s.commit();
        }
        assertEquals(first.join() ? "aa" : "bb", db.queryForObject(
            "select performed_by from eq_maintenance_record where record_id=10", String.class));
        assertEquals("reviewer", db.queryForObject(
            "select update_by from eq_maintenance_record where record_id=10", String.class));
    }
}
