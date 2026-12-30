package com.ruoyi.system.service.impl;

import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.domain.AlertChanged;
import com.ruoyi.system.domain.EqMaintenanceRecord;
import com.ruoyi.system.domain.dto.AlertAction;
import com.ruoyi.system.domain.dto.AlertContext;
import com.ruoyi.system.mapper.AlertOrderMapper;
import java.util.Objects;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 以来源告警串行化工单写入 */
@Service
public class AlertOrderService {
    private final AlertOrderMapper mapper;
    private final ApplicationEventPublisher events;

    public AlertOrderService(AlertOrderMapper mapper, ApplicationEventPublisher events) {
        this.mapper = mapper;
        this.events = events;
    }

    /** 诊断前重新验证设备和告警归属 */
    public AlertContext inspect(Long id, AlertAction input) {
        return requireOpen(id, input, false);
    }

    private AlertContext requireOpen(Long id, AlertAction input, boolean lock) {
        AlertContext alert = mapper.context(id, lock);
        if (alert == null || !alert.deviceId().equals(input.deviceId()) || !alert.mentions(input.part())
            || !(Objects.equals(alert.status(), 1) || Objects.equals(alert.status(), 3))) {
            throw new ServiceException("告警状态或设备已变化，请重新定位");
        }
        return alert;
    }

    private String marker(Long id) {
        return "[运维来源:告警#" + id + "]";
    }

    /** 仅返回指定设备与告警关联的工单 */
    public EqMaintenanceRecord find(Long id, String device) {
        AlertContext alert = mapper.context(id, false);
        if (alert == null || !alert.deviceId().equals(device)) {
            throw new ServiceException("设备与告警不匹配");
        }
        return mapper.linked(device, marker(id), false);
    }

    /** 已有未取消工单时返回原单，避免多端并发重复创建 */
    @Transactional
    public EqMaintenanceRecord create(Long id, AlertAction input, String user) {
        AlertContext alert = requireOpen(id, input, true);
        EqMaintenanceRecord existing = mapper.linked(alert.deviceId(), marker(id), true);
        if (existing != null) {
            return existing;
        }
        if (alert.status() == 1 && (!input.confirm() || mapper.acknowledge(id) != 1)) {
            throw new ServiceException("请先确认告警");
        }
        String summary = Objects.toString(input.summary(), "").strip();
        if (summary.length() > 1800) {
            throw new ServiceException("处理建议过长");
        }
        String part = input.part() == null || input.part().isBlank() ? "整机" : input.part();
        String task = "告警 #" + id + " · " + Objects.toString(alert.type(), "异常") + " · " + part;
        EqMaintenanceRecord order = new EqMaintenanceRecord();
        order.setDeviceId(alert.deviceId());
        order.setRemark(marker(id));
        order.setCreateBy(user);
        order.setDescription(task + (summary.isEmpty() ? "\n待人工研判" : "\n待复核建议\n" + summary));
        order.setStatus(2);
        if (mapper.create(order) != 1 || order.getRecordId() == null) {
            throw new ServiceException("工单生成失败");
        }
        events.publishEvent(new AlertChanged());
        return order;
    }

    /** 仅以人工填写的结果完工和解决告警，任一写入失败均回滚 */
    @Transactional
    public void finish(Long id, AlertAction input, String user, Long userId) {
        String outcome = Objects.toString(input.outcome(), "").strip();
        if (outcome.isEmpty() || outcome.length() > 1000 || user == null || user.isBlank() || userId == null) {
            throw new ServiceException("请核对执行人及实际处理结果");
        }
        AlertContext alert = requireOpen(id, input, true);
        EqMaintenanceRecord order = mapper.linked(alert.deviceId(), marker(id), true);
        if (alert.status() != 3 || order == null || !order.getRecordId().equals(input.recordId())) {
            throw new ServiceException("工单与告警不匹配，请刷新");
        }
        if (order.getStatus() != 1 && mapper.finish(order.getRecordId(), user, outcome) != 1) {
            throw new ServiceException("工单状态已变化");
        }
        if (mapper.resolve(id, userId, outcome) != 1) {
            throw new ServiceException("告警状态或触发时间异常");
        }
        events.publishEvent(new AlertChanged());
    }
}
