# WallpaperMousePan · 壁纸随鼠标浏览

为 Windows 上的 Wallpaper Engine 增加鼠标上下浏览功能。竖图填满横屏后，把鼠标移到桌面上方看顶部，移到下方看底部，无需按键或滚轮。

工具监测指定的 Steam 创意工坊目录，等待下载稳定后处理兼容项目，每 5 分钟复查一次。鼠标跟随逻辑在壁纸中执行，托盘程序负责发现新项目、查看记录和还原。

> **使用前请注意**　工具会修改本地订阅项目，在用户目录备份原文件。首次运行会扫描整个指定目录。请留出足够磁盘空间。Steam 更新或校验文件后可能需要重新加载壁纸。

## 安装

需要 Windows 10/11 x64、Wallpaper Engine、.NET Framework 4.8、Node.js 22 或 24 和支持 libvpx-vp9 与 libopus 的 FFmpeg。将 node.exe 与 ffmpeg.exe 加入 PATH。下载源码并解压，在源码目录打开 PowerShell。

~~~powershell
.\Install.ps1 -Workshop "E:\SteamLibrary\steamapps\workshop\content\431960"
~~~

将示例路径改为本机 Wallpaper Engine 的 431960 文件夹。如果 FFmpeg 不在 PATH，追加参数 -FFmpeg "完整的 ffmpeg.exe 路径"。需要登录后自动启动时，追加 -StartAtLogin 或在控制面板勾选。只想编译可使用 -BuildOnly，不会启动工具或改动壁纸。

安装目录为 %LOCALAPPDATA%\WallpaperMousePan。已有安装时脚本会停止，以免覆盖备份。不要在同一个库上同时运行多个版本。

## 支持范围

| 项目类型 | 行为 |
| --- | --- |
| 轮播和网页 | 支持使用 884307090 模板的轮播，以及部分全屏填充的 HTML 图片和视频 |
| 2D 场景 | 支持符合条件的 scene.pkg 和 scene.json，跳过部分已有视差、镜头动画或图层位置脚本的项目 |
| 视频 | 生成同分辨率 WebM 副本，保留原视频。默认静音，可在壁纸属性中调节音量 |

当前按 16:9 判断场景和视频是否存在上下裁切。特殊网页、3D、Live2D、应用类壁纸或素材本身已经裁掉的内容不保证适用。直接打开原视频会绕过跟随功能。新壁纸若已在处理中打开，完成后请在库中重新选择。

## 管理与还原

双击托盘图标打开控制面板。点击“暂停自动处理”后会完成当前项目。点击“还原壁纸并暂停”可从 backup 目录恢复原文件，之后有手动改动的文件会跳过。还原后查看记录确认结果，再移除登录自启并退出。请在确认无需恢复前保留安装目录及备份。

仓库仅包含工具源码、模板和构建脚本。壁纸、用户备份、Node.js 和 FFmpeg 均不随仓库分发。本项目与 Wallpaper Engine 官方无隶属关系。
