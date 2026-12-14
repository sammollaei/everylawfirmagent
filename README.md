# Every Law Firm Agent

[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/sammollaei/everylawfirmagent)

Also listed on [Glama](https://glama.ai/mcp/connectors/io.github.sammollaei/everylawfirmagent).

Law firm tasks an AI agent can do, with checks and rules.

[everylawfirmagent.com](https://everylawfirmagent.com) lists 113 tasks across 11
departments. Each one has a risk label, a copy-paste prompt that uses fictional
data, a human review checkpoint, and a public, dated source. The site also has
30 checks for whether AI tools can find a law firm and 33 rules for a law firm's
AI agents.

Published by Sam Mollaei, Esq. More from Sam at [ai.tovlaw.com](https://ai.tovlaw.com/).

Data is free to reuse under [CC BY 4.0](LICENSE-DATA); code is under the [MIT License](LICENSE).

## Start here

- **People:** browse [everylawfirmagent.com](https://everylawfirmagent.com), filter by department or risk, and copy a prompt.
- **Agents:** read [/llms.txt](https://everylawfirmagent.com/llms.txt) for the index, or fetch [/tasks.json](https://everylawfirmagent.com/tasks.json) for every task as JSON. Every page also has a Markdown twin at the same path plus `.md`.
- **Your firm's agents:** download [/agent-rules.md](https://everylawfirmagent.com/agent-rules.md), a plain rules file you can give an agent.

## Install the agent skill

The [`everylawfirmagent` skill](skills/everylawfirmagent/SKILL.md) teaches an agent to read the directory, filter by department and risk, show the human review checkpoint for each task, refuse to automate never-automate tasks, and keep the disclaimer. It is text only.

```sh
# Claude Code plugin
/plugin marketplace add sammollaei/everylawfirmagent
/plugin install everylawfirmagent@everylawfirmagent

# skills.sh
npx skills add sammollaei/everylawfirmagent
```

Or copy `skills/everylawfirmagent/` into your host's skill folder.

## Connect the MCP server

A read-only remote MCP server (Streamable HTTP, no auth) at `https://mcp.everylawfirmagent.com/mcp` has four tools: `search_tasks`, `get_task`, `list_departments` and `get_rules`. It reads the live JSON files, so counts match the site, and each result carries the disclaimer and the CC BY 4.0 attribution.

```sh
claude mcp add --transport http everylawfirmagent https://mcp.everylawfirmagent.com/mcp
```

Other clients: add a remote Streamable HTTP server with that URL. Source and smoke test are in [mcp/](mcp/README.md).

## Agent-readable files

| Path | What it is |
|---|---|
| [/llms.txt](https://everylawfirmagent.com/llms.txt) | index for language models, with counts |
| [/llms-full.txt](https://everylawfirmagent.com/llms-full.txt) | full text of all pages |
| [/tasks.json](https://everylawfirmagent.com/tasks.json) | all tasks |
| [/checks.json](https://everylawfirmagent.com/checks.json) | the 30 audit checks |
| [/rules.json](https://everylawfirmagent.com/rules.json) | the 33 rules |
| [/departments.json](https://everylawfirmagent.com/departments.json) | the 11 departments |
| [/agent-rules.md](https://everylawfirmagent.com/agent-rules.md) | downloadable rules file |
| [/sitemap.xml](https://everylawfirmagent.com/sitemap.xml) | every page |

## How it's built

One data file, [data/tasks.json](data/tasks.json), generates the whole site. No
framework and no npm dependencies. The build refuses to publish an entry unless
its source URL is live, its evidence phrases appear on that page, its prompt uses
fictional data, and its copy passes a gate written around California Rules of
Professional Conduct 7.1 to 7.5.

```sh
mkdir -p sources
curl -s https://lawfirmskills.com/skills.json -o sources/lawfirmskills-skills.json
CHECK_DATE=2026-12-10 npm run fetch-sources   # re-check every cited URL
npm run build                                 # validate, render site-out/, run the gate
npm run serve                                 # preview on http://localhost:8788
node scripts/proofs.mjs http://localhost:8788 # 26 proof checks
```

[AGENTS.md](AGENTS.md) has the data schema, the sourcing and copy rules, and the
full command reference. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to
suggest a task.

## Licenses

| Part | License |
|---|---|
| Content and data: `data/tasks.json` and the generated site content (tasks, checks, rules, JSON, Markdown, `llms.txt`) | [CC BY 4.0](LICENSE-DATA). Attribute "Every Law Firm Agent (https://everylawfirmagent.com)" |
| Code: `scripts/`, `src/`, `mcp/`, `skills/`, the plugin files, `package.json` and the build tooling | [MIT](LICENSE) |

Cited sources belong to their publishers. Tool names are trademarks of their owners.

## Disclaimer

Every Law Firm Agent is not a law firm and does not provide legal services or legal advice. Nothing on this site creates an attorney-client relationship. It is general information for lawyers and law firm staff and may not reflect current law in your jurisdiction. AI output must be reviewed by a licensed attorney before use. Examples use fictional data. Tools are named for reference only; no endorsement, affiliate links or paid placements.
