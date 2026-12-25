# 智能电网运维系统 · 毕业设计

作者：wangchangzhen

系统围绕设备运行状态组织运维工作。可以从设备数据追踪告警与故障，借助 AI 查询资料、生成运维表单，也可以在配置预测服务后查看风电功率预测结果。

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
