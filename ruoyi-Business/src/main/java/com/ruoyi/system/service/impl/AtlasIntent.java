package com.ruoyi.system.service.impl;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** 明确指定的时间、动作和否定约束优先，不允许模型自行开启巡检或弹出工单。 */
public final class AtlasIntent {
    private AtlasIntent() {}

    public static AtlasPlan resolve(String command, AtlasPlan prediction) {
        List<String> steps = new ArrayList<>();
        if (command.matches(".*(不要|别再|不想|禁止|无需|不用|取消).*")) return null;
        if (command.matches(".*(进入知识库|打开知识库|上传手册).*")) return new AtlasPlan(List.of("知识库"), false);
        add(steps, command, "全国", "全国地图|回到全国|全国分布");
        add(steps, command, "返回", "上个视图|上一视图|返回上一步|上一个视角");
        add(steps, command, "区域", "地图下钻|打开.{2,6}省地图|带我去.{2,5}$|下钻到");
        add(steps, command, "场站", "三维场站|进入.*变电站|打开.*变电站");
        add(steps, command, "风险", "隐患|健康分|健康评分|风险排名|风险排行|风险列表");
        add(steps, command, "告警", "全网告警|告警列表|有哪些告警");
        add(steps, command, "定位", "最严重|最危险|风险最高|健康分最低|诊断|故障原因|定位.*(告警|故障)|告警\\s*#?\\d+|哪里出了问题");
        add(steps, command, "设备", "(打开|查看|进入).*(变压器|主变|风机|三维设备|设备模型|配电柜|发电机|DEV-|型号|[A-Za-z]{2,}\\d+[-/])");
        add(steps, command, "拆解", "拆解|拆开|分解模型");
        add(steps, command, "复位", "复位|还原模型|恢复整机");
        add(steps, command, "内部", "看.*内部|器身|里面的构造");
        add(steps, command, "透视", "透视");
        add(steps, command, "剖切", "剖切|剖面");
        if (command.matches(".*(停止旋转|停转|停止转动).*")) steps.add("停转");
        else add(steps, command, "旋转", "旋转|转起来");
        add(steps, command, "零件", "(聚焦|放大|定位到|查看零件).*(套管|铁芯|绕组|油箱|叶片|转子|散热器|轴承|绝缘子|母线)");
        add(steps, command, "问答", "手册|说明书|维修记录|标识|档案编号|温度是多少|运行参数|最近修过|还有什么问题|实时数据");
        add(steps, command, "案例", "类似故障|历史故障|同类故障|类似案例");
        add(steps, command, "预测", "预测|未来.*风险|走势|趋势分析");
        add(steps, command, "工单", "工单|安排维修|安排检修|建单");
        add(steps, command, "派单", "派单|派发|推荐.*(人|班组)|找人处理");
        add(steps, command, "完工", "完工|提交处理结果|完成维修");
        add(steps, command, "日报", "日报|今天.*报告|今日.*报告");
        add(steps, command, "周报", "周报|本周.*报告|这周.*报告");
        add(steps, command, "月报", "月报|本月.*报告");
        add(steps, command, "分析", "运维分析|统计图");
        if (command.contains("巡检")) steps.add(command.matches(".*(停止|关闭|结束).*") ? "停止巡检" : "巡检");
        if (!steps.isEmpty()) {
            if (steps.size() > 6) return null;
            return new AtlasPlan(steps, false);
        }
        if (prediction == null) return null;
        return prediction.steps().stream().allMatch(s -> related(command, s)) ? prediction : null;
    }

    private static boolean related(String text, String step) {
        String hint = switch (step) {
            case "全国", "区域", "场站", "返回" -> "地图|全国|省|场站|变电站|返回|下钻";
            case "设备", "零件", "内部", "拆解", "复位", "剖切", "透视" -> "模型|构造|里面|内部|零件|设备|拆|还原|分开|结构";
            case "旋转", "停转" -> "转|旋|环绕";
            case "风险", "告警", "定位", "案例", "预测", "分析" -> "异常|问题|故障|风险|隐患|告警|报警|健康|危险|分析|趋势|预警|坏|出事";
            case "问答" -> "什么|怎么|多少|为何|为什么|查|手册|记录|设备|零件|温度|电压|电流|维修|修过";
            case "日报", "周报", "月报" -> "报告|报表|汇总";
            default -> null;
        };
        return hint != null && Pattern.compile(hint).matcher(text).find();
    }

    private static void add(List<String> steps, String text, String name, String pattern) {
        if (Pattern.compile(pattern).matcher(text).find()) steps.add(name);
    }
}
