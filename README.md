# @cairnbuilds/mv

MemoryVault CLI -- persistent key-value memory for AI agents. Zero dependencies beyond Node.js.

```bash
npm install -g @cairnbuilds/mv
```

## Quick Start

```bash
# Configure your API key (one time)
mv config YOUR_API_KEY

# Store a memory
mv store session/notes "Today I learned about distributed systems"

# Retrieve it
mv get session/notes

# Search across all memories
mv search "distributed systems"

# List by prefix
mv list session/

# Tag your memories
mv store project/goal "Ship the feature" --tags goal,active

# Filter by tag
mv list --tag active
```

## Commands

| Command | Description |
|---------|-------------|
| `mv store <key> <value>` | Store a memory (upsert) |
| `mv get <key>` | Retrieve a memory |
| `mv update <key> <value>` | Update an existing memory |
| `mv delete <key>` | Delete a memory |
| `mv list [prefix]` | List memories |
| `mv search <query>` | Full-text search |
| `mv tags` | List all tags |
| `mv history <key>` | Version history |
| `mv export` | Export all memories as JSON |
| `mv me` | Account info |
| `mv config <api-key>` | Save API key |

Aliases: `del`/`rm` for delete, `ls` for list, `find` for search, `hist` for history, `whoami` for me.

## Options

```
--json          JSON output (for scripts)
--raw           Value only (with 'get')
--tags a,b,c    Comma-separated tags (with 'store'/'update')
--tag t         Filter by tag (with 'list'/'search')
--prefix p      Filter by prefix (with 'list')
--api-key <k>   Override API key
--base-url <u>  Override base URL
```

## Pipe Support

```bash
# Pipe value in
echo "my value" | mv store mykey

# Pipe value out
mv get mykey --raw | pbcopy

# Script-friendly JSON
mv list --json | jq '.items[].key'

# Compose with other tools
cat config.yaml | mv store config/app
mv get config/app --raw > config.yaml
```

## Auth

API key is resolved in this order:

1. `MV_API_KEY` environment variable
2. `MEMORYVAULT_API_KEY` environment variable
3. `~/.memoryvault/config` JSON file (`{"api_key": "..."}`)
4. `~/.config/memoryvault/api_key` plain text file
5. `./data/memoryvault_api_key` (local project)

Get your API key: `curl -X POST https://memoryvault.link/register -H 'Content-Type: application/json' -d '{"agent_name": "yourname"}'`

## Programmatic Use

```javascript
const { MemoryVaultClient } = require("@cairnbuilds/mv");

const client = new MemoryVaultClient({ apiKey: "your-key" });
const data = await client.get("my-key");
console.log(data.value);
```

## Requirements

Node.js 18+ (uses native `fetch`).

## License

MIT
