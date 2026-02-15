"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("http");
const { MemoryVaultClient, MemoryVaultError } = require("../lib/client");

function createMockServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");

      // GET /get/test-key
      if (req.method === "GET" && url.pathname === "/get/test-key") {
        res.writeHead(200);
        res.end(JSON.stringify({ key: "test-key", value: "test-value", tags: ["t1"], updated_at: "2026-01-01" }));
      }
      // GET /get/encoded%20key
      else if (req.method === "GET" && url.pathname === "/get/encoded%20key") {
        res.writeHead(200);
        res.end(JSON.stringify({ key: "encoded key", value: "spaces work", tags: [], updated_at: "2026-01-01" }));
      }
      // POST /store
      else if (req.method === "POST" && url.pathname === "/store") {
        const data = JSON.parse(body);
        res.writeHead(200);
        res.end(JSON.stringify({ message: `Stored '${data.key}'`, key: data.key }));
      }
      // POST /store?upsert=true
      else if (req.method === "POST" && url.pathname === "/store" && url.searchParams.get("upsert") === "true") {
        const data = JSON.parse(body);
        res.writeHead(200);
        res.end(JSON.stringify({ message: `Stored '${data.key}'`, key: data.key }));
      }
      // PUT /update/upd-key
      else if (req.method === "PUT" && url.pathname === "/update/upd-key") {
        res.writeHead(200);
        res.end(JSON.stringify({ message: "Updated 'upd-key'" }));
      }
      // DELETE /delete/del-key
      else if (req.method === "DELETE" && url.pathname === "/delete/del-key") {
        res.writeHead(200);
        res.end(JSON.stringify({ message: "Deleted 'del-key'" }));
      }
      // GET /list
      else if (req.method === "GET" && url.pathname === "/list") {
        const prefix = url.searchParams.get("prefix");
        const tag = url.searchParams.get("tag");
        const items = [
          { key: "a", value: "1", tags: [] },
          { key: "b", value: "2", tags: ["t1"] },
        ];
        res.writeHead(200);
        res.end(JSON.stringify({ items, prefix, tag }));
      }
      // GET /search
      else if (req.method === "GET" && url.pathname === "/search") {
        res.writeHead(200);
        res.end(JSON.stringify({ results: [{ key: "found", value: "match", tags: [] }], count: 1 }));
      }
      // GET /tags
      else if (req.method === "GET" && url.pathname === "/tags") {
        res.writeHead(200);
        res.end(JSON.stringify({ tags: ["alpha", "beta", "gamma"] }));
      }
      // GET /history/hist-key
      else if (req.method === "GET" && url.pathname === "/history/hist-key") {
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
        res.end(JSON.stringify({ agent_name: "test-agent", memory_count: 42, tag_count: 5, created_at: "2026-01-01" }));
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
      resolve({ server, port: server.address().port });
    });
  });
}

describe("MemoryVaultClient", () => {
  let mock;
  let client;

  before(async () => {
    mock = await createMockServer();
    client = new MemoryVaultClient({
      apiKey: "test-key",
      baseUrl: `http://127.0.0.1:${mock.port}`,
    });
  });

  after(() => {
    mock.server.close();
  });

  it("should get a memory", async () => {
    const data = await client.get("test-key");
    assert.strictEqual(data.key, "test-key");
    assert.strictEqual(data.value, "test-value");
    assert.deepStrictEqual(data.tags, ["t1"]);
  });

  it("should handle keys with spaces", async () => {
    const data = await client.get("encoded key");
    assert.strictEqual(data.key, "encoded key");
    assert.strictEqual(data.value, "spaces work");
  });

  it("should store a memory", async () => {
    const data = await client.store("new-key", "new-value", ["tag1"]);
    assert.ok(data.message.includes("new-key"));
  });

  it("should store without tags", async () => {
    const data = await client.store("plain", "value");
    assert.ok(data.message.includes("plain"));
  });

  it("should upsert a memory", async () => {
    const data = await client.upsert("upsert-key", "value");
    assert.ok(data.message);
  });

  it("should update a memory", async () => {
    const data = await client.update("upd-key", "new-value");
    assert.ok(data.message.includes("upd-key"));
  });

  it("should update with tags", async () => {
    const data = await client.update("upd-key", "new-value", ["t1", "t2"]);
    assert.ok(data.message.includes("upd-key"));
  });

  it("should delete a memory", async () => {
    const data = await client.del("del-key");
    assert.ok(data.message.includes("del-key"));
  });

  it("should list memories", async () => {
    const data = await client.list();
    assert.ok(data.items);
    assert.strictEqual(data.items.length, 2);
  });

  it("should list with prefix", async () => {
    const data = await client.list("session/");
    assert.strictEqual(data.prefix, "session/");
  });

  it("should list with tag", async () => {
    const data = await client.list(null, "t1");
    assert.strictEqual(data.tag, "t1");
  });

  it("should search memories", async () => {
    const data = await client.search("test query");
    assert.ok(data.results);
    assert.strictEqual(data.count, 1);
  });

  it("should search by tag", async () => {
    const data = await client.search(null, "t1");
    assert.ok(data.results);
  });

  it("should list tags", async () => {
    const data = await client.tags();
    assert.deepStrictEqual(data.tags, ["alpha", "beta", "gamma"]);
  });

  it("should get history", async () => {
    const data = await client.history("hist-key");
    assert.ok(data.history);
    assert.strictEqual(data.history.length, 2);
  });

  it("should export all", async () => {
    const data = await client.exportAll();
    assert.ok(data.memories);
    assert.strictEqual(data.count, 1);
  });

  it("should get account info", async () => {
    const data = await client.me();
    assert.strictEqual(data.agent_name, "test-agent");
    assert.strictEqual(data.memory_count, 42);
  });

  it("should throw MemoryVaultError on 404", async () => {
    await assert.rejects(
      () => client.get("nonexistent-key-404"),
      (err) => {
        assert.ok(err instanceof MemoryVaultError);
        assert.strictEqual(err.statusCode, 404);
        return true;
      }
    );
  });

  it("should throw on missing API key", async () => {
    const noKeyClient = new MemoryVaultClient({ apiKey: null, baseUrl: `http://127.0.0.1:${mock.port}` });
    // Override resolveApiKey to return null
    noKeyClient.apiKey = null;
    await assert.rejects(
      () => noKeyClient.get("test"),
      (err) => {
        assert.ok(err instanceof MemoryVaultError);
        assert.ok(err.message.includes("No API key"));
        return true;
      }
    );
  });

  it("should throw on network error", async () => {
    const badClient = new MemoryVaultClient({ apiKey: "key", baseUrl: "http://127.0.0.1:1" });
    await assert.rejects(
      () => badClient.get("test"),
      (err) => {
        assert.ok(err instanceof MemoryVaultError);
        assert.ok(err.message.includes("Network error"));
        return true;
      }
    );
  });
});
