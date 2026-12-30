package com.ruoyi.system.service.impl;

import com.ruoyi.system.domain.EqDeviceRule;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.*;

/** 历史样本时间边界 */
public class TrendTest {
    /** 检查等距趋势和不足样本 */
    @Test
    public void horizon() {
        List<Trend.Sample> rows = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            rows.add(new Trend.Sample(1000000L - 60000L * i, 30.0 - i, null, 0.0));
        }
        var result = Trend.fit(rows, 1000000L);
        assertEquals(2, result.size());
        assertEquals(31.0, result.get(0).next(), 0.001);
        assertEquals(0.0, result.get(1).next(), 0.001);
        assertTrue(Trend.fit(rows.subList(0, 4), 1000000L).isEmpty());
        assertTrue(Trend.fit(rows, 90000000L).isEmpty());
        assertTrue(Trend.fit(rows, 999999L).isEmpty());
        assertTrue(Trend.fit(java.util.Collections.nCopies(10, rows.get(0)), 1000000L).isEmpty());
    }

    /** 孤立尖峰不能直接外推成持续升温 */
    @Test
    public void isolatedSpike() {
        var rows = new ArrayList<Trend.Sample>();
        for (int i = 0; i < 16; i++) {
            rows.add(new Trend.Sample(1000000L - 60000L * i, i == 2 ? 105.0 : 25.0, null, null));
        }
        assertEquals(25.0, Trend.fit(rows, 1000000L).getFirst().next(), 0.001);
    }

    /** 核查规则单位开关与严格大于边界 */
    @Test
    public void ruleEvidence() {
        var rule = new EqDeviceRule();
        rule.setEnabled(1);
        rule.setConditionType(1);
        rule.setParameterName("temperature");
        rule.setThresholdUnit("℃");
        rule.setThresholdValue(BigDecimal.valueOf(85));
        var point = new Trend.Estimate("温度", "°C", 85, 85.35, 1200, 1, List.of());
        assertEquals("温度下一周期可能触发规则", ForecastRules.evidence(point, List.of(rule)).description());
        rule.setThresholdUnit("A");
        assertFalse(ForecastRules.evidence(point, List.of(rule)).configured());
        rule.setThresholdUnit("℃");
        rule.setEnabled(0);
        assertFalse(ForecastRules.evidence(point, List.of(rule)).configured());
    }

    /** 同一周期跨越上下限不应被解释为同一故障持续 */
    @Test
    public void crossingBothLimits() {
        var high = new EqDeviceRule();
        var low = new EqDeviceRule();
        for (var rule : List.of(high, low)) {
            rule.setParameterName("电流");
            rule.setThresholdUnit("A");
            rule.setEnabled(1);
        }
        high.setConditionType(1);
        high.setThresholdValue(BigDecimal.valueOf(30));
        low.setConditionType(2);
        low.setThresholdValue(BigDecimal.valueOf(10));
        var point = new Trend.Estimate("电流", "A", 31, 9, 60, 1, List.of());
        assertEquals("电流当前和预测命中不同规则",
            ForecastRules.evidence(point, List.of(high, low)).description());
        var unknown = ForecastRules.evidence(point, List.of());
        assertTrue(unknown.investigate());
        assertFalse(unknown.configured());
    }
}
