<div align="center">

<img src="docs/banner.png" alt="SyncWatch — 樱花暮色放映室" width="100%" />

# 🌸 SyncWatch

**哪怕隔着屏幕，也要和重要的人一起把进度条对齐到同一秒 ✨**

面向亲友与小圈子自托管的多人同步观影系统 —— **OpenList 网盘 / 服务器本地目录 / 网页视频流** 三源合一，搭配防重叠实时弹幕、±4% 无感平滑追帧、按需 `remux-hls` 与轻量 Alpine Docker 一键部署。

<p>
  <img src="https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0f172a" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Fastify-5-000000?style=flat-square&logo=fastify&logoColor=white" alt="Fastify 5" />
  <img src="https://img.shields.io/badge/Socket.IO-4.8-010101?style=flat-square&logo=socketdotio&logoColor=white" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/FFmpeg-8-007808?style=flat-square&logo=ffmpeg&logoColor=white" alt="FFmpeg" />
  <img src="https://img.shields.io/badge/Docker-Alpine_~470MB-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Alpine" />
</p>

[✨ 核心亮点](#-核心亮点) · [🎞️ 画质与播放模式](#️-画质播放模式与代理说明) · [🚀 Docker 快速部署](#-docker-快速部署) · [⌨️ 快捷键](#️-播放器快捷键) · [🏗️ 架构设计](#️-技术架构与目录)

</div>

---

> 🍡 **为什么做 SyncWatch？**
> 想和异地好友一起看电影、补剧集或者刷番，却总是卡在「网盘链接各自过期」「MKV 没声音」「全屏弹幕互相挡住」「3、2、1 开始还是差两秒」……
> 于是有了这间支持 **浅色樱花 / 深色夜间双主题** 的私有同步放映室 —— 把片源、转封装、字幕和进度条都收进同一个容器里，打开浏览器就能直接开播。

---

## ✨ 核心亮点

### 1. 三合一片源自由拼单
| 片源类型 | 能力说明 | 适用场景 |
| :--- | :--- | :--- |
| **☁️ OpenList 网盘** | 个人账号绑定采用 `AES-256-GCM` 加密存储，修改凭据自动清缓存；支持单选文件或**勾选整个文件夹（含多级子目录）递归导入**，按自然数字顺序排好集数（`EP1` → `EP2` → `EP10`）；仅绑定者自己能浏览目录，入单后全房好友共看 | 阿里云盘 / 115 / OneDrive / 本地网盘挂载 |
| **💾 服务器本地目录** | 通过 Docker 只读挂载 `./media:/media:ro`，支持 **HTTP 206 Range**（含后缀范围请求）流畅拖拽，自动发现同目录外挂字幕，内置路径穿越与软链逃逸拦截；管理员可按人授权是否可见 | NAS / VPS 本地硬盘片库 |
| **🌐 网页视频流** | 支持 `.m3u8`、`.mp4`、`.flv` 等直链，支持开启服务端代理中转，自动重写 `.m3u8` 分片与密钥 URI，并支持自定义 `Referer`、`User-Agent` 与外挂字幕链接 | 公开直链 / 需要防盗链请求头的片源 |

### 2. 原画质直出、按需转封装与字幕同步
- **原画优先，绝不无故降画质**：`MP4 / WebM / MOV` 下浏览器兼容音视频（包含 **HEVC / H.265**）优先直接以 `direct` 模式原画直出；关掉 OpenList 导入框底部的代理开关即可走直连，不吃服务器上传带宽。
- **MKV / 异构音轨无痛兼容**：遇到 `.mkv` 或浏览器不支持的音频编码（如 AC3/EAC3/DTS）时，自动启用 FFmpeg `remux-hls`（视频流 `-c:v copy` 无损直拷、音频转 AAC），支持**任意时间点 `-ss` 切片跳转**，并按 10 秒对齐分桶跨客户端共享缓存；若遇黑屏/无声还可一键强制切换「兼容转码（H.264 + AAC）」。
- **全能字幕渲染 + 跳转自动对齐**：支持外挂 `.vtt`、`.srt`（服务端自动转 VTT）、`.ass` / `.ssa`（按需懒加载 `assjs` 渲染特效字幕）以及 MKV 内封字幕单飞防并发提取；在 `remux-hls` 拖动时间轴跳转时，前端会自动同步平移 VTT/ASS 时间轴，字幕绝不掉拍。

### 3. 温柔却精准的进度同步
- **突发时钟校准 + 滞回平滑追帧**：基于 Socket.IO 突发 RTT 校准客户端与服务端时钟偏差；小幅漂移（≥ 1.5s）采用 **±4% 微调倍速** 温柔追帧不卡顿，大幅偏移（≥ 4.5s）才触发精确跳转；顶栏可随时切换「自动温和同步 / 仅事件同步」，播放器控制栏也有一键「同步」校准按钮。
- **同级目录「播完连播 / 播完暂停」**：片单保留文件夹层级导航与面包屑返回；开启「播完连播」时，当前视频播完会自动续播**同一文件夹下的下一集**，不跨文件夹乱跳，由服务端幂等防重复触发；并配有「定位当前」「一键清空」与「取消播放」。

### 4. 弹幕、聊天与移动端体验
- **防重叠轨道弹幕**：支持滚动 / 顶部 / 底部三种弹幕模式，可调颜色、字号、透明度、显示区域（1/3 屏 / 半屏 / 全屏）与飘过速度；支持在聊天栏或播放器底部快捷条发实时吐槽。
- **移动端深度打磨**：默认清新的樱花粉**浅色模式**（支持一键切换暗色模式）；支持 iPhone 原生全屏 / CSS 网页全屏双模式；手机竖屏下新消息**只在聊天框内部平滑滚动**，不会拖着整页把上面的视频顶跑；适配非 HTTPS 局域网多策略剪贴板复制。

### 5. 安全防护与后台管理
- **零外部依赖算术验证码 + 滑动窗口限流**：登录/注册内置一次性 SVG 算术验证码与有界 LRU 限流器，管理员可在后台热切换「开放注册 / 新用户默认本地权限 / 算术验证码」。
- **完善的房间治理**：首位注册用户自动成为管理员（亦可通过环境变量预置）；房间支持密码保护、全员可控 / 仅房主可控切换、禁言/解禁、踢出、封禁/解封名单与房主转让；管理员禁用或删除用户时即时断开其连接并清理房间状态。

---

## 🎞️ 画质、播放模式与代理说明

| 播放模式 | 触发条件 | 画质影响 | 带宽去向 |
| :--- | :--- | :--- | :--- |
| **`direct`** | `MP4 / WebM / MOV` 等浏览器原生可直接解码（含 HEVC MP4） | **100% 源画质直出**，无重编码 | OpenList **关闭**代理时直接走网盘直链；**开启**代理或本地文件由服务器转发 |
| **`hls` / `flv`** | 直链后缀为 `.m3u8` 或 `.flv` | **100% 源画质**（前端按需懒加载 `hls.js` / `mpegts.js`） | 同上，取决于是否开启服务端代理 |
| **`remux-hls`（默认封装）** | `.mkv` 容器或音频需转 AAC | **视频流无损直拷（`copy`），原画质不变**，仅音频转 AAC 192k | 由部署服务的机器拉流切片并下发 |
| **`remux-hls`（兼容转码）** | 视频编码浏览器不支持或手动点「兼容转码」 | 服务端使用 `libx264`（CRF 23）实时转码为高兼容 H.264 + AAC | 由部署服务的机器转码并下发 |

> 💬 **聊天记录清除机制**
> 聊天消息只保存在房间内存与前端当前会话中，不写入数据库：每个房间内存最多保留最近 **100 条**（前端展示最多 **151 条**），房间连续 **2 小时**无在线成员、房间解散或容器重启时会自动清除。

---

## 🚀 Docker 快速部署

全镜像基于 **Node 22 Alpine** 多阶段构建，集成了 FFmpeg 8 与 `better-sqlite3`（镜像体积仅约 **470 MB**），并通过 Compose `init: true` 防止转码子进程产生僵尸进程。

1. **准备环境变量**（按需调整端口或预置管理员，留空会自动生成并持久化密钥）：
   ```bash
   cp .env.example .env
   ```
2. **放入本地媒体（可选）**：
   将视频和同名外挂字幕（`.ass` / `.srt` / `.vtt`）放入 `./media` 目录，或在 `docker-compose.yml` 中修改挂载卷路径（默认 `:ro` 只读挂载）。
3. **一键构建并启动**：
   ```bash
   docker compose up -d --build
   ```
4. **开始观影**：
   浏览器访问 `http://localhost:3000`。若未在 `.env` 预置管理员，**第一个注册的用户会自动成为系统管理员**。

<details>
<summary>⚙️ <strong>点击展开：环境变量说明（<code>.env.example</code>）</strong></summary>

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORT` | `3000` | 对外暴露的 HTTP / WebSocket 服务端口 |
| `JWT_SECRET` | 空（自动生成） | 会话与流鉴权 JWT 密钥；留空将自动生成并保存至 `/data/.secrets.json` |
| `ENCRYPTION_KEY` | 空（自动生成） | OpenList 凭据 `AES-256-GCM` 加密密钥；留空自动生成并持久化 |
| `ALLOW_REGISTRATION` | `true` | 首次初始化是否开放注册（后续可在管理面板实时开关） |
| `DEFAULT_LOCAL_MEDIA_ACCESS` | `false` | 新注册普通用户默认是否允许浏览服务器 `/media` 目录 |
| `ADMIN_USERNAME` | 空 | 可选：首次启动时预置的系统管理员用户名 |
| `ADMIN_PASSWORD` | 空 | 可选：首次启动时预置的系统管理员密码 |

</details>

---

## ⌨️ 播放器快捷键

在桌面端放映室聚焦于非输入框区域时，可使用以下快捷键控制播放：

| 快捷键 | 功能 | 说明 |
| :--- | :--- | :--- |
| `Space` / `K` | 播放 / 暂停 | 受房间控制权（全员可控 / 仅房主）约束 |
| `←` / `→` | 后退 / 快进 5 秒 | 自动兼容直链与 `remux-hls` 分片跳转 |
| `↑` / `↓` | 音量 +10% / -10% | 仅本地调整，不影响其他成员 |
| `M` | 静音 / 取消静音 | 仅本地生效 |
| `F` | 进入 / 退出全屏 | 保留弹幕层与自定义控制条 |

---

## 🏗️ 技术架构与目录

```mermaid
flowchart LR
  User["浏览器端 (React 19 + Tailwind v4)"] <-->|"HTTP API & Socket.IO"| Server["Fastify 5 服务端 (Node 22)"]
  User -->|"hls.js / mpegts.js / assjs (按需懒加载)"| Media["视频流与字幕渲染"]
  Server -->|"better-sqlite3 (WAL)"| DB[("/data/syncwatch.db")]
  Server -->|"Strategy Registry"| Sources{"片源策略"}
  Sources -->|"AES-256-GCM + 代理/直连"| OpenList["OpenList 网盘"]
  Sources -->|"HTTP 206 Range"| LocalMedia[("/media 只读目录")]
  Sources -->|"m3u8 重写代理"| WebStream["网页视频流"]
  Sources -->|"按需 -ss 切片 / 字幕提取"| FFmpeg["FFmpeg 8 / FFprobe"]
```

- **前端（`web/`）**：`React 19` + `TypeScript` + `Vite 6` + `Tailwind CSS v4` + `lucide-react` + `socket.io-client` + 按需懒加载的 `hls.js` / `mpegts.js` / `assjs`。
- **后端（`server/`）**：`Node.js 22` + `TypeScript` + `Fastify 5` + `Socket.IO 4.8` + `better-sqlite3`（WAL 模式）+ `FFmpeg 8`；采用 Repository 数据层、Strategy + Registry 片源策略、Facade 房间编排与有界 LRU/Single-Flight `TtlCache`。

<details>
<summary>📁 <strong>点击展开：完整项目目录结构</strong></summary>

```text
.
├── docs/                          # README 配图（已加入 .dockerignore，不打入生产镜像）
├── server/
│   ├── src/
│   │   ├── db/                    # SQLite 初始化、AES-256-GCM 加解密、scrypt 与 JWT
│   │   ├── middleware/            # JWT 认证与管理员权限守卫
│   │   ├── repositories/          # users / rooms / playlist / openlist / settings 仓库层
│   │   ├── routes/                # auth / admin / openlist / local / rooms / media 路由
│   │   ├── services/              # RoomManager、RoomPolicy、FFmpeg、OpenList、StreamProxy、Captcha、MediaSources
│   │   ├── socket/                # Socket.IO 房间进出、进度同步与聊天弹幕信令
│   │   └── utils/                 # 有界 TTL/LRU 缓存与滑动窗口限流器
│   └── package.json
├── web/
│   ├── src/
│   │   ├── components/            # 播放器、控制条、弹幕层、片单树、媒体选择器与 UI 基础原语
│   │   ├── hooks/                 # 时钟同步、平滑追帧、房间会话、全屏与刷新反馈 Hooks
│   │   ├── lib/                   # 懒加载播放引擎工厂、片单目录树、时间与字幕偏移工具
│   │   └── pages/                 # 登录注册、放映大厅、放映室、个人设置与管理面板
│   └── package.json
├── media/                         # 本地视频只读挂载目录（Git 忽略）
├── data/                          # 运行时数据库、密钥与转码缓存目录（Git 忽略）
├── Dockerfile                     # 三阶段 Alpine 轻量化构建
├── docker-compose.yml             # 含 init: true 与日志滚动配置
├── .env.example
└── README.md
```

</details>

---

## 💻 本地开发

> 💡 提示：`server/` 依赖原生模块 `better-sqlite3`（需要本机具备 Python 与 C++ 编译环境），Windows 下若未配置编译工具链建议直接使用 `docker compose up -d --build` 运行测试。

```bash
# 启动后端（开发热重载 / TypeScript 类型检查）
cd server
npm install
npm run dev      # 或 npm run build

# 启动前端（默认代理 /api 与 /socket.io 到 localhost:3000）
cd web
npm install
npm run dev      # 或 npm run build
```
