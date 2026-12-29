import test from "node:test";
import assert from "node:assert/strict";
import { someoneSignedIn } from "./signed-in.ts";

test("only a remembered sign-in makes the open pages wait", () => {
  assert.equal(someoneSignedIn(""), false);
  assert.equal(someoneSignedIn("tb_tz=UTC; __client_uat_8Zap-a_=0; __client_uat=0"), false);
  assert.equal(someoneSignedIn("__client_uat=1798534894; tb_tz=UTC"), true);
  assert.equal(someoneSignedIn("tb_tz=UTC; __client_uat_8Zap-a_=1798534894"), true);
  assert.equal(someoneSignedIn("my__client_uat=5"), false);
});
