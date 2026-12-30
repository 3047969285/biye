package com.ruoyi.system.service.impl;

import java.util.List;
import org.junit.Test;
import static org.junit.Assert.*;

public class PartFactsTest {
    @Test
    public void completedOrderDoesNotClearActiveAlert() {
        var answer = PartFacts.extract("最近有相关告警或维修记录吗？",
            List.of("告警 #12 待处理", "已完成维修 #8 核对资料", "已完成维修 #6 旧记录"));
        assertTrue(answer.contains("#12 待处理"));
        assertTrue(answer.contains("#8 核对资料"));
        assertFalse(answer.contains("#6"));
        assertFalse(answer.contains("均已修复"));
    }

    @Test
    public void unitReadingIsNotAPartMeasurement() {
        var answer = PartFacts.extract("现在温度多少度？", List.of("整机采样 #7 历史数据"));
        assertTrue(answer.contains("没有独立零件测点"));
        assertTrue(answer.contains("历史数据"));
        assertTrue(PartFacts.extract("现在多少度", List.of()).contains("无可见"));
        assertNull(PartFacts.extract("结合告警和历史故障分析", List.of("故障 #1")));
        assertNull(PartFacts.extract("套管档案代号是什么", List.of()));
    }
}
