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
  ["云盘", drive, [{access_token: "demo"}, {success: true}], {success: true}],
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
