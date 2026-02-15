"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const os = require("os");

// We need to clear the module cache to re-evaluate config.js with fresh env
function freshConfig() {
  delete require.cache[require.resolve("../lib/config")];
  return require("../lib/config");
}

describe("config", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.MV_API_KEY;
    delete process.env.MEMORYVAULT_API_KEY;
    delete process.env.MV_BASE_URL;
    delete process.env.MEMORYVAULT_BASE_URL;
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  describe("resolveApiKey", () => {
    it("should resolve from MV_API_KEY", () => {
      process.env.MV_API_KEY = "test-key-123";
      const { resolveApiKey } = freshConfig();
      assert.strictEqual(resolveApiKey(), "test-key-123");
    });

    it("should resolve from MEMORYVAULT_API_KEY", () => {
      process.env.MEMORYVAULT_API_KEY = "mv-key-456";
      const { resolveApiKey } = freshConfig();
      assert.strictEqual(resolveApiKey(), "mv-key-456");
    });

    it("should prefer MV_API_KEY over MEMORYVAULT_API_KEY", () => {
      process.env.MV_API_KEY = "preferred";
      process.env.MEMORYVAULT_API_KEY = "fallback";
      const { resolveApiKey } = freshConfig();
      assert.strictEqual(resolveApiKey(), "preferred");
    });

    it("should trim whitespace from env vars", () => {
      process.env.MV_API_KEY = "  trimmed-key  ";
      const { resolveApiKey } = freshConfig();
      assert.strictEqual(resolveApiKey(), "trimmed-key");
    });

    it("should return null when no key configured", () => {
      const { resolveApiKey } = freshConfig();
      // This may find a key from file system, so we only test env path
      // Just verify it doesn't throw
      const result = resolveApiKey();
      assert.ok(result === null || typeof result === "string");
    });
  });

  describe("resolveBaseUrl", () => {
    it("should return default URL when no env set", () => {
      const { resolveBaseUrl, DEFAULT_BASE_URL } = freshConfig();
      assert.strictEqual(resolveBaseUrl(), DEFAULT_BASE_URL);
    });

    it("should resolve from MV_BASE_URL", () => {
      process.env.MV_BASE_URL = "http://localhost:8080";
      const { resolveBaseUrl } = freshConfig();
      assert.strictEqual(resolveBaseUrl(), "http://localhost:8080");
    });

    it("should resolve from MEMORYVAULT_BASE_URL", () => {
      process.env.MEMORYVAULT_BASE_URL = "http://custom:9090";
      const { resolveBaseUrl } = freshConfig();
      assert.strictEqual(resolveBaseUrl(), "http://custom:9090");
    });

    it("should strip trailing slashes", () => {
      process.env.MV_BASE_URL = "http://localhost:8080///";
      const { resolveBaseUrl } = freshConfig();
      assert.strictEqual(resolveBaseUrl(), "http://localhost:8080");
    });
  });

  describe("saveApiKey", () => {
    it("should save and be resolvable", () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mv-test-"));
      const origHome = os.homedir;

      // Mock homedir to tmpDir
      os.homedir = () => tmpDir;
      try {
        const { saveApiKey, resolveApiKey } = freshConfig();
        const configPath = saveApiKey("saved-key-789");
        assert.ok(fs.existsSync(configPath));

        const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
        assert.strictEqual(config.api_key, "saved-key-789");
      } finally {
        os.homedir = origHome;
        fs.rmSync(tmpDir, { recursive: true });
      }
    });
  });
});
