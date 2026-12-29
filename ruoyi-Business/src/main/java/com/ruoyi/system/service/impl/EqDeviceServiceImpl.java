package com.ruoyi.system.service.impl;

import com.ruoyi.common.core.domain.AjaxResult;
import com.ruoyi.common.utils.DateUtils;
import com.ruoyi.common.utils.uuid.IdUtils;
import com.ruoyi.common.utils.SecurityUtils;
import com.ruoyi.system.domain.EqDevice;
import com.ruoyi.system.mapper.*;
import com.ruoyi.system.service.IEqAlertRecordService;
import com.ruoyi.system.service.IEqDeviceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 设备信息Service业务层处理
 *
 * @author wangchangzhen
 * @date 2026-01-07
 */
@Service
public class EqDeviceServiceImpl implements IEqDeviceService {

    private static final Logger logger = LoggerFactory.getLogger(EqDeviceServiceImpl.class);

    @Autowired
    private EqDeviceMapper eqDeviceMapper;

    private static final List<String> DIMENSIONS = List.of(
        "eq_device_status", "eq_device_param", "eq_device_stat", "eq_maintenance_record",
        "eq_alert_record", "eq_environment_data", "eq_economic_data", "eq_electrical_data",
        "eq_technology_data", "eq_mechanical_data", "eq_operational_data", "eq_sensor",
        "eq_climate_data", "eq_fault_record", "eq_device_rule", "eq_prediction");

    @Autowired
    private EqDeviceStatusMapper eqDeviceStatusMapper;
    @Autowired
    private EqDeviceParamMapper eqDeviceParamMapper;
    @Autowired
    private EqMaintenanceRecordMapper eqMaintenanceRecordMapper;
    @Autowired
    private IEqAlertRecordService alertService;
    @Autowired
    private EqEnvironmentDataMapper eqEnvironmentDataMapper;
    @Autowired
    private EqEconomicDataMapper eqEconomicDataMapper;
    @Autowired
    private EqElectricalDataMapper eqElectricalDataMapper;
    @Autowired
    private EqTechnologyDataMapper eqTechnologyDataMapper;
    @Autowired
    private EqSensorMapper eqSensorMapper;
    @Autowired
    private EqDeviceStatMapper eqDeviceStatMapper;
    @Autowired
    private EqOperationalDataMapper eqOperationalDataMapper;
    @Autowired
    private EqMechanicalDataMapper eqMechanicalDataMapper;
    @Autowired
    private EqFaultRecordMapper eqFaultRecordMapper;
    @Autowired
    private EqClimateDataMapper eqClimateDataMapper;
    @Autowired
    private EqDeviceRuleMapper eqDeviceRuleMapper;
    @Autowired
    private EqPredictionMapper eqPredictionMapper;

    /**
     * 查询设备信息列表
     *
     * @param eqDevice 设备信息
     * @return 设备信息集合
     */
    @Override
    public List<EqDevice> selectEqDeviceList(EqDevice eqDevice) {
        return eqDeviceMapper.selectEqDeviceList(eqDevice);
    }

    /**
     * 查询设备信息
     *
     * @param deviceId 设备ID
     * @return 设备信息
     */
    @Override
    public EqDevice selectEqDeviceByDeviceId(String deviceId) {
        return eqDeviceMapper.selectEqDeviceByDeviceId(deviceId);
    }

    /**
     * 根据设备编号查询设备
     *
     * @param deviceNo 设备编号
     * @return 设备信息
     */
    @Override
    public EqDevice selectEqDeviceByDeviceNo(String deviceNo) {
        return eqDeviceMapper.selectEqDeviceByDeviceNo(deviceNo);
    }

    /**
     * 新增设备信息
     *
     * @param eqDevice 设备信息
     * @return 结果
     */
    @Override
    @Transactional
    public int insertEqDevice(EqDevice eqDevice) {
        eqDevice.setCreateTime(DateUtils.getNowDate());
        eqDevice.setCreateBy(SecurityUtils.getUsername());

        if (eqDevice.getStatus() == null) {
            eqDevice.setStatus(1);
        }
        if (eqDevice.getDeviceId() == null || eqDevice.getDeviceId().isBlank()) {
            eqDevice.setDeviceId(IdUtils.fastUUID());
        }

        int result = eqDeviceMapper.insertEqDevice(eqDevice);
        logger.info("新增设备：{}, ID: {}", eqDevice.getDeviceName(), eqDevice.getDeviceId());
        return result;
    }

    /**
     * 修改设备信息
     *
     * @param eqDevice 设备信息
     * @return 结果
     */
    @Override
    @Transactional
    public int updateEqDevice(EqDevice eqDevice) {
        eqDevice.setUpdateTime(DateUtils.getNowDate());
        eqDevice.setUpdateBy(SecurityUtils.getUsername());

        int result = eqDeviceMapper.updateEqDevice(eqDevice);
        logger.info("更新设备：{}, ID: {}", eqDevice.getDeviceName(), eqDevice.getDeviceId());
        return result;
    }

    /**
     * 更新设备状态（单个）
     *
     * @param deviceId 设备ID
     * @param status 状态 (1-正常, 2-停用, 3-维护, 4-报废)
     * @return 操作结果
     */
    @Override
    @Transactional
    public AjaxResult updateDeviceStatus(String deviceId, Integer status) {
        if (status == null || status < 1 || status > 4) {
            return AjaxResult.error("状态值无效，必须在 1-4 之间");
        }

        EqDevice device = eqDeviceMapper.selectEqDeviceByDeviceId(deviceId);
        if (device == null) {
            return AjaxResult.error("设备不存在");
        }

        Integer oldStatus = device.getStatus();
        int result = eqDeviceMapper.updateEqDeviceStatus(deviceId, status);

        if (result > 0) {
            String statusName = getStatusName(status);
            String oldStatusName = getStatusName(oldStatus);
            logger.info("设备 [{}] 状态已更新: {} -> {}",
                device.getDeviceName(), oldStatusName, statusName);

            return AjaxResult.success("状态更新成功", Map.of(
                "deviceId", deviceId,
                "deviceName", device.getDeviceName(),
                "oldStatus", oldStatus,
                "newStatus", status,
                "statusName", statusName
            ));
        }

        return AjaxResult.error("状态更新失败");
    }

    @Override
    @Transactional
    public AjaxResult updateDeviceStatusBatch(String[] deviceIds, Integer status) {
        if (deviceIds == null || deviceIds.length == 0) {
            return AjaxResult.error("请选择要更新的设备");
        }

        if (status == null || status < 1 || status > 4) {
            return AjaxResult.error("状态值无效，必须在 1-4 之间");
        }

        int result = eqDeviceMapper.updateEqDeviceStatusBatch(deviceIds, status);

        if (result > 0) {
            String statusName = getStatusName(status);
            logger.info("批量更新 {} 个设备状态为: {}", result, statusName);
            return AjaxResult.success("已成功更新 " + result + " 个设备状态为：" + statusName, result);
        }

        return AjaxResult.error("批量状态更新失败");
    }

    /**
     * 批量删除设备信息（级联删除关联数据）
     *
     * @param deviceIds 需要删除的设备ID
     * @return 结果
     */
    @Override
    @Transactional
    public int deleteEqDeviceByDeviceIds(String[] deviceIds) {
        eqDeviceStatusMapper.deleteEqDeviceStatusByDeviceIds(deviceIds);
        eqDeviceParamMapper.deleteEqDeviceParamByDeviceIds(deviceIds);
        eqMaintenanceRecordMapper.deleteEqMaintenanceRecordByDeviceIds(deviceIds);
        alertService.deleteEqAlertRecordByDeviceIds(deviceIds);
        eqEnvironmentDataMapper.deleteEqEnvironmentDataByDeviceIds(deviceIds);
        eqEconomicDataMapper.deleteEqEconomicDataByDeviceIds(deviceIds);
        eqElectricalDataMapper.deleteEqElectricalDataByDeviceIds(deviceIds);
        eqTechnologyDataMapper.deleteEqTechnologyDataByDeviceIds(deviceIds);
        eqSensorMapper.deleteEqSensorByDeviceIds(deviceIds);
        eqDeviceStatMapper.deleteEqDeviceStatByDeviceIds(deviceIds);
        eqOperationalDataMapper.deleteEqOperationalDataByDeviceIds(deviceIds);
        eqMechanicalDataMapper.deleteEqMechanicalDataByDeviceIds(deviceIds);
        eqFaultRecordMapper.deleteEqFaultRecordByDeviceIds(deviceIds);
        eqClimateDataMapper.deleteEqClimateDataByDeviceIds(deviceIds);
        eqDeviceRuleMapper.deleteEqDeviceRuleByDeviceIds(deviceIds);
        eqPredictionMapper.deleteEqPredictionByDeviceIds(deviceIds);

        int result = eqDeviceMapper.deleteEqDeviceByDeviceIds(deviceIds);
        logger.info("批量删除 {} 个设备及其所有关联数据", result);
        return result;
    }

    /**
     * 删除设备信息（级联删除关联数据）
     *
     * @param deviceId 设备ID
     * @return 结果
     */
    @Override
    @Transactional
    public int deleteEqDeviceByDeviceId(String deviceId) {
        EqDevice device = eqDeviceMapper.selectEqDeviceByDeviceId(deviceId);
        if (device == null) {
            return 0;
        }

        eqDeviceStatusMapper.deleteEqDeviceStatusByDeviceId(deviceId);
        eqDeviceParamMapper.deleteEqDeviceParamByDeviceId(deviceId);
        eqMaintenanceRecordMapper.deleteEqMaintenanceRecordByDeviceId(deviceId);
        alertService.deleteEqAlertRecordByDeviceId(deviceId);
        eqEnvironmentDataMapper.deleteEqEnvironmentDataByDeviceId(deviceId);
        eqEconomicDataMapper.deleteEqEconomicDataByDeviceId(deviceId);
        eqElectricalDataMapper.deleteEqElectricalDataByDeviceId(deviceId);
        eqTechnologyDataMapper.deleteEqTechnologyDataByDeviceId(deviceId);
        eqSensorMapper.deleteEqSensorByDeviceId(deviceId);
        eqDeviceStatMapper.deleteEqDeviceStatByDeviceId(deviceId);
        eqOperationalDataMapper.deleteEqOperationalDataByDeviceId(deviceId);
        eqMechanicalDataMapper.deleteEqMechanicalDataByDeviceId(deviceId);
        eqFaultRecordMapper.deleteEqFaultRecordByDeviceId(deviceId);
        eqClimateDataMapper.deleteEqClimateDataByDeviceId(deviceId);
        eqDeviceRuleMapper.deleteEqDeviceRuleByDeviceId(deviceId);
        eqPredictionMapper.deleteEqPredictionByDeviceId(deviceId);

        int result = eqDeviceMapper.deleteEqDeviceByDeviceId(deviceId);
        if (result > 0) {
            logger.info("删除设备：{}, ID: {}，已级联删除所有关联数据", device.getDeviceName(), deviceId);
        }
        return result;
    }

    /**
     * 获取设备统计信息
     *
     * @return 统计结果
     */
    @Override
    public Map<String, Object> getDeviceStatistics() {
        Map<String, Object> stats = new HashMap<>();

        List<Map<String, Object>> statusStats = eqDeviceMapper.countByStatus();
        Map<String, Object> statusMap = new HashMap<>();
        int total = 0;

        for (Map<String, Object> stat : statusStats) {
            Integer status = (Integer) stat.get("status");
            Long count = (Long) stat.get("count");
            statusMap.put(getStatusName(status), count);
            total += count.intValue();
        }

        stats.put("byStatus", statusMap);
        stats.put("total", total);

        List<Map<String, Object>> typeStats = eqDeviceMapper.countByType();
        stats.put("byType", typeStats);

        return stats;
    }

    /**
     * 校验设备编号是否唯一
     *
     * @param deviceNo 设备编号
     * @return true表示唯一可用
     */
    @Override
    public boolean checkDeviceNoUnique(String deviceNo) {
        EqDevice device = eqDeviceMapper.selectEqDeviceByDeviceNo(deviceNo);
        return device == null;
    }

    /**
     * 获取所有设备的汇总数据（用于首页仪表板）
     *
     * @return 仪表板数据
     */
    @Override
    public Map<String, Object> getDeviceDashboardData() {
        return getDeviceDashboardData(false);
    }

    /** {@inheritDoc} */
    @Override
    public Map<String, Object> getDeviceDashboardData(boolean compact) {
        Map<String, Object> result = new HashMap<>();
        try {
            List<EqDevice> devices = eqDeviceMapper.selectEqDeviceList(new EqDevice());
            devices.sort(Comparator.comparing(EqDevice::getDeviceId, Comparator.nullsLast(String::compareTo)));
            if (compact) {
                result.put("devices", devices.stream().map(this::directoryRow).toList());
                result.put("total", devices.size());
                return result;
            }
            List<String> unavailable = new ArrayList<>();
            Map<String, Map<String, Long>> counts = new HashMap<>();
            if (!devices.isEmpty()) {
                for (String table : DIMENSIONS) {
                    mergeDimension(table, counts, unavailable);
                }
            }
            result.put("devices", devices.stream().map(device -> dashboardRow(device, counts)).toList());
            result.put("total", devices.size());
            result.put("tables", DIMENSIONS.toArray(String[]::new));
            result.put("unavailableTables", unavailable);
        } catch (RuntimeException e) {
            logger.error("读取设备汇总失败", e);
            result.put("error", "设备汇总暂不可用");
        }
        return result;
    }

    /**
     * 单个维度查询异常不阻断其他分类，缺失项在输出阶段补零。
     *
     * @param table 固定维度
     * @param counts 本次请求的设备计数
     * @param unavailable 本次不可用的维度
     */
    private void mergeDimension(String table, Map<String, Map<String, Long>> counts, List<String> unavailable) {
        try {
            for (Map<String, Object> row : eqDeviceMapper.countDashboardRows(table)) {
                String id = (String) row.get("deviceId");
                counts.computeIfAbsent(id, key -> new HashMap<>()).put(table, (Long) row.get("rowCount"));
            }
        } catch (DataAccessException | org.apache.ibatis.exceptions.PersistenceException ex) {
            unavailable.add(table);
            logger.warn("设备统计维度不可用 {} ({})", table, ex.getClass().getSimpleName());
        }
    }

    /**
     * 构造与首页原有字段一致的设备摘要。
     *
     * @param device 当前设备
     * @param counts 请求内汇总结果
     * @return 含全部维度和合计的设备信息
     */
    private Map<String, Object> dashboardRow(EqDevice device, Map<String, Map<String, Long>> counts) {
        Map<String, Object> row = directoryRow(device);
        Map<String, Long> values = counts.computeIfAbsent(device.getDeviceId(), key -> new HashMap<>());
        long total = 0;
        for (String table : DIMENSIONS) {
            values.putIfAbsent(table, 0L);
            total += values.get(table);
        }
        row.put("tableCounts", values);
        row.put("totalCount", total);
        return row;
    }

    /**
     * 两种视图共用的设备字段。
     * @param device 台账设备
     * @return 不含统计的设备摘要
     */
    private Map<String, Object> directoryRow(EqDevice device) {
        Map<String, Object> row = new HashMap<>();
        row.put("deviceId", device.getDeviceId());
        row.put("deviceNo", device.getDeviceNo());
        row.put("deviceName", device.getDeviceName());
        row.put("deviceType", device.getDeviceType());
        row.put("location", device.getLocation());
        row.put("status", device.getStatus());
        row.put("statusName", getStatusName(device.getStatus()));
        return row;
    }

    /**
     * 将状态码转换为中文名称
     *
     * @param status 状态码
     * @return 状态名称
     */
    private String getStatusName(Integer status) {
        if (status == null) return "未知";
        switch (status) {
            case 1: return "正常";
            case 2: return "停用";
            case 3: return "维护中";
            case 4: return "已报废";
            default: return "未知";
        }
    }
}
