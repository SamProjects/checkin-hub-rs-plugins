// @name    tieba_checkin
// @title   百度贴吧-一键签到
// @cron    35 8 * * *
// @fields  TIEBA_BDUSS
// @domains tieba.baidu.com, c.tieba.baidu.com
// @url     https://tieba.baidu.com/
// @guide   登录后按 F12 -> Application -> Cookies -> tieba.baidu.com，复制 BDUSS 的值填入 TIEBA_BDUSS。

export async function run(ctx) {
  const raw = (ctx.account.bduss || ctx.env.TIEBA_BDUSS || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 TIEBA_BDUSS" };
  const accounts = raw.split(/&|\n/).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  let okCount = 0;

  for (let i = 0; i < accounts.length; i++) {
    const cookie = accounts[i].includes("BDUSS=") ? accounts[i] : `BDUSS=${accounts[i]}`;
    const headers = { Cookie: cookie, "User-Agent": "Mozilla/5.0" };
    const tbsResp = await ctx.http.get("https://tieba.baidu.com/dc/common/tbs", { headers });
    const tbsJson = tbsResp.json();
    if (!tbsJson.is_login) {
      lines.push(`账号#${i + 1}: BDUSS 已失效`);
      continue;
    }
    const tbs = tbsJson.tbs;
    const likeResp = await ctx.http.get("https://tieba.baidu.com/mo/q/newmoindex", { headers });
    const forums = likeResp.ok && likeResp.json()?.data?.like_forum;
    if (!Array.isArray(forums)) {
      lines.push(`账号#${i + 1}: 关注列表获取失败`);
      continue;
    }
    let signed = 0;
    for (const f of forums) {
      if (f.is_sign === 1) { signed++; continue; }
      const kw = f.forum_name;
      const sign = ctx.crypto.md5(`kw=${kw}tbs=${tbs}tiebaclient!!!`);
      const response = await ctx.http.post(
        "https://c.tieba.baidu.com/c/c/forum/sign",
        `kw=${encodeURIComponent(kw)}&tbs=${tbs}&sign=${sign}`,
        { headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" } }
      );
      if (response.ok && ["0", 0].includes(response.json()?.error_code)) signed++;
      await ctx.sleep(300);
    }
    if (signed === forums.length) okCount++;
    lines.push(`账号#${i + 1}: 共关注 ${forums.length} 个吧，已签到 ${signed} 个`);
  }
  return { ok: okCount === accounts.length, summary: `百度贴吧签到 (${okCount}/${accounts.length})`, details: lines.join("\n") };
}
