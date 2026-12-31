# 智能电网运维系统 · 毕业设计

作者：wangchangzhen

系统围绕设备运行状态组织运维工作。可以从设备数据追踪告警与故障，借助 AI 查询资料、生成运维表单，也可以在配置预测服务后查看风电功率预测结果。

## AI 控制大屏

启用下文的 `local-qwen` 配置并登录 `/operations`。点击底部 AI 图标展开示例，也可以直接输入指令。支持本机中文识别且已安装语言包的浏览器会显示麦克风，听写后需确认发送。不支持时使用文字输入。

| 可以这样说 | 页面反馈 |
| --- | --- |
| 看看山东省有哪些安全隐患 | 下钻到山东，对有未关闭告警的设备按告警健康分排序，最多展示五台 |
| 打开最严重的那个，看看哪里出了问题 | 在当前范围内按告警等级、健康分和触发时间选取，进入设备诊断，能唯一匹配时聚焦零件 |
| 查一下这个零件的维修记录和说明书 | 在右侧显示本机问答和可用引用，可继续核对原页 |
| 查类似故障并准备工单 | 查询已解决案例、核对当前工单并展示待确认内容 |
| 推荐维修人员 | 已建单且有权限时加载候选人，由用户确认派单 |
| 看看这台设备接下来会不会出问题 | 查询可用趋势并按采样时间请求风险研判，采样不足时提示 |
| 拆解并旋转、停止旋转、透视、复位 | 分别控制三维视图，内部结构视模型而定 |
| 生成本周运维报告 | 预览当前设备按中国标准时间、周一至周日归档的事件，可下载 TXT。也支持日报与月报 |
| 开启自动巡检 | 打开后台巡检面板，恢复本页提醒 |
| 查看巡检日报 | 查看全网巡检统计、重点风险，下载 TXT |

### 全天候 AI 巡检

先执行 [MySQL 巡检迁移](sql/migration_background_patrol.sql)，在后端设置 `ATLAS_PATROL_ENABLED=true` 并启用 `druid,local-qwen`。常驻后端独立于浏览器运行，约每 30 秒核对告警、趋势和已登记的线路关系。模型按风险选择核查方向，结合历史故障、完工记录和复核反馈准备建议。工单仍由值班人员确认。详见 [服务常驻、权限与验收](docs/background-patrol.md)。

启用后台后，“停止巡检”只静音当前大屏，关闭页面不停止全网扫描。未配置后台时仍可使用原会话巡检，离开页面即结束。服务端不会伪造缺失采样或从三维演示线路推断真实接线。

`POST /equipment/insight/plan` 接收 `{"text":"定位最严重的告警"}`，需要智能问答、设备列表与详情权限。明确指令走快速匹配，未命中时由本机模型分类，规划超时为 6 秒。服务只接受白名单中的最多六个动作，推断结果须经意图检查，界面再按当前台账、筛选范围及告警状态解析目标。可按设备名、设备编号、明确型号或告警编号指定对象。多条候选未指定优先级时请补充编号。各项查询及工单提交仍由原接口鉴权。点击停止可以取消规划、零件问答和后续步骤，已经展示的视图或发出的只读查询不会回滚。

控制入口仅操作软件。不会运行任意脚本、SQL、模型提供的外部地址或现场控制命令。建单、派单、完工须核对页面上的设备与告警并手工提交，实际维修结果仍由处理人录入。诊断和预测供复核，告警健康分不代表实际设备寿命。

## 全国分布与设备三维视图

登录后打开 `/operations`。地图上的光点可下钻。点击「设备」可按区域和类型筛选，并查看采样值与时间。大屏数字随筛选范围更新。右侧模型可拖动旋转，滚轮或双指缩放。点击设备名称进入三维视图，选择「拆解」后点选部件，或展开「零件」目录逐件查看。主变可点「器身」查看铁芯、绕组和引线，断路器和 GIS 可点「内部」查看触头等部件。拆解途中也能点「整机」重新装配，「复位」恢复初始视角。三维模型库可独立浏览，切换示意模型不会改动下方运维分析的设备。

- 「三维场站」中点击「运行仿真」，切换双路、Ⅰ 路或Ⅱ 路。光带沿三相架空线从塔端流向主变，风扇随所选分路运行。此处为教学动画，不读取实时潮流，也不向设备下发指令。
- 「三维设备」中拖动「剖切」滑块沿模型前后方向查看截面。主变、断路器和 GIS 还可用「透视」调节外壳透明度，直接点选内部部件。「触头演示」与「刀闸演示」采用慢速示意，未按具体型号标定动作时间。
- 运维大屏通过 `GET /equipment/device/dashboard/data?compact=true` 获取设备清单与总数，省去 16 项统计查询。首页不传此参数，仍返回完整统计。
- 地图依据设备位置字段开头的省级行政区全称，或以空格、斜杠等分隔的省级简称归类。数字按当前行政层级汇总，标注位置不代表场站坐标。只有厂房、配电室等信息的设备列入「待定位」。边界来自 [DataV.GeoAtlas](https://datav.aliyun.com/portal/school/atlas/area_selector) 的[全国省级 GeoJSON](https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json)，页面使用本地副本。省内边界按需加载，包含 27 份下级行政区数据，来源同站点（例如[山东](https://geo.datav.aliyun.com/areas_v3/bound/370000_full.json)）。
- [三维模型源码](ruoyi-ui/src/gridAtlas/) 使用 Three.js 参数化构建。模型库包含变压器、配电柜、同步发电机、风力发电机、输电铁塔、GIS 组合电器、电流互感器、避雷器、光伏组件、储能电池柜、断路器和隔离开关。尺寸、部件和装配关系用于教学展示，无法替代具体出厂型号的装配图、物料清单或检修资料。未知类型不会自动套用其他设备模型。
- 户外站的双排间隔、构架、通道和控制楼布局参考 [BKW 汉堡东站航拍](https://www.bkw-energysolutions.de/de/referenzen-und-auftraege/uw-hamburg-ost-erneuerung-der-110-kv-schaltanlage)。设备细节参考 [SCOTECH 主变器身装配](https://www.scotech-electrical.com/transformer/power-transformer/20mva-66kv-oil-immersed-power-transformer.html)、[BVM 户外断路器](https://www.bvmcircuitbreakers.com/145-kv-sf6-circuit-breaker-9134774.html)和 [GIS 内部结构示意](https://www.kdmsteel.com/gas-insulated-switchgear/)。场景综合了多种设备实例，未复现某座变电站的实际接线。
- 结构参考包括 [Hitachi Energy 变压器部件](https://www.hitachienergy.com/products-and-solutions/insulation-and-components/transformer-insulation-components)、[Schneider Electric 低压配电柜](https://www.se.com/in/en/product-subcategory/4010-lv-switchboard/)、[STAMFORD 发电机资料](https://www.stamford-avk.com/sites/stamfordavk/files/2023-05/DSG-DIG-Installation-Service-and-Maintenance.pdf)和[美国能源部风机部件介绍](https://www.energy.gov/cmei/systems/explore-wind-turbine-text-version)。
- 浏览器需支持 WebGL 2 才能使用三维视图。地图和运维分析可独立使用。更新旧工作区时请按下方说明安装新增前端依赖。

### 场站与设备联动

- 点省份进入城市分布，点城市后选择已登记的变电站。点击「返回地图」保留城市和筛选条件，顶部「全国分布」回到全国。直辖市及未匹配边界的地区使用台账名称入口。仅有地名、不含站名的记录不会生成站点。WebGL 不可用时地图保留平面筛选。

- 区域筛选后，可从台账位置中提取明确的城市和场站名称。三维场站左侧沿用筛选结果，右侧与场景中的设备打开通用模型。场站布置、供电方向、叶轮和转子运动、散热风扇均为教学示意，不代表实际接线、实测潮流或仿真计算结果。
- 设备读数来自状态列表的最新一条记录，按采集时间显示，每分钟随设备明细刷新。没有部件级传感器绑定时只显示整机采样。点击未解决告警时，仅在文本命中唯一完整部件组名称时定位到该组。
- 从已选设备部件进入 AI 诊断可生成带部件名称的待核对草稿。手动发送后，若回复只提及一个匹配的部件组，可点击返回三维视图。名称匹配用于导航，不能证明故障原因。
- 新增结构参考包括 [National Grid 输电塔](https://www.nationalgrid.com/stories/energy-explained/what-is-a-pylon)、[Hitachi Energy GIS](https://www.hitachienergy.com/us/en/products-and-solutions/high-voltage-switchgear-and-breakers/gas-insulated-switchgear)、[光伏组件](https://www.energy.gov/cmei/systems/solar-photovoltaic-technology-basics)及[电池储能系统](https://www.energy.gov/sites/default/files/2025-01/BESSIE_supply-chain-battery-report_111124_OPENRELEASE_SJ_1.pdf)。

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

### 三维大屏地形与仿真

地形使用 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 的 Terrarium 第 5 级瓦片（x 22–28，y 10–15）。离线高程图每级 32 米，负高程归零，显示时夸张垂直比例。城市层级为同源概览，不能用于测绘或工程计算。[数据来源及署名](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)包括 USGS 的 GMTED2010、SRTM 和 NOAA 的 ETOPO1。

首次打开大屏时，地球开场约 2.55 秒，点击或按键可以跳过。同一标签页只播放一次，系统开启减少动态效果时直接显示地图。海岸线取自 [Natural Earth 1:110m Land](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson)，按 [公有领域条款](https://www.naturalearthdata.com/about/terms-of-use/) 使用，坐标保留两位小数。中国区域叠加现有省界。首次加载三维视图后，浏览器分批装配一座教学场站，并在同一个 WebGL 上下文内提前准备材质和几何缓冲。没有空闲回调时按帧分批装配。省市下钻期间预加载目标地形和设备。切换到场站时暂留上一台设备供返回或告警定位复用，离开视图时释放资源。跳过开场直接进站时，剩余装配按设备组分批完成。离开场站后保留一座场站供下次使用，关闭大屏时释放。地球与地图、地图与站景之间用镜头推进和画面叠化过渡。站内布局、植被、接触阴影和设备尺寸用于教学展示，不代表特定站点的实测情况。持续慢帧时降低分辨率、圆柱细分和阴影成本，稳定后逐步恢复。

#### 场站渲染与压力测试

地图地形和三维设备画布各自限制在约 400 万像素以内。4K 下文字和按钮仍按页面分辨率显示，三维画面放大后细线可能稍软。像素上限与慢帧降档分开计算，避免大屏仅因尺寸较大就丢失动态阴影。

在 `ruoyi-ui` 下运行以下检查。动画测试需要支持 `node:module.registerHooks` 的 Node.js。浏览器测试还需要 Chrome、可由 Node 加载的 Playwright，以及已启动的本地前后端和可用的测试账号。准备带三维设备的测试数据，使用无需验证码的测试环境。通过环境变量传入 `ATLAS_USER` 和 `ATLAS_PASSWORD`，`ATLAS_URL` 默认指向本机 18080 端口。测试期间保持同一份前端构建产物。

```sh
node scripts/station-cycle.cjs
node scripts/station-stress.cjs
node scripts/station-stress.cjs 300
```

- 第一条在内存中按每秒 20 步推进 24 小时的动画，每 30 秒切一次供电模式，每小时检查模型能否精确复位。它不渲染画面。
- 第二条跳过开场直接进站，分别使用 1440×900、3840×2160 和 CPU 四倍限速的 1280×720 视口。输出按钮出现时间、浏览器帧间隔、WebGL 绘制计数、画布尺寸和非透明像素采样。帧间隔不等同于显示器实际呈现时间。
- 第三条在 1440×900 视口循环切换分路和设备。参数为持续秒数，可按需要延长。每五次切换采样回收后的 JavaScript 堆、DOM 节点和事件监听器。脚本检查空画面、上下文丢失、渲染停滞和资源异常增长，不能代替低配显卡、显存和长时间真机测试。

#### 24 小时浏览器连续运行

在 macOS 上完成上述浏览器测试准备后，使用独立的日志文件。以下命令在压测期间阻止空闲睡眠，退出后自动解除。保持电脑开机、服务可用，期间不要替换前端构建。

```sh
log=$(mktemp)
ATLAS_MONITOR=1 caffeinate -i node scripts/station-stress.cjs 86400 > "$log" 2>&1 &&
  node scripts/station-report.cjs "$log"
```

同一浏览器页面持续在分路、设备与场站间切换。每 25 次分路切换采样一次，记录系统时间与单调时钟、垃圾回收前后的 JS 堆、DOM、Chrome 进程 RSS 总和、GPU 进程 RSS 和 Chrome 内存追踪中的 GPU 分配量。Apple 芯片统一内存下另记系统图形驱动的在用内存。GPU 分配量包含浏览器合成等开销，不能当作独占物理显存。进程 RSS 可能重复包含共享页，不能和 GPU 分配量相加。

进程中断、GPU 进程重启、采样间隔达到 100 秒或任一计时不足 86400 秒都不能通过。报告只接受单次运行的日志。检查退出码、首尾 30 个样本的中位数和峰值，结合操作节奏判断是否存在持续增长。定期强制回收用于测量保留堆，可能引入短暂停顿。

#### 跨区线路

1. 在 [接线台账](sql/migration_background_patrol.sql) 之后执行 [潮流快照迁移](sql/migration_line_power.sql)。采集系统按 upstream、downstream、line_name 三列匹配已登记线路，只用更新的采样覆盖旧值。每条线保留最新一行。移除接线时同步移除对应快照。
2. active_mw 为有符号有功功率，正值沿台账方向，负值反向。rated_mw 是同口径额定有功功率。线宽和光流速度按两者比值变化，显示上限为 150%。alarm 为独立线路告警标志，sampled_at 使用与业务库一致的北京时间。距采样满 90 秒、时间异常、无测量时停止光流和线路告警脉冲，零功率不流动。
3. GET /equipment/insight/lines 按 page 从 1 开始每页 500 条，校验设备列表、状态列表和告警列表权限，无需开启 AI 巡检。页面可见时每 30 秒刷新。仅显示当前地图能定位两端的跨区连线，区内接线可下钻查看。全图最多绘制 500 条，每对区域最多 7 条，告警和高负载优先。超限显示可见数和总数。
4. 空台账使用标有「线路演示」的示意路径，提示目标区域存在设备告警。已有接线时使用「线路潮流」，弧线连接区域代表点，不代表物理走廊。站内双路运行仍为仿真，未绑定实际间隔与现场控制。

### 全网告警

运维大屏 `/operations` 通过 `GET /equipment/alertRecord/active` 一次读取在册设备已触发、已确认的告警。接口同时校验 `equipment:device:list` 和 `equipment:alertRecord:list`。上线时应同时更新前后端，并为 `/websocket/ws` 开启 WebSocket 代理。

服务端在写入成功后合并刷新通知，事务回滚不通知。公共消息仅携带 `alerts_changed` 类型。页面可见时每 15 秒补查，重连或切回前台时重新同步。广播范围限当前服务实例，跨实例写入和外部直接写库依赖补查。同步失败显示重连状态。

告警列表按设备编号关联台账，同名站按省、市和站名区分。站内仿真仅识别告警类型中唯一的「Ⅰ路」或「Ⅱ路」标识。仅在告警类型或内容唯一匹配部件名称时进入零件视图，其余显示整机或提示缺少模型。清单中的已确认告警保留至解决或删除。

### 告警诊断与运维工单

在 `/operations` 选中具体告警后，页面自动研判并查询已有维护记录。已有三维模型时优先定位唯一匹配的零件，模型或零件缺失时按整机研判。模型只接收词表筛选的设备、部件、症状、等级及有权限读取的趋势与规则摘要、同类案例统计和复核关键词，不发送站名、编号、告警原文和人员信息。模型结果为待核实建议，不执行设备控制。AI 不可用时可重试或直接转人工建单。

接口路径以 `/equipment/alerts/{id}` 开头，均需设备和告警列表权限。

| 方法与路径 | 用途 | 附加权限 |
| --- | --- | --- |
| POST /diagnosis | 读取当前告警并生成可能原因和核查建议 | 智能问答、设备查询 |
| GET /order | 按告警及设备回查有效工单 | 维护列表 |
| POST /order | 复用或创建纠正性维护记录 | 维护列表、新增，确认告警时另需告警修改 |
| POST /finish | 保存实际处理结果并解决告警 | 维护列表、维护修改、告警修改 |

不需新增表。工单使用维护记录的来源标记 `[运维来源:告警#编号]`，关联同一设备。对未确认告警点击“确认告警并建单”会同时确认告警，不登记虚构故障。对同一告警串行核对未取消工单，重复提交返回原单。已有故障登记和故障转维护流程维持原规则。

在维护页面单独完成工单会更新进度，告警保留至人工复核解决。在大屏提交实际处理结果并确认完工时，用登录用户和服务器时间记录，工单和告警在同一事务中提交。WebSocket 只播发刷新信号，其他页面按权限重新读取。正式环境需同时部署前后端并配置现有 Spring AI 服务和 WebSocket 代理。

### 三维设备预测、评分、派单和案例

在 `/operations` 点击地图旁的设备或定位告警进入设备详情。未绑定台账的演示模型不展示业务数据。以下规则用于毕业设计展示，实际岗位资质、故障阈值和模型精度需另行核验。

- **告警健康分**根据全网未解决告警按设备一次聚合。正常和维护中设备以 100 分为起点，一般、严重、紧急分别扣 10、25、40 分，最低 0 分。箭头表示相对上次告警列表变化的分差。断线、缺少等级、停用或报废显示空值。满分仅表示当前没有记录到扣分告警。
- **故障预测**在展开后读取最近 24 条状态数据，按实际时间使用 Theil–Sen 中位斜率拟合温度、振动和电流的稳健趋势。每项至少 6 个不同时间点，跨度至少 3 个中位周期，超过 3 个周期的断档切断序列。中位周期超过一天、最新采样来自未来或已过一个周期时不外推。折线为历史采样顺序，箭头显示当前值和下一周期估计。点击 AI 风险研判后向模型提供指标、升降方向和有权限查看的规则命中概况，不发送原始遥测。结果仅供核查，不能用作故障概率、保护定值或操作指令。
- **智能派单**需要用户列表和维护列表、修改权限。仅推荐用户数据范围内部门与账户正常、角色启用且获维护修改菜单授权的人员。同部门加 3 分，最近 1000 张已完成记录中同类经验每单加 1 分（最多加 5 分），当前每张待办扣 2 分，展示前 5 人。经验按执行账号匹配，不能代表资质或所在位置。确认时锁定来源告警和工单并复查候选人。仅允许派发未指定执行人的已安排工单。同一人重复派发幂等，其他人不能覆盖。完工保留执行人，另记复核账号和告警解决人。
- **故障知识库**复用有解决人、有效解决时间和非空结论的已解决告警。按本机优先、解决时间倒序选取最多 12 条本机或同类型设备案例。定位告警时匹配相同告警类型或部件，可按标题和处理结论搜索当前结果。AI 诊断只引用匹配数量和受控关键词。案例随原记录的修改和删除同步，未单独建库或训练模型。

接口前缀为 `/equipment/insight`，均需设备与告警列表权限。无需改表。前后端一起升级，回退时一同回退，原有工单和解决记录保留。

| 接口 | 输入 | 附加权限 |
| --- | --- | --- |
| GET /trend | deviceId | 运行状态列表 |
| POST /forecast | 查询参数 deviceId、sampledAt（毫秒），采样更新后需重新查询 | 运行状态列表、智能问答、设备查询 |
| GET /cases | deviceId，可选 alertId、part | 无 |
| GET /{id}/crew | 来源告警编号、deviceId | 用户列表、维护列表与修改 |
| POST /{id}/assign | 来源告警编号，正文含 deviceId、recordId、username | 同上 |

### MySQL 与本机千问联调

1. JDK 21 环境执行 `mvn package`，准备独立的 MySQL 8.4 数据库与 Redis。仅在空库执行 `sql/biye.sql`，脚本会重建表。检查定时任务，联调环境关闭外部采集和任务推送。
2. 在新库或已有库执行 [设备权限增量脚本](sql/migration_atlas_read_permissions.sql)。脚本查找设备管理菜单，补充缺少的设备列表和详情权限，不给任何角色自动授权。在若依角色管理中分配设备列表、详情、运行状态列表、告警列表、设备规则列表与智能问答权限，按前文接口表另行分配建单、派单、完工权限。授权后重新登录。
3. 使用 Apple Silicon 本机推理时，在独立 Python 3.12 环境安装 `mlx-lm==0.32.2`，准备本地的 `mlx-community/Qwen2.5-3B-Instruct-4bit` 模型目录。只在回环地址启动服务，不对外开放推理端口。

```sh
mlx_lm.server --model /path/to/model --host 127.0.0.1 --port 18082 --temp 0 --max-tokens 256 --allowed-origins http://127.0.0.1:18082
```

4. 通过环境变量配置 `SPRING_DATASOURCE_DRUID_MASTER_URL`、`SPRING_DATASOURCE_DRUID_MASTER_USERNAME`、`SPRING_DATASOURCE_DRUID_MASTER_PASSWORD`、`SPRING_DATA_REDIS_HOST`、`SPRING_DATA_REDIS_PORT`、`SPRING_DATA_REDIS_PASSWORD` 和独立 `TOKEN_SECRET`，然后运行以下命令。前端可使用上面的开发代理。

```sh
java -jar ruoyi-admin/target/ruoyi-admin.jar --spring.profiles.active=druid,local-qwen \
  --server.address=127.0.0.1 --server.port=8081 --protocol-trans.enabled=false \
  --protocol-trans.modbus.client.enabled=false --protocol-trans.modbus.tcp.enabled=false \
  --wind.forecast.enabled=false --ruoyi.equipment.rule-reevaluate-enabled=false
```

5. 在大屏定位具体告警后核对关联部件、研判结果、派单人选和完工后的告警数。预测要求新鲜且连续的采样，初始化脚本中的旧数据不足时会明确提示。规则比对仅使用启用、参数及单位匹配的大于、小于、等于条件，区间配置或无读取权限时不据此判定越限。整机趋势不能代替部件测点。

### 零件追问与本地知识库

启用 `local-qwen` 后，基础对话、知识库问答和零件追问调用本机千问。大屏原有告警研判继续使用编号选择。模型离线时零件面板保留可见记录，不自动转发到云端。

在启动 Java 的工作目录准备 [BGE-small-zh-v1.5 中文量化模型](https://huggingface.co/Xenova/bge-small-zh-v1.5)。将模型仓库的 `onnx/model_quantized.onnx` 和 `tokenizer.json` 放入 `bge/`。启动前激活 Python 3.12 虚拟环境，让 Java 从 PATH 找到对应的 python3。以下版本用于本地联调。

```sh
python3 -m pip install onnxruntime==1.22.1 tokenizers==0.23.3 numpy==2.6.0
python3 /path/to/biye/ruoyi-ai/src/test/python/test_grid_index.py
```

- 在智能问答的知识库管理中加入带标题的资料，再切换到知识库问答。检索命中时附上标题和段号。旧版云端索引向量不能混用，需要从原文重新导入。每篇正文最多 12000 字。
- 进入三维大屏，选择已绑定设备的零件，点「追问 AI」。最近两次问题用于理解指代，换件后清空。设备数据每次重查，点击「查看依据」核对原始记录。接口 `POST /equipment/insight/ask` 接收 deviceId、part、question 和 previous 字符串数组。
- 账号需要智能问答、设备列表和设备详情权限。采样、告警、故障和维修按各自列表权限读取，最多展示 1、3、4、4 条近期记录，零件名称来自界面选择。整机读数不证明零件状态。超过 30 分钟的采样标为历史，此窗口仅用于展示。回答供人工复核，不执行设备操作。
- 本机知识库按账号隔离，向量及原文保存在工作目录的 `data/bge-zh-v15.sqlite`。保护该目录并单独备份。适用于小型本地资料库，检索按账号分批计算余弦相似度。模型文件、索引、凭据均不随代码提交。
- 数据库自由查询仅管理员可用。表单查询、生成、保存分别需要对应权限，知识库生成的表单保存为待复核草稿。移除 `local-qwen` 并配置 `DASHSCOPE_API_KEY` 可使用原有云端对话，三维零件追问仅在本地模式开放。

### 手册上传与原文核对

在「智能问答 → 知识库问答」上传 PDF、DOC、DOCX、XLS 或 XLSX。导入成功后可直接提问。点击回答下方的文件名可核对命中片段和原文，三维设备的「追问 AI」也支持打开引用。历史回答保留引用，删除文件后原页不可访问。手工录入的纯文本仍按段号标注。

在上节的推理虚拟环境安装文件解析依赖。下面是本机验收用的版本。

```sh
python3 -m pip install pypdfium2==5.16.1 Pillow==13.0.0 openpyxl==3.1.5 defusedxml==0.7.1 xlrd==2.0.2
# 仅 macOS 需要安装本机扫描识别支持
python3 -m pip install pyobjc-framework-Vision==13.1
python3 -B -m unittest discover -s /path/to/biye/ruoyi-ai/src/test/python
```

| 文件 | 定位方式与运行条件 |
| --- | --- |
| PDF | 从 1 开始的文件页序，可能与印刷页码不同。按页保留预览图。macOS 可用 Vision 识别无文字页及含大幅扫描图的混合页。OCR 可能误读型号、数字和单位，需核对原图。 |
| Word | 安装 LibreOffice 并将 soffice 加入启动 Java 服务的 PATH。每次使用独立配置，禁用宏并隔离网络。标注本机转换后的预览页码，字体与排版可能影响分页。macOS 需 sandbox-exec，Linux 需可运行的 bubblewrap 和系统路径下的 LibreOffice。其他环境可先转 PDF。 |
| Excel | 按可见工作表和实际行号定位，显示首个非空行及单元格坐标，不虚构打印页码。公式使用文件保存时的缓存，未计算的值可能缺失，上传前请重算并保存。 |

单文件最大 10 MB，PDF 和 Word 最多 300 页，工作表最多 50000 行和 256 列。每份文件最多 3000 个片段，预览总量上限 64 MB，导入超时 150 秒。识别不完整的页会计入未识别提示。仅导入可信、获授权的手册。文件名、向量、文字和预览保存在本地私有 SQLite 索引内，原文件临时副本在解析结束后清理。请限制目录访问并预留磁盘空间。

服务在独立进程中分批编码，单实例同一时间处理一份文件。向量与原页在同一事务提交，成功前不参与问答。重复上传相同内容复用本账号的索引。检索先按向量相似度召回，再校验型号、比较中文短语重合度。原文按需读取。接口均需登录和智能问答权限。

| 接口 | 用途 |
| --- | --- |
| POST /springai/rag/manuals | multipart/form-data 的 file 字段。返回文档 ID、解析单元数、片段数、未识别页数及重复标记 |
| GET /springai/rag/manuals | 当前账号的文件列表 |
| GET /springai/rag/manuals/{doc}/{seq} | 通过文档 ID 和片段序号核对原页或原行 |
| DELETE /springai/rag/document/{doc} | 删除指定文件的索引与预览 |

### 批量入库和三维零件手册

在知识库一次多选文件。浏览器按顺序逐份调用上传接口，显示当前进度、重复数与失败文件。单个文件失败后继续处理其余文件。切换对话模式可继续上传，关闭页面会停止后续排队文件。

- 系统从文件名、封面和正文识别型号及零件，保留型号中的电压规格、斜杠及数字后缀，过滤常见标准号。单一明确型号可供正文继承，多型号资料按片段核对，无法区分的内容标为待核对。识别基于型号规则和零件别名，不能覆盖所有厂商命名。
- 在三维场景选中已绑定台账的零件，即可直接打开关联页，不需要先提问。台账型号由后端按设备 ID 查询。按父部件匹配，子件用于优先定位。未标注型号的资料单列为通用参考，不能据此确认参数适用于本机。接口为 GET /equipment/insight/manuals，参数为 deviceId 和 part，沿用三维追问的权限。
- 原文按钮保存文档、片段及相关句范围。打开时再结合回答文本核对命中句。PDF 和 Word 按页内文字区域定位，Excel 按表头和原行定位。旧索引自动补建关联。旧预览图缺少坐标时，macOS 可按需识别并缓存。无法可靠定位时展示带高亮的文字片段和原图，仍需人工核对。
