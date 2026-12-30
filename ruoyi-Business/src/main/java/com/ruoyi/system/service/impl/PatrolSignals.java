package com.ruoyi.system.service.impl;

import com.ruoyi.system.domain.EqDeviceRule;
import java.util.*;

/** 只关联明确登记的线路或站点，时间接近不能证明因果关系。 */
public final class PatrolSignals {
    private PatrolSignals() {}
    public record Alarm(long id, String device, int level, String title, long time, String site, String symptoms) {}
    public record Link(String from, String to, String name) {}
    public record Signal(String key, String device, Long alert, int level, String title, String evidence,
                         String peers, Long peerId, Long sampled) {}

    public static List<Signal> correlate(List<Alarm> alerts, List<Link> lines) {
        Map<String, List<Alarm>> devices = new HashMap<>();
        Map<String, List<Alarm>> sites = new HashMap<>();
        Map<String, List<Link>> edges = new HashMap<>();
        for (var link : lines) {
            edges.computeIfAbsent(link.from(), k -> new ArrayList<>()).add(link);
            edges.computeIfAbsent(link.to(), k -> new ArrayList<>()).add(link);
        }
        for (var a : alerts) {
            devices.computeIfAbsent(a.device(), k -> new ArrayList<>()).add(a);
            if (a.site() != null && a.site().endsWith("变电站"))
                sites.computeIfAbsent(a.site(), k -> new ArrayList<>()).add(a);
        }
        devices.values().forEach(list -> list.sort(Comparator.comparingLong(Alarm::time)));
        sites.values().forEach(list -> list.sort(Comparator.comparingLong(Alarm::time)));
        List<Signal> result = new ArrayList<>();
        for (var a : alerts) {
            Map<Long,String> peers = new LinkedHashMap<>();
            for (var edge : edges.getOrDefault(a.device(), List.of())) {
                boolean upstream = edge.to().equals(a.device());
                var other = upstream ? edge.from() : edge.to();
                nearby(a, devices.getOrDefault(other, List.of()), peers, edge.name() + (upstream ? " 上游" : " 下游"));
                if (peers.size() >= 5) break;
            }
            if (a.site() != null) nearby(a, sites.getOrDefault(a.site(), List.of()), peers, "同站");
            result.add(new Signal("A:" + a.id(), a.device(), a.id(), a.level(), a.title(),
                "未关闭告警 #" + a.id() + " · 现象 " + a.symptoms(), String.join(" · ", peers.values()), peers.isEmpty() ? null : peers.keySet().iterator().next(), null));
        }
        return result;
    }

    private static void nearby(Alarm a, List<Alarm> candidates, Map<Long,String> peers, String label) {
        int from = 0;
        int end = candidates.size();
        while (from < end) {
            int mid = (from + end) >>> 1;
            if (candidates.get(mid).time() < a.time() - 600_000L) from = mid + 1;
            else end = mid;
        }
        for (int i = from; i < candidates.size(); i++) {
            var other = candidates.get(i);
            if (peers.size() >= 5 || other.time() > a.time() + 600_000L) break;
            if (!a.device().equals(other.device()))
                peers.putIfAbsent(other.id(), label + " #" + other.id());
        }
    }

    public static List<Signal> forecast(String device, List<Trend.Estimate> estimates, List<EqDeviceRule> rules) {
        List<Signal> signals = new ArrayList<>();
        for (var e : estimates) {
            var check = ForecastRules.evidence(e, rules);
            if (!check.configured() || !check.investigate()) continue;
            String detail = check.description() + String.format(Locale.ROOT, " · %.3f → %.3f %s · %d 秒",
                e.last(), e.next(), e.unit(), e.horizonSeconds());
            signals.add(new Signal("F:" + device + ":" + e.metric(), device, null, 2, e.metric() + "趋势复核",
                detail, "", null, e.sampledAt()));
        }
        return signals;
    }
}
