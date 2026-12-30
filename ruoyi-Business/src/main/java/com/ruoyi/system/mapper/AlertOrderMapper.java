package com.ruoyi.system.mapper;

import com.ruoyi.system.domain.EqMaintenanceRecord;
import com.ruoyi.system.domain.dto.AlertContext;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface AlertOrderMapper {
    /** 写入时对来源告警加行锁 */
    AlertContext context(@Param("id") Long id, @Param("lock") boolean lock);

    /** 查找同设备同来源未取消的维护记录 */
    EqMaintenanceRecord linked(@Param("device") String device, @Param("marker") String marker,
                               @Param("lock") boolean lock);

    /** 插入待安排的纠正性维护 */
    int create(EqMaintenanceRecord order);

    /** 确认告警 */
    int acknowledge(@Param("id") Long id);

    /** 保存实际处理结果 */
    int finish(@Param("record") Long record, @Param("user") String user, @Param("outcome") String outcome);

    /** 解决仍处于已确认状态的告警 */
    int resolve(@Param("id") Long id, @Param("userId") Long userId, @Param("outcome") String outcome);
}
