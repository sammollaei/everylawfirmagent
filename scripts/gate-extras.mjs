// Copy gate for the repo files that ship outside site-out/: the agent skill, plugin manifests,
// the MCP server source and its docs, and server.json. Same banned list and "every" rule as the site gate.
// Skill and MCP Markdown must also carry the exact disclaimer and the publisher line.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BANNED, EVERY_OK } from "./gate.mjs";
import { REQUIRED_DISCLAIMER } from "./validate.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const targets = [
  ...walk(join(root, "skills")),
  ...walk(join(root, ".claude-plugin")),
  ...walk(join(root, "mcp")).filter((f) => !f.includes("/.wrangler/")),
  join(root, "plugin.json"),
  join(root, "skills.sh.json"),
  join(root, "server.json"),
].filter((f) => existsSync(f) && /\.(md|json|jsonc|yaml|yml|js|mjs|txt)$/.test(f));

const errors = [];
for (const file of targets) {
  const rel = file.slice(root.length);
  const body = readFileSync(file, "utf8");
  for (const [re, name] of BANNED) {
    const m = body.match(re);
    if (m) errors.push(`${rel}: banned "${name}" near "${body.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, " ")}"`);
  }
  // In code, the gate's own constant name is not copy.
  const ev = body.replace(EVERY_OK, "").replace(/\bEVERY_OK\b/g, "").match(/\bevery/i);
  if (ev) errors.push(`${rel}: "every" outside the allowed uses`);
  if (/\.md$/.test(file)) {
    if (!body.includes(REQUIRED_DISCLAIMER)) errors.push(`${rel}: missing the exact disclaimer`);
    if (!body.includes("Published by Sam Mollaei, Esq.")) errors.push(`${rel}: missing publisher line`);
  }
  if (/tov law|Wilshire|90024|\b[0-9a-f]{32}\b/i.test(body)) errors.push(`${rel}: firm name, address or 32-hex id`);
}
if (errors.length) { console.error(errors.join("\n")); console.error(`gate-extras: ${errors.length} error(s)`); process.exit(1); }
console.log(`gate-extras: ${targets.length} files pass (skill, plugin, MCP)`);
