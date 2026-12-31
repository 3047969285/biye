# 场站环境素材

下表中素材的原件来自 [Poly Haven](https://polyhaven.com/license)，按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。项目随包分发，浏览器从本站加载。

| 文件 | 来源 | 用途 |
| --- | --- | --- |
| pasture_2048.webp、pasture_6144.webp | [Alps Field](https://polyhaven.com/a/alps_field)，Andreas Mischok | 站外草甸、山脊与天空的同源全景 |
| gravel_stones_*_1k.jpg | [Gravel Stones](https://polyhaven.com/a/gravel_stones) | 站坪与油池碎石 |
| asphalt_02_*_1k.jpg | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | 检修道路 |
| concrete_wall_004_*_1k.jpg | [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004) | 混凝土围堰、基础与墙面 |

三组地表素材的 diff 为颜色，nor_gl 为 OpenGL 法线，arm 的 RGB 依次为环境遮蔽、粗糙度和金属度。低配置设备仅请求颜色贴图，其余设备在进站动画结束后分批请求细节贴图。

环境为通用示意。设备模型由项目的几何构造代码生成，尺寸未经过现场测绘。

当前远景采用 [Alps Field 全景原图](https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/alps_field.jpg)，按宽度缩放至 6144 或 2048，保留顶部 2/3（高度取整），以 WebP 质量 93 编码。保留完整水平视野和地平线下约 30° 的草甸，用同一纹理衔接三维地面和远山。照片代表通用山谷环境，并非所选变电站的实地影像。时段和天气改变色调，不代表实时拍摄。


树模加载前的林带和近景回退使用 `woodland.webp`，来源与下方近景模型相同。四个方向的叶片与枝干从 Tree Small 02 原始几何离线投影，按树根位置固定朝向。运行时根据世界坐标模拟阵风，草尖和叶簇位移随高度变化。风向与风力为演示效果，未接入现场风速仪。

## 实景灌木与设备表面

- [Poly Haven Shrub 02](https://polyhaven.com/a/shrub_02) 提供灌木几何、颜色和透明度，采用 [CC0](https://polyhaven.com/license)。从 1K glTF 选择 b、d 两株，保留 UV，旋转并按高度归一化，输出 `shrub.glb`。站外按实例布置，低配置减少株数和纹理尺寸。
- [Poly Haven Metal Plate 02](https://polyhaven.com/a/metal_plate_02) 提供 `metal_plate_02_diff_1k.jpg` 和 `metal_plate_02_rough_1k.jpg`，同为 CC0。用作金属表面的局部色差与粗糙度。
- `transformer.ao` 是项目自行计算的 64 × 64 × 64 单通道遮蔽场。按静态主变外形采样，忽略旋转扇叶，不适用于替换后的厂商设备。修改主变结构后可在 ruoyi-ui 下用支持 module.registerHooks 的 Node 执行 `node scripts/bake-transformer.cjs`。

## 控制箱示例与 CAD 来源

`control-panel.glb` 和 `pushbutton.glb` 中的 CAD 部件来自 [FreeCAD Parts Library](https://github.com/FreeCAD/FreeCAD-library/tree/398e28462638aa1ce4d234d187b169a271d557bf)，按 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 使用及再分发。[原库资产许可](https://github.com/FreeCAD/FreeCAD-library/blob/398e28462638aa1ce4d234d187b169a271d557bf/LICENSE-Assets) 覆盖 STEP 文件。原作者保留各自部件版权。

| 作者 | 原文件 | 构建输入名 |
| --- | --- | --- |
| Henrique Enzweiler | [Green Push-button - 22 mm](https://github.com/FreeCAD/FreeCAD-library/blob/398e28462638aa1ce4d234d187b169a271d557bf/Electrical%20Parts/Push%20buttons/Green%20Push-button%20-%2022%20mm.step) | green.step |
| Henrique Enzweiler | [Switching power supply](https://github.com/FreeCAD/FreeCAD-library/blob/398e28462638aa1ce4d234d187b169a271d557bf/Electrical%20Parts/Power%20Supplies/Switching%20power%20supply/Switching%20power%20supply.step) | psu.step |
| Charles Fox | [Schneider Easy9 EZ9F16110 MCB](https://github.com/FreeCAD/FreeCAD-library/tree/398e28462638aa1ce4d234d187b169a271d557bf/Electrical%20Parts/Breakers/Schneider_EZ9F16110_MCB) | mcb.step |

改动包括网格化、坐标与单位转换、重新着色、命名、复制和组合。背板、按钮安装板、导轨及整体布置为项目自制示例。微型断路器为作者独立绘制的外形近似模型。商标归原权利人所有，原作者和制造商未对本项目背书。模型用于交互展示，不能作为接线、检修、选型或制造图纸。

重新生成时，将上述三个文件按表中名称放在同一目录，加入 Shrub 02 的 `shrub_02.gltf` 和 `shrub_02.bin`，在 ruoyi-ui 下执行 `node scripts/field-models.mjs <输入目录>`。运行时直接读取打包的 GLB，不联网获取 CAD 文件。

## 第一人称巡检的近景植被

下列素材由 Poly Haven 以 [CC0](https://polyhaven.com/license) 提供。站外植被为通用场景布置，不能用于辨认场站所在地。

- [Tree Small 02](https://polyhaven.com/a/tree_small_02) 的树皮贴图 `tree_small_02_diff_1k.jpg` 采用双轴投影，枝干经过焊接和减面。将叶片按原始坐标、法线方向分组，保留每组的深度，烘焙至 `crown.webp`。叶片在世界坐标中保持固定，转头时不朝向相机旋转。
- [Grass Bermuda 01](https://polyhaven.com/a/grass_bermuda_01) 选取五簇草叶，按原有 UV 从颜色贴图提取覆盖范围，生成 `bermuda.webp`。枝干、叶簇和草簇打包为 `verge.glb`。
- [Leafy Grass](https://polyhaven.com/a/leafy_grass) 的 1K Diffuse JPG 转为 `leafy_grass.webp`（WebP 质量 86），用于路肩草地。远处使用原有山谷全景。

重新烘焙需要 Node.js、项目自带的 three 和离线工具 sharp 0.35.6、meshoptimizer 0.23.0。将上述树和草的 1K glTF 原件（各自的 .gltf 和 .bin）、tree_small_02_leaves_diff_1k.jpg、grass_bermuda_01_diff_1k.jpg 放到同一输入目录。在 ruoyi-ui 下运行 `node scripts/bake-verge.cjs <输入目录>`。离线工具可通过 NODE_PATH 指定，站点运行和常规构建均无需安装。

要单独生成林带图集，在同一环境执行 `node scripts/bake-verge.cjs <输入目录> --forest-only`。草甸使用程序生成的草叶几何，沿地形布置，不需要额外贴图。

## 山谷高程与树木分级

`alps.dem` 使用 [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) 的 [N46 E009 原始瓦片](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N46_00_E009_00_DEM/Copernicus_DSM_COG_10_N46_00_E009_00_DEM.tif)。依据[授权说明](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)标注来源。

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

[Alps Field 拍摄点](https://api.polyhaven.com/info/alps_field) 为 46.609194°N、9.429675°E。以摄影点为原点，在当地切平面上对 450 米至 24 公里范围进行双线性采样。384 个方位、145 个对数间距环带，按半径由近到远逐行保存小端无符号 16 位分米值。原始数据是包含植被和建筑的地表模型，重采样后间隔随距离增加。全景起始方位约 275°、摄影点高程约 980 米，均为配准估值。山脚和天空接缝处渐变投影，近处保留人工场站与草甸。该地形不代表业务地图上各个站点的实测地形。

在 ruoyi-ui 目录用安装了 NumPy、SciPy、Pillow 的 Python 运行 `python3 scripts/bake-alps.py <原始瓦片路径>` 可重建网格。脚本核对瓦片摘要，浏览器无需访问外部服务。

同一 [Tree Small 02](https://polyhaven.com/a/tree_small_02) 模型分三档加载。在上面的树木烘焙命令中增加 `--detail` 可重建 `canopy.glb`，从原叶面三角形估算簇内深度并保留更多枝干。增加 `--distant` 可重建 `copse.glb` 和 `copse.webp`。标准档沿用 `verge.glb`。植被位置和树种分布为场景设计，叶片使用压缩后的叶簇表面。部分 1K 贴图重新编码为渐进式 JPEG，保留原分辨率。

构建时 `build/scene-payloads.js` 将高分辨率全景、控制柜模型和 CAD 解析器按内容分块。部署时需完整发布 dist 中的清单和二进制块，清单应与入口一起更新。

### 国内区域参考与本机场站地形

- `regions/` 以工程中的行政区中心为原点。使用 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) Terrarium 第 8 级瓦片，按 96 个方向采样 450 米至 48 公里，共 49 环。来源包含 USGS、SRTM、GMTED2010、ETOPO1 等，见 [原始数据及署名](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。这是区域轮廓。低于 −500 米的异常值以邻域中值处理，深水区以海平面近似。重建命令为 `python3 scripts/bake-regions.py <瓦片缓存目录>`，需要网络和 curl。
- 青岛优先使用 `qingdao.dem`，由 [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) 按上述 Copernicus 署名条款重采样，以项目青岛市中心 120.355173°E、36.082982°N 为参考。没有站址坐标时，匹配城市再回退到省级中心。站院、植被、近处地表和天空均为场景设计。区域参考不能作为站址测绘结果。
- 如有授权的站址和离线 Copernicus GLO-30 原始 GeoTIFF，在 ruoyi-ui 使用 NumPy、SciPy、Pillow 执行 `python3 scripts/bake-station.py <瓦片目录> <WGS84经度> <WGS84纬度> <输出文件.dem>`。输出到仓库外，切勿提交站址资料。文件首值为原点高程，随后是 145 环 × 384 个方向的地表高程，从正北顺时针、450 米至 24 公里等比排列，均为小端有符号 16 位整数米。缺瓦片会停止转换。请核实坐标与所选场站一致，文件本身不包含站名。
- 在“站内设备 → 场站地形”导入。文件只存于当前浏览器的 IndexedDB，按账号、省、市和站名区分。清理站点存储会移除本地绑定。“恢复区域参考”删除当前绑定。
- `--detail` 同时生成 3072 像素的 `canopy.webp` 与近景模型。折面叶片依据 Tree Small 02 的叶面取向生成，叶脉、风摆是渲染效果。低画质使用原有轻量贴图和模型。

### 山麓林木、区域覆盖与岩石

- [Calders et al., Wytham Woods 地面激光扫描数据](https://doi.org/10.5281/zenodo.7307956)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。关联论文为 Calders, Verbeeck, Burt, Origo, Nightingale, Malhi, Wilkes, Raumonen, Bunce & Disney, *Laser scanning reveals potential underestimation of biomass carbon in temperate forest*。根据 trees_summary.csv 选用 QUERRO 325、ACERPS 833 和 CORYAV 8138b。用 NumPy、SciPy 执行 `python3 scripts/bake-wood.py <解压的 DATA_clouds_ply 目录>` 重建 wood.js。将冬季点云归一化、体素化，提取连通分枝路径和树冠采样点。枝条粗细、夏季叶簇、朝向、大小和栽植位置均为渲染估算。英国样本仅作树形参考。
- [Zanaga et al., ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. 从 [WorldCover 数据服务](https://esa-worldcover.org/en/data-access) 下载 N33E117、N33E120、N36E117 和 N36E120 四张原始 Map GeoTIFF。执行 `python3 scripts/bake-cover.py <瓦片目录>`，以青岛参考点为中心，按与高程相同的局地坐标系汇总 48 千米见方区域。qingdao-cover.png 的 RGB 分别表示树木、水体及建成区的面积占比近似值，单元边长 93.75 米。仅对青岛区域远景生效。其他区域和用户导入高程继续使用程序材质。
- [Rock 3](https://polyhaven.com/a/rock_3)，Rob Tuytel / Poly Haven，CC0。rock-3.webp 使用 1K OpenGL 法线图的红绿通道和漫反射亮度打包至 512 像素，叠加到现有岩石材质。
