package com.thor.springai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ruoyi.common.utils.SecurityUtils;
import jakarta.annotation.PreDestroy;
import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

/** 按账号隔离的本机中文向量索引 */
@Service
@Profile("local-qwen")
public class LocalIndex {
    public record Hit(String title, String body, double score, String id, int seq) {}
    private final ObjectMapper json;
    private final String script;
    private final Semaphore slots = new Semaphore(6);
    private final java.util.concurrent.locks.ReentrantLock channel = new java.util.concurrent.locks.ReentrantLock(true);
    private final ExecutorService reader = Executors.newSingleThreadExecutor();
    private Process worker;
    private BufferedWriter input;
    private BufferedReader output;

    /** 只加载随应用发布的脚本 */
    public LocalIndex(ObjectMapper json) throws IOException {
        this.json = json;
        script = new ClassPathResource("grid_index.py").getContentAsString(StandardCharsets.UTF_8);
    }

    /** 在等待队列外限制并发并从登录上下文获取所属账号 */
    public JsonNode execute(Map<String, ?> params) {
        if (!slots.tryAcquire()) throw new IllegalStateException("向量服务繁忙");
        try {
            var request = new HashMap<String, Object>(params);
            request.put("owner", SecurityUtils.getUserId());
            if (!channel.tryLock(3, TimeUnit.SECONDS)) throw new IllegalStateException("向量服务繁忙");
            try {
                return exchange(request);
            } finally {
                channel.unlock();
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("检索已中断");
        } finally {
            slots.release();
        }
    }

    /** 单一通道保证请求和返回值对应且无需开放推理端口 */
    private synchronized JsonNode exchange(Map<String, Object> request) {
        try {
            if (worker == null || !worker.isAlive()) {
                worker = new ProcessBuilder("python3", "-I", "-u", "-c", script)
                    .redirectError(ProcessBuilder.Redirect.INHERIT).start();
                input = worker.outputWriter(StandardCharsets.UTF_8);
                output = worker.inputReader(StandardCharsets.UTF_8);
            }
            String line = json.writeValueAsString(request);
            var writer = input;
            var response = output;
            Future<String> reply = reader.submit(() -> {
                writer.write(line);
                writer.newLine();
                writer.flush();
                return response.readLine();
            });
            var node = json.readTree(reply.get(15, TimeUnit.SECONDS));
            if (node == null || node.has("error")) throw new IOException();
            return node;
        } catch (Exception failure) {
            if (worker != null) worker.destroyForcibly();
            worker = null;
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new IllegalStateException("本地知识库暂不可用");
        }
    }

    /** 获取经过相似度筛选的资料片段 */
    public List<Hit> search(String text, int limit) {
        var result = execute(Map.of("action", "search", "query", text.strip(), "limit", Math.clamp(limit, 1, 5)));
        return List.of(json.convertValue(result.get("hits"), Hit[].class));
    }

    /** 应用关闭时回收模型进程 */
    @PreDestroy
    public synchronized void stop() {
        if (worker != null) worker.destroy();
        reader.shutdownNow();
    }
}
