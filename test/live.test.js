"use strict";

/**
 * Live integration test against the real MemoryVault API.
 * Requires MV_API_KEY to be set.
 *
 * Run: MV_API_KEY=your-key node --test test/live.test.js
 *   or: npm run test:live (reads from ../../data/memoryvault_api_key)
 */

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert");
const { execFile } = require("child_process");
const path = require("path");

const CLI_PATH = path.join(__dirname, "..", "bin", "mv.js");

if (!process.env.MV_API_KEY) {
  console.log("Skipping live tests: MV_API_KEY not set");
  process.exit(0);
}

function runCli(args) {
  return new Promise((resolve) => {
    execFile("node", [CLI_PATH, ...args], { env: process.env, timeout: 30000 }, (error, stdout, stderr) => {
      resolve({
        code: error ? (error.code || 1) : 0,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      });
    });
  });
}

const TEST_KEY = `mv-cli-live-test-${Date.now()}`;

describe("Live API tests", () => {
  after(async () => {
    // Clean up test key
    await runCli(["delete", TEST_KEY]);
  });

  it("should store a memory", async () => {
    const { stdout, code } = await runCli(["store", TEST_KEY, "live test value", "--tags", "test,cli"]);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes(TEST_KEY) || stdout.includes("Stored") || stdout.includes("Done"));
  });

  it("should get the stored memory", async () => {
    const { stdout, code } = await runCli(["get", TEST_KEY]);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("live test value"));
  });

  it("should get raw value", async () => {
    const { stdout, code } = await runCli(["get", TEST_KEY, "--raw"]);
    assert.strictEqual(code, 0);
    assert.strictEqual(stdout, "live test value");
  });

  it("should list and find the key", async () => {
    const { stdout, code } = await runCli(["--json", "list", "mv-cli-live-test"]);
    assert.strictEqual(code, 0);
    const data = JSON.parse(stdout);
    assert.ok(data.items.some((i) => i.key === TEST_KEY));
  });

  it("should search for the memory", async () => {
    const { stdout, code } = await runCli(["--json", "search", "live test value"]);
    assert.strictEqual(code, 0);
    const data = JSON.parse(stdout);
    assert.ok(data.results.length > 0);
  });

  it("should list tags", async () => {
    const { stdout, code } = await runCli(["tags"]);
    assert.strictEqual(code, 0);
    assert.ok(stdout.length > 0);
  });

  it("should show account info", async () => {
    const { stdout, code } = await runCli(["me"]);
    assert.strictEqual(code, 0);
    // Live API returns name + memories/registered
    assert.ok(stdout.length > 0);
  });

  it("should delete the test memory", async () => {
    const { stdout, code } = await runCli(["delete", TEST_KEY]);
    assert.strictEqual(code, 0);
  });
});
