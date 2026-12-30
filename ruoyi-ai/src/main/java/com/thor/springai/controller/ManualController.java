package com.thor.springai.controller;

import com.ruoyi.common.core.domain.AjaxResult;
import com.thor.springai.service.LocalIndex;
import java.io.IOException;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 当前账号的本地手册和引用原文 */
@RestController
@Profile("local-qwen")
@RequestMapping("/springai/rag/manuals")
@PreAuthorize("@ss.hasPermi('ai:chat:list')")
public class ManualController {
    private final LocalIndex index;

    public ManualController(LocalIndex index) {
        this.index = index;
    }

    /** 列出已完成向量化的文件 */
    @GetMapping
    public AjaxResult list() {
        return AjaxResult.success(index.execute(Map.of("action", "manuals")));
    }

    /** 引用只能读取当前账号的对应片段和原页 */
    @GetMapping("/{doc}/{seq}")
    public AjaxResult source(@PathVariable("doc") UUID doc, @PathVariable("seq") int seq) {
        if (seq < 1) return AjaxResult.error("无效引用");
        var result = index.execute(Map.of("action", "source", "doc", doc.toString(), "seq", seq));
        return result.has("missing") ? AjaxResult.error("资料已删除或不可访问") : AjaxResult.success(result);
    }

    /** 限定格式并交给本地解析进程处理 */
    @PostMapping
    public AjaxResult upload(@RequestParam("file") MultipartFile file) {
        String title = file.getOriginalFilename();
        if (title == null || title.isBlank() || title.length() > 120 || file.isEmpty()
            || file.getSize() > 10L * 1024 * 1024) return AjaxResult.error("文件不能为空，最大 10 MB，文件名最多 120 字");
        String ext = title.substring(title.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!Set.of("pdf", "doc", "docx", "xlsx", "xls").contains(ext))
            return AjaxResult.error("请选择 PDF、Word 或 Excel 文件");
        try {
            var result = index.upload(file, title, ext);
            if (result == null) return AjaxResult.error("未收到解析结果");
            return result.has("failure") ? AjaxResult.error(result.path("failure").asText()) : AjaxResult.success(result);
        } catch (IllegalStateException busy) {
            return AjaxResult.error(busy.getMessage());
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return AjaxResult.error("导入中断");
        } catch (IOException failure) {
            return AjaxResult.error("解析失败，请检查文件及本机解析环境");
        }
    }
}
