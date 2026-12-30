package com.ruoyi.web.service;

import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.domain.dto.AlertAction;
import com.ruoyi.system.domain.dto.AlertContext;
import com.ruoyi.system.service.impl.AlertOrderService;
import java.util.List;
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
    private final Semaphore capacity = new Semaphore(6);
    private final ChatClient chat;
    private final AlertOrderService orders;

    public AlertDiagnosis(ChatClient chat, AlertOrderService orders) {
        this.chat = chat;
        this.orders = orders;
    }

    /** 匹配受控词表，避免自由文本充当模型指令 */
    private String tags(List<String> words, String text) {
        if (text == null) {
            return "未知";
        }
        String result = words.stream().filter(text::contains).limit(5).collect(Collectors.joining("、"));
        return result.isEmpty() ? "未知" : result;
    }

    /** 不持有数据库事务等待推理，限制同时在途的请求 */
    public AlertAdvice analyze(Long id, AlertAction action) {
        AlertContext alert = orders.inspect(id, action);
        String facts = "设备类别：" + tags(EQUIPMENT, alert.deviceType())
            + "；部件类别：" + tags(COMPONENTS, action.part())
            + "；告警关键词：" + tags(SYMPTOMS, alert.type() + " " + alert.message())
            + "；告警等级（1一般、2严重、3紧急）：" + alert.level();
        if (!capacity.tryAcquire()) {
            throw new ServiceException("诊断服务繁忙，请稍后重试");
        }
        try {
            AlertAdvice advice = chat.prompt()
                .system("你是运维分析助手。仅依据输入类别，用中文纯文本回答。cause列出待验证原因，plan给出数据核对、"
                    + "专业复核和升级建议，各不超过90字。缺少证据要说明，不虚构读数、结论或规程，禁止给出倒闸、"
                    + "带电作业、拆装或控制指令。")
                .user(facts).call().entity(AlertAdvice.class);
            if (advice == null || invalid(advice.cause()) || invalid(advice.plan())) {
                throw new ServiceException("诊断结果不完整");
            }
            return advice;
        } catch (RuntimeException failure) {
            throw new ServiceException("AI 诊断暂不可用，可重试或转人工研判");
        } finally {
            capacity.release();
        }
    }

    private boolean invalid(String value) {
        return value == null || value.isBlank() || value.length() > 700;
    }
}
