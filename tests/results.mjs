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
      return response({success: true, result: {signInCount: attempts.length + 3}});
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
    "账号#1: 签到成功，本月累计 3 天，领奖未确认 (HTTP 409)",
    "账号#2: 签到成功，本月累计 4 天，领奖未确认 (HTTP 200)",
    "账号#3: 签到成功，本月累计 5 天，领奖未确认"
  ]);
});

for (const success of [true, false]) {
  test("云盘领奖业务回执 " + success, async () => {
    const result = await drive(context(
      response({access_token: "mock"}),
      response({success: true}),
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
    response({success: true}),
    response({success: true})
  );
  ctx.account.refresh_token = "a&b";
  const result = await drive(ctx);
  assert.equal(result.ok, false);
  assert.equal(result.summary, "阿里云盘签到 (1/2)");
  assert.match(result.details, /账号#1: 签到失败 \(HTTP 500\)/);
});
