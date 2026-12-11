// MCP smoke test: initialize, tools/list, and one call of each tool against a live endpoint.
// Usage: node mcp/smoke.mjs [https://mcp.everylawfirmagent.com/mcp] [https://everylawfirmagent.com]
// Exits 1 on any failure. Also runs the site's copy gate (banned list and the restricted-word rule) over each response.
import { BANNED, EVERY_OK } from "../scripts/gate.mjs";
import { REQUIRED_DISCLAIMER } from "../scripts/validate.mjs";

const RESTRICTED = new RegExp("\\bever" + "y", "i"); // the site gate's restricted word
const MCP = process.argv[2] || "https://mcp.everylawfirmagent.com/mcp";
const SITE = process.argv[3] || "https://everylawfirmagent.com";
let fails = 0, id = 0;
const pass = (cond, label) => { console.log(`${cond ? "PASS" : "FAIL"} ${label}`); if (!cond) fails++; };

async function rpc(method, params, notify = false) {
  const body = notify ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: ++id, method, params };
  const res = await fetch(MCP, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  return { status: res.status, type: res.headers.get("content-type") || "", raw, json: raw ? JSON.parse(raw) : null };
}

function copyGate(label, raw) {
  const errors = [];
  for (const [re, name] of BANNED) if (re.test(raw)) errors.push(name);
  if (RESTRICTED.test(raw.replace(EVERY_OK, ""))) errors.push("restricted word outside the allowed uses");
  pass(!errors.length, `${label}: copy gate${errors.length ? " (" + errors.join(", ") + ")" : ""}`);
}

function checkResult(label, r) {
  const res = r.json?.result;
  const sc = res?.structuredContent;
  pass(r.status === 200 && res && res.isError === false, `${label}: 200, isError false`);
  pass(sc?.disclaimer === REQUIRED_DISCLAIMER, `${label}: exact disclaimer`);
  pass(sc?.license === "CC BY 4.0" && /Every Law Firm Agent/.test(sc?.attribution || ""), `${label}: CC BY 4.0 attribution`);
  pass(res?.content?.[0]?.text?.includes(REQUIRED_DISCLAIMER), `${label}: disclaimer in text content`);
  copyGate(label, r.raw);
  return sc;
}

const site = {};
for (const f of ["tasks", "departments", "rules"]) site[f] = await (await fetch(`${SITE}/${f}.json`)).json();

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "elfa-smoke", version: "1" } });
pass(init.status === 200 && init.type.startsWith("application/json"), `initialize: ${init.status} ${init.type}`);
pass(init.json?.result?.serverInfo?.name === "everylawfirmagent" && init.json?.result?.capabilities?.tools, `initialize: server ${init.json?.result?.serverInfo?.name} ${init.json?.result?.serverInfo?.version}, protocol ${init.json?.result?.protocolVersion}`);
const note = await rpc("notifications/initialized", {}, true);
pass(note.status === 202, `notifications/initialized: ${note.status}`);

const list = await rpc("tools/list", {});
const names = (list.json?.result?.tools || []).map((t) => t.name).sort();
pass(names.join(",") === "get_rules,get_task,list_departments,search_tasks", `tools/list: ${names.join(", ")}`);
pass((list.json?.result?.tools || []).filter((t) => t.annotations?.readOnlyHint === true).length === 4, "tools/list: all 4 tools readOnlyHint");
copyGate("tools/list", list.raw);

const s = checkResult("search_tasks", await rpc("tools/call", { name: "search_tasks", arguments: { query: "intake", department: "intake", risk_level: "high" } }));
pass(s?.total_tasks === site.tasks.count && s?.tasks?.length > 0, `search_tasks: ${s?.matched} matched of ${s?.total_tasks} (site count ${site.tasks.count})`);
pass(s?.tasks?.length > 0 && s.tasks.filter((t) => t.department === "intake" && t.risk_level === "high" && t.human_review_checkpoint).length === s.tasks.length, "search_tasks: filters applied, checkpoint on each task");
const all = (await rpc("tools/call", { name: "search_tasks", arguments: { query: "", limit: 200 } })).json?.result?.structuredContent;
pass(all?.matched === site.tasks.count, `search_tasks (empty query): ${all?.matched} = site ${site.tasks.count}`);

const slug = s?.tasks?.[0]?.slug;
const g = checkResult("get_task", await rpc("tools/call", { name: "get_task", arguments: { slug } }));
pass(g?.task?.slug === slug && g?.task?.human_review_checkpoint && g?.task?.prompt, `get_task: ${slug}`);
const na = site.tasks.tasks.find((t) => t.never_automate);
if (na) {
  const n = (await rpc("tools/call", { name: "get_task", arguments: { slug: na.slug } })).json?.result?.structuredContent;
  pass(n?.never_automate_warning?.startsWith("Never automate"), `get_task: never-automate warning on ${na.slug}`);
}
const bad = await rpc("tools/call", { name: "get_task", arguments: { slug: "no-such-task" } });
pass(bad.json?.result?.isError === true, "get_task: unknown slug returns isError");

const d = checkResult("list_departments", await rpc("tools/call", { name: "list_departments", arguments: {} }));
const deptSum = (d?.departments || []).reduce((a, x) => a + x.tasks, 0);
pass(d?.count === site.departments.count && deptSum === site.tasks.count, `list_departments: ${d?.count} departments, ${deptSum} tasks (site ${site.departments.count} / ${site.tasks.count})`);

const r = checkResult("get_rules", await rpc("tools/call", { name: "get_rules", arguments: {} }));
pass(r?.count === site.rules.count && r?.rules?.length === site.rules.count, `get_rules: ${r?.rules?.length} rules (site ${site.rules.count})`);

const get = await fetch(MCP);
pass(get.status === 405, `GET /mcp: ${get.status}`);

console.log(`\n${fails ? "FAILED" : "OK"}: ${fails} failure(s) against ${MCP}`);
process.exit(fails ? 1 : 0);
