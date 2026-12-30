package com.ruoyi.system.service.impl;

import com.ruoyi.common.annotation.DataScope;
import com.ruoyi.common.core.domain.BaseEntity;
import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.domain.AlertChanged;
import com.ruoyi.system.mapper.AlertOrderMapper;
import com.ruoyi.system.mapper.InsightMapper;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 按人员数据范围推荐并确认派工 */
@Service
public class DispatchService {
    public record Assignment(String deviceId, Long recordId, String username) {}
    private final InsightMapper insights;
    private final AlertOrderMapper mapper;
    private final AlertOrderService orders;
    private final ApplicationEventPublisher events;

    /** 注入派单依赖 */
    public DispatchService(InsightMapper insights, AlertOrderMapper mapper, AlertOrderService orders,
                           ApplicationEventPublisher events) {
        this.insights = insights;
        this.mapper = mapper;
        this.orders = orders;
        this.events = events;
    }

    /** 限定到当前告警的未派发工单 */
    @DataScope(deptAlias = "d", userAlias = "u", permission = "system:user:list")
    public List<InsightMapper.Candidate> recommend(BaseEntity scope, Long id, String device) {
        var order = orders.find(id, device);
        if (order == null || order.getStatus() != 2 || !empty(order.getPerformedBy())) return List.of();
        return insights.crew(scope, device);
    }

    /** 巡检草稿只展示当前用户可见人员，建单后仍需重新查询并确认。 */
    @DataScope(deptAlias = "d", userAlias = "u", permission = "system:user:list")
    public List<InsightMapper.Candidate> preview(BaseEntity scope, String device) {
        return insights.crew(scope, device);
    }

    /** 判断执行人是否为空 */
    private boolean empty(String username) {
        return username == null || username.isBlank();
    }

    /** 加锁后重新校验候选范围防止覆盖其他人的派单 */
    @Transactional
    @DataScope(deptAlias = "d", userAlias = "u", permission = "system:user:list")
    public void assign(BaseEntity scope, Long id, Assignment input, String actor) {
        var alert = mapper.context(id, true);
        if (alert == null || !Integer.valueOf(3).equals(alert.status()) || !alert.deviceId().equals(input.deviceId())
            || empty(input.username())) throw new ServiceException("请重新核对告警及执行人");
        var order = mapper.linked(input.deviceId(), AlertOrderService.marker(id), true);
        if (order == null || order.getStatus() != 2 || !order.getRecordId().equals(input.recordId()))
            throw new ServiceException("工单状态已变化");
        if (input.username().equals(order.getPerformedBy())) return;
        if (!empty(order.getPerformedBy()) || insights.crew(scope, input.deviceId()).stream()
            .noneMatch(c -> input.username().equals(c.username()))) throw new ServiceException("请重新选择候选人");
        if (insights.assign(input.recordId(), input.username(), actor) != 1)
            throw new ServiceException("派单失败，请刷新");
        events.publishEvent(new AlertChanged());
    }
}
