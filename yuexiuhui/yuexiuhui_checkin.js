// @name    yuexiuhui_checkin
// @title   越秀会-每日签到
// @cron    30 8 * * *
// @fields  YUEXIUHUI_CURL
// @domains enjoy-club-app-api.yuexiuproperty.cn
// @url     https://www.yuexiu.com/
// @guide   抓包越秀会签到请求并 Copy as cURL，直接粘贴完整 curl 命令；可在前面加「备注::」区分账号，如 SamGor::curl 'https://...'。

/**
 * 解析抓包复制的 curl 命令，提取 URL / Method / Headers / Body
 */
function parseCurlCommand(curlCmd) {
  const cleaned = curlCmd.replace(/\\\r?\n/g, " ").trim();
  const cfg = { method: "GET", url: "", headers: {}, body: null };

  const urlMatch = cleaned.match(/curl\s+(?:-X\s+\w+\s+)?['"]?(https?:\/\/[^\s'"]+)['"]?/i);
  if (urlMatch) cfg.url = urlMatch[1];

  const methodMatch = cleaned.match(/-X\s+['"]?(\w+)['"]?/i);
  if (methodMatch) cfg.method = methodMatch[1].toUpperCase();

  const headerRegex = /-H\s+(['"])((?:\\.|(?!\1).)*)\1/g;
  let m;
  while ((m = headerRegex.exec(cleaned)) !== null) {
    const line = m[2];
    const idx = line.indexOf(":");
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (k && k.toLowerCase() !== "host") cfg.headers[k] = v;
    }
  }

  const bodyMatch =
    cleaned.match(/(?:-d|--data|--data-raw|--data-binary)\s+'([^']*)'/) ||
    cleaned.match(/(?:-d|--data|--data-raw|--data-binary)\s+"([^"]*)"/);
  if (bodyMatch) {
    cfg.body = bodyMatch[1];
    if (!methodMatch) cfg.method = "POST";
  }

  if (!cfg.url) throw new Error("无法从 curl 命令中解析 URL");
  return cfg;
}

/**
 * 解析环境变量 YUEXIUHUI_CURL：
 * - 支持多账号（换行或 ### 分隔，或多个同名环境变量）
 * - 支持可选备注前缀：`SamGor::curl 'https://...'`
 */
function getEntries(ctx) {
  const raw = (ctx.account.curl || ctx.env.YUEXIUHUI_CURL || "").trim();
  if (!raw) return [];

  // 如果存在多条以 curl 开头的命令（换行、### 或 &curl 分隔），安全拆分
  const chunks = raw
    .split(/\r?\n|###|(?=&\s*(?:[^:\n]+::)?curl\s)/i)
    .map((s) => s.replace(/^&/, "").trim())
    .filter((s) => s && !s.startsWith("#"));

  return chunks.map((line, idx) => {
    const sep = line.indexOf("::");
    if (sep > 0 && line.slice(sep + 2).trim().toLowerCase().startsWith("curl")) {
      return {
        name: line.slice(0, sep).trim(),
        curl: line.slice(sep + 2).trim(),
      };
    }
    return { name: `账号#${idx + 1}`, curl: line };
  });
}

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function updateFailStreak(ctx, name, ok) {
  const key = `streak:${name}`;
  const today = todayStr();
  let rec = { lastDate: "", failCount: 0 };
  try {
    const saved = ctx.store.get(key);
    if (saved) rec = JSON.parse(saved);
  } catch (_) {}

  if (rec.lastDate === today && ok) {
    rec.failCount = 0;
  } else if (ok) {
    rec.failCount = 0;
    rec.lastDate = today;
  } else if (rec.lastDate !== today) {
    const prev = rec.lastDate ? new Date(rec.lastDate) : null;
    const cur = new Date(today);
    const diffDays = prev ? Math.round((cur - prev) / 86400000) : 0;
    rec.failCount = diffDays === 1 ? rec.failCount + 1 : 1;
    rec.lastDate = today;
  }
  ctx.store.set(key, JSON.stringify(rec));
  return rec.failCount;
}

export async function run(ctx) {
  const entries = getEntries(ctx);
  if (!entries.length) {
    return {
      ok: false,
      summary: "缺少环境变量 YUEXIUHUI_CURL（请填入抓包复制的 curl 命令）",
    };
  }

  const lines = [];
  let okCount = 0;

  for (const item of entries) {
    try {
      const req = parseCurlCommand(item.curl);
      ctx.log.info(`[${item.name}] 发起越秀会签到请求...`);
      const resp = await ctx.http.request({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: req.body,
      });

      const text = resp.text || "";
      if (text.includes("签到成功")) {
        okCount++;
        updateFailStreak(ctx, item.name, true);
        lines.push(`${item.name}: 签到成功`);
      } else if (text.includes("已经签到过")) {
        okCount++;
        updateFailStreak(ctx, item.name, true);
        lines.push(`${item.name}: 今日已签到过`);
      } else {
        const streak = updateFailStreak(ctx, item.name, false);
        const warn = streak >= 2 ? ` [警告: 已连续 ${streak} 天失败]` : "";
        const snippet = text.slice(0, 160).replace(/\s+/g, " ");
        lines.push(`${item.name}: 签到失败${warn} (HTTP ${resp.status}) ${snippet}`);
      }
    } catch (err) {
      const streak = updateFailStreak(ctx, item.name, false);
      const warn = streak >= 2 ? ` [警告: 已连续 ${streak} 天失败]` : "";
      lines.push(`${item.name}: 请求异常${warn} - ${err.message || err}`);
    }
  }

  return {
    ok: okCount === entries.length,
    summary: `越秀会签到完成 (${okCount}/${entries.length})`,
    details: lines.join("\n"),
  };
}
