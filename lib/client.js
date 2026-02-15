"use strict";

const { resolveApiKey, resolveBaseUrl } = require("./config");

class MemoryVaultError extends Error {
  constructor(message, statusCode, body) {
    super(message);
    this.name = "MemoryVaultError";
    this.statusCode = statusCode;
    this.body = body;
  }
}

class MemoryVaultClient {
  constructor(options = {}) {
    this.apiKey = options.apiKey || resolveApiKey();
    this.baseUrl = options.baseUrl || resolveBaseUrl();
    this.timeout = options.timeout || 30000;
  }

  async request(method, path, body = null) {
    if (!this.apiKey) {
      throw new MemoryVaultError(
        "No API key. Set MV_API_KEY or run: mv config <your-key>",
        0,
        null
      );
    }

    const url = `${this.baseUrl}${path}`;
    const headers = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      "User-Agent": "mv-cli/1.0.0",
    };

    const options = { method, headers, signal: AbortSignal.timeout(this.timeout) };

    if (body !== null) {
      options.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(url, options);
    } catch (err) {
      if (err.name === "TimeoutError" || err.name === "AbortError") {
        throw new MemoryVaultError(`Timed out after ${this.timeout}ms`, 0, null);
      }
      throw new MemoryVaultError(`Network error: ${err.message}`, 0, null);
    }

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }

    if (!response.ok) {
      const detail =
        typeof data === "object" && data !== null
          ? data.detail || data.error || JSON.stringify(data)
          : text;
      throw new MemoryVaultError(`${response.status}: ${detail}`, response.status, data);
    }

    return data;
  }

  async get(key) {
    return this.request("GET", `/get/${encodeURIComponent(key)}`);
  }

  async store(key, value, tags = []) {
    const body = { key, value };
    if (tags.length > 0) body.tags = tags;
    return this.request("POST", "/store", body);
  }

  async update(key, value, tags = null) {
    const body = { value };
    if (tags !== null) body.tags = tags;
    return this.request("PUT", `/update/${encodeURIComponent(key)}`, body);
  }

  async upsert(key, value, tags = []) {
    const body = { key, value };
    if (tags.length > 0) body.tags = tags;
    return this.request("POST", "/store?upsert=true", body);
  }

  async del(key) {
    return this.request("DELETE", `/delete/${encodeURIComponent(key)}`);
  }

  async list(prefix = null, tag = null) {
    const params = new URLSearchParams();
    if (prefix) params.set("prefix", prefix);
    if (tag) params.set("tag", tag);
    const qs = params.toString();
    return this.request("GET", `/list${qs ? "?" + qs : ""}`);
  }

  async search(query = null, tag = null) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (tag) params.set("tag", tag);
    const qs = params.toString();
    return this.request("GET", `/search${qs ? "?" + qs : ""}`);
  }

  async tags() {
    return this.request("GET", "/tags");
  }

  async history(key) {
    return this.request("GET", `/history/${encodeURIComponent(key)}`);
  }

  async exportAll() {
    return this.request("GET", "/export");
  }

  async me() {
    return this.request("GET", "/me");
  }
}

module.exports = { MemoryVaultClient, MemoryVaultError };
