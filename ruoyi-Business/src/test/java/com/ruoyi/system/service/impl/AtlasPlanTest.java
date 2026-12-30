package com.ruoyi.system.service.impl;

import org.junit.Test;
import static org.junit.Assert.*;

public class AtlasPlanTest {
    @Test public void actionsAreClosedAndTargetsAreGrounded() {
        assertTrue(AtlasPlan.parse("查套管告警", "定位,问答").inferred());
        assertNull(AtlasPlan.parse("查告警", "定位|主变"));
        assertNull(AtlasPlan.parse("查告警", "定位,确认派单"));
        assertNull(AtlasPlan.parse("查告警", "定位|告警|URL"));
        assertNull(AtlasPlan.parse("直接合闸", "设备"));
        assertNull(AtlasPlan.parse("看地图", "全国,区域,场站,设备,拆解,旋转,内部"));
        assertNull(AtlasPlan.parse("看地图", "全国\nURL"));
    }

    @Test public void explicitConstraintsOverrideAmbiguousPrediction() {
        assertEquals("周报", AtlasIntent.resolve("本周运维报告", AtlasPlan.parse("周报", "月报")).steps().get(0));
        assertNull(AtlasIntent.resolve("你好", AtlasPlan.parse("你好", "全国")));
        assertNull(AtlasIntent.resolve("你在吗", AtlasPlan.parse("你在吗", "工单")));
        assertNull(AtlasIntent.resolve("它怎么样", AtlasPlan.parse("它怎么样", "巡检")));
        assertNull(AtlasIntent.resolve("不用派单", AtlasPlan.parse("不用派单", "派单")));
        assertEquals("预测", AtlasIntent.resolve("接下来会出问题吗", AtlasPlan.parse("接下来会出问题吗", "预测")).steps().get(0));
    }
}
