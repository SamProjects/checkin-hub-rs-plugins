// @name    bilibili_checkin
// @title   Bilibili-每日签到与漫画签到
// @cron    30 8 * * *
// @fields  BILIBILI_COOKIE
// @domains api.bilibili.com, manga.bilibili.com
// @url     https://www.bilibili.com/
// @guide   登录后按 F12 -> Network 刷新页面，复制 api.bilibili.com 请求头里的完整 Cookie（需含 SESSDATA，建议用 Cookie-Editor 导出）。

export async function run(ctx) {
  const raw = (ctx.account.cookie || ctx.env.BILIBILI_COOKIE || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 BILIBILI_COOKIE" };
  const cookies = raw.split(/&|\n/).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  let okCount = 0;

  for (let i = 0; i < cookies.length; i++) {
    const headers = {
      Cookie: cookies[i],
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Referer: "https://www.bilibili.com/",
    };
    const navResp = await ctx.http.get("https://api.bilibili.com/x/web-interface/nav", { headers });
    const nav = navResp.json();
    if (nav.code !== 0 || !nav.data?.isLogin) {
      lines.push(`账号#${i + 1}: Cookie 已失效`);
      continue;
    }
    const uname = nav.data.uname;
    const coin = nav.data.money;
    const lv = nav.data.level_info?.current_level;

    // 漫画签到
    let mangaMsg = "网络异常";
    try {
      const mResp = await ctx.http.post(
        "https://manga.bilibili.com/twirp/activity.v1.Activity/ClockIn",
        "platform=android",
        { headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" } }
      );
      const mj = mResp.ok ? mResp.json() : { msg: `HTTP ${mResp.status}` };
      mangaMsg = mj.code === 0 ? "成功" : (mj.msg || "签到失败");
      if (mj.code === 0) okCount++;
    } catch { mangaMsg = "请求或解析失败"; }
    lines.push(`${uname} (Lv.${lv} | 硬币 ${coin}): 每日登录+漫画签到(${mangaMsg})`);
  }
  return { ok: okCount === cookies.length, summary: `Bilibili 签到 (${okCount}/${cookies.length})`, details: lines.join("\n") };
}
