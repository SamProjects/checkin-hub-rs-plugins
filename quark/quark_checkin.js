// @name    quark_checkin
// @title   夸克网盘-每日签到
// @cron    20 8 * * *
// @fields  QUARK_COOKIE
// @domains drive-m.quark.cn
// @url     https://pan.quark.cn/
// @guide   登录后，在开发者工具的 Network 中刷新页面，复制 drive-pc.quark.cn 请求头中的完整 Cookie。控制台只能复制当前页面可读的 Cookie。
// @snippet (() => { if (location.origin !== 'https://pan.quark.cn') throw new Error('请在 https://pan.quark.cn 运行'); const cookies = document.cookie; if (!cookies) throw new Error('没有可读取的 Cookie，请查看 Network'); copy(cookies); })();

export async function run(ctx) {
  const raw = (ctx.account.cookie || ctx.env.QUARK_COOKIE || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 QUARK_COOKIE" };
  const cookies = raw.split(/&|\n/).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  let okCount = 0;

  for (let i = 0; i < cookies.length; i++) {
    const headers = {
      Cookie: cookies[i],
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Referer: "https://pan.quark.cn/",
    };
    const stateResp = await ctx.http.get(
      "https://drive-m.quark.cn/1/clouddrive/capacity/growth/info?pr=ucpro&fr=pc&uc_param_str=",
      { headers }
    );
    if (!stateResp.ok) {
      lines.push(`账号#${i + 1}: 查询失败 HTTP ${stateResp.status}`);
      continue;
    }
    const info = stateResp.json();
    if (info.data?.cap_sign?.sign_daily) {
      okCount++;
      const mb = Math.round((info.data.cap_sign.sign_daily_reward || 0) / 1048576);
      lines.push(`账号#${i + 1}: 今日已签到 (+${mb}MB)`);
      continue;
    }
    const signResp = await ctx.http.post(
      "https://drive-m.quark.cn/1/clouddrive/capacity/growth/sign?pr=ucpro&fr=pc&uc_param_str=",
      { sign_cyclic: true },
      { headers }
    );
    const res = signResp.json();
    if (res.code === 0 || res.status === 200) {
      okCount++;
      const mb = Math.round((res.data?.sign_daily_reward || 0) / 1048576);
      lines.push(`账号#${i + 1}: 签到成功 (+${mb}MB)`);
    } else {
      lines.push(`账号#${i + 1}: ${res.message || "签到失败"}`);
    }
  }
  return { ok: okCount === cookies.length, summary: `夸克网盘签到 (${okCount}/${cookies.length})`, details: lines.join("\n") };
}
