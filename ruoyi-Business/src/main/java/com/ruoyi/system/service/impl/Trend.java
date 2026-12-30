package com.ruoyi.system.service.impl;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

/** 依据实际时间拟合局部线性趋势 */
public final class Trend {
    public record Sample(long time, Double temperature, Double vibration, Double current) {}
    public record Estimate(String metric, String unit, double last, double next, long horizonSeconds,
                           long sampledAt, List<Double> history) {}

    /** 从最新连续采样段预测一个典型采样周期 */
    public static List<Estimate> fit(List<Sample> rows, long now) {
        var result = new ArrayList<Estimate>();
        if (rows.size() < 6 || rows.get(0).time() > now) return result;
        var times = new ArrayList<Long>();
        for (int i = 1; i < rows.size(); i++) {
            long gap = rows.get(i - 1).time() - rows.get(i).time();
            if (gap > 0) times.add(gap);
        }
        if (times.size() < 5) return result;
        times.sort(null);
        long step = times.get(times.size() / 2);
        long age = now - rows.get(0).time();
        if (step > 86400000L || age >= step) return result;
        fitMetric(rows, step, Sample::temperature, "温度", "°C", result);
        fitMetric(rows, step, Sample::vibration, "振动", "mm/s", result);
        fitMetric(rows, step, Sample::current, "电流", "A", result);
        return result;
    }

    /** 按实际时间差回归并拒绝跨断档推算 */
    private static void fitMetric(List<Sample> rows, long step, Function<Sample, Double> read,
                                  String label, String unit, List<Estimate> result) {
        double sx = 0, sy = 0, sxx = 0, sxy = 0;
        long latest = rows.get(0).time();
        var values = new ArrayList<Double>();
        long previous = latest;
        for (var row : rows) {
            Double y = read.apply(row);
            if (y == null || !Double.isFinite(y) || previous - row.time() > 3 * step) break;
            if (!values.isEmpty() && previous <= row.time()) continue;
            previous = row.time();
            double x = (row.time() - latest) / (double) step;
            sx += x;
            sy += y;
            sxx += x * x;
            sxy += x * y;
            values.add(y);
        }
        int n = values.size();
        if (n < 6 || latest - previous < 3 * step) return;
        double slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
        double next = (sy - slope * sx) / n + slope;
        if (!Double.isFinite(next) || ("振动".equals(label) && next < 0)) return;
        result.add(new Estimate(label, unit, values.get(0), next, step / 1000, latest, values.reversed()));
    }
}
