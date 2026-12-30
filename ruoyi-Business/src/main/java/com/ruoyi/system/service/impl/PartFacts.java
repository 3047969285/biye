package com.ruoyi.system.service.impl;

import java.util.ArrayList;
import java.util.List;

/** 直接展示可核实的整机读数和工单状态，避免模型将工单完成误报为故障修复 */
public final class PartFacts {
    private PartFacts() {}

    /** 明确的事实查询直接取值，其他问题交给本地模型解释 */
    public static String extract(String question, List<String> evidence) {
        if (question.matches("(?s).*(为什么|原因|分析|关联|相比|对比|关系|结合|建议|如何|依据|判断|是否正常|正常吗).*")) return null;
        var lines = new ArrayList<String>();
        if (question.matches(".*(多少度|几度|实时数据|当前读数|(?:现在|当前|最新)的?(?:温度|振动|电流|电压)|(?:温度|电流|电压|振动)是?多少|振动值).*")) {
            lines.add("没有独立零件测点，以下仅为整机记录。");
            latest(evidence, lines, "整机采样");
        }
        boolean repair = question.matches(".*(维修|检修|修复|修好|修过|工单|换过|更换).*");
        if (repair || question.matches(".*(告警记录|最近.*告警|告警状态|告警.*解决).*")) {
            latest(evidence, lines, "告警");
        }
        if (question.matches(".*(历史故障|故障记录|发生过|出过什么故障).*")) {
            latest(evidence, lines, "故障");
        }
        if (repair) {
            latest(evidence, lines, "已完成维修");
            lines.add("工单完成不能单独证明该零件已修复。");
        }
        return lines.isEmpty() ? null : "同一设备 · " + String.join("\n", lines);
    }

    private static void latest(List<String> evidence, List<String> lines, String type) {
        lines.add(evidence.stream().filter(row -> row.startsWith(type + " #")).findFirst()
            .orElse("无可见的" + type + "记录。"));
    }
}
