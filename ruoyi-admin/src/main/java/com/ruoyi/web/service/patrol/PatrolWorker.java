package com.ruoyi.web.service.patrol;

import com.ruoyi.framework.websocket.BaseWebSocketHandler;
import java.util.UUID;
import java.util.concurrent.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@Profile("local-qwen")
@ConditionalOnProperty(name="atlas.patrol.enabled", havingValue="true")
public class PatrolWorker implements DisposableBean {
    private static final Logger LOG = LoggerFactory.getLogger(PatrolWorker.class);
    private final ScheduledExecutorService workers = Executors.newScheduledThreadPool(2,
        Thread.ofPlatform().daemon().name("atlas-patrol-", 1).factory());
    private final PatrolStore store;
    private final PatrolScan scan;
    private final PatrolReview review;
    private final BaseWebSocketHandler socket;

    public PatrolWorker(PatrolStore store, PatrolScan scan, PatrolReview review, BaseWebSocketHandler socket) {
        this.store = store;
        this.scan = scan;
        this.review = review;
        this.socket = socket;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        workers.scheduleWithFixedDelay(() -> guarded(this::inspect), 1, 5, TimeUnit.SECONDS);
        workers.scheduleWithFixedDelay(() -> guarded(this::enrich), 3, 3, TimeUnit.SECONDS);
    }

    private void guarded(Runnable task) {
        try {
            task.run();
        } catch (RuntimeException error) {
            LOG.warn("后台巡检本轮失败，保留上次快照并自动重试：{}", error.getClass().getSimpleName());
        }
    }

    private void inspect() {
        String token = UUID.randomUUID().toString();
        if (!store.acquire(token)) return;
        long start = System.nanoTime();
        var snapshot = scan.collect();
        if (store.publish(token, snapshot, (System.nanoTime() - start) / 1_000_000))
            socket.broadcast("{\"type\":\"patrol_changed\"}");
    }

    private void enrich() {
        var job = store.claim();
        if (job == null) return;
        try {
            if (review.review(job)) socket.broadcast("{\"type\":\"patrol_changed\"}");
        } catch (RuntimeException failure) {
            store.retry(job);
            throw failure;
        }
    }

    @Override public void destroy() {
        workers.shutdownNow();
    }
}
