// @name    enshan_checkin
// @title   恩山无线论坛-每日签到
// @cron    15 8 * * *
// @fields  ENSHAN_COOKIE

export async function run(ctx) {
  const raw = (ctx.account.cookie || ctx.env.ENSHAN_COOKIE || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 ENSHAN_COOKIE" };
  const cookies = raw.split(/&|\n/).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  let okCount = 0;

  for (let i = 0; i < cookies.length; i++) {
    const resp = await ctx.http.get(
      "https://www.right.com.cn/forum/home.php?mod=spacecp&ac=credit&showcredit=1",
      {
        headers: {
          Cookie: cookies[i],
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Referer: "https://www.right.com.cn/forum/",
        },
      }
    );
    const html = resp.text || "";
    const coin = (html.match(/恩山币:\s*<\/em>([^<]+)/) || [])[1]?.trim();
    const score = (html.match(/积分:\s*<\/em>([^<]+)/) || [])[1]?.trim();
    if (coin || score) {
      okCount++;
      lines.push(`账号#${i + 1}: 签到成功 | 恩山币: ${coin || "-"} | 积分: ${score || "-"}`);
    } else {
      lines.push(`账号#${i + 1}: Cookie 可能已失效 (HTTP ${resp.status})`);
    }
  }
  return { ok: okCount === cookies.length, summary: `恩山签到 (${okCount}/${cookies.length})`, details: lines.join("\n") };
}
