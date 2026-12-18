// @name    aliyunpan_checkin
// @title   阿里云盘-每日签到
// @cron    25 8 * * *
// @fields  ALIYUNPAN_REFRESH_TOKEN
// @url     https://www.alipan.com/
// @guide   登录自己的阿里云盘账号后，在该站点的开发者工具中使用已审核的代码复制 refresh_token。也可在 Application 的 Local Storage 中查看 token。
// @snippet (() => { if (location.origin !== 'https://www.alipan.com') throw new Error('请在 https://www.alipan.com 运行'); const token = JSON.parse(localStorage.getItem('token') || 'null')?.refresh_token; if (typeof token !== 'string' || !token) throw new Error('请先登录阿里云盘'); copy(token); })();

export async function run(ctx) {
  const raw = (ctx.account.refresh_token || ctx.env.ALIYUNPAN_REFRESH_TOKEN || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 ALIYUNPAN_REFRESH_TOKEN" };
  const tokens = raw.split(/&|\n/).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  let okCount = 0;

  for (let i = 0; i < tokens.length; i++) {
    const storeKey = `rt_v2_${ctx.crypto.sha256(tokens[i])}`;
    const rt = ctx.store.get(storeKey) || tokens[i];
    const tokenResp = await ctx.http.post(
      "https://auth.aliyundrive.com/v2/account/token",
      { grant_type: "refresh_token", refresh_token: rt }
    );
    const tj = tokenResp.json();
    if (!tj.access_token) {
      lines.push(`账号#${i + 1}: 刷新 token 失败 (${tj.message || "请更新 refresh_token"})`);
      continue;
    }
    if (tj.refresh_token) ctx.store.set(storeKey, tj.refresh_token);

    const headers = { Authorization: `Bearer ${tj.access_token}` };
    const signResp = await ctx.http.post(
      "https://member.aliyundrive.com/v1/activity/sign_in_list?_rx-s=mobile",
      { isReward: false },
      { headers }
    );
    const sj = signResp.json();
    if (!sj.success) {
      lines.push(`账号#${i + 1}: 签到失败 (${sj.message || "unknown"})`);
      continue;
    }
    const day = sj.result?.signInCount || 1;
    const reward = await ctx.http.post(
      "https://member.aliyundrive.com/v1/activity/sign_in_reward?_rx-s=mobile",
      { signInDay: day },
      { headers }
    );
    if (!reward.ok || !reward.json()?.success) {
      lines.push(`账号#${i + 1}: 签到成功，领奖未确认`);
      continue;
    }
    okCount++;
    lines.push(`账号#${i + 1}: 签到成功，本月累计 ${day} 天`);
  }
  return { ok: okCount === tokens.length, summary: `阿里云盘签到 (${okCount}/${tokens.length})`, details: lines.join("\n") };
}
