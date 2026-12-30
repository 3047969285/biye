package com.ruoyi.system.service.impl;

import com.ruoyi.system.domain.EqDeviceRule;
import java.math.BigDecimal;
import java.util.List;

/** 复用实际告警条件核对预测值且不触发写入 */
public final class ForecastRules {
    public record Assessment(String metric, String description, boolean investigate, boolean configured) {}

    /** 仅依据同指标且单位一致的启用规则给出提示 */
    public static Assessment evidence(Trend.Estimate estimate, List<EqDeviceRule> rules) {
        String key = EqDeviceRuleTriggerServiceImpl.normalizeParameterKey(estimate.metric());
        boolean current = false;
        boolean future = false;
        boolean matched = false;
        boolean persistent = false;
        for (var rule : rules) {
            String unit = rule.getThresholdUnit();
            Integer condition = rule.getConditionType();
            if (!Integer.valueOf(1).equals(rule.getEnabled()) || rule.getThresholdValue() == null
                || condition == null || condition < 1 || condition > 3 || unit == null
                || !unit.trim().replace("℃", "°C").equals(estimate.unit())
                || !key.equals(EqDeviceRuleTriggerServiceImpl.normalizeParameterKey(rule.getParameterName()))) {
                continue;
            }
            matched = true;
            boolean now = EqDeviceRuleTriggerServiceImpl.matches(rule, BigDecimal.valueOf(estimate.last()));
            boolean next = EqDeviceRuleTriggerServiceImpl.matches(rule, BigDecimal.valueOf(estimate.next()));
            current |= now;
            future |= next;
            persistent |= now && next;
        }
        String metric = estimate.metric();
        if (!matched) {
            boolean changed = Math.abs(estimate.next() - estimate.last()) > 0.000001;
            return new Assessment(metric, metric + "无法判断越限", changed, false);
        }
        String text;
        if (persistent) text = "当前命中规则，预计持续";
        else if (current && future) text = "当前和预测命中不同规则";
        else if (current) text = "当前命中规则，需复核";
        else if (future) text = "下一周期可能触发规则";
        else text = "当前和预测均未命中规则";
        return new Assessment(metric, metric + text, current || future, true);
    }
}
