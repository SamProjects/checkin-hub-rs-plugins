// @name    v2ex_checkin
// @title   V2EX-每日登录奖励
// @cron    40 8 * * *
// @fields  V2EX_COOKIE
// @domains www.v2ex.com
// @url     https://www.v2ex.com/mission/daily
// @guide   登录后按 F12 -> Network 刷新页面，复制请求头中的完整 Cookie（需含 A2 字段，建议用 Cookie-Editor 导出）。

export async function run(ctx) {
  const raw = (ctx.account.cookie || ctx.env.V2EX_COOKIE || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 V2EX_COOKIE" };
  const cookies = raw.split(/&|\n/).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  let okCount = 0;

  for (let i = 0; i < cookies.length; i++) {
    const headers = {
      Cookie: cookies[i],
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Referer: "https://www.v2ex.com/mission/daily",
    };
    const page = await ctx.http.get("https://www.v2ex.com/mission/daily", { headers });
    const html = page.text || "";
    if (html.includes("每日登录奖励已领取")) {
      okCount++;
      lines.push(`账号#${i + 1}: 今日已领取登录奖励`);
      continue;
    }
    const m = html.match(/\/mission\/daily\/redeem\?once=(\d+)/);
    if (!m) {
      lines.push(`账号#${i + 1}: 未找到签到链接，Cookie 可能已失效`);
      continue;
    }
    const redeem = await ctx.http.get(`https://www.v2ex.com/mission/daily/redeem?once=${m[1]}`, { headers });
    if ((redeem.text || "").includes("已成功领取") || (redeem.text || "").includes("每日登录奖励已领取")) {
      okCount++;
      lines.push(`账号#${i + 1}: 每日登录奖励领取成功`);
    } else {
      lines.push(`账号#${i + 1}: 领取失败 (HTTP ${redeem.status})`);
    }
  }
  return { ok: okCount === cookies.length, summary: `V2EX 签到 (${okCount}/${cookies.length})`, details: lines.join("\n") };
}
