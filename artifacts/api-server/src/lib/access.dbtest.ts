import { after, test } from "node:test";
import assert from "node:assert/strict";
import { accessTable, db, pool } from "@workspace/db";
import { isIn } from "../middlewares/requireUser";

after(() => pool.end());

test("only people who were let in get an answer", async () => {
  assert.equal(await isIn("user_new"), false);
  await db.insert(accessTable).values([{ userId: "user_waits" }, { userId: "user_in", letInAt: new Date() }]);
  assert.deepEqual([await isIn("user_waits"), await isIn("user_in")], [false, true]);
  await db.update(accessTable).set({ letInAt: new Date() });
  assert.equal(await isIn("user_waits"), true); // the door opens at once
});
