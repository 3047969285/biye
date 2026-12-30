package com.thor.springai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.JdkClientHttpConnector;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.core.scheduler.Schedulers;

/** 普通问答与检索问答共用的推理通道 */
@Service
public class AnswerClient {
    private final ChatClient cloud;
    private final WebClient local;
    private final ObjectMapper json;
    private final Semaphore slots = new Semaphore(2);

    /** 保留原有云端配置并显式选择本地模式 */
    public AnswerClient(ChatClient.Builder builder, Environment environment, ObjectMapper json) {
        this.cloud = builder.build();
        this.json = json;
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
        this.local = environment.matchesProfiles("local-qwen") ? WebClient.builder()
            .clientConnector(new JdkClientHttpConnector(http)).baseUrl("http://127.0.0.1:18082").build() : null;
    }

    /** 限制推理输入并按需订阅模型增量输出 */
    public Flux<String> stream(String system, String question) {
        if (local == null) return cloud.prompt().system(system).user(question).stream().content();
        return localStream(system, question, 380);
    }

    /** 指令分类输出极短，独立限制生成长度和总占用时间。 */
    public String classifyLocally(String system, String question) {
        if (local == null) throw new IllegalStateException("未开启本机推理");
        return localStream(system, question, 48).collectList().map(parts -> String.join("", parts))
            .block(Duration.ofSeconds(6));
    }

    private Flux<String> localStream(String system, String question, int limit) {
        if (question.length() > 12000) throw new IllegalArgumentException("问答上下文过长");
        var messages = List.of(Map.of("role", "system", "content", system),
            Map.of("role", "user", "content", question));
        return Flux.defer(() -> {
            if (!slots.tryAcquire()) return Flux.error(new IllegalStateException("本机推理繁忙"));
            return local.post().uri("/v1/chat/completions").accept(MediaType.TEXT_EVENT_STREAM)
                .bodyValue(Map.of("model", "default_model", "messages", messages, "temperature", 0,
                    "max_tokens", limit, "stream", true))
                .retrieve().bodyToFlux(String.class).takeUntil("[DONE]"::equals)
                .filter(chunk -> !"[DONE]".equals(chunk)).map(this::delta).filter(s -> !s.isEmpty())
                .timeout(Duration.ofSeconds(22)).doFinally(signal -> slots.release());
        }).publishOn(Schedulers.boundedElastic());
    }

    /** 提取兼容接口的文本增量 */
    private String delta(String chunk) {
        try {
            return json.readTree(chunk).path("choices").path(0).path("delta").path("content").asText("");
        } catch (Exception failure) {
            throw new IllegalStateException("模型响应格式异常");
        }
    }

    /** 同步请求复用同一增量通道 */
    public String answer(String system, String question) {
        if (local == null) return cloud.prompt().system(system).user(question).call().content();
        return stream(system, question).collectList().map(parts -> String.join("", parts))
            .block(Duration.ofSeconds(35));
    }
}
