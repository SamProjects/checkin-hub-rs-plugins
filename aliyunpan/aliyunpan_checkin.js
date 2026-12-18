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
    const account = `账号#${i + 1}`;
    let stage = "刷新 token";
    let status = "";
    let headers;
    let signResult;
    try {
      const storeKey = `rt_v2_${ctx.crypto.sha256(tokens[i])}`;
      const rt = ctx.store.get(storeKey) || tokens[i];
      const tokenResp = await ctx.http.post(
        "https://auth.aliyundrive.com/v2/account/token",
        { grant_type: "refresh_token", refresh_token: rt }
      );
      status = ` (HTTP ${tokenResp.status})`;
      const tj = tokenResp.ok ? tokenResp.json() : null;
      if (!tj?.access_token) {
        lines.push(`${account}: 刷新 token 失败${status}`);
        continue;
      }
      if (tj.refresh_token) ctx.store.set(storeKey, tj.refresh_token);

      stage = "签到";
      status = "";
      headers = { Authorization: `Bearer ${tj.access_token}` };
      const signResp = await ctx.http.post(
        "https://member.aliyundrive.com/v1/activity/sign_in_list?_rx-s=mobile",
        { isReward: false },
        { headers }
      );
      status = ` (HTTP ${signResp.status})`;
      const sj = signResp.ok ? signResp.json() : null;
      if (!sj?.success) {
        lines.push(`${account}: 签到失败${status}`);
        continue;
      }
      signResult = sj.result;
    } catch {
      lines.push(`${account}: ${stage}异常${status}`);
      continue;
    }

    okCount++;
    const count = signResult?.signInCount;
    const signed = Number.isInteger(count) && count >= 0
      ? `${account}: 签到成功，本月累计 ${count} 天`
      : `${account}: 签到成功`;
    const logs = signResult?.signInLogs;
    if (!Array.isArray(logs) || !logs.length) {
      lines.push(`${signed}，领奖未确认（缺少签到记录）`);
      continue;
    }

    const rewards = [];
    const attemptedDays = new Set();
    for (const log of logs) {
      if (log?.status !== "normal" || log.isReward === true) continue;
      const day = log.day;
      if (log.isReward !== false || !Number.isInteger(day) || day < 1) {
        rewards.push("领奖未确认（签到记录缺少领取状态或有效天数）");
        continue;
      }
      if (attemptedDays.has(day)) continue;
      attemptedDays.add(day);
      status = "";
      try {
        const reward = await ctx.http.post(
          "https://member.aliyundrive.com/v1/activity/sign_in_reward?_rx-s=mobile",
          { signInDay: day },
          { headers }
        );
        status = ` (HTTP ${reward.status})`;
        const receipt = reward.ok ? reward.json() : null;
        const result = receipt?.result;
        const hasRewardDetails = [result?.name, result?.description, result?.notice].some(
          (value) => typeof value === "string" && value.trim()
        );
        if (receipt?.success === true ||
            (receipt?.success == null && receipt?.code == null && hasRewardDetails)) {
          rewards.push(`第 ${day} 天领奖成功`);
          continue;
        }
      } catch {
        // 领奖异常后继续处理其他签到记录和账号。
      }
      rewards.push(`第 ${day} 天领奖未确认${status}`);
    }
    lines.push([signed, ...rewards].join("，"));
  }
  return { ok: okCount === tokens.length, summary: `阿里云盘签到 (${okCount}/${tokens.length})`, details: lines.join("\n") };
}
