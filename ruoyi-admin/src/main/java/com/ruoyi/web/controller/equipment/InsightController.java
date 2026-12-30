package com.ruoyi.web.controller.equipment;

import com.ruoyi.common.core.controller.BaseController;
import com.ruoyi.common.core.domain.AjaxResult;
import com.ruoyi.common.core.domain.BaseEntity;
import com.ruoyi.system.domain.dto.AlertAction;
import com.ruoyi.system.mapper.InsightMapper;
import com.ruoyi.system.service.impl.AlertOrderService;
import com.ruoyi.system.service.impl.DispatchService;
import com.ruoyi.system.service.impl.Trend;
import com.ruoyi.web.service.AlertDiagnosis;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/** 三维设备研判与工单派发 */
@RestController
@RequestMapping("/equipment/insight")
public class InsightController extends BaseController {
    private static final String READ = "@ss.hasPermi('equipment:device:list') and @ss.hasPermi('equipment:alertRecord:list')";
    private static final String TREND = READ + " and @ss.hasPermi('equipment:status:list')";
    private static final String DISPATCH = READ + " and @ss.hasPermi('system:user:list')"
        + " and @ss.hasPermi('equipment:maintenanceRecord:list') and @ss.hasPermi('equipment:maintenanceRecord:edit')";
    private final DispatchService dispatch;
    private final AlertOrderService orders;
    private final AlertDiagnosis ai;
    private final InsightMapper insights;

    /** 注入设备研判依赖 */
    public InsightController(DispatchService dispatch, AlertOrderService orders, AlertDiagnosis ai, InsightMapper insights) {
        this.dispatch = dispatch;
        this.orders = orders;
        this.ai = ai;
        this.insights = insights;
    }

    /** 查询下一采样周期的预测 */
    @GetMapping("/trend")
    @PreAuthorize(TREND)
    public AjaxResult trend(@RequestParam("deviceId") String device) {
        return success(Trend.fit(insights.samples(device), System.currentTimeMillis()));
    }

    /** 仅在主动请求时调用模型 */
    @PostMapping("/forecast")
    @PreAuthorize(TREND + " and @ss.hasPermi('ai:chat:list') and @ss.hasPermi('equipment:device:query')")
    public AjaxResult forecast(@RequestParam("deviceId") String device, @RequestParam("sampledAt") long sampledAt) {
        var estimates = Trend.fit(insights.samples(device), System.currentTimeMillis());
        if (!estimates.isEmpty() && estimates.getFirst().sampledAt() != sampledAt) {
            return error("采样已更新，请重新打开预测");
        }
        return success(ai.forecast(device, estimates));
    }

    /** 依据服务端告警匹配历史处置记录 */
    @GetMapping("/cases")
    @PreAuthorize(READ)
    public AjaxResult cases(@RequestParam("deviceId") String device,
                            @RequestParam(value = "alertId", required = false) Long id,
                            @RequestParam(value = "part", required = false) String part) {
        var alert = id == null ? null : orders.inspect(id, new AlertAction(device, part, null, false, null, null));
        return success(insights.cases(device, alert == null ? null : alert.type(), part));
    }

    /** 推荐工单执行人 */
    @GetMapping("/{id}/crew")
    @PreAuthorize(DISPATCH)
    public AjaxResult crew(@PathVariable("id") Long id, @RequestParam("deviceId") String device) {
        return success(dispatch.recommend(new BaseEntity(), id, device));
    }

    /** 确认推荐人选 */
    @PostMapping("/{id}/assign")
    @PreAuthorize(DISPATCH)
    public AjaxResult assign(@PathVariable("id") Long id, @RequestBody DispatchService.Assignment input) {
        dispatch.assign(new BaseEntity(), id, input, getUsername());
        return success();
    }
}
