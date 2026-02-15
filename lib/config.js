"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");

const DEFAULT_BASE_URL = "https://memoryvault.link";

/**
 * Resolve API key from multiple sources (priority order):
 * 1. MV_API_KEY env var
 * 2. MEMORYVAULT_API_KEY env var
 * 3. ~/.memoryvault/config JSON ({"api_key": "..."})
 * 4. ~/.config/memoryvault/api_key plain text
 * 5. ./data/memoryvault_api_key (local project convention)
 */
function resolveApiKey() {
  if (process.env.MV_API_KEY) {
    return process.env.MV_API_KEY.trim();
  }
  if (process.env.MEMORYVAULT_API_KEY) {
    return process.env.MEMORYVAULT_API_KEY.trim();
  }

  const configJsonPath = path.join(os.homedir(), ".memoryvault", "config");
  if (fs.existsSync(configJsonPath)) {
    try {
      const config = JSON.parse(fs.readFileSync(configJsonPath, "utf-8"));
      if (config.api_key) return config.api_key.trim();
    } catch {
      // Invalid JSON, skip
    }
  }

  const configTextPath = path.join(os.homedir(), ".config", "memoryvault", "api_key");
  if (fs.existsSync(configTextPath)) {
    const key = fs.readFileSync(configTextPath, "utf-8").trim();
    if (key) return key;
  }

  const localPath = path.join(process.cwd(), "data", "memoryvault_api_key");
  if (fs.existsSync(localPath)) {
    const key = fs.readFileSync(localPath, "utf-8").trim();
    if (key) return key;
  }

  return null;
}

/**
 * Resolve base URL from env or default
 */
function resolveBaseUrl() {
  return (process.env.MV_BASE_URL || process.env.MEMORYVAULT_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

/**
 * Save API key to ~/.memoryvault/config
 */
function saveApiKey(key) {
  const dir = path.join(os.homedir(), ".memoryvault");
  const configPath = path.join(dir, "config");

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let config = {};
  if (fs.existsSync(configPath)) {
    try {
      config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    } catch {
      config = {};
    }
  }

  config.api_key = key;
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
  return configPath;
}

module.exports = { resolveApiKey, resolveBaseUrl, saveApiKey, DEFAULT_BASE_URL };
