# 115-

面向 115 网盘 Web 端的轻量用户脚本，专注下载、离线任务与界面体验。

## 功能

- ⚡直链下载，支持浏览器/aria2/IDM，单个批量都没问题
- 🎨 界面简化，云下载、最近上传、回收站等入口直达
- ▶️ 外部播放，直接调用PotPlayer 等外部播放器播放视频
- 📢 去广告，去除悬浮、弹出等多种牛皮癣广告
- 🐛 细节优化，自动网页全屏，记住音量
- 💪 原生高效，零外部依赖、原网站风格优先，保证原汁原味

适用于 `115.com/storage/` 和 `115.com/players/video/` 页面；旧版网盘入口会保留目录参数跳转到新版。

通过“115- 设置”配置 aria2 RPC 和 IDM 客户标识。推送功能需要对应下载器及其服务已启动。

自定义外部播放器需要在协议模板中显式填写 `{url}`（编码后的直链）或 `{rawUrl}`（原始直链），例如 `player://open?url={url}`。旧的 `player://` 简写不再自动追加直链；仅保存在旧 `defaultPlayer` 设置中的播放器会回到默认的 PotPlayer，可在“115- 设置”里重新选择。

## 构建

需要 Node.js 24 和 pnpm 10。

```bash
pnpm install --frozen-lockfile
pnpm build
```

构建会执行类型、Lint 和格式检查。产物位于 `dist/115-minus.user.js`，使用用户脚本管理器安装即可。

## 致谢

本项目基于 [lvzhenbo/115-plus](https://github.com/lvzhenbo/115-plus) 修改。

文件下载直链方案参考 [kkHAIKE/fake115](https://github.com/kkHAIKE/fake115)。

IDM Integration Module 本地协议实现参考 [hmjz100/LinkSwift](https://github.com/hmjz100/LinkSwift)。

## 许可证

[MIT](./LICENSE)
