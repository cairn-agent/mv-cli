"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert");
const { execFile } = require("child_process");
const http = require("http");
const path = require("path");

const CLI_PATH = path.join(__dirname, "..", "bin", "mv.js");

function createMockServer() {
  const requests = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      requests.push({ method: req.method, pathname: url.pathname, search: url.search, body });
      res.setHeader("Content-Type", "application/json");

      // GET /get/mykey
      if (req.method === "GET" && url.pathname === "/get/mykey") {
        res.writeHead(200);
        res.end(JSON.stringify({ key: "mykey", value: "myvalue", tags: ["demo"], updated_at: "2026-01-15" }));
      }
      // GET /get/spaced%20key
      else if (req.method === "GET" && url.pathname === "/get/spaced%20key") {
        res.writeHead(200);
        res.end(JSON.stringify({ key: "spaced key", value: "works", tags: [], updated_at: "2026-01-15" }));
      }
      // POST /store (handles both upsert and regular)
      else if (req.method === "POST" && url.pathname === "/store") {
        const data = JSON.parse(body);
        res.writeHead(200);
        res.end(JSON.stringify({ message: `Stored '${data.key}'`, key: data.key, tags: data.tags || [] }));
      }
      // PUT /update/upd
      else if (req.method === "PUT" && url.pathname === "/update/upd") {
        res.writeHead(200);
        res.end(JSON.stringify({ message: "Updated 'upd'" }));
      }
      // DELETE /delete/delme
      else if (req.method === "DELETE" && url.pathname === "/delete/delme") {
        res.writeHead(200);
        res.end(JSON.stringify({ message: "Deleted 'delme'" }));
      }
      // GET /list
      else if (req.method === "GET" && url.pathname === "/list") {
        res.writeHead(200);
        res.end(JSON.stringify({ items: [{ key: "a", value: "val-a", tags: [] }, { key: "b", value: "val-b", tags: ["t1"] }] }));
      }
      // GET /search
      else if (req.method === "GET" && url.pathname === "/search") {
        res.writeHead(200);
        res.end(JSON.stringify({ results: [{ key: "found", value: "match", tags: ["search"] }], count: 1 }));
      }
      // GET /tags
      else if (req.method === "GET" && url.pathname === "/tags") {
        res.writeHead(200);
        res.end(JSON.stringify({ tags: ["alpha", "beta", "gamma"] }));
      }
      // GET /history/hist
      else if (req.method === "GET" && url.pathname === "/history/hist") {
        res.writeHead(200);
        res.end(JSON.stringify({ history: [{ version: 1, value: "v1", updated_at: "2026-01-01" }, { version: 2, value: "v2", updated_at: "2026-01-02" }] }));
      }
      // GET /export
      else if (req.method === "GET" && url.pathname === "/export") {
        res.writeHead(200);
        res.end(JSON.stringify({ memories: [{ key: "a", value: "1" }], count: 1 }));
      }
      // GET /me
      else if (req.method === "GET" && url.pathname === "/me") {
        res.writeHead(200);
        res.end(JSON.stringify({ agent_name: "tester", memory_count: 10, tag_count: 3, created_at: "2026-01-01" }));
      }
      // 401
      else if (req.method === "GET" && url.pathname === "/get/authfail") {
        res.writeHead(401);
        res.end(JSON.stringify({ detail: "Invalid API key" }));
      }
      // 404
      else {
        res.writeHead(404);
        res.end(JSON.stringify({ detail: `Not found: ${req.method} ${url.pathname}` }));
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port, requests });
    });
  });
}

function runCli(args, env = {}) {
  return new Promise((resolve) => {
    const finalEnv = { ...process.env, ...env };
    execFile("node", [CLI_PATH, ...args], { env: finalEnv, timeout: 10000 }, (error, stdout, stderr) => {
      resolve({
        code: error ? (error.code || 1) : 0,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      });
    });
  });
}

describe("CLI integration", () => {
  let mock;
  let baseEnv;

  before(async () => {
    mock = await createMockServer();
    baseEnv = {
      MV_API_KEY: "test-key",
      MV_BASE_URL: `http://127.0.0.1:${mock.port}`,
    };
  });

  after(() => {
    mock.server.close();
  });

  // ─── Help & Version ──────────────────────────────────────────────

  it("should show version with --version", async () => {
    const { stdout, code } = await runCli(["--version"]);
    assert.strictEqual(code, 0);
    assert.match(stdout, /1\.0\.0/);
  });

  it("should show version with -v", async () => {
    const { stdout, code } = await runCli(["-v"]);
    assert.strictEqual(code, 0);
    assert.match(stdout, /1\.0\.0/);
  });

  it("should show help with --help", async () => {
    const { stdout, code } = await runCli(["--help"]);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("mvault store"));
    assert.ok(stdout.includes("mvault get"));
    assert.ok(stdout.includes("mvault list"));
  });

  it("should show help with -h", async () => {
    const { stdout, code } = await runCli(["-h"]);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("mvault --"));
  });

  it("should show help and exit 1 when no command given", async () => {
    const { code, stdout } = await runCli([], baseEnv);
    assert.notStrictEqual(code, 0);
    assert.ok(stdout.includes("mvault --"));
  });

  // ─── Store ───────────────────────────────────────────────────────

  it("should store with positional args", async () => {
    const { stdout, code } = await runCli(["store", "mykey", "my", "value"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("mykey"));
  });

  it("should store with tags", async () => {
    const { stdout, code } = await runCli(["store", "tagged", "val", "--tags", "a,b,c"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("tagged"));
  });

  it("should error when store has no key", async () => {
    const { code, stderr } = await runCli(["store"], baseEnv);
    assert.notStrictEqual(code, 0);
    assert.ok(stderr.includes("Usage") || stderr.includes("Error"));
  });

  it("should store with --json output", async () => {
    const { stdout, code } = await runCli(["--json", "store", "jkey", "jval"], baseEnv);
    assert.strictEqual(code, 0);
    const parsed = JSON.parse(stdout);
    assert.ok(parsed.message.includes("jkey"));
  });

  // ─── Get ─────────────────────────────────────────────────────────

  it("should get with positional key", async () => {
    const { stdout, code } = await runCli(["get", "mykey"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("mykey"));
    assert.ok(stdout.includes("myvalue"));
  });

  it("should get with --raw", async () => {
    const { stdout, code } = await runCli(["get", "mykey", "--raw"], baseEnv);
    assert.strictEqual(code, 0);
    assert.strictEqual(stdout, "myvalue");
  });

  it("should get with --json", async () => {
    const { stdout, code } = await runCli(["--json", "get", "mykey"], baseEnv);
    assert.strictEqual(code, 0);
    const parsed = JSON.parse(stdout);
    assert.strictEqual(parsed.key, "mykey");
    assert.strictEqual(parsed.value, "myvalue");
  });

  it("should error when get has no key", async () => {
    const { code, stderr } = await runCli(["get"], baseEnv);
    assert.notStrictEqual(code, 0);
    assert.ok(stderr.includes("Usage") || stderr.includes("Error"));
  });

  it("should handle 404 on get", async () => {
    const { code, stderr } = await runCli(["get", "nonexistent"], baseEnv);
    assert.notStrictEqual(code, 0);
    assert.ok(stderr.includes("404") || stderr.includes("Not found"));
  });

  it("should output JSON error with --json on failure", async () => {
    const { code, stderr } = await runCli(["--json", "get", "authfail"], baseEnv);
    assert.notStrictEqual(code, 0);
    const parsed = JSON.parse(stderr);
    assert.ok(parsed.error);
    assert.strictEqual(parsed.statusCode, 401);
  });

  // ─── Update ──────────────────────────────────────────────────────

  it("should update with positional args", async () => {
    const { stdout, code } = await runCli(["update", "upd", "new", "value"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("upd"));
  });

  it("should update with tags", async () => {
    const { stdout, code } = await runCli(["update", "upd", "val", "--tags", "x,y"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("upd"));
  });

  it("should error when update has no key", async () => {
    const { code, stderr } = await runCli(["update"], baseEnv);
    assert.notStrictEqual(code, 0);
  });

  // ─── Delete ──────────────────────────────────────────────────────

  it("should delete with positional key", async () => {
    const { stdout, code } = await runCli(["delete", "delme"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("delme"));
  });

  it("should support 'del' alias", async () => {
    const { stdout, code } = await runCli(["del", "delme"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("delme"));
  });

  it("should support 'rm' alias", async () => {
    const { stdout, code } = await runCli(["rm", "delme"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("delme"));
  });

  it("should error when delete has no key", async () => {
    const { code, stderr } = await runCli(["delete"], baseEnv);
    assert.notStrictEqual(code, 0);
  });

  // ─── List ────────────────────────────────────────────────────────

  it("should list all memories", async () => {
    const { stdout, code } = await runCli(["list"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("a"));
    assert.ok(stdout.includes("b"));
  });

  it("should list with positional prefix", async () => {
    const { stdout, code } = await runCli(["list", "session/"], baseEnv);
    assert.strictEqual(code, 0);
  });

  it("should list with --tag", async () => {
    const { stdout, code } = await runCli(["list", "--tag", "demo"], baseEnv);
    assert.strictEqual(code, 0);
  });

  it("should support 'ls' alias", async () => {
    const { stdout, code } = await runCli(["ls"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("a"));
  });

  it("should list with --json", async () => {
    const { stdout, code } = await runCli(["--json", "list"], baseEnv);
    assert.strictEqual(code, 0);
    const parsed = JSON.parse(stdout);
    assert.ok(parsed.items);
    assert.strictEqual(parsed.items.length, 2);
  });

  // ─── Search ──────────────────────────────────────────────────────

  it("should search with positional query", async () => {
    const { stdout, code } = await runCli(["search", "test query"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("found"));
  });

  it("should search with --tag", async () => {
    const { stdout, code } = await runCli(["search", "--tag", "demo"], baseEnv);
    assert.strictEqual(code, 0);
  });

  it("should support 'find' alias", async () => {
    const { stdout, code } = await runCli(["find", "test"], baseEnv);
    assert.strictEqual(code, 0);
  });

  it("should error when search has no query or tag", async () => {
    const { code, stderr } = await runCli(["search"], baseEnv);
    assert.notStrictEqual(code, 0);
    assert.ok(stderr.includes("Usage") || stderr.includes("Error"));
  });

  // ─── Tags ────────────────────────────────────────────────────────

  it("should list tags", async () => {
    const { stdout, code } = await runCli(["tags"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("alpha"));
    assert.ok(stdout.includes("beta"));
    assert.ok(stdout.includes("gamma"));
  });

  it("should list tags with --json", async () => {
    const { stdout, code } = await runCli(["--json", "tags"], baseEnv);
    assert.strictEqual(code, 0);
    const parsed = JSON.parse(stdout);
    assert.deepStrictEqual(parsed.tags, ["alpha", "beta", "gamma"]);
  });

  // ─── History ─────────────────────────────────────────────────────

  it("should show history", async () => {
    const { stdout, code } = await runCli(["history", "hist"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("v1"));
    assert.ok(stdout.includes("v2"));
  });

  it("should support 'hist' alias", async () => {
    const { stdout, code } = await runCli(["hist", "hist"], baseEnv);
    assert.strictEqual(code, 0);
  });

  it("should error when history has no key", async () => {
    const { code, stderr } = await runCli(["history"], baseEnv);
    assert.notStrictEqual(code, 0);
  });

  // ─── Export ──────────────────────────────────────────────────────

  it("should export all memories", async () => {
    const { stdout, code } = await runCli(["export"], baseEnv);
    assert.strictEqual(code, 0);
    const parsed = JSON.parse(stdout);
    assert.ok(parsed.memories);
    assert.strictEqual(parsed.count, 1);
  });

  // ─── Me ──────────────────────────────────────────────────────────

  it("should show account info", async () => {
    const { stdout, code } = await runCli(["me"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("tester"));
    assert.ok(stdout.includes("10"));
  });

  it("should support 'whoami' alias", async () => {
    const { stdout, code } = await runCli(["whoami"], baseEnv);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("tester"));
  });

  it("should show me with --json", async () => {
    const { stdout, code } = await runCli(["--json", "me"], baseEnv);
    assert.strictEqual(code, 0);
    const parsed = JSON.parse(stdout);
    assert.strictEqual(parsed.agent_name, "tester");
    assert.strictEqual(parsed.memory_count, 10);
  });

  // ─── Config ──────────────────────────────────────────────────────

  it("should show config", async () => {
    const { stdout, code } = await runCli(["config"], { MV_API_KEY: "mv_test1234567890" });
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("API Key"));
    assert.ok(stdout.includes("Base URL"));
  });

  it("should show config with --show alias", async () => {
    const { stdout, code } = await runCli(["config", "--show"], { MV_API_KEY: "mv_test1234567890" });
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("API Key"));
  });

  // ─── Error handling ──────────────────────────────────────────────

  it("should error on unknown command", async () => {
    const { code, stderr } = await runCli(["foobar"], baseEnv);
    assert.notStrictEqual(code, 0);
    assert.ok(stderr.includes("Unknown command"));
  });

  it("should error on unknown option", async () => {
    const { code, stderr } = await runCli(["--bogus"], baseEnv);
    assert.notStrictEqual(code, 0);
    assert.ok(stderr.includes("Unknown option"));
  });

  // ─── Global options ──────────────────────────────────────────────

  it("should pass --api-key to client", async () => {
    const { stdout, code } = await runCli([
      "--api-key", "override-key",
      "--base-url", `http://127.0.0.1:${mock.port}`,
      "me",
    ]);
    assert.strictEqual(code, 0);
    assert.ok(stdout.includes("tester"));
  });
});
