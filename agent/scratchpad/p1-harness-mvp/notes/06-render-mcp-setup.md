# 06 — Render MCP server setup (Claude Code)

Setup once, persists across sessions. Adds the Render MCP server at user scope so it's available everywhere.

## One-shot setup

```bash
# Pull the API key from your .env (anywhere in your filesystem):
RENDER_KEY=$(grep '^RENDER_API_KEY=' /Users/jordantran/Agemo/microbots/.env | cut -d= -f2- | tr -d '"')

# Add Render MCP at USER scope (-s user = available in every project, not just this one)
claude mcp add --transport http -s user render https://mcp.render.com/mcp \
  --header "Authorization: Bearer $RENDER_KEY"

# Verify
claude mcp list | grep -i render
```

Then **restart Claude Code** (close + reopen) for it to load.

## What you get after setup

`mcp__render__*` tools become available:

- `list_services()` — all Render services
- `get_service(serviceId)` — one service detail
- `list_deploys(serviceId)` — deploy history
- `list_logs(resource, level, limit, text, statusCode)` — filtered logs
- `get_metrics(resourceId, metricTypes, httpLatencyQuantile)` — CPU, memory, latency, request count
- `list_postgres_instances()` / `get_postgres()` / `query_render_postgres(sql)` — Postgres
- `list_key_value()` / `get_key_value()` — Render Key Value (Redis-compatible)

## Why user scope (`-s user`)

| Scope | Available in | When to use |
|---|---|---|
| `local` (default) | Current project only | Throwaway / one-off |
| `project` | Anyone who clones the repo (`.mcp.json` committed) | Team-shared config |
| `user` | All your projects, all branches, all worktrees | **Personal infra/observability tools — what you want here** |

You chose user scope so the Render MCP works whether you're on `main`, on `jordan/microbot_harness_v0`, in a different worktree, or in another repo entirely.

## To remove later

```bash
claude mcp remove render
```

## Troubleshooting

- **`401 Unauthorized`**: API key expired or revoked. Get a fresh one at https://dashboard.render.com/u/*/settings#api-keys and re-run `claude mcp add` (it'll overwrite).
- **MCP doesn't show after restart**: `claude mcp list` shows "needs authentication" — re-run the add command with the bearer header.
- **No `mcp__render__*` tools listed**: Claude Code wasn't restarted after `claude mcp add`. Close and reopen the terminal session.
