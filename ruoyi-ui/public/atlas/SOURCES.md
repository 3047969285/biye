# 场站环境素材

以下素材的原件来自 [Poly Haven](https://polyhaven.com/license)，按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。项目随包分发，浏览器从本站加载。

| 文件 | 来源 | 用途 |
| --- | --- | --- |
| pasture_2048.webp、pasture_6144.webp | [Alps Field](https://polyhaven.com/a/alps_field)，lone_monk | 站外草甸、山脊与天空的同源全景 |
| kloppenheim_06.rgb9e5 | [Kloppenheim 06](https://polyhaven.com/a/kloppenheim_06) | 旧版上半球 HDR 辐射贴图，保留供旧版使用 |
| aerial_grass_rock_diff_1k.jpg | [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) | 旧版林地和草坡 |
| gravel_stones_*_1k.jpg | [Gravel Stones](https://polyhaven.com/a/gravel_stones) | 站坪与油池碎石 |
| asphalt_02_*_1k.jpg | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | 检修道路 |
| concrete_wall_004_*_1k.jpg | [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004) | 混凝土围堰、基础与墙面 |

三组地表素材的 diff 为颜色，nor_gl 为 OpenGL 法线，arm 的 RGB 依次为环境遮蔽、粗糙度和金属度。低配置设备仅请求颜色贴图，其余设备在进站动画结束后分批请求细节贴图。

环境为通用示意。设备模型由项目的几何构造代码生成，尺寸未经过现场测绘。

当前远景采用 [Alps Field 全景原图](https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/alps_field.jpg)，按宽度缩放至 6144 或 2048，保留顶部 2/3（高度取整），以 WebP 质量 93 编码。保留完整水平视野和地平线下约 30° 的草甸，用同一纹理衔接三维地面和远山。照片代表通用山谷环境，并非所选变电站的实地影像。时段和天气改变色调，不代表实时拍摄。

旧版天空由 [1K HDR 原件](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_06_1k.hdr) 提取。使用仓库中的 `scripts/pack-sky.mjs` 转换为 WebGL 2 的 RGB9_E5 格式，运行时无需解码 Radiance 数据。

中远处林带与近景回退使用 `woodland.webp`，来源与下方近景模型相同。四个方向的叶片与枝干从 Tree Small 02 原始几何离线投影，按树根位置固定朝向。运行时根据世界坐标模拟阵风，草尖和叶簇位移随高度变化。风向与风力为演示效果，未接入现场风速仪。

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
