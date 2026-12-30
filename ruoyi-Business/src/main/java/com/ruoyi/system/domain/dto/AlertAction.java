package com.ruoyi.system.domain.dto;

/** 告警定位与人工处理输入 */
public record AlertAction(String deviceId, String part, String summary, boolean confirm, Long recordId, String outcome) {
}
