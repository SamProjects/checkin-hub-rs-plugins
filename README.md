# checkin-hub-rs-plugins

[checkin-hub-rs](https://github.com/SamProjects/checkin-hub-rs) 统一社区签到插件仓库，按文件夹分类，支持在面板中**按需勾选订阅**与后期增量添加。

## 已收录插件

| 文件夹 | 平台 | 所需环境变量 | 说明 |
| :--- | :--- | :--- | :--- |
| `smzdm/` | 什么值得买 | `SMZDM_COOKIE` (`SMZDM_SK` 选填) | 每日签到+会员、每日抽奖、每日奖励+连签奖励 |
| `yuexiuhui/` | 越秀会 | `YUEXIUHUI_CURL` | 直接解析抓包 `curl` 命令 + 连续失败告警 |
| `enshan/` | 恩山无线论坛 | `ENSHAN_COOKIE` | 每日签到与恩山币/积分查询 |
| `quark/` | 夸克网盘 | `QUARK_COOKIE` | 每日签到领容量 |
| `aliyunpan/` | 阿里云盘 | `ALIYUNPAN_REFRESH_TOKEN` | 自动刷新持久化 token + 每日签到领奖励 |
| `bilibili/` | Bilibili | `BILIBILI_COOKIE` | 每日登录经验 + 漫画签到 |
| `tieba/` | 百度贴吧 | `TIEBA_BDUSS` | 自动获取关注贴吧并一键签到 |
| `v2ex/` | V2EX | `V2EX_COOKIE` | 每日领取登录奖励 |
| `nodeseek/` | NodeSeek | `NODESEEK_COOKIE` | 每日随机签到领鸡腿 |

## 插件开发约束

1. **一级目录即插件包**：每个平台建一个独立文件夹（如 `my_site/`），供订阅界面按文件夹勾选。
2. **可执行任务识别**：凡是导出 `export async function run(ctx)` 的 `.js` 文件，系统同步时会自动注册为定时任务；辅助模块（如 `smzdm/client.js`）不导出 `run`，只下载不建任务。
3. **头部元信息**：在任务脚本顶部通过注释声明 `@name`、`@title`、`@cron`、`@fields`。

## 使用方法（需 checkin-hub-rs v0.1.7+）

1. 在 Web UI **订阅管理 → 添加订阅** 填入：`https://github.com/SamProjects/checkin-hub-rs-plugins`。
2. 点击 **扫描插件**，勾选你需要的插件文件夹后点击 **保存并同步**。
3. 后期想增加或取消其他插件，点击该订阅行的 **选择插件** 重新勾选即可。
