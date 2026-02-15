"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert");
const fmt = require("../lib/format");

describe("format", () => {
  describe("formatGet", () => {
    const data = { key: "test", value: "hello world", tags: ["t1"], updated_at: "2026-01-01" };

    it("should format human-readable get", () => {
      const result = fmt.formatGet(data, false, false);
      assert.ok(result.includes("test"));
      assert.ok(result.includes("hello world"));
      assert.ok(result.includes("t1"));
    });

    it("should format JSON get", () => {
      const result = fmt.formatGet(data, true, false);
      const parsed = JSON.parse(result);
      assert.strictEqual(parsed.key, "test");
      assert.strictEqual(parsed.value, "hello world");
    });

    it("should format raw get", () => {
      const result = fmt.formatGet(data, false, true);
      assert.strictEqual(result, "hello world");
    });

    it("should handle empty value in raw mode", () => {
      const result = fmt.formatGet({ key: "k" }, false, true);
      assert.strictEqual(result, "");
    });

    it("should truncate long values", () => {
      const longValue = "x".repeat(300);
      const result = fmt.formatGet({ key: "k", value: longValue, tags: [] }, false, false);
      assert.ok(result.includes("..."));
      assert.ok(result.length < 300);
    });
  });

  describe("formatList", () => {
    it("should format list with items", () => {
      const data = { items: [{ key: "a", value: "1", tags: [] }, { key: "b", value: "2", tags: ["t"] }] };
      const result = fmt.formatList(data, false);
      assert.ok(result.includes("a"));
      assert.ok(result.includes("b"));
    });

    it("should format list with results", () => {
      const data = { results: [{ key: "found", value: "match", tags: [] }] };
      const result = fmt.formatList(data, false);
      assert.ok(result.includes("found"));
    });

    it("should handle empty list", () => {
      const result = fmt.formatList({ items: [] }, false);
      assert.strictEqual(result, "No results.");
    });

    it("should format list as JSON", () => {
      const data = { items: [{ key: "a", value: "1" }] };
      const result = fmt.formatList(data, true);
      const parsed = JSON.parse(result);
      assert.ok(parsed.items);
    });

    it("should handle string items", () => {
      const data = { items: ["key1", "key2"] };
      const result = fmt.formatList(data, false);
      assert.ok(result.includes("key1"));
      assert.ok(result.includes("key2"));
    });
  });

  describe("formatMutation", () => {
    it("should show message", () => {
      const result = fmt.formatMutation({ message: "Stored 'test'" }, false);
      assert.strictEqual(result, "Stored 'test'");
    });

    it("should show status if no message", () => {
      const result = fmt.formatMutation({ status: "ok" }, false);
      assert.strictEqual(result, "ok");
    });

    it("should default to Done.", () => {
      const result = fmt.formatMutation({}, false);
      assert.strictEqual(result, "Done.");
    });

    it("should format as JSON", () => {
      const data = { message: "Stored 'test'" };
      const result = fmt.formatMutation(data, true);
      const parsed = JSON.parse(result);
      assert.strictEqual(parsed.message, "Stored 'test'");
    });
  });

  describe("formatTags", () => {
    it("should format tags list", () => {
      const result = fmt.formatTags({ tags: ["alpha", "beta"] }, false);
      assert.ok(result.includes("alpha"));
      assert.ok(result.includes("beta"));
    });

    it("should handle empty tags", () => {
      const result = fmt.formatTags({ tags: [] }, false);
      assert.strictEqual(result, "No tags.");
    });

    it("should format as JSON", () => {
      const result = fmt.formatTags({ tags: ["a"] }, true);
      const parsed = JSON.parse(result);
      assert.deepStrictEqual(parsed.tags, ["a"]);
    });

    it("should handle object-shaped tags with count", () => {
      const result = fmt.formatTags({ tags: [{ tag: "alpha", count: 10 }, { tag: "beta", count: 5 }] }, false);
      assert.ok(result.includes("alpha (10)"));
      assert.ok(result.includes("beta (5)"));
    });

    it("should handle object-shaped tags without count", () => {
      const result = fmt.formatTags({ tags: [{ tag: "solo" }] }, false);
      assert.ok(result.includes("solo"));
    });
  });

  describe("formatHistory", () => {
    it("should format history entries", () => {
      const data = { history: [{ version: 1, value: "old", updated_at: "2026-01-01" }, { version: 2, value: "new", updated_at: "2026-01-02" }] };
      const result = fmt.formatHistory(data, false);
      assert.ok(result.includes("v1"));
      assert.ok(result.includes("v2"));
      assert.ok(result.includes("old"));
      assert.ok(result.includes("new"));
    });

    it("should handle empty history", () => {
      const result = fmt.formatHistory({ history: [] }, false);
      assert.strictEqual(result, "No history.");
    });

    it("should truncate long values in history", () => {
      const data = { history: [{ version: 1, value: "x".repeat(200), updated_at: "2026-01-01" }] };
      const result = fmt.formatHistory(data, false);
      assert.ok(result.includes("..."));
    });
  });

  describe("formatMe", () => {
    it("should format account info", () => {
      const data = { agent_name: "test-agent", memory_count: 42, tag_count: 5, created_at: "2026-01-01" };
      const result = fmt.formatMe(data, false);
      assert.ok(result.includes("test-agent"));
      assert.ok(result.includes("42"));
      assert.ok(result.includes("5"));
    });

    it("should format as JSON", () => {
      const data = { agent_name: "test-agent", memory_count: 42 };
      const result = fmt.formatMe(data, true);
      const parsed = JSON.parse(result);
      assert.strictEqual(parsed.agent_name, "test-agent");
    });
  });

  describe("formatExport", () => {
    it("should always return JSON", () => {
      const data = { memories: [{ key: "a", value: "1" }] };
      const result = fmt.formatExport(data, false);
      const parsed = JSON.parse(result);
      assert.ok(parsed.memories);
    });
  });
});
