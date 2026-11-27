# SyncWatch — 同步追番放映室

一个面向亲友与小圈子自托管的多人同步追番系统：支持 **OpenList 网盘 / 服务器本地文件 / 网页视频流** 三合一播放、实时聊天与防重叠弹幕、平滑无感同步算法、樱花粉亮/暗双主题以及移动端深度适配，支持通过 Docker 一键部署。

---

## 核心特性

### 1. 三合一多片源支持
- **OpenList 网盘**：
  - 用户可在个人设置中添加、修改与测试自己的 OpenList 账号（支持账号密码登录或 Token，凭据使用 `AES-256-GCM` 加密持久化，修改密码/Token 后自动级联清理关联缓存）。
  - 支持在导入弹窗中勾选单个视频文件，或**直接勾选整个文件夹（含多级子目录）**批量递归导入并保持自然数字集数排序（`EP1`, `EP2`, ..., `EP10`）。
  - 仅账号绑定者本人可浏览自己的 OpenList 目录；同房成员共享观看，且可通过服务端代理安全中转视频流，规避跨域与防盗链问题。
- **服务器本地文件**：
  - 通过 Docker 只读挂载 `./media:/media:ro`（管理员可在面板中控制普通用户是否可见）。
  - 支持 `HTTP 206 Range` 拖拽跳转、路径穿越/软链逃逸拦截以及同目录下同名外挂字幕自动发现。
- **网页视频流**：
  - 支持 `.m3u8`、`.mp4`、`.flv` 等网络直链。
  - 可选开启服务端代理转发，自动重写 `.m3u8` 分片与密钥 URL，支持自定义 `Referer`、`User-Agent` 与外挂字幕链接。

### 2. 格式兼容与字幕渲染
- **原生原画直出 + 按需转封装**：`MP4 / WebM / MOV` 下浏览器兼容音视频（含 **HEVC / H.265**）优先直接以 `direct` 原画质播放（关闭 OpenList 代理开关时支持直连）；对 `.mkv` 或非兼容音轨自动启用 FFmpeg 无损视频拷贝 + AAC 音频转封装（`remux-hls`），支持按需 `-ss` 任意位置跳转与跨客户端 10 秒对齐分桶缓存共享；也可一键手动切换「兼容转码」。
- **多格式字幕**：支持外挂 `.vtt`、`.srt`（服务端自动转 VTT）、`.ass` / `.ssa`（基于 `assjs` 渲染特效字幕）以及 MKV 内封字幕自动提取（Single-Flight 防并发重复提取，偏移跳转时自动同步平移字幕时间轴）。

### 3. 平滑同步与播放控制
- **平滑温和追帧**：基于 Socket.IO 突发 RTT 时钟校准，采用滞回区间与微调倍速（±4%）平滑追帧，减少局域网/公网下的画面顿挫与回弹；支持一键切换「自动温和同步 / 仅事件手动同步」。
- **手动强制同步 & 播完连播控制**：
  - 顶部控制栏提供「同步」触发按钮，立即向服务端拉取最新基准进度并弹窗反馈。
  - 支持「**播完连播 / 播完暂停**」一键切换：同级目录内自动续播下一集（不跨目录串播）或播完安静暂停，服务端幂等防连跳。
- **片单文件夹导航与管理**：
  - 整夹导入的 OpenList 目录在房间片单中直接保留文件夹层级视图，支持点击逐层进入浏览、面包屑返回、「定位当前」一键跳转。
  - 支持单集移除、整文件夹批量移除、**一键清空片单**以及**取消当前播放**按钮。

### 4. 实时聊天、弹幕与移动端适配
- **聊天与轨道弹幕**：防重叠滚动/顶部/底部弹幕，支持自定义颜色、字号、透明度、显示区域与速度，支持全屏及播放器内快捷发弹幕。
- **樱花粉主题 & 移动端优化**：提供亮色 / 暗色模式切换、移动端抽屉式顶部菜单、触控与 iPhone 原生/网页双模式全屏适配、多方式剪贴板兼容（解决 iOS/非 HTTPS 下复制受限问题）。

### 5. 安全与后台管理
- **登录注册防护**：内置无外部依赖 SVG 算术验证码（一次性消费防重放），管理员可在后台实时开关验证码与开放注册；集成滑动窗口限流（`SlidingWindowRateLimiter`）防暴力请求。
- **权限体系**：首位注册用户自动成为管理员（亦可通过环境变量预置）；管理员可管理用户启用状态、本地媒体权限、重置房间并覆盖进入权限；房间支持密码保护、全员可控 / 仅房主可控切换、禁言/踢人/封禁与房主转让。

---

## 技术栈与架构设计

- **后端（`server/`）**：Node.js 22 + TypeScript + Fastify + Socket.IO + `better-sqlite3` (WAL) + FFmpeg
  - **Repository 层**：`userRepo`、`roomRepo`、`playlistRepo`、`openlistRepo`、`settingsRepo` 封装数据库持久化。
  - **Strategy + Registry 模式**：`mediaSources/` 下实现 `localSourceStrategy`、`openlistSourceStrategy`、`webSourceStrategy`，统一校验、流解析、直出与字幕发现接口。
  - **Facade 模式**：`roomManager` 统一编排房间内存状态、播放同步、摘要聚合与实时广播。
  - **Observer & 有界缓存**：`TtlCache` 提供 LRU 上限淘汰与 Single-Flight 并发去重，支持全局定期清理；OpenList 账号失效自动通知字幕目录缓存清理。
- **前端（`web/`）**：React 18 + TypeScript + Vite + Tailwind CSS + `hls.js` + `flv.js` + `assjs`
  - 自定义 Hooks 抽离：`useClockSync`、`usePlaybackSync`、`useRoomSession`、`useFullscreen`。

---

## Docker 快速部署

1. 复制环境变量模板（按需修改）：
   ```bash
   cp .env.example .env
   ```
2. 将本地番剧放入 `./media` 目录（或在 `docker-compose.yml` 中修改挂载路径）。
3. 构建并启动容器：
   ```bash
   docker compose up -d --build
   ```
4. 浏览器访问 `http://localhost:3000`（如未在 `.env` 预置管理员，首个注册的账号将自动成为系统管理员）。

### 环境变量说明（`.env.example`）

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 对外暴露的 HTTP/WebSocket 服务端口 |
| `JWT_SECRET` | 空（自动生成） | JWT 签名密钥；留空时自动生成并持久化在 `/data/.secrets.json` |
| `ENCRYPTION_KEY` | 空（自动生成） | OpenList 凭据 AES-256-GCM 加密密钥；留空时自动生成并持久化 |
| `ALLOW_REGISTRATION` | `true` | 首次启动默认是否允许新用户注册（后续可在后台动态修改） |
| `DEFAULT_LOCAL_MEDIA_ACCESS` | `false` | 新注册用户默认是否拥有服务器本地文件访问权限 |
| `ADMIN_USERNAME` | 空 | 可选：容器首次启动时预置管理员用户名 |
| `ADMIN_PASSWORD` | 空 | 可选：容器首次启动时预置管理员密码 |

---

## 本地开发

> 注意：`server` 依赖 `better-sqlite3` 原生模块，Windows 下若未安装 C++ 编译工具链建议直接通过 Docker 运行完整服务。

```bash
# 后端（开发 / TypeScript 校验）
cd server
npm install
npm run dev    # 或 npm run build

# 前端（开发 / 生产打包）
cd web
npm install
npm run dev    # 默认代理 /api 与 /socket.io 到后端，npm run build 打包
```

---

## 目录结构

```text
.
├── server/
│   ├── src/
│   │   ├── db/            # SQLite 表结构初始化、加解密与 JWT 工具
│   │   ├── middleware/    # JWT 会话认证与管理员守卫
│   │   ├── repositories/  # 用户 / 房间 / 片单 / OpenList / 系统配置仓库层
│   │   ├── routes/        # auth / admin / openlist / localMedia / rooms / media HTTP 路由
│   │   ├── services/      # RoomManager、RoomPolicy、FFmpeg、OpenList、StreamProxy、Captcha、MediaSources 策略
│   │   ├── socket/        # Socket.IO 房间加入、进度同步与聊天弹幕信令
│   │   └── utils/         # 有界 TTL/LRU 缓存、滑动窗口限流
│   └── package.json
├── web/
│   ├── src/
│   │   ├── components/    # 播放器、控制条、弹幕层、片单树、媒体选择器子模块等 UI 组件
│   │   ├── hooks/         # 时钟同步、平滑追帧、房间会话、全屏封装 Hooks
│   │   ├── lib/           # 播放引擎工厂、片单目录树投影、剪贴板工具
│   │   └── pages/         # 登录注册、大厅、放映室、设置、管理后台页面
│   └── package.json
├── media/                 # 本地视频只读挂载目录（默认被 Git 忽略）
├── data/                  # 运行时数据库与缓存持久化目录（默认被 Git 忽略）
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── README.md
```
