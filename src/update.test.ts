import assert from "node:assert/strict";
import { test } from "node:test";
import { bullets, newer } from "./version.ts";

test("compares versions by number, not by letter", () => {
  for (const [a, b] of [["1.10.0", "1.9.9"], ["v2.0.0", "1.9.9"], ["1.2.1", "1.2.0"], ["1.3", "1.2.9"]]) {
    assert.equal(newer(a!, b!), true, `${a} > ${b}`);
    assert.equal(newer(b!, a!), false, `${b} < ${a}`);
  }
  assert.equal(newer("1.2.0", "v1.2.0"), false);
  assert.equal(newer("junk", "1.2.0"), false);
});
test("keeps only the bullet points", () => {
  assert.deepEqual(bullets("## 1.2.0\n\n- One <b>\n* Two\ntext\n"), ["One <b>", "Two"]);
  assert.deepEqual(bullets(""), []);
});
