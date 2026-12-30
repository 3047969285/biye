package com.ruoyi.web.service;

import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.domain.EqDeviceRule;
import com.ruoyi.system.domain.dto.AlertAction;
import com.ruoyi.system.domain.dto.AlertContext;
import com.ruoyi.system.service.impl.AlertOrderService;
import java.util.List;
import java.util.Optional;
import com.ruoyi.common.utils.SecurityUtils;
import com.ruoyi.system.mapper.EqDeviceRuleMapper;
import com.ruoyi.system.service.impl.ForecastRules;
import com.ruoyi.system.service.impl.Trend;
import com.ruoyi.system.mapper.InsightMapper;
import java.util.concurrent.Semaphore;
import java.util.stream.Collectors;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.stereotype.Service;

/** 仅将标准类别发送给模型，不传原文、编号、地名或账号 */
@Service
public class AlertDiagnosis {
    private static final List<String> EQUIPMENT = List.of("变压器", "主变", "配电柜", "断路器", "隔离开关",
        "储能", "光伏", "风机", "风力", "发电机", "铁塔", "组合电器", "互感器", "避雷器");
    private static final List<String> SYMPTOMS = List.of("温度", "过热", "过温", "过压", "欠压", "电压", "电流",
        "过流", "功率", "频率", "振动", "油位", "油温", "放电", "短路", "接地", "绝缘", "通信", "离线", "过载",
        "泄漏", "压力", "湿度", "转速", "跳闸", "过高", "过低", "超限");
    private static final List<String> COMPONENTS = List.of("高压套管组", "低压套管组", "套管", "绕组", "铁芯",
        "分接开关", "油箱", "风扇", "油温表", "储油柜", "母排", "叶片", "齿轮箱", "轴承", "绝缘子", "触头",
        "断路器", "转子", "定子", "接线盒", "导轨", "阀片", "电池", "端子", "机构", "支柱", "刀闸", "导体");
    private final Semaphore capacity;
    private final Optional<LocalGridModel> local;
    private final EqDeviceRuleMapper rules;
    private final InsightMapper insights;
    private final ChatClient chat;
    private final AlertOrderService orders;

    /** 本地推理限制并发以控制内存和排队时间 */
    public AlertDiagnosis(ChatClient chat, AlertOrderService orders, InsightMapper insights,
                          EqDeviceRuleMapper rules, Optional<LocalGridModel> local) {
        this.rules = rules;
        this.local = local;
        this.capacity = new Semaphore(local.isPresent() ? 2 : 6);
        this.insights = insights;
        this.chat = chat;
        this.orders = orders;
    }

    /** 匹配受控词表，避免自由文本充当模型指令 */
    private static String tags(List<String> words, String text) {
        if (text == null) {
            return "未知";
        }
        String result = words.stream().filter(text::contains).limit(5).collect(Collectors.joining("、"));
        return result.isEmpty() ? "未知" : result;
    }

    /** 不持有数据库事务等待推理，限制同时在途的请求 */
    public AlertAdvice analyze(Long id, AlertAction action) {
        AlertContext alert = orders.inspect(id, action);
        String symptoms = symptomTags(alert.type(), alert.message());
        String facts = "设备类别：" + tags(EQUIPMENT, alert.deviceType())
            + "；部件类别：" + tags(COMPONENTS, action.part())
            + "；告警关键词：" + symptoms
            + "；告警等级（1一般、2严重、3紧急）：" + alert.level();
        // 案例只提供受控关键词，不允许将处置原文作为提示词。
        var cases = alert.type() == null || alert.type().isBlank() ? List.<InsightMapper.CaseItem>of()
            : insights.cases(alert.deviceId(), alert.type(), action.part());
        if (!cases.isEmpty()) {
            facts += "；同类已解决案例数（最多12）" + cases.size() + "；历史复核关键词"
                + tags(List.of("测温", "校准", "负荷", "误报", "传感器", "接触", "散热", "绝缘", "通信", "老化"),
                cases.stream().map(InsightMapper.CaseItem::outcome).collect(Collectors.joining(" ")));
        }
        String checks = "";
        if (SecurityUtils.hasPermi("equipment:status:list")) {
            var estimates = Trend.fit(insights.samples(alert.deviceId()), System.currentTimeMillis());
            if (!estimates.isEmpty()) {
                checks = summary(evidence(alert.deviceId(), estimates));
                facts += "；以下为整机最新趋势，不代表部件实测或故障时刻：" + describe(estimates) + checks;
            }
        }
        var result = ask(facts, symptoms);
        if (checks.isEmpty()) return result;
        return new AlertAdvice(result.cause() + "。整机参考：" + checks, result.plan());
    }

    public static String symptomTags(String title, String message) {
        return tags(SYMPTOMS, title + " " + message);
    }

    /** 后台只接受本机模型及受控摘要，避免依赖在线用户的安全上下文。 */
    public AlertAdvice patrol(String title, String context) {
        if (local.isEmpty()) throw new ServiceException("未启用本地推理");
        String symptoms = tags(SYMPTOMS, title);
        return ask("需复核的现象：" + symptoms + "。" + context, symptoms);
    }

    /** 根据趋势和近期实测值研判下一周期的潜在异常 */
    public AlertAdvice forecast(String device, List<Trend.Estimate> estimates) {
        if (estimates.isEmpty()) throw new ServiceException("近期有效采样不足");
        var assessments = evidence(device, estimates);
        String checks = summary(assessments);
        boolean triggered = assessments.stream().anyMatch(a -> a.configured() && a.investigate());
        String signals = assessments.stream().filter(a -> a.investigate() && (!triggered || a.configured()))
            .map(ForecastRules.Assessment::metric).collect(Collectors.joining("、"));
        var answer = ask("评估下一采样周期的潜在异常，趋势本身不能证明故障。" + describe(estimates) + checks, signals);
        return new AlertAdvice(checks + "。" + answer.cause(), answer.plan());
    }

    /** 仅向有规则读取权限的用户展示校验结论 */
    private List<ForecastRules.Assessment> evidence(String device, List<Trend.Estimate> estimates) {
        List<EqDeviceRule> active = SecurityUtils.hasPermi("equipment:deviceRule:list")
            ? rules.selectEqDeviceRuleListByDeviceId(device) : List.of();
        return estimates.stream().map(e -> ForecastRules.evidence(e, active)).toList();
    }

    /** 按指标区分规则命中与无法判断越限 */
    private String summary(List<ForecastRules.Assessment> assessments) {
        return assessments.stream().map(ForecastRules.Assessment::description).collect(Collectors.joining("；"));
    }

    /** 只提取指标方向 */
    private String describe(List<Trend.Estimate> estimates) {
        return estimates.stream().map(e -> e.metric() + "近期" + direction(e.history().getFirst(), e.last())
            + "，下一周期稳健估计" + direction(e.last(), e.next())).collect(Collectors.joining("；")) + "。";
    }

    /** 仅向模型提供方向不传原始遥测 */
    private String direction(double from, double to) {
        if (Math.abs(to - from) < 0.000001) return "持平";
        return to > from ? "上升" : "下降";
    }

    /** 共享推理并发限制和返回值校验 */
    private AlertAdvice ask(String facts, String symptoms) {
        if (!capacity.tryAcquire()) {
            throw new ServiceException("诊断服务繁忙，请稍后重试");
        }
        try {
            var choices = new DiagnosisOptions(symptoms);
            String instruction = choices.instruction();
            AlertAdvice advice = local.isPresent() ? local.get().infer(instruction, facts)
                : chat.prompt().system(instruction).user(facts).call().entity(AlertAdvice.class);
            if (advice == null || invalid(advice.cause()) || invalid(advice.plan())) {
                throw new ServiceException("诊断结果不完整");
            }
            return choices.resolve(advice);
        } catch (RuntimeException failure) {
            throw new ServiceException("AI 诊断暂不可用，可重试或转人工研判");
        } finally {
            capacity.release();
        }
    }

    /** 拒绝缺失或异常冗长的候选编号 */
    private boolean invalid(String value) {
        return value == null || value.isBlank() || value.length() > 64;
    }
}
