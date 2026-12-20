// Smoke test for the Every Law Firm Agent MCP server v0.2.0 (tools, resources, prompts).
const URL = process.argv[2] ?? "https://mcp.everylawfirmagent.com/mcp";
const results = [];
const rec = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`); };

let nextId = 1;
async function rpc(method, params = {}) {
  const res = await fetch(URL, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
  });
  return { status: res.status, body: await res.json() };
}

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "0.2.0" } });
rec("initialize", init.status === 200 && init.body.result?.serverInfo?.version === "0.2.0", `version=${init.body.result?.serverInfo?.version}`);

const tl = await rpc("tools/list");
const tNames = (tl.body.result?.tools || []).map((t) => t.name);
const reqTools = ["search_tasks", "get_task", "get_task_skill", "list_departments", "get_rules", "list_packs", "get_pack", "search_audit_checks", "list_tools"];
rec("tools/list (9 tools)", !reqTools.some((x) => !tNames.includes(x)), `found ${tNames.length}: ${tNames.join(", ")}`);

const s1 = await rpc("tools/call", { name: "search_tasks", arguments: { query: "", practice_area: "personal-injury", limit: 10 } });
const sc1 = s1.body.result?.structuredContent;
rec("search_tasks (practice_area)", !s1.body.result?.isError && sc1?.total_matches > 0, `matches=${sc1?.total_matches}`);

const gt = await rpc("tools/call", { name: "get_task", arguments: { slug: "intake-notes-to-case-summary" } });
rec("get_task", !gt.body.result?.isError && gt.body.result?.structuredContent?.task?.slug === "intake-notes-to-case-summary", `has skill_md=${Boolean(gt.body.result?.structuredContent?.task?.skill_md)}`);

const gts = await rpc("tools/call", { name: "get_task_skill", arguments: { slug: "intake-notes-to-case-summary" } });
rec("get_task_skill", !gts.body.result?.isError && gts.body.result?.structuredContent?.skill_md?.includes("name: intake-notes-to-case-summary"), `len=${gts.body.result?.structuredContent?.skill_md?.length}`);

const ld = await rpc("tools/call", { name: "list_departments", arguments: {} });
rec("list_departments", !ld.body.result?.isError && ld.body.result?.structuredContent?.count === 11, `count=${ld.body.result?.structuredContent?.count}`);

const gr = await rpc("tools/call", { name: "get_rules", arguments: {} });
rec("get_rules", !gr.body.result?.isError && gr.body.result?.structuredContent?.count === 33, `count=${gr.body.result?.structuredContent?.count}`);

const lp = await rpc("tools/call", { name: "list_packs", arguments: {} });
rec("list_packs", !lp.body.result?.isError && lp.body.result?.structuredContent?.count >= 8, `count=${lp.body.result?.structuredContent?.count}`);

const gp = await rpc("tools/call", { name: "get_pack", arguments: { slug: "solo-firm-starter" } });
rec("get_pack", !gp.body.result?.isError && gp.body.result?.structuredContent?.pack?.tasks?.length >= 6, `tasks=${gp.body.result?.structuredContent?.pack?.tasks?.length}`);

const sa = await rpc("tools/call", { name: "search_audit_checks", arguments: { group: "found", agent_runnable: "yes" } });
rec("search_audit_checks", !sa.body.result?.isError && sa.body.result?.structuredContent?.count > 0, `count=${sa.body.result?.structuredContent?.count}`);

const lt = await rpc("tools/call", { name: "list_tools", arguments: {} });
rec("list_tools", !lt.body.result?.isError && lt.body.result?.structuredContent?.count === 29, `count=${lt.body.result?.structuredContent?.count}`);

const rl = await rpc("resources/list");
rec("resources/list", rl.body.result?.resources?.length === 3, `count=${rl.body.result?.resources?.length}`);

const rt = await rpc("resources/templates/list");
rec("resources/templates/list", rt.body.result?.resourceTemplates?.length === 1, `count=${rt.body.result?.resourceTemplates?.length}`);

const rr1 = await rpc("resources/read", { uri: "elfa://tasks/intake-notes-to-case-summary" });
rec("resources/read task", rr1.body.result?.contents?.[0]?.text?.includes("name: intake-notes-to-case-summary"), `len=${rr1.body.result?.contents?.[0]?.text?.length}`);

const rr2 = await rpc("resources/read", { uri: "elfa://rules" });
rec("resources/read rules", rr2.body.result?.contents?.[0]?.text?.includes("Published by Sam Mollaei, Esq."), `len=${rr2.body.result?.contents?.[0]?.text?.length}`);

const pl = await rpc("prompts/list");
rec("prompts/list", pl.body.result?.prompts?.length === 3, `count=${pl.body.result?.prompts?.length}`);

const pg = await rpc("prompts/get", { name: "safe-task-runner", arguments: { slug: "intake-notes-to-case-summary" } });
rec("prompts/get", pg.body.result?.messages?.[0]?.content?.text?.includes("intake-notes-to-case-summary"), "returned prompt message");

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} MCP smoke checks passed against ${URL}`);
process.exit(bad.length ? 1 : 0);
