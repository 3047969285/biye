package com.ruoyi.web.service;

import com.ruoyi.framework.websocket.BaseWebSocketHandler;
import com.ruoyi.system.domain.AlertChanged;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/** 提交后合并告警变更且不向公共通道发送设备信息 */
@Component
public class AlertRefresh
{
    private final AtomicBoolean dirty = new AtomicBoolean();
    private final BaseWebSocketHandler socket;

    /** 复用系统消息通道 */
    public AlertRefresh(BaseWebSocketHandler socket)
    {
        this.socket = socket;
    }

    /** 事务提交或非事务写入成功后标记快照过期 */
    @TransactionalEventListener(fallbackExecution = true)
    public void onChange(AlertChanged event)
    {
        dirty.set(true);
    }

    /** 合并同一时间窗口内的变更并脱离写入线程发送 */
    @Scheduled(fixedDelay = 500)
    public void flush()
    {
        if (dirty.getAndSet(false))
        {
            socket.broadcast("{\"type\":\"alerts_changed\"}");
        }
    }
}
