package com.ruoyi.system.domain.dto;

import java.util.Date;

/** 实时读取的告警与设备上下文 */
public record AlertContext(String deviceId, String deviceType, String type, String message, Integer level,
                           Integer status, Date triggeredTime) {
    /** 仅在原告警明确提及部件时接受定位 */
    public boolean mentions(String part) {
        return part == null || part.isBlank() || (part.length() <= 48
            && ((type != null && type.contains(part)) || (message != null && message.contains(part))));
    }
}
