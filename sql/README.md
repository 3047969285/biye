# SQL 脚本说明

**作者：wangchangzhen

## 1. 数据库初始化（仅此一份）

| 文件 | 说明 |
|------|------|
| **`biye.sql`** | **唯一主脚本**：若依系统表 + 业务表（`eq_*`、`ai_*`、`sys_user_message` 等）、示例数据、**定时任务 `sys_job`（含 job_id 100 检查报警、101 运维表单推送默认暂停）**，以及文件末尾 **增量补丁合并**（菜单纠偏、告警 `alert_type` 回填、`sys_user_message.biz_id` 列类型纠偏等）。导入后 Quartz 按库内任务配置自动调度。 |
| `docs/论文/数据库内容/biye.sql` | 论文归档副本；应与仓库根目录 `sql/biye.sql` 保持一致（按需同步）。 |

不再维护单独的 `patch_*.sql` / `schedule_*.sql` / `增量脚本整合.sql`，避免多处不一致。

## 2. 日志文件分类（Logback）

默认日志目录：`LOG_PATH` 环境变量，未设置时为运行目录下 **`logs/`**。

| 目录/文件 | 内容 |
|-----------|------|
| `logs/sys-info.log` | 全局 INFO |
| `logs/sys-error.log` | 全局 ERROR |
| `logs/category/quartz-schedule.log` | Quartz 调度、`MaintenanceFormScheduleFacade` |
| `logs/category/alarm-maintenance.log` | 检查报警业务、`MaintenanceFormService`、`MaintenanceFormNotifyTask` |
| `logs/category/sys-user-message.log` | 站内消息写入 `SysUserMessageServiceImpl` |

## 3. 其它说明

- **站内消息**：待维护设备按 `(user_id, msg_type, biz_id)` 去重；`biz_id` 须为 **varchar（UUID）**，已在 `biye.sql` 末尾 `ALTER` 纠偏。
- **定时任务**：job **100** 默认每 **5** 分钟执行「检查报警」；job **101** 默认 **暂停**，可按需在「定时任务」监控中启用。
- **WebSocket**：检查报警成功后若有在线客户端，会广播 `type=maintenance_notice`（与前端 `main.js` 一致）。

### 大屏设备权限

在首次导入或现有库升级后执行 [migration_atlas_read_permissions.sql](migration_atlas_read_permissions.sql)。它给设备管理菜单补齐设备列表和设备详情的可选权限，重复执行不增加重复项。由管理员按角色分配权限并重新登录。已有库不要重新导入主脚本。

### 三维场站机位和模型资产

新库导入主脚本后、已有库升级前，执行 [migration_atlas_assets.sql](migration_atlas_assets.sql)。两张表依赖 InnoDB 的 `eq_device.device_id`，字符集和排序规则应与主脚本一致。迁移可重复执行。机位以台账中的完整位置和机位编号唯一，迁站后需要重新绑定。资产及机位随设备硬删除级联清理，请将两张表纳入备份。源图纸和 GLB 分开保存，各保留当前一份。替换前请先下载原件。

在上述迁移之后执行 [migration_atlas_display.sql](migration_atlas_display.sql)。展示表按设备记录已选模型版本，资产版本不再匹配时自动显示通用模型。迁移不会自动替用户选用既有图纸。天气查询使用原有 `eq_climate_data` 的设备和采样时间索引。
