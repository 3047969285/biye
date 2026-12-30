package com.ruoyi.system.service.impl;

import java.util.ArrayList;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.*;

/** 历史样本时间边界 */
public class TrendTest {
    /** 检查等距趋势和不足样本 */
    @Test
    public void horizon() {
        List<Trend.Sample> rows = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            rows.add(new Trend.Sample(1000000L - 60000L * i, 30.0 - i, null, 0.0));
        }
        var result = Trend.fit(rows, 1000000L);
        assertEquals(2, result.size());
        assertEquals(31.0, result.get(0).next(), 0.001);
        assertEquals(0.0, result.get(1).next(), 0.001);
        assertTrue(Trend.fit(rows.subList(0, 4), 1000000L).isEmpty());
        assertTrue(Trend.fit(rows, 90000000L).isEmpty());
        assertTrue(Trend.fit(rows, 999999L).isEmpty());
        assertTrue(Trend.fit(java.util.Collections.nCopies(10, rows.get(0)), 1000000L).isEmpty());
    }
}
