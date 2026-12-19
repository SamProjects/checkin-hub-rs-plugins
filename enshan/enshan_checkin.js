// @name    enshan_checkin
// @title   恩山无线论坛-每日签到
// @cron    15 8 * * *
// @fields  ENSHAN_COOKIE
// @domains www.right.com.cn
// @url     https://www.right.com.cn/forum/
// @guide   登录后，在开发者工具的 Network 中刷新页面，复制 right.com.cn 请求头中的完整 Cookie。控制台只能复制当前页面可读的 Cookie。
// @snippet (() => { if (location.origin !== 'https://www.right.com.cn') throw new Error('请在 https://www.right.com.cn 运行'); const cookies = document.cookie; if (!cookies) throw new Error('没有可读取的 Cookie，请查看 Network'); copy(cookies); })();

function normalizeCookie(raw) {
  const s = raw.trim();
  if (s.startsWith("[")) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) {
        return arr
          .filter((c) => c && c.name && c.value !== undefined)
          .map((c) => `${c.name}=${c.value}`)
          .join("; ");
      }
    } catch (_) {}
  }
  return s;
}

export async function run(ctx) {
  const raw = (ctx.account.cookie || ctx.env.ENSHAN_COOKIE || "").trim();
  if (!raw) return { ok: false, summary: "缺少环境变量 ENSHAN_COOKIE" };

  // 仅按换行或 ### 拆分多账号，避免截断 Cookie 值中可能包含的 &
  const cookies = raw
    .split(/\r?\n|###/)
    .map(normalizeCookie)
    .filter(Boolean);

  const lines = [];
  let okCount = 0;

  for (let i = 0; i < cookies.length; i++) {
    const resp = await ctx.http.get(
      "https://www.right.com.cn/forum/home.php?mod=spacecp&ac=credit&showcredit=1",
      {
        headers: {
          Cookie: cookies[i],
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "zh-CN,zh;q=0.9",
          Referer: "https://www.right.com.cn/forum/",
        },
      }
    );
    const html = resp.text || "";
    const coin = (html.match(/恩山币[\s:：]*<\/em>\s*([^<\s]+)/) || [])[1]?.trim();
    const score = (html.match(/积分[\s:：]*<\/em>\s*([^<\s]+)/) || [])[1]?.trim();
    const loggedIn = coin || score || html.includes("action=logout") || html.includes("退出");

    if (loggedIn) {
      okCount++;
      lines.push(`账号#${i + 1}: 签到成功 | 恩山币: ${coin || "-"} | 积分: ${score || "-"}`);
    } else {
      const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1]?.trim() || "无标题";
      lines.push(`账号#${i + 1}: Cookie 无效或触发验证 (HTTP ${resp.status}, 页面: ${title})`);
    }
  }
  return {
    ok: okCount === cookies.length,
    summary: `恩山签到 (${okCount}/${cookies.length})`,
    details: lines.join("\n"),
  };
}
