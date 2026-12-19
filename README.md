# checkin-hub-rs-plugins

开发新插件请阅读 [插件开发指南](DEVELOPMENT.md)，包含离线示例、接口约定、多账号缓存和回归测试。

[checkin-hub-rs](https://github.com/SamProjects/checkin-hub-rs) 统一社区签到插件仓库，按文件夹分类，支持在面板中**按需勾选订阅**与后期增量添加。

## 插件访问的域名

各插件用 `@domains` 声明需要访问的域名。使用支持域名限制的宿主时，插件的网络请求与重定向只能到声明的域名。越秀会的 cURL URL 应指向签到接口域名 `enjoy-club-app-api.yuexiuproperty.cn`。插件从 cURL 提取请求头时会省略 `Host`，由 HTTP 客户端按 URL 生成。

## 已收录插件一览

| 文件夹 | 平台 | 所需环境变量 | 说明 |
| :--- | :--- | :--- | :--- |
| `smzdm/` | [什么值得买](https://www.smzdm.com/) | `SMZDM_COOKIE`（`SMZDM_SK` 选填） | 每日签到+会员、每日抽奖、每日奖励+连签奖励 |
| `yuexiuhui/` | [越秀会](https://www.yuexiu.com/) | `YUEXIUHUI_CURL` | 直接解析抓包 `curl` 命令 + 连续失败告警 |
| `enshan/` | [恩山无线论坛](https://www.right.com.cn/forum/) | `ENSHAN_COOKIE` | 每日签到与恩山币/积分查询 |
| `quark/` | [夸克网盘](https://pan.quark.cn/) | `QUARK_COOKIE` | 每日签到领容量 |
| `aliyunpan/` | [阿里云盘](https://www.alipan.com/) | `ALIYUNPAN_REFRESH_TOKEN` | 自动刷新持久化 token + 每日签到领奖励 |
| `bilibili/` | [Bilibili](https://www.bilibili.com/) | `BILIBILI_COOKIE` | 每日登录经验 + 漫画签到 |
| `tieba/` | [百度贴吧](https://tieba.baidu.com/) | `TIEBA_BDUSS` | 自动获取关注贴吧并一键签到 |
| `v2ex/` | [V2EX](https://www.v2ex.com/mission/daily) | `V2EX_COOKIE` | 每日领取登录奖励 |
| `nodeseek/` | [NodeSeek](https://www.nodeseek.com/board) | `NODESEEK_COOKIE` | 每日随机签到领鸡腿 |

> **多账号通用说明**：所有插件均支持多账号，在 `checkin-hub-rs` Web UI「环境变量」中直接**新建多条同名变量**（或用 `&` / 换行分隔）即可。

---

## 各插件环境变量获取指南

请使用自己已登录的账号。面板为阿里云盘、恩山无线论坛和夸克网盘提供限定站点的控制台代码。恩山和夸克的代码只能复制页面可访问的 Cookie。需要完整的请求头（含 HttpOnly 字段）时，请按各平台的 Network 步骤操作。

### 1. 什么值得买 (`smzdm/`)
- **变量名**：`SMZDM_COOKIE`（必填）、`SMZDM_SK`（选填）
- **获取方式**：
  1. 在手机上使用抓包工具（如 Reqable / Stream / Charles）抓取 **什么值得买 App** 的任意请求（如 `user-api.smzdm.com/checkin`）。
  2. 复制请求头里的完整 `Cookie`（需包含 `sess=...`、`device_smzdm=...` 等字段），填入 `SMZDM_COOKIE`。
  3. 如需 `sk`，从签到请求的 Form Body 中复制 `sk` 字段填入 `SMZDM_SK`。

### 2. 越秀会 (`yuexiuhui/`)
- **变量名**：`YUEXIUHUI_CURL`
- **获取方式**：
  1. 抓包抓取越秀会小程序/App 的签到请求，右键选择 **Copy as cURL**（复制为 `curl` 命令）。
  2. 直接粘贴完整 `curl` 命令作为变量值；如需自定义账号备注，可在前面加上 `备注::`，例如：`SamGor::curl 'https://...' -H '...'`。

### 3. 恩山无线论坛 (`enshan/`)
- **变量名**：`ENSHAN_COOKIE`
- **获取方式**：
  1. 浏览器登录 [https://www.right.com.cn/forum/](https://www.right.com.cn/forum/)。
  2. 按 `F12` 打开开发者工具 → **Network（网络）** → 刷新页面 → 点开任意 `right.com.cn` 请求 → 复制请求头（Request Headers）里的完整 `Cookie`。

### 4. 夸克网盘 (`quark/`)
- **变量名**：`QUARK_COOKIE`
- **获取方式**：
  1. 浏览器登录 [https://pan.quark.cn/](https://pan.quark.cn/)。
  2. 按 `F12` → **Network（网络）** → 刷新页面 → 找到 `drive-pc.quark.cn` 或 `pan.quark.cn` 的请求 → 复制请求头中的完整 `Cookie`。

### 5. 阿里云盘 (`aliyunpan/`)
- **变量名**：`ALIYUNPAN_REFRESH_TOKEN`
- **获取方式**：
  1. 浏览器登录 [https://www.alipan.com/](https://www.alipan.com/)。
  2. 按 `F12` 打开 **Application（应用）** → 左侧 **Local Storage** → `https://www.alipan.com` → 找到 `token` 项，复制其中的 `refresh_token` 值。
  3. 插件每次签到会自动刷新并持久化最新 `refresh_token`，长期有效。
- 签到摘要按已确认签到的账号统计。插件按签到记录领取已签到且待领取的奖励。领奖未确认时，详情会标明对应账号及可用的 HTTP 状态。
- 领奖接口返回 HTTP 403 时，插件停止该账号后续领奖，在摘要显示领奖被拒的账号数，并提示到阿里云盘官方 App 查看及领取。此时任务标记失败，签到计数照常显示。

### 6. Bilibili (`bilibili/`)
- **变量名**：`BILIBILI_COOKIE`
- **获取方式**：
  1. 浏览器登录 [https://www.bilibili.com/](https://www.bilibili.com/)。
  2. 按 `F12` → **Network（网络）** → 刷新页面 → 找到 `api.bilibili.com/x/web-interface/nav` 请求 → 复制请求头里的完整 `Cookie`（需包含 `SESSDATA`、`bili_jct`、`DedeUserID`）。

### 7. 百度贴吧 (`tieba/`)
- **变量名**：`TIEBA_BDUSS`
- **获取方式**：
  1. 浏览器登录 [https://tieba.baidu.com/](https://tieba.baidu.com/)。
  2. 按 `F12` → **Application（应用）** → **Cookies** → `https://tieba.baidu.com` → 复制 `BDUSS` 对应的 Value 即可。

### 8. V2EX (`v2ex/`)
- **变量名**：`V2EX_COOKIE`
- **获取方式**：
  1. 浏览器登录 [https://www.v2ex.com/](https://www.v2ex.com/)。
  2. 按 `F12` → **Network（网络）** → 访问 `/mission/daily` → 复制请求头中的完整 `Cookie`（需包含 `A2` 字段）。

### 9. NodeSeek (`nodeseek/`)
- **变量名**：`NODESEEK_COOKIE`
- **获取方式**：
  1. 浏览器登录 [https://www.nodeseek.com/](https://www.nodeseek.com/)。
  2. 按 `F12` → **Network（网络）** → 刷新页面 → 复制 `www.nodeseek.com` 请求头中的完整 `Cookie`（需包含 `session` 字段）。

---

## 插件开发约束

1. **一级目录即插件包**：每个平台建一个独立文件夹（如 `my_site/`），供订阅界面按文件夹勾选。
2. **可执行任务识别**：凡是导出 `export async function run(ctx)` 的 `.js` 文件，系统同步时会自动注册为定时任务；辅助模块（如 `smzdm/smzdm/client.js`）不导出 `run`，只下载不建任务。
3. **头部元信息**：在任务脚本顶部通过注释声明 `@name`、`@title`、`@cron`、`@fields`。

## 使用方法（需 checkin-hub-rs v0.1.7+）

1. 在 Web UI **订阅管理 → 添加订阅** 填入：`https://github.com/SamProjects/checkin-hub-rs-plugins`。
2. 点击 **扫描插件**，勾选你需要的插件文件夹后点击 **保存并同步**。
3. 后期想增加或取消其他插件，点击该订阅行的 **选择插件** 重新勾选即可。
