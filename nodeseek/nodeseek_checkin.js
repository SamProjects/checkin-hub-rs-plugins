// @name    nodeseek_checkin
// @title   NodeSeek-每日签到
// @cron    45 8 * * *
// @fields  NODESEEK_COOKIE
// @domains www.nodeseek.com
// @url     https://www.nodeseek.com/board
// @guide   登录后按 F12 -> Network 刷新页面，复制 www.nodeseek.com 请求头中的完整 Cookie（需含 session 字段）。

export async function run(ctx) {
  const raw = (ctx.account.cookie || ctx.env.NODESEEK_COOKIE || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 NODESEEK_COOKIE" };
  const cookies = raw.split(/&|\n/).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  let okCount = 0;

  for (let i = 0; i < cookies.length; i++) {
    const resp = await ctx.http.post(
      "https://www.nodeseek.com/api/attendance?random=true",
      {},
      {
        headers: {
          Cookie: cookies[i],
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Origin: "https://www.nodeseek.com",
          Referer: "https://www.nodeseek.com/board",
        },
      }
    );
    const j = resp.json();
    if (j.success || (j.message && j.message.includes("已完成"))) {
      okCount++;
      lines.push(`账号#${i + 1}: ${j.message || "签到成功"}`);
    } else {
      lines.push(`账号#${i + 1}: ${j.message || `签到失败 (HTTP ${resp.status})`}`);
    }
  }
  return { ok: okCount === cookies.length, summary: `NodeSeek 签到 (${okCount}/${cookies.length})`, details: lines.join("\n") };
}
