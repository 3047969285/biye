# 场站环境素材

以下素材的原件来自 [Poly Haven](https://polyhaven.com/license)，按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。项目随包分发，浏览器从本站加载。

| 文件 | 来源 | 用途 |
| --- | --- | --- |
| kloppenheim_06.rgb9e5 | [Kloppenheim 06](https://polyhaven.com/a/kloppenheim_06) | 上半球 HDR 辐射贴图 |
| aerial_grass_rock_diff_1k.jpg | [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) | 林地和草坡 |
| gravel_road_diff_1k.jpg | [Gravel Road](https://polyhaven.com/a/gravel_road) | 站坪碎石 |

环境为通用示意。设备模型由项目的几何构造代码生成，尺寸未经过现场测绘。

天空由 [1K HDR 原件](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_06_1k.hdr) 提取。使用仓库中的 `scripts/pack-sky.mjs` 转换为 WebGL 2 的 RGB9_E5 格式，运行时无需解码 Radiance 数据。

林带使用项目自制的枝叶透明纹理 `treeline.webp`。可在配置了 Playwright 和 Chrome 的开发环境中执行 `node scripts/forest-texture.cjs` 重新生成。草丛、山体和夜间照明由场景代码构建。
