package com.ruoyi.system.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

/** 按设备和时间索引读取有限的证据，不向推理服务提供数据库连接 */
@Mapper
public interface PartEvidenceMapper {
    /** 精确匹配台账型号，重复型号交由用户进一步选择。 */
    @Select("select device_id from eq_device where model=#{model} order by device_id limit 101")
    List<String> byModel(String model);

    /** 型号和设备类型以台账为准 */
    @Select("select device_name as name, coalesce(model,'') as model, coalesce(device_type,'') as family "
        + "from eq_device where device_id=#{id}")
    java.util.Map<String, String> identity(String id);

    @Select("""
        select concat('整机采样 #',status_id,if(remark='atlas_test','（联调样本）',''),' ',timestamp,
            if(timestamp between now() - interval 30 minute and now() and status<>4,
                '（近期整机数据）','（历史或时间异常，不可当作实时值）'),
            concat_ws(' ',concat(' 温度',temperature,'℃'),concat('电流',current,'A'),
                concat('电压',voltage,'V'),concat('振动',vibration,'mm/s')))
        from eq_device_status where device_id=#{id} order by timestamp desc,status_id desc limit 1
        """)
    String sample(String id);

    @Select("""
        select concat_ws(' ',concat('故障 #',fault_id),detected_time,left(fault_description,120),
            left(root_cause,80),left(resolution_notes,100))
        from eq_fault_record where device_id=#{id} order by detected_time desc,fault_id desc limit 4
        """)
    List<String> faults(String id);

    @Select("""
        select concat_ws(' ',concat('已完成维修 #',record_id),maintenance_date,left(substring_index(description,'待复核建议',1),100),
            left(parts_replaced,80),concat('维修备注：',left(technician_notes,140)))
        from eq_maintenance_record where device_id=#{id} and status=1
        order by maintenance_date desc,record_id desc limit 4
        """)
    List<String> repairs(String id);

    @Select("""
        select concat_ws(' ',concat('告警 #',alert_id),triggered_time,alert_type,left(alert_message,120),
            case status when 1 then '待处理' when 2 then '已解决' when 3 then '已确认' else '状态未知' end)
        from eq_alert_record where device_id=#{id} order by triggered_time desc,alert_id desc limit 3
        """)
    List<String> alerts(String id);
}
