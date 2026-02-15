#!/usr/bin/env node
"use strict";

const { MemoryVaultClient, MemoryVaultError } = require("../lib/client");
const { resolveApiKey, resolveBaseUrl, saveApiKey } = require("../lib/config");
const fmt = require("../lib/format");

const VERSION = "1.0.0";

// ─── Argument Parsing ─────────────────────────────────────────────────

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = { json: false, raw: false, apiKey: null, baseUrl: null };
  const positional = [];
  let seenCommand = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    // Known global options work anywhere
    if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--raw") {
      opts.raw = true;
    } else if (arg === "--api-key" && i + 1 < args.length) {
      opts.apiKey = args[++i];
    } else if (arg === "--base-url" && i + 1 < args.length) {
      opts.baseUrl = args[++i];
    } else if (arg === "--tags" && i + 1 < args.length) {
      opts.tags = args[++i];
    } else if (arg === "--tag" && i + 1 < args.length) {
      opts.tag = args[++i];
    } else if (arg === "--prefix" && i + 1 < args.length) {
      opts.prefix = args[++i];
    } else if (arg === "--version" || arg === "-v") {
      console.log(VERSION);
      process.exit(0);
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg.startsWith("-") && !seenCommand) {
      die(`Unknown option: ${arg}\nRun 'mvault --help' for usage.`);
    } else {
      // After the command, unknown flags become positional args
      // (e.g., 'config --show' passes '--show' to config handler)
      if (!seenCommand && !arg.startsWith("-")) seenCommand = true;
      positional.push(arg);
    }
  }

  return { opts, positional };
}

// ─── Helpers ──────────────────────────────────────────────────────────

function die(msg) {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

function readStdin() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      resolve(null);
      return;
    }
    let data = "";
    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data.trim() || null));
    // Timeout after 100ms if no data
    setTimeout(() => resolve(data.trim() || null), 100);
  });
}

function parseTags(tagStr) {
  if (!tagStr) return [];
  return tagStr.split(",").map((t) => t.trim()).filter(Boolean);
}

// ─── Help ─────────────────────────────────────────────────────────────

const HELP = `
mvault -- MemoryVault CLI (zero dependencies)
https://memoryvault.link

Usage:
  mvault store <key> <value> [--tags a,b,c]   Store a memory (upsert)
  mvault get <key> [--raw]                     Get a memory
  mvault update <key> <value> [--tags a,b,c]   Update a memory
  mvault list [prefix] [--tag t]               List memories
  mvault search <query> [--tag t]              Search memories
  mvault delete <key>                          Delete a memory
  mvault tags                                  List all tags
  mvault history <key>                         Show version history
  mvault export                                Export all memories (JSON)
  mvault me                                    Show account info
  mvault config <api-key>                      Save API key

Global options:
  --json          Output as JSON
  --raw           Value only (with 'get')
  --api-key <k>   Override API key
  --base-url <u>  Override base URL
  -v, --version   Show version
  -h, --help      Show this help

Pipe support:
  echo "value" | mvault store mykey           Read value from stdin
  mvault get mykey --raw | jq .               Pipe output

Auth (checked in order):
  1. MV_API_KEY environment variable
  2. MEMORYVAULT_API_KEY environment variable
  3. ~/.memoryvault/config {"api_key": "..."}
  4. ~/.config/memoryvault/api_key
  5. ./data/memoryvault_api_key

Install:
  npm install -g @cairnbuilds/mv

`.trim();

// ─── Commands ─────────────────────────────────────────────────────────

async function main() {
  const { opts, positional } = parseArgs(process.argv);
  const command = positional[0];

  if (opts.help || !command) {
    console.log(HELP);
    process.exit(opts.help ? 0 : 1);
  }

  // Config command doesn't need a client
  if (command === "config") {
    return handleConfig(positional.slice(1), opts);
  }

  const clientOpts = {};
  if (opts.apiKey) clientOpts.apiKey = opts.apiKey;
  if (opts.baseUrl) clientOpts.baseUrl = opts.baseUrl;
  const client = new MemoryVaultClient(clientOpts);

  try {
    let output;

    switch (command) {
      case "store":
        output = await cmdStore(client, positional.slice(1), opts);
        break;
      case "get":
        output = await cmdGet(client, positional.slice(1), opts);
        break;
      case "update":
        output = await cmdUpdate(client, positional.slice(1), opts);
        break;
      case "delete":
      case "del":
      case "rm":
        output = await cmdDelete(client, positional.slice(1), opts);
        break;
      case "list":
      case "ls":
        output = await cmdList(client, positional.slice(1), opts);
        break;
      case "search":
      case "find":
        output = await cmdSearch(client, positional.slice(1), opts);
        break;
      case "tags":
        output = await cmdTags(client, opts);
        break;
      case "history":
      case "hist":
        output = await cmdHistory(client, positional.slice(1), opts);
        break;
      case "export":
        output = await cmdExport(client, opts);
        break;
      case "me":
      case "whoami":
        output = await cmdMe(client, opts);
        break;
      default:
        die(`Unknown command: ${command}\nRun 'mvault --help' for usage.`);
    }

    if (output !== undefined && output !== null) {
      console.log(output);
    }
  } catch (err) {
    if (err instanceof MemoryVaultError) {
      if (opts.json) {
        console.error(JSON.stringify({ error: err.message, statusCode: err.statusCode }));
      } else {
        console.error(`Error: ${err.message}`);
      }
      process.exit(1);
    }
    throw err;
  }
}

// ─── store ─────────────────────────────────────────────────────────────

async function cmdStore(client, args, opts) {
  const key = args[0];
  if (!key) die("Usage: mvault store <key> <value> [--tags a,b,c]");

  let value = args.slice(1).join(" ");
  if (!value) {
    value = await readStdin();
  }
  if (!value) die("No value provided. Pass as argument or pipe via stdin.");

  const tags = parseTags(opts.tags);
  const data = await client.upsert(key, value, tags);
  return fmt.formatMutation(data, opts.json);
}

// ─── get ──────────────────────────────────────────────────────────────

async function cmdGet(client, args, opts) {
  const key = args[0];
  if (!key) die("Usage: mvault get <key> [--raw]");

  const data = await client.get(key);
  return fmt.formatGet(data, opts.json, opts.raw);
}

// ─── update ───────────────────────────────────────────────────────────

async function cmdUpdate(client, args, opts) {
  const key = args[0];
  if (!key) die("Usage: mvault update <key> <value> [--tags a,b,c]");

  let value = args.slice(1).join(" ");
  if (!value) {
    value = await readStdin();
  }
  if (!value) die("No value provided. Pass as argument or pipe via stdin.");

  const tags = opts.tags ? parseTags(opts.tags) : null;
  const data = await client.update(key, value, tags);
  return fmt.formatMutation(data, opts.json);
}

// ─── delete ───────────────────────────────────────────────────────────

async function cmdDelete(client, args, opts) {
  const key = args[0];
  if (!key) die("Usage: mvault delete <key>");

  const data = await client.del(key);
  return fmt.formatMutation(data, opts.json);
}

// ─── list ─────────────────────────────────────────────────────────────

async function cmdList(client, args, opts) {
  const prefix = opts.prefix || args[0] || null;
  const tag = opts.tag || null;
  const data = await client.list(prefix, tag);
  return fmt.formatList(data, opts.json);
}

// ─── search ───────────────────────────────────────────────────────────

async function cmdSearch(client, args, opts) {
  const query = args[0] || null;
  const tag = opts.tag || null;
  if (!query && !tag) die("Usage: mvault search <query> [--tag t]");

  const data = await client.search(query, tag);
  return fmt.formatList(data, opts.json);
}

// ─── tags ─────────────────────────────────────────────────────────────

async function cmdTags(client, opts) {
  const data = await client.tags();
  return fmt.formatTags(data, opts.json);
}

// ─── history ──────────────────────────────────────────────────────────

async function cmdHistory(client, args, opts) {
  const key = args[0];
  if (!key) die("Usage: mvault history <key>");

  const data = await client.history(key);
  return fmt.formatHistory(data, opts.json);
}

// ─── export ───────────────────────────────────────────────────────────

async function cmdExport(client, opts) {
  const data = await client.exportAll();
  return fmt.formatExport(data, opts.json);
}

// ─── me ───────────────────────────────────────────────────────────────

async function cmdMe(client, opts) {
  const data = await client.me();
  return fmt.formatMe(data, opts.json);
}

// ─── config ───────────────────────────────────────────────────────────

function handleConfig(args, opts) {
  if (args.length === 0 || args[0] === "--show") {
    const key = resolveApiKey();
    const url = resolveBaseUrl();
    if (key) {
      console.log(`API Key: ${key.substring(0, 8)}...${key.substring(key.length - 4)}`);
    } else {
      console.log("API Key: (not configured)");
    }
    console.log(`Base URL: ${url}`);
    return;
  }

  const apiKey = args[0];
  const configPath = saveApiKey(apiKey);
  console.log(`API key saved to ${configPath}`);
}

// ─── Run ──────────────────────────────────────────────────────────────

main().catch((err) => {
  console.error(`Fatal: ${err.message}`);
  process.exit(1);
});
