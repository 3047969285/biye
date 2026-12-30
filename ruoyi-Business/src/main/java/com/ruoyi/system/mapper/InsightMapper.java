package com.ruoyi.system.mapper;

import com.ruoyi.common.core.domain.BaseEntity;
import com.ruoyi.system.service.impl.Trend;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** 设备预测案例和派单查询 */
@Mapper
public interface InsightMapper {
    record CaseItem(Long id, String title, String outcome, String closed, Integer localMatch) {}
    record Candidate(String username, String name, Integer pending, Integer experience, Integer team) {}

    /** 获取最近采样 */
    List<Trend.Sample> samples(@Param("device") String device);

    /** 检索经人工解决的同类设备案例 */
    List<CaseItem> cases(@Param("device") String device, @Param("type") String type,
                         @Param("part") String part);

    /** 仅查询授权部门的候选人 */
    List<Candidate> crew(@Param("scope") BaseEntity scope, @Param("device") String device);

    /** 仅派发未分配且尚未开工的工单 */
    int assign(@Param("record") Long record, @Param("username") String username, @Param("actor") String actor);
}
