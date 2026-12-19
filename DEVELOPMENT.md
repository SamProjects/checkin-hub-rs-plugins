# Checkin Hub 插件开发指南

适用宿主版本为 `checkin-hub-rs v0.3.0`。插件是由 QuickJS 执行的 ES 模块。开发时可以用 Node.js 做模拟测试，部署时无需安装 Node.js。

## 第一次运行

在主程序根目录执行以下命令。临时配置将缓存和任务数据库放在独立目录，不会修改面板里的任务。示例仅使用内置插件，不访问第三方网站。

```bash
set -eu
work=$(mktemp -d)
cat > "$work/demo.toml" <<EOF
[global]
plugins_dir = "plugins"
data_dir = "$work/data"
[[tasks]]
name = "local-demo"
type = "js"
plugin = "hello"
cron = "0 8 * * *"
enabled = false
accounts = [{ remark = "本地演示" }]
EOF
bin=./target/release/checkin-hub-rs
"$bin" -c "$work/demo.toml" plugin list
"$bin" -c "$work/demo.toml" run local-demo --no-notify
"$bin" -c "$work/demo.toml" run local-demo --no-notify
```

使用发行包时，将 `bin` 改成解压目录内的可执行文件路径。两次输出应显示同一账号的计数从 1 增至 2。显式指定任务名可以手动运行禁用任务。请检查输出中的成功或失败信息，CLI 进程正常退出并不代表业务成功。

## 文件组织和发现

每个平台使用一个目录，例如以下布局。

```text
example/
  example_checkin.js
  lib/
    client.js
tests/
  example.test.mjs
```

- 使用 `export async function run(ctx)` 声明入口。同步函数也可以使用 `export function run(ctx)`。订阅器按源码文本查找这两种形式，避免在辅助文件的注释中写出完整入口声明。
- 使用入口目录内以 `./` 开头、包含 `.js` 扩展名的相对路径导入辅助文件，避免目录链接和上级目录引用，例如 `import { query } from "./lib/client.js"`。辅助模块使用 `.js`，测试文件使用 `.mjs`，避免订阅时把测试文件同步到设备。
- 本地把平台目录复制到宿主 `plugins/` 下，任务里填写 `example/example_checkin`。通过本仓库订阅安装时，填写 `checkin-hub-rs-plugins/example/example_checkin`。插件名不含扩展名。使用 `plugin list` 核对实际名称。
- 宿主递归扫描文件，读取前 35 行内的元数据。脚本名和存储空间来自实际相对路径。重命名文件时要考虑历史任务和缓存迁移。

## 网络域名声明

每个 JavaScript 文件的前 35 行声明 `// @domains`，多个域名用逗号分隔。使用实际请求目标的精确域名，保留入口通过辅助模块发起请求所需的域名。辅助模块也应声明其网络调用需要的域名。不发起网络请求的文件写 `// @domains none`。

域名声明只填写主机名。`*.smzdm.com` 匹配任意深度的子域名，不包含裸域 `smzdm.com`。动态 URL 和重定向的目标也必须符合域名限制。请让 HTTP 客户端自行从 URL 生成 `Host` 请求头。

## 一个可离线测试的入口

下面的域名与业务状态码仅用于说明。接入实际平台前，应对照授权接口的文档和脱敏响应核对业务码。不要向示例域名发送真实凭证。

```javascript
// @name    example_checkin
// @title   示例平台每日签到
// @cron    0 8 * * *
// @fields  EXAMPLE_TOKEN
// @domains example.invalid
// @url     https://example.invalid/
// @guide   在服务的个人设置中创建仅用于签到的令牌。

export async function run(ctx) {
  const token = ctx.account.token || ctx.env.EXAMPLE_TOKEN;
  if (!token) return { ok: false, summary: "缺少 EXAMPLE_TOKEN" };
  try {
    const response = await ctx.http.post(
      "https://example.invalid/api/checkin",
      {},
      { headers: { Authorization: "Bearer " + token }, timeout_ms: 10000 }
    );
    if (response.status === 401) return { ok: false, summary: "凭证已失效" };
    if (!response.ok) return { ok: false, summary: "签到请求失败 HTTP " + response.status };
    const data = response.json();
    if (data?.code === "ALREADY_DONE") return { ok: true, summary: "今天已签到" };
    if (data?.code !== "SIGNED") return { ok: false, summary: "服务未确认签到" };
    return { ok: true, summary: "签到成功" };
  } catch {
    return { ok: false, summary: "网络或响应解析异常，请核对平台记录" };
  }
}
```

必须返回对象，其中 `ok` 是布尔值，`summary` 是字符串，`details` 为可选字符串。宿主会将摘要和详情写入日志并可能转发到通知服务。不要在返回值、异常和日志里输出原始响应、请求头、Cookie、令牌或带敏感参数的网址。

## 宿主接口

| 接口 | 行为 |
| --- | --- |
| `ctx.account` | 配置文件中的当前账号对象，`remark` 用于显示账号名称 |
| `ctx.env` | 前 35 行 `@fields` 声明的已启用全局变量，以及匹配的任务级环境变量。后者优先 |
| `ctx.http.get(url, opts)` | 返回 Promise。请求选项包括 `headers`、`timeout_ms` |
| `ctx.http.post(url, body, opts)` | 对象自动序列化为 JSON。表单请传入编码后的字符串并设置 Content-Type |
| `ctx.http.request(opts)` | 指定 `url`、`method`、字符串 `body` 和可选请求设置 |
| `ctx.store.get(key)` | 读取字符串。缺失或空串返回 null |
| `ctx.store.set(key, value)`、`delete(key)` | 写入字符串或删除。对象请自行 JSON 序列化 |
| `ctx.crypto` | `md5`、`sha256`、`hmacSha256(key, data)`、`base64Encode`、`base64Decode`、`urlEncode`、`urlDecode` |
| `ctx.log.info/warn/error` | 输出脱敏后的诊断信息 |
| `await ctx.sleep(ms)` | 异步等待，占用当前任务执行时间 |

HTTP 响应的 `ok` 只表示 HTTP 2xx。`status` 是数字，`headers` 是字符串映射，`text` 是字符串属性，`json()` 同步解析正文，可能抛出异常。每个宿主账号使用独立的 HTTP 客户端和 Cookie 存储。同一次调用中自行遍历多个账号会共享客户端。

## 本机授权与隐私

从 0.3.0 开始，部署方可以用 `[global]` 下的 `plugin_env` 按实际入口路径限制全局变量。变量需要同时出现在脚本的 `@fields` 和本机许可清单中。若安装后读取不到凭证，请核对 `plugin list` 中的完整名称，并让部署管理员确认授权。不要要求用户将凭证粘贴到代码或日志中。

设置 `plugin_env` 或启用 `lock_plugins` 后，面板不能在线改写、删除脚本或同步订阅。管理员需在主机上审核和更新入口及所有依赖文件。

宿主加密保存插件 KV 的值，键名及插件路径仍然可见。请勿把真实凭证用作键名、任务名、脚本名或备注。日志的自动过滤只提供额外保护，请让插件仅返回必要的状态和脱敏统计。

## 多账号、缓存和可靠性

1. 推荐通过 TOML 的 `accounts` 为每个账号设置独立字段和稳定的非敏感 ID。宿主顺序调用入口，一个账号失败后继续下一个。账号列表为空时宿主仍会传入一个空对象并调用一次。
2. 使用面板环境变量时，同名值会以 `&` 拼接。插件自行拆分并汇总结果。含有 `&` 的完整 URL、表单或 cURL 不适合直接按字符拆分。明确说明支持的格式，过滤空值，零有效账号应报告失败。
3. 缓存按插件路径共享。用稳定 ID 构造键，例如 `v1:account-id:last-date`。不要使用账号数组下标。刷新凭证时先确认服务返回了有效的新值，再更新缓存。不得把缓存文件提交到 Git。
4. 将已签到、成功、凭证失效、无法确认、部分失败分开处理。对多步骤任务逐项核对回执。部分失败时返回 `ok: false` 并在详情里列出需要处理的步骤。遇到网络超时先查询服务端结果，避免重复发起领奖、抽奖等写操作。
5. 每个 QuickJS 运行时堆上限 4 MiB、栈上限 256 KiB，单个 HTTP 响应解压后最多 1 MiB。避免同时缓存多个响应、无界循环和大量并发请求。默认任务超时 60 秒，宿主按账号计时。通过环境变量自行遍历的全部账号共享一次超时预算。
6. 只使用授权的服务和账号。声明的变量由插件源码决定，不能替代来源审核。脚本没有完整 Node.js 或浏览器环境，勿依赖 DOM、Node 内建模块或未提供的全局函数。

## 提交前自测

将入口保存为 `example/example_checkin.js`，在本仓库根目录用 Node.js 22.12 或更新版本执行以下离线测试。

```bash
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { run } from "./example/example_checkin.js";
for (const [status, code, expected] of [
  [200, "SIGNED", true], [200, "ALREADY_DONE", true],
  [200, "DENIED", false], [401, "SIGNED", false], [500, "SIGNED", false]
]) {
  const result = await run({
    account: {}, env: { EXAMPLE_TOKEN: "fixture" },
    http: { post: async () => ({ status, ok: status === 200, json: () => ({ code }) }) }
  });
  assert.equal(result.ok, expected);
  assert.equal(typeof result.summary, "string");
  assert.ok(!JSON.stringify(result).includes("fixture"));
}
JS
node --test tests/*.mjs
```

随后在宿主的临时数据目录验证模块加载、缺少凭证、账号顺序变化和重启后的缓存。首次创建数据库时才会从配置文件导入任务，调整示例后使用新的临时目录。提交时更新 README 的平台、变量和配置说明，附上脱敏测试数据及可复现的测试命令。
