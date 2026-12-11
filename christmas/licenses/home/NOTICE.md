# 木屋家具与陈列模型来源

## AntiqueCamera

- 作者：Maximillan Kamps，UX3D，2018。
- 原始模型：[KhronosGroup/glTF-Sample-Assets / AntiqueCamera](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/AntiqueCamera)。
- 原始二进制：[AntiqueCamera.glb](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/AntiqueCamera/glTF-Binary/AntiqueCamera.glb)。
- 模型、纹理、二进制采用 [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode)。原项目的许可元文档采用 CC-BY-4.0；原始许可证逐字保存在 `AntiqueCamera-LICENSE.md`。
- 三脚架腿上的 UX3D 标记保留在原模型语境中，不作为本项目品牌使用；其独立说明见 [LicenseRef-LegalMark-UX3D.txt](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/LICENSES/LicenseRef-LegalMark-UX3D.txt)。模型许可不扩展为其他语境的商标使用权。
- 本地改动：保持原有 20,066 个三角形，将六张 2048×2048 内嵌纹理缩小至 512×512，并以 JPEG 重编码；静态缩放为玻璃柜内的摄影藏品。
- 原下载 17,540,348 字节；优化后 1,068,824 字节。SHA-256：`e2f5524adaf80d7e826d359d6afe91dedf889d7bd8f0d53dc14c4f19a2a64282`。
- `antique-camera.json` 是同一 GLB 的 Base64 包装，用于当前 EdenX/TypeScript 配置下的本地资源加载。运行时不访问 GitHub。

桌组、厨房、餐桌和展示柜框架是本项目组合设计，使用项目已有的书籍、灯、茶杯、茶壶、水晶球组件；不声称这些家具是上述作者的作品。

## Mac 笔记本上的苹果标志

- 苹果轮廓采用 Font Awesome Free 6.7.2 `brands/apple.svg`。Copyright 2024 Fonticons, Inc.
- 来源：https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/brands/apple.svg
- 图标许可：CC BY 4.0，https://creativecommons.org/licenses/by/4.0/ 。
- 本地修改：将 SVG 贝塞尔路径转换为轻微挤出的三维轮廓，调整坐标和法线，赋予柔白发光材质。笔记本机身、键盘、屏幕、接口等由本项目建模；Apple 商标属于其所有者。
