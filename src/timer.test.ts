import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, left, pause, restore, resume, start, worked } from "./timer.ts";

const M = 60_000;
test("counts down by wall clock, even after a long sleep", () => {
  const t = start("focus", 25, 1, "x", 0);
  assert.equal(left(t, 10 * M), 15 * M);
  assert.equal(left(t, 500 * M), 0);
  assert.equal(worked(t, 500 * M), 25);
});
test("paused time does not count", () => {
  let t = pause(start("focus", 25, 1, "x", 0), 5 * M);
  assert.equal(left(t, 60 * M), 20 * M);
  t = resume(t, 60 * M);
  assert.equal(left(t, 61 * M), 19 * M);
  assert.equal(worked(t, 61 * M), 6);
});
test("a clock moved back never shows more than the full length", () => {
  const t = start("focus", 25, 1, "x", 100 * M);
  assert.equal(left(t, 0), 25 * M);
  assert.equal(worked(t, 0), 0);
});
test("survives a restart and ignores junk", () => {
  const t = start("focus", 25, null, "x", 0);
  assert.deepEqual(restore(JSON.stringify(t)), t);
  for (const junk of [null, "", "{", "{}", '{"phase":"nap","total":1,"endsAt":1}']) assert.equal(restore(junk), null);
});
test("formats", () => {
  assert.equal(clock(25 * M), "25:00");
  assert.equal(clock(90 * M), "90:00");
  assert.equal(clock(1), "00:01");
});
