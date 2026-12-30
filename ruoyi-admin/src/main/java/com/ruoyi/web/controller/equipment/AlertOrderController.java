package com.ruoyi.web.controller.equipment;

import com.ruoyi.common.core.controller.BaseController;
import com.ruoyi.common.core.domain.AjaxResult;
import com.ruoyi.system.domain.dto.AlertAction;
import com.ruoyi.system.service.impl.AlertOrderService;
import com.ruoyi.web.service.AlertDiagnosis;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/** 按来源告警定位维护工单 */
@RestController
@RequestMapping("/equipment/alerts/{id}")
public class AlertOrderController extends BaseController {
    private static final String READ = "@ss.hasPermi('equipment:alertRecord:list')"
        + " and @ss.hasPermi('equipment:device:list')";
    private static final String VIEW = READ + " and @ss.hasPermi('equipment:maintenanceRecord:list')";
    private final AlertOrderService orders;
    private final AlertDiagnosis diagnosis;

    public AlertOrderController(AlertOrderService orders, AlertDiagnosis diagnosis) {
        this.orders = orders;
        this.diagnosis = diagnosis;
    }

    /** 只读诊断 */
    @PostMapping("/diagnosis")
    @PreAuthorize(READ + " and @ss.hasPermi('ai:chat:list') and @ss.hasPermi('equipment:device:query')")
    public AjaxResult analyze(@PathVariable("id") Long id, @RequestBody AlertAction input) {
        return success(diagnosis.analyze(id, input));
    }

    /** 回查关联工单 */
    @GetMapping("/order")
    @PreAuthorize(VIEW)
    public AjaxResult find(@PathVariable("id") Long id, @RequestParam("deviceId") String deviceId) {
        return success(orders.find(id, deviceId));
    }

    /** 生成工单，主动确认告警时额外校验告警修改权限 */
    @PostMapping("/order")
    @PreAuthorize(VIEW + " and @ss.hasPermi('equipment:maintenanceRecord:add')"
        + " and (!#p1.confirm() or @ss.hasPermi('equipment:alertRecord:edit'))")
    public AjaxResult create(@PathVariable("id") Long id, @RequestBody AlertAction input) {
        return success(orders.create(id, input, getUsername()));
    }

    /** 由当前登录人员提交实际处理结果并解决告警 */
    @PostMapping("/finish")
    @PreAuthorize(VIEW + " and @ss.hasPermi('equipment:maintenanceRecord:edit')"
        + " and @ss.hasPermi('equipment:alertRecord:edit')")
    public AjaxResult finish(@PathVariable("id") Long id, @RequestBody AlertAction input) {
        orders.finish(id, input, getUsername(), getUserId());
        return success();
    }
}
