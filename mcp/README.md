# Every Law Firm Agent MCP server

A read-only remote MCP server for the Every Law Firm Agent directory.

- **Endpoint:** `https://mcp.everylawfirmagent.com/mcp` (Streamable HTTP; JSON responses; no session)
- **Tools:** `search_tasks(query, department?, risk_level?, limit?)`, `get_task(slug)`, `list_departments()`, `get_rules()`
- **Data:** read from the live https://everylawfirmagent.com/tasks.json, departments.json and rules.json, cached for 5 minutes, so counts match the site.
- **No auth, no storage, no writes.** The Worker logs nothing itself and has Workers Logs turned off.
- Each tool result carries the site disclaimer and the CC BY 4.0 attribution.

## Connect

- **Claude Code:** `claude mcp add --transport http everylawfirmagent https://mcp.everylawfirmagent.com/mcp`
- **Other clients:** add a remote (Streamable HTTP) server with the URL above.

## Develop and deploy

The Worker is `src/index.js` with no dependencies. `wrangler.jsonc` holds no account ID; set it in the environment.

```sh
CLOUDFLARE_ACCOUNT_ID=<your account id> npx wrangler deploy --config mcp/wrangler.jsonc
node mcp/smoke.mjs https://mcp.everylawfirmagent.com/mcp   # initialize, tools/list, one call of each tool
```

`server.json` at the repo root describes this server for the official MCP registry. It has not been published to any registry or directory.

Every Law Firm Agent is not a law firm and does not provide legal services or legal advice. Nothing on this site creates an attorney-client relationship. It is general information for lawyers and law firm staff and may not reflect current law in your jurisdiction. AI output must be reviewed by a licensed attorney before use. Examples use fictional data. Tools are named for reference only; no endorsement, affiliate links or paid placements.

Published by Sam Mollaei, Esq. More from Sam at ai.tovlaw.com.
