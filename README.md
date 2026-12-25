# 智能电网运维系统 · 毕业设计

作者：wangchangzhen

系统围绕设备运行状态组织运维工作。可以从设备数据追踪告警与故障，借助 AI 查询资料、生成运维表单，也可以在配置预测服务后查看风电功率预测结果。

## 运维演示路径

1. 登录时选「登录后进入运维大屏」，或在「设备概览」打开一台设备，点「设备运维分析」。大屏需要登录，支持 `/operations?deviceId=设备主键`。
2. 先核对在册设备和类型分布，再选一台设备。日报按小时、月报按天汇总事件。未解决告警跨日期显示，设备明细在页面可见且未预览报告时每分钟刷新，设备台账用顶部按钮刷新。
3. 从「确认告警」进入记录页。核实告警后关联故障，再从故障安排维护。维护完成后分别核对故障、告警并填写解决说明。关联标记保存在备注首行，请保留。提交前会复查记录，跨客户端并发仍可能重复。
4. 「生成诊断草稿」按权限读取三类列表各前五条，发送前可核对和修改。风电预测页仅对有共同时间轴的有效点计算 MAE、RMSE，未来点不参与误差统计。
5. 「查看报告」支持预览和下载 TXT。解决数和完成数使用读取时的状态，不能当作当期结案量。缺失的类别标记为不可用。

设备概览的统计按表分组。空设备列表执行 1 次查询，有设备时执行 17 次。可在根目录用 `mvn -pl ruoyi-Business -am test` 复核 MyBatis 与 H2 的查询计数，实际耗时需在目标 MySQL 环境测量。前端在 `ruoyi-ui` 下执行 `node --test tests/*.cjs` 和 `npm run build:prod`。

## 按功能阅读源码

| 想了解的流程 | 入口 |
| --- | --- |
| 设备数据、运行状态、规则与告警 | [业务模块](ruoyi-Business/) · [协议转换](ruoyi-ProtocolTrans/) |
| 定时检查和表单推送 | [Quartz 任务](ruoyi-quartz/) · [数据库任务说明](sql/README.md) |
| 对话、知识检索、自然语言查库与表单生成 | [AI 模块](ruoyi-ai/) · [Vue 界面](ruoyi-ui/) |
| 风电功率预测与展示 | [Python 预测工程](风力发电第二版/) · [功能实现说明](docs/毕业论文-功能实现.md) |

## 本地联调

1. 后端使用 JDK 21、Maven、Spring Boot 3.2.5 和 MyBatis。准备 MySQL 与 Redis，按 [初始化说明](sql/README.md) 将 `sql/biye.sql` 导入独立开发库。先检查 `sys_job` 中启用的任务，避免本地调试触发不需要的调度。
2. 检查 [服务配置](ruoyi-admin/src/main/resources/application.yml) 中的 `druid` 环境、数据库和 Redis 设置。用 IDE 导入根 [pom.xml](pom.xml)，运行 [RuoYiApplication](ruoyi-admin/src/main/java/com/ruoyi/RuoYiApplication.java)。
3. **先对齐端口。** 后端 `server.port` 为 `8082`，前端 [vue.config.js](ruoyi-ui/vue.config.js) 的 `baseUrl` 指向 `8081`。可在本地启动后端时传入 `--server.port=8081`，或将前端代理目标改到 `8082` 后重启开发服务器。
4. 在仓库根目录执行以下命令，打开终端显示的前端地址。

```sh
cd ruoyi-ui
npm install
npm run dev
```

先检查登录和设备列表请求，再分别验证 AI 与预测功能。AI 对话依赖模型配置，风电预测还需要 Java 端能访问对应的 Python 服务。前端生产构建命令为 `npm run build:prod`。
