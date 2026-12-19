import test from "node:test";
import assert from "node:assert/strict";
import { run as tieba } from "../tieba/tieba_checkin.js";
import { run as bili } from "../bilibili/bilibili_checkin.js";
import { run as drive } from "../aliyunpan/aliyunpan_checkin.js";
import { run as reward } from "../smzdm/smzdm_reward.js";
import { run as lottery } from "../smzdm/smzdm_lottery.js";

const response = (data, status = 200) => ({
  ok: status === 200, status, json: () => data, text: JSON.stringify(data)
});
const failure = response({code: 500}, 500);
function context(...results) {
  const next = async () => {
    assert.ok(results.length, "unexpected HTTP call");
    return results.shift();
  };
  return {
    account: {cookie: "demo", bduss: "demo", refresh_token: "demo"},
    env: {}, crypto: {md5: () => "mock", sha256: s => "mock-" + s},
    http: {get: next, post: next}, sleep: async () => {},
    store: new Map()
  };
}

for (const [label, run, setup, success] of [
  ["贴吧", tieba, [{is_login: true}, {data: {like_forum: [{forum_name: "demo"}]}}], {error_code: "0"}],
  ["漫画", bili, [{code: 0, data: {isLogin: true}}], {code: 0}],
]) {
  for (const [expected, last] of [[false, failure], [true, response(success)]]) {
    test(label + " 回执 " + expected, async () => {
      const result = await run(context(...setup.map(v => response(v)), last));
      assert.equal(result.ok, expected);
    });
  }
}
for (const [name, run] of [["奖励", reward], ["抽奖", lottery]]) {
  test("什么值得买请求失败 " + name, async () => {
    assert.equal((await run(context(failure))).ok, false);
  });
}

test("更换账号顺序后刷新凭证仍与原账号绑定", async () => {
  const ctx = context();
  const used = [];
  ctx.http.post = async (_, data) => {
    if (data.refresh_token) {
      used.push(data.refresh_token);
      return response({access_token:"demo", refresh_token:data.refresh_token+"-new"});
    }
    return response({success:true});
  };
  ctx.account.refresh_token = "a&b";
  await drive(ctx);
  ctx.account.refresh_token = "b&a";
  await drive(ctx);
  assert.deepEqual(used, ["a", "b", "b-new", "a-new"]);
});

test("云盘三账号签到成功，分别保留领奖异常诊断", async () => {
  const malformed = {
    ok: true,
    status: 200,
    json() { throw new Error("private-response"); }
  };
  const ctx = context();
  ctx.account.refresh_token = "a&b&c";
  const attempts = [];
  const rewards = [
    response({ success: true, message: "private-response" }, 409),
    malformed,
    new Error("private-request")
  ];
  ctx.http.post = async (url, data) => {
    if (url.endsWith("/token")) return response({access_token: data.refresh_token});
    if (url.includes("/sign_in_list")) {
      return signedResponse(attempts.length + 3, attempts.length + 3);
    }
    assert.match(url, /sign_in_reward/);
    attempts.push(data.signInDay);
    const rewardResponse = rewards.shift();
    if (rewardResponse instanceof Error) throw rewardResponse;
    return rewardResponse;
  };
  const result = await drive(ctx);
  assert.deepEqual(attempts, [3, 4, 5]);
  assert.equal(result.ok, true);
  assert.equal(result.summary, "阿里云盘签到 (3/3)");
  assert.deepEqual(result.details.split("\n"), [
    "账号#1: 签到成功，本月累计 3 天，第 3 天领奖未确认 (HTTP 409)",
    "账号#2: 签到成功，本月累计 4 天，第 4 天领奖未确认 (HTTP 200)",
    "账号#3: 签到成功，本月累计 5 天，第 5 天领奖未确认"
  ]);
});

for (const success of [true, false]) {
  test("云盘领奖业务回执 " + success, async () => {
    const result = await drive(context(
      response({access_token: "mock"}),
      signedResponse(1, 1),
      response({success, message: "private-response"})
    ));
    assert.equal(result.ok, true);
    assert.equal(result.summary, "阿里云盘签到 (1/1)");
    assert.equal(result.details.includes("领奖未确认"), !success);
    assert.doesNotMatch(result.details, /private-response/);
  });
}

test("云盘仅统计确认签到的账号", async () => {
  const ctx = context(
    response({access_token: "mock"}),
    response({success: true}, 500),
    response({access_token: "mock"}),
    signedResponse(1, 1),
    response({success: true})
  );
  ctx.account.refresh_token = "a&b";
  const result = await drive(ctx);
  assert.equal(result.ok, false);
  assert.equal(result.summary, "阿里云盘签到 (1/2)");
  assert.match(result.details, /账号#1: 签到失败 \(HTTP 500\)/);
});

function signedResponse(signInCount, day) {
  return response({success: true, result: {
    signInCount, signInLogs: [{day, status: "normal", isReward: false}]
  }});
}

test("云盘使用未领取记录的 day 领奖，单日失败后继续", async () => {
  const ctx = context();
  const claims = [];
  ctx.http.post = async (url, data, options) => {
    if (url.endsWith("/token")) return response({access_token: "mock"});
    if (url.includes("/sign_in_list")) {
      assert.deepEqual(data, {isReward: false});
      return response({success: true, result: {
        signInCount: 3,
        signInLogs: [
          {day: 2, status: "miss", isReward: false},
          {day: 4, status: "normal", isReward: true},
          {day: 5, status: "normal", isReward: false},
          {day: 8, status: "normal", isReward: false},
          {day: 8, status: "normal", isReward: false},
          {day: 9, status: "normal"}
        ]
      }});
    }
    assert.equal(url, "https://member.aliyundrive.com/v1/activity/sign_in_reward");
    assert.equal(options.headers.Authorization, "Bearer mock");
    claims.push(data);
    return data.signInDay === 5
      ? response({success: false, result: {name: "private-response"}})
      : response({result: {notice: "private-response"}});
  };
  const result = await drive(ctx);
  assert.deepEqual(claims, [{signInDay: 5}, {signInDay: 8}]);
  assert.equal(result.ok, true);
  assert.match(result.details, /第 5 天领奖未确认 \(HTTP 200\)/);
  assert.match(result.details, /第 8 天领奖成功/);
  assert.match(result.details, /签到记录缺少领取状态或有效天数/);
  assert.doesNotMatch(result.details, /private-response/);
});

test("云盘缺少签到记录时提示领奖未确认", async () => {
  const ctx = context();
  let requests = 0;
  ctx.http.post = async () => ++requests === 1
    ? response({access_token: "mock"})
    : response({success: true, result: {signInCount: 3}});
  const result = await drive(ctx);
  assert.equal(requests, 2);
  assert.equal(result.ok, true);
  assert.match(result.details, /领奖未确认（缺少签到记录）/);
});

test("云盘每个账号遇到领奖 403 即停止该账号领奖", async () => {
  const ctx = context();
  ctx.account.refresh_token = "a&b&c";
  const attempts = [];
  const sign = response({success: true, result: {
    signInCount: 2,
    signInLogs: [
      {day: 7, status: "normal", isReward: false},
      {day: 8, status: "normal", isReward: false}
    ]
  }});
  ctx.http.post = async (url, data, options) => {
    if (url.endsWith("/token")) return response({access_token: data.refresh_token});
    if (url.includes("/sign_in_list")) return sign;
    attempts.push([options.headers.Authorization, data.signInDay]);
    switch (options.headers.Authorization) {
      case "Bearer a":
        return response({code: "InvalidDeviceSign", message: "private-message"}, 403);
      case "Bearer b":
        return response({code: "private-code", message: "private-message"}, 403);
      default:
        return {ok: false, status: 403, json() { throw new Error("private-html"); }};
    }
  };
  const result = await drive(ctx);
  assert.deepEqual(attempts, [["Bearer a", 7], ["Bearer b", 7], ["Bearer c", 7]]);
  assert.equal(result.ok, false);
  assert.equal(result.summary, "阿里云盘签到 (3/3)，领奖被拒 3 个账号");
  assert.match(result.details, /账号#1.*HTTP 403.*设备签名无效/);
  assert.match(result.details, /账号#2.*HTTP 403.*官方 App/);
  assert.match(result.details, /账号#3.*HTTP 403.*官方 App/);
  assert.equal(result.details.match(/设备签名无效/g)?.length, 1);
  assert.doesNotMatch(result.details, /private-|第 8 天/);
});

for (const [receipt, status, hint] of [
  [{code: "AccessDenied", message: "private-message"}, 403, "服务拒绝访问"],
  [{code: "InternalError", message: "容量超限领取失败，private-message"}, 400, "容量超限"],
  [{code: "InternalError", message: "private-message"}, 403, ""]
]) {
  test(`云盘领奖诊断 ${status} ${hint || "未知原因"}`, async () => {
    const result = await drive(context(
      response({access_token: "mock"}), signedResponse(1, 1), response(receipt, status)
    ));
    assert.match(result.details, new RegExp(`HTTP ${status}`));
    assert.equal(result.details.includes("容量超限"), hint === "容量超限");
    assert.equal(result.details.includes("服务拒绝访问"), hint === "服务拒绝访问");
    assert.doesNotMatch(result.details, /private-message|InternalError|AccessDenied/);
  });
}

test("越秀会忽略抓包中的 Host，保留签到 URL 和凭证头", async () => {
  const { run } = await import("../yuexiuhui/yuexiuhui_checkin.js");
  const url = "https://enjoy-club-app-api.yuexiuproperty.cn/api/cregistration/sign/signIn";
  const ctx = context();
  ctx.account.curl = `curl '${url}' -H 'hOsT: ignored.invalid' -H 'jwt: mock' -d '{}'`;
  ctx.log = {info() {}};
  ctx.http.request = async (req) => {
    assert.equal(req.url, url);
    assert.equal(req.method, "POST");
    assert.deepEqual(req.headers, {jwt: "mock"});
    return {status: 200, text: "签到成功"};
  };
  assert.equal((await run(ctx)).ok, true);
});
