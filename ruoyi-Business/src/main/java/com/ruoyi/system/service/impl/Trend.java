package com.ruoyi.system.service.impl;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

/** 依据实际时间拟合稳健线性趋势 */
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
        var offsets = new ArrayList<Double>();
        long latest = rows.get(0).time();
        var values = new ArrayList<Double>();
        long previous = latest;
        for (var row : rows) {
            Double y = read.apply(row);
            if (y == null || !Double.isFinite(y) || previous - row.time() > 3 * step) break;
            if (!values.isEmpty() && previous <= row.time()) continue;
            previous = row.time();
            offsets.add((row.time() - latest) / (double) step);
            values.add(y);
        }
        int n = values.size();
        if (n < 6 || latest - previous < 3 * step) return;
        // Theil–Sen 中位斜率对单点尖峰不敏感。查询限 24 点，最多计算 276 个斜率。
        var slopes = new ArrayList<Double>();
        for (int i = 1; i < n; i++) {
            for (int j = 0; j < i; j++) {
                slopes.add((values.get(i) - values.get(j)) / (offsets.get(i) - offsets.get(j)));
            }
        }
        double slope = median(slopes);
        var projected = new ArrayList<Double>();
        for (int i = 0; i < n; i++) {
            projected.add(values.get(i) + slope * (1 - offsets.get(i)));
        }
        double next = median(projected);
        if (!Double.isFinite(next) || ("振动".equals(label) && next < 0)) return;
        result.add(new Estimate(label, unit, values.get(0), next, step / 1000, latest, values.reversed()));
    }

    /** 取有序样本的中心值 */
    private static double median(List<Double> values) {
        values.sort(null);
        int mid = values.size() / 2;
        return (values.get(mid) + values.get((values.size() - 1) / 2)) / 2;
    }
}
