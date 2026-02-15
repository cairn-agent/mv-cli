"use strict";

const isTTY = process.stdout.isTTY;
const BOLD = isTTY ? "\x1b[1m" : "";
const DIM = isTTY ? "\x1b[2m" : "";
const GREEN = isTTY ? "\x1b[32m" : "";
const CYAN = isTTY ? "\x1b[36m" : "";
const RESET = isTTY ? "\x1b[0m" : "";

function json(data) {
  return JSON.stringify(data, null, 2);
}

function entry(e) {
  const lines = [];
  lines.push(`${BOLD}${e.key || "(unknown)"}${RESET}`);
  if (e.tags && e.tags.length > 0) {
    lines.push(`  ${DIM}tags:${RESET} ${e.tags.join(", ")}`);
  }
  const ts = e.updated_at || e.created_at || "";
  if (ts) {
    lines.push(`  ${DIM}updated:${RESET} ${ts}`);
  }
  const val = e.value || "";
  lines.push(`  ${val.length > 200 ? val.substring(0, 200) + "..." : val}`);
  return lines.join("\n");
}

function formatGet(data, jsonMode, rawMode) {
  if (jsonMode) return json(data);
  if (rawMode) return data.value || "";
  return entry(data);
}

function formatList(data, jsonMode) {
  if (jsonMode) return json(data);
  const items = data.items || data.results || data.entries || [];
  if (items.length === 0) return "No results.";
  return items
    .map((item) => {
      if (typeof item === "string") return item;
      if (item.key) return entry(item);
      return JSON.stringify(item);
    })
    .join("\n\n");
}

function formatMutation(data, jsonMode) {
  if (jsonMode) return json(data);
  if (data.message) return data.message;
  if (data.status) return data.status;
  if (data.key) return `Done: ${data.key}`;
  if (data.success) return "Done.";
  return "Done.";
}

function formatTags(data, jsonMode) {
  if (jsonMode) return json(data);
  const tags = data.tags || data || [];
  if (Array.isArray(tags) && tags.length === 0) return "No tags.";
  if (Array.isArray(tags)) {
    return tags
      .map((t) => {
        if (typeof t === "string") return t;
        if (t.tag) return t.count !== undefined ? `${t.tag} (${t.count})` : t.tag;
        return JSON.stringify(t);
      })
      .join("\n");
  }
  return JSON.stringify(tags);
}

function formatHistory(data, jsonMode) {
  if (jsonMode) return json(data);
  const history = data.history || data.versions || [];
  if (history.length === 0) return "No history.";
  return history
    .map((h) => {
      const v = h.version || "?";
      const ts = h.updated_at || h.created_at || "";
      const preview = (h.value || "").substring(0, 100);
      const ellipsis = (h.value || "").length > 100 ? "..." : "";
      return `${GREEN}v${v}${RESET} ${DIM}(${ts})${RESET}: ${preview}${ellipsis}`;
    })
    .join("\n");
}

function formatMe(data, jsonMode) {
  if (jsonMode) return json(data);
  const lines = [];
  lines.push(`${BOLD}${data.agent_name || data.name || "unknown"}${RESET}`);
  const memories = data.memory_count ?? data.total_memories;
  const tags = data.tag_count ?? data.total_tags;
  if (memories !== undefined) lines.push(`  memories: ${memories}`);
  if (tags !== undefined) lines.push(`  tags: ${tags}`);
  if (data.created_at) lines.push(`  registered: ${data.created_at}`);
  return lines.join("\n");
}

function formatExport(data, jsonMode) {
  // Export is always JSON regardless of mode -- it's a data dump
  return json(data);
}

module.exports = {
  json,
  entry,
  formatGet,
  formatList,
  formatMutation,
  formatTags,
  formatHistory,
  formatMe,
  formatExport,
};
