#!/usr/bin/env node
/**
 * Lightweight checks for incremental sync helpers (no Electron required).
 */
const Module = require("module");
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "electron") {
    return { net: { request() {} } };
  }
  return originalLoad.apply(this, arguments);
};

const assert = require("assert");
const {
  selectSessionsToPush,
  maxSessionStamp,
  sessionStamp,
} = require("../sync-account");

function testSelectAllWhenNoCursor() {
  const sessions = [
    { id: "a", updatedAt: "2026-01-01T00:00:00.000Z" },
    { id: "b", updatedAt: "2026-01-02T00:00:00.000Z" },
  ];
  const out = selectSessionsToPush(sessions, null);
  assert.strictEqual(out.length, 2);
  assert.strictEqual(out[0].id, "a");
}

function testSelectOnlyNewer() {
  const since = "2026-01-01T12:00:00.000Z";
  const sessions = [
    { id: "old", updatedAt: "2026-01-01T00:00:00.000Z" },
    { id: "edge", updatedAt: since },
    { id: "new", updatedAt: "2026-01-01T13:00:00.000Z" },
    { id: "nostamp" },
  ];
  const out = selectSessionsToPush(sessions, since);
  const ids = out.map((s) => s.id).sort();
  assert.deepStrictEqual(ids, ["new", "nostamp"]);
}

function testMaxStamp() {
  const sessions = [
    { id: "a", updatedAt: "2026-01-01T00:00:00.000Z" },
    { id: "b", endedAt: "2026-02-01T00:00:00.000Z" },
    { id: "c", startedAt: "2025-12-01T00:00:00.000Z" },
  ];
  assert.strictEqual(maxSessionStamp(sessions), "2026-02-01T00:00:00.000Z");
  assert.strictEqual(sessionStamp(sessions[1]), "2026-02-01T00:00:00.000Z");
}

function testEmpty() {
  assert.deepStrictEqual(selectSessionsToPush([], "x"), []);
  assert.strictEqual(maxSessionStamp([]), "");
}

testSelectAllWhenNoCursor();
testSelectOnlyNewer();
testMaxStamp();
testEmpty();
console.log("ok: sync optimize helpers");
