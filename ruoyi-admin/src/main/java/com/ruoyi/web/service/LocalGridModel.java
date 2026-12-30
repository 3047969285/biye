package com.ruoyi.web.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** 仅供运维大屏使用的本机千问适配器 */
@Component
@Profile("local-qwen")
public class LocalGridModel {
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();

    /** 使用项目共享的序列化配置 */
    public LocalGridModel(ObjectMapper json) {
        this.json = json;
    }

    /** 只请求固定的本机模型且不跟随重定向 */
    public AlertAdvice infer(String instruction, String facts) {
        var messages = List.of(Map.of("role", "system", "content", instruction
            + "只输出一个JSON对象，严格使用两个字符串字段cause和plan，不使用Markdown。"),
            Map.of("role", "user", "content", facts));
        try {
            var body = json.writeValueAsString(Map.of("model", "default_model", "messages", messages,
                "temperature", 0, "max_tokens", 256, "stream", false));
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:18082/v1/chat/completions"))
                .timeout(Duration.ofSeconds(24)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body)).build();
            var response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw new IllegalStateException("本机模型无响应");
            var choice = json.readTree(response.body()).path("choices").path(0);
            if (!"stop".equals(choice.path("finish_reason").asText())) throw new IllegalStateException("回复不完整");
            String content = choice.path("message").path("content").asText().strip();
            return json.readerFor(AlertAdvice.class)
                .with(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readValue(content);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("推理中断", interrupted);
        } catch (IOException failure) {
            throw new IllegalStateException("本机推理失败", failure);
        }
    }
}
