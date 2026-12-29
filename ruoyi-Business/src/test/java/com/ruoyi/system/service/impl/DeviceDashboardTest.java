package com.ruoyi.system.service.impl;

import com.ruoyi.system.mapper.EqDeviceMapper;
import com.ruoyi.system.mapper.EqAlertRecordMapper;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.io.InputStream;
import java.lang.reflect.Field;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.Assert.*;

/** 使用真实 MyBatis 映射及独立内存数据库验证设备汇总。 */
public class DeviceDashboardTest {
    private static final List<String> TABLES = List.of(
        "eq_device_status", "eq_device_param", "eq_device_stat", "eq_maintenance_record",
        "eq_alert_record", "eq_environment_data", "eq_economic_data", "eq_electrical_data",
        "eq_technology_data", "eq_mechanical_data", "eq_operational_data", "eq_sensor",
        "eq_climate_data", "eq_fault_record", "eq_device_rule", "eq_prediction");
    private final EqDeviceServiceImpl service = new EqDeviceServiceImpl();
    private JdbcTemplate jdbc;
    private SqlSession session;

    /** 为每个用例重新创建同构表，大小写不敏感的设备键模拟业务库关联。 */
    @Before
    public void setup() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;QUERY_STATISTICS=TRUE");
        Configuration config = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        String resource = "mapper/system/EqDeviceMapper.xml";
        try (InputStream xml = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(xml, config, resource, config.getSqlFragments()).parse();
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        session.getConnection();
        jdbc = new JdbcTemplate(source);
        jdbc.execute("create table eq_device (device_id varchar_ignorecase(36) primary key, status int,"
            + " device_no varchar,device_name varchar,device_type varchar,model varchar,serial_number varchar,"
            + " manufacturer varchar,location varchar,department varchar, install_date date,warranty_expiration date,"
            + " asset_value decimal,lifespan_years int,responsible_person varchar,remark varchar,"
            + " create_by varchar,create_time timestamp,update_by varchar,update_time timestamp)");
        for (String table : TABLES) {
            jdbc.execute("create table " + table + " (device_id varchar_ignorecase(36))");
        }
        for (Field field : EqDeviceServiceImpl.class.getDeclaredFields()) {
            if (field.getType() == EqDeviceMapper.class || field.getType() == JdbcTemplate.class) {
                field.setAccessible(true);
                field.set(service, field.getType() == EqDeviceMapper.class ? session.getMapper(EqDeviceMapper.class) : jdbc);
            }
        }
    }

    /** 关闭唯一保活连接，销毁测试库。 */
    @After
    public void close() {
        if (session != null) session.close();
    }

    /** 只统计实际发给数据库的业务 SELECT。 */
    private int reads() {
        return jdbc.queryForObject("select coalesce(sum(execution_count),0) from information_schema.query_statistics"
            + " where lower(trim(sql_statement)) like 'select%' and lower(sql_statement) like '%eq_%'"
            + " and lower(sql_statement) not like '%query_statistics%'", Integer.class);
    }

    /** 验证无设备不额外查询。 */
    @Test
    public void emptyFleet() {
        assertEquals(0, service.getDeviceDashboardData().get("total"));
        assertEquals(1, reads());
    }

    /** 精简清单与首页排序和字段一致，无需读取任何维度表。 */
    @Test
    public void compactDirectorySkipsCounts() {
        jdbc.execute("insert into eq_device(device_id,status) values ('B',null), ('A',1)");
        Map<String, Object> compact = service.getDeviceDashboardData(true);
        assertEquals(1, reads());
        assertEquals(2, compact.get("total"));
        assertFalse(compact.containsKey("tables"));
        List<?> rows = (List<?>) compact.get("devices");
        assertEquals("A", ((Map<?, ?>) rows.get(0)).get("deviceId"));
        session.clearCache();
        List<?> full = (List<?>) service.getDeviceDashboardData().get("devices");
        assertEquals(18, reads());
        for (int i = 0; i < 2; i++) {
            Map<?, ?> expected = (Map<?, ?>) full.get(i);
            expected.remove("tableCounts");
            expected.remove("totalCount");
            assertEquals(expected, rows.get(i));
        }
    }

    /** 一百台设备、十六类数据，含空键、孤儿及大小写差异。 */
    @Test
    public void fixedReadsAndCounts() {
        for (int i = 0; i < 100; i++) {
            jdbc.update("insert into eq_device(device_id,status) values (?,1)", "A" + i);
        }
        for (String table : TABLES) {
            jdbc.execute("insert into " + table + " values ('A0'), ('a0'), ('orphan'), (null)");
        }
        Map<String, Object> result = service.getDeviceDashboardData();
        int queries = reads();
        System.out.println("100 devices, database SELECTs = " + queries);
        assertEquals(100, result.get("total"));
        assertArrayEquals(TABLES.toArray(), (String[]) result.get("tables"));
        List<?> devices = (List<?>) result.get("devices");
        Map<?, ?> first = (Map<?, ?>) devices.get(0);
        assertEquals("A0", first.get("deviceId"));
        assertEquals(32, ((Number) first.get("totalCount")).intValue());
        Map<?, ?> counts = (Map<?, ?>) first.get("tableCounts");
        for (String table : TABLES) assertEquals(2, ((Number) counts.get(table)).intValue());
        assertEquals(0, ((Number) ((Map<?, ?>) devices.get(1)).get("totalCount")).intValue());
        assertEquals(17, queries);
        session.clearCache();
        assertEquals(devices, service.getDeviceDashboardData().get("devices"));
    }

    /** 一项不可用不影响其他统计，且客户端可识别降级。 */
    @Test
    public void missingDimensionIsReported() {
        jdbc.execute("insert into eq_device(device_id) values ('A')");
        jdbc.execute("insert into eq_alert_record values ('A')");
        jdbc.execute("drop table eq_prediction");
        Map<String, Object> result = service.getDeviceDashboardData();
        Map<?, ?> device = (Map<?, ?>) ((List<?>) result.get("devices")).get(0);
        assertEquals(1, ((Number) device.get("totalCount")).intValue());
        assertEquals(0, ((Number) ((Map<?, ?>) device.get("tableCounts")).get("eq_prediction")).intValue());
        assertEquals(List.of("eq_prediction"), result.get("unavailableTables"));
    }

    /** 全网查询仅含在册设备的未关闭告警 */
    @Test
    public void activeAlertsAcrossDevices() throws Exception {
        Configuration config = session.getConfiguration();
        String resource = "mapper/system/EqAlertRecordMapper.xml";
        try (InputStream xml = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(xml, config, resource, config.getSqlFragments()).parse();
        }
        jdbc.execute("alter table eq_alert_record add (alert_id bigint, alert_type varchar, alert_message varchar,"
            + " alert_level int, triggered_time timestamp, status int)");
        jdbc.execute("insert into eq_device(device_id) values ('A'),('B')");
        jdbc.execute("insert into eq_alert_record(device_id, alert_id, status, alert_level) values "
            + "('a',1,1,1),('A',2,2,1),('B',3,3,2),('C',4,1,1),('A',5,1,1)");
        int before = reads();
        var rows = session.getMapper(EqAlertRecordMapper.class).selectActiveAlerts();
        assertEquals(before + 1, reads());
        assertEquals(List.of(5L, 1L, 3L), rows.stream().map(row -> row.getAlertId()).toList());
        assertEquals("A", rows.get(0).getDeviceId());
    }
}
