package com.ruoyi.web.service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

/** 根据告警或预测证据约束模型备选项 */
final class DiagnosisOptions {
    private static final AlertAdvice UNKNOWN = new AlertAdvice("证据不足，暂不能确定原因",
        "核对采样时间、测点来源与历史记录，提交专业人员复核。");
    private final Map<String, AlertAdvice> options = new LinkedHashMap<>();

    /** 只使用当前症状而非历史案例或无关持平指标建立候选集 */
    DiagnosisOptions(String symptoms) {
        if (symptoms.matches(".*(温|过热|散热).*")) {
            options.put("A", new AlertAdvice("测温偏差", "对照同一时段相邻测点和测温校准记录。"));
            options.put("B", new AlertAdvice("散热条件或负荷变化", "核对同期负荷、环境温度和散热状态记录。"));
        }
        if (symptoms.matches(".*(电流|过流|过载|功率|负荷).*")) {
            options.put("C", new AlertAdvice("负荷波动", "比对同期电流、功率与同工况历史曲线。"));
        }
        if (symptoms.matches(".*(电压|欠压|过压|频率).*")) {
            options.put("D", new AlertAdvice("电气量波动", "核对同一时刻各相测量值及上游监测记录。"));
        }
        if (symptoms.matches(".*(振动|转速).*")) {
            options.put("E", new AlertAdvice("旋转工况变化或测振偏差", "比对相同转速和负荷下的历史振动数据。"));
        }
        if (symptoms.matches(".*(通信|离线).*")) {
            options.put("F", new AlertAdvice("采集链路异常", "核对心跳时间、网关日志和其他测点在线状态。"));
        }
        if (symptoms.matches(".*(绝缘|放电|短路|接地).*")) {
            options.put("H", new AlertAdvice("绝缘状态异常", "交由专业人员核对保护事件和历次试验报告。"));
        }
        if (symptoms.matches(".*(压力|湿度|泄漏|油位).*")) {
            options.put("J", new AlertAdvice("介质状态变化或测量偏差", "核对同工况下介质状态曲线与仪表校准记录。"));
        }
        options.put("Z", UNKNOWN);
    }

    /** 由模型选择假设及对应的核查方向 */
    String instruction() {
        String labels = options.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue().cause())
            .collect(Collectors.joining("；"));
        return "你是运维分析助手。选择最符合当前现象的待验证原因编号和核查方向编号，不要把历史案例当作结论。"
            + "两个字段使用同一候选表，优先具体选项，证据不足选Z。候选表：" + labels
            + "。只输出JSON，例如{\"cause\":\"Z\",\"plan\":\"Z\"}。";
    }

    /** 未匹配的模型输出不能成为现场操作建议 */
    AlertAdvice resolve(AlertAdvice result) {
        AlertAdvice cause = options.getOrDefault(result.cause().strip(), UNKNOWN);
        if (cause == UNKNOWN) return UNKNOWN;
        AlertAdvice plan = options.getOrDefault(result.plan().strip(), cause);
        String checks = cause.plan() + (plan == cause || plan == UNKNOWN ? "" : plan.plan());
        return new AlertAdvice("待核实：" + cause.cause(), checks + "请专业人员复核。");
    }
}
