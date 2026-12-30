package com.ruoyi.system.service.impl;

import com.ruoyi.system.domain.EqDeviceRule;
import com.ruoyi.system.service.impl.PatrolSignals.*;
import java.math.BigDecimal;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.*;

public class PatrolSignalsTest {
    @Test public void noInventedTopologyOrCausality() {
        var a = new Alarm(1,"a",3,"设备告警",1000,"北变电站","温度");
        var b = new Alarm(2,"b",2,"设备告警",601000,"南变电站","温度");
        var c = new Alarm(3,"c",1,"设备告警",601001,"北变电站","温度");
        var d = new Alarm(4,"d",2,"设备告警",1000,"北变电站","温度");
        var edge = new Link("a","b","甲线");
        var rows = PatrolSignals.correlate(List.of(a,b,c,d), List.of(edge));
        assertEquals("甲线 下游 #2 · 同站 #4", rows.get(0).peers());
        assertEquals("甲线 上游 #1", rows.get(1).peers());
        assertEquals("", PatrolSignals.correlate(List.of(a,b), List.of()).getFirst().peers());
        assertTrue(rows.getFirst().evidence().contains("温度"));
        assertEquals("A:1", rows.getFirst().key());
    }

    @Test public void trendRequiresConfiguredMatchingRule() {
        var e = new Trend.Estimate("温度","°C",84.8,85.3,1200,1234,List.of());
        var rule = new EqDeviceRule();
        rule.setEnabled(1);
        rule.setConditionType(1);
        rule.setThresholdValue(BigDecimal.valueOf(85));
        rule.setParameterName("温度");
        rule.setThresholdUnit("V");
        assertTrue(PatrolSignals.forecast("a",List.of(e),List.of(rule)).isEmpty());
        rule.setThresholdUnit("℃");
        var hit = PatrolSignals.forecast("a",List.of(e),List.of(rule)).getFirst();
        assertNull(hit.alert());
        assertTrue(hit.evidence().contains("下一周期"));
        rule.setEnabled(0);
        assertTrue(PatrolSignals.forecast("a",List.of(e),List.of(rule)).isEmpty());
    }
}
