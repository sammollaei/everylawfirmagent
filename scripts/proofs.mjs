// Proof checks against a running copy of the site. Usage: node scripts/proofs.mjs [base]
// base defaults to http://localhost:8788; canonical links are rewritten to it.
import { createHash } from "node:crypto";

const BASE = process.argv[2] ?? "http://localhost:8788";
const CANON = "https://everylawfirmagent.com";
const local = (u) => u.replace(CANON, BASE);
const results = [];
const record = (name, pass, detail) => { results.push({ name, pass, detail }); console.log(`${pass ? "PASS" : "FAIL"}  ${name}: ${detail}`); };
const get = async (path, ua) => {
  const r = await fetch(path.startsWith("http") ? path : BASE + path, { headers: ua ? { "User-Agent": ua } : {}, redirect: "manual", signal: AbortSignal.timeout(30000) });
  return { status: r.status, type: r.headers.get("content-type") ?? "", body: await r.text() };
};
const pool = async (items, n, fn) => {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
};

// 1. Sitemap pages and .md twins
const sitemap = await get("/sitemap.xml");
const locs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => local(m[1]));
const twin = (u) => (new URL(u).pathname === "/" ? BASE + "/index.md" : u + ".md");
const pageRes = await pool(locs, 20, async (u) => [u, (await get(u)).status, await get(twin(u))]);
const badPages = pageRes.filter(([, s]) => s !== 200).map(([u, s]) => `${u} ${s}`);
const badTwins = pageRes.filter(([, , t]) => t.status !== 200 || !t.type.startsWith("text/markdown")).map(([u, , t]) => `${twin(u)} ${t.status} ${t.type}`);
record("sitemap pages 200", badPages.length === 0, `${locs.length - badPages.length}/${locs.length} OK${badPages.length ? "; " + badPages.slice(0, 5).join(", ") : ""}`);
record(".md twins 200 text/markdown", badTwins.length === 0, `${locs.length - badTwins.length}/${locs.length} OK, ${badTwins.length} missing${badTwins.length ? "; " + badTwins.slice(0, 5).join(", ") : ""}`);

// 2. tasks.json vs llms.txt
const tj = await get("/tasks.json");
const llms = await get("/llms.txt");
const json = JSON.parse(tj.body);
const llmsCount = Number(llms.body.match(/> (\d+) law firm tasks/)?.[1]);
record("/tasks.json", tj.status === 200 && tj.type.startsWith("application/json") && json.license === "CC BY 4.0" && json.tasks.length === llmsCount && json.count === llmsCount,
  `${tj.status} ${tj.type}; license=${json.license}; tasks=${json.tasks.length}; count=${json.count}; llms.txt=${llmsCount}`);
for (const [p, key] of [["/checks.json", "checks"], ["/rules.json", "rules"], ["/departments.json", "departments"]]) {
  const r = await get(p); const j = JSON.parse(r.body);
  record(p, r.status === 200 && r.type.startsWith("application/json") && j[key].length === j.count && j.license === "CC BY 4.0", `${r.status} ${r.type}; ${key}=${j[key].length}`);
}

// 3. Required files
for (const p of ["/tasks.md", "/llms.txt", "/llms-full.txt", "/agent", "/agent.md", "/sitemap.xml", "/robots.txt", "/audit", "/checks.md", "/rules", "/rules.md", "/agent-rules.md", "/privacy", "/terms", "/support"]) {
  const r = await get(p);
  record(`GET ${p}`, r.status === 200, `${r.status} ${r.type}`);
}
const rf = await get("/agent-rules.md");
const ruleLines = rf.body.split("\n").filter((l) => l.startsWith("- ")).length;
const rj = JSON.parse((await get("/rules.json")).body);
record("agent-rules.md matches rules.json", rf.type.startsWith("text/markdown") && ruleLines === rj.rules.length && rj.rules.every((r) => rf.body.includes(r.rules_file_line)), `${ruleLines} lines, ${rj.rules.length} rules, ${rf.type}`);
const robots = (await get("/robots.txt")).body;
record("robots.txt allows all", !/Disallow:\s*\/\S*/i.test(robots) && /Allow: \//.test(robots), robots.split("\n")[0] + " ... no Disallow");

// 4. Links in llms.txt
const links = [...llms.body.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1]);
const linkRes = await pool(links, 20, async (u) => [u, (await get(local(u))).status]);
const badLinks = linkRes.filter(([, s]) => s !== 200);
record("llms.txt links", badLinks.length === 0, `${links.length - badLinks.length}/${links.length} OK (${links.filter((u) => !u.startsWith(CANON)).length} external)${badLinks.length ? "; " + badLinks.slice(0, 5).join(", ") : ""}`);

// 5. User-agent matrix
const UAS = { browser: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  GPTBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
  "OAI-SearchBot": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  ClaudeBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  PerplexityBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  Googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  CCBot: "CCBot/2.0 (https://commoncrawl.org/faq/)" };
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);
const matrix = [];
for (const p of ["/", "/llms.txt", "/tasks.md", "/tasks.json", "/audit", "/rules", "/agent-rules.md"]) {
  const ref = await get(p, UAS.browser);
  for (const [name, ua] of Object.entries(UAS)) {
    const r = await get(p, ua);
    matrix.push({ p, name, ok: r.status === 200 && hash(r.body) === hash(ref.body), status: r.status });
  }
}
const badUa = matrix.filter((m) => !m.ok);
record("UA matrix (6 crawlers + browser, 7 paths)", badUa.length === 0, `${matrix.length - badUa.length}/${matrix.length} 200 with identical body${badUa.length ? "; " + badUa.map((m) => `${m.name} ${m.p} ${m.status}`).join(", ") : ""}`);

// 6. Load test: 200 requests, 50 concurrent
const targets = Array.from({ length: 200 }, (_, i) => ["/tasks.json", "/tasks/client-case-update-email", "/", "/llms.txt"][i % 4]);
const t0 = Date.now();
const loads = await pool(targets, 50, async (p) => (await get(p)).status);
const fiveXX = loads.filter((s) => s >= 500).length, non200 = loads.filter((s) => s !== 200).length;
record("load test 200 requests", fiveXX === 0, `${loads.length} requests, ${fiveXX} 5xx, ${non200} non-200, ${Date.now() - t0} ms`);


// 7. v2 endpoints: /packs, /tools, /.well-known/*, and all /tasks/<slug>/SKILL.md
const v2Urls = ["/packs", "/packs.md", "/packs.json", "/tools", "/tools.md", "/tools.json", "/.well-known/mcp.json", "/.well-known/agent-skills/index.json", "/.well-known/ai-catalog.json", "/.well-known/mcp/server-card.json", "/.well-known/sealkeeper-claim.txt", "/templates", "/templates.md", "/practice", "/practice.md"];
const v2Res = await pool(v2Urls, 8, async (p) => ({ p, status: (await get(p)).status }));
const v2Bad = v2Res.filter((x) => x.status !== 200);
record("v2 endpoints (/packs, /tools, /.well-known/*, /templates, /practice)", v2Bad.length === 0, `${v2Res.length - v2Bad.length}/${v2Res.length} 200${v2Bad.length ? "; bad: " + v2Bad.map((x) => `${x.p} (${x.status})`).join(", ") : ""}`);

const skillPaths = (JSON.parse((await get("/tasks.json")).body).tasks || []).map((t) => `/tasks/${t.slug}/SKILL.md`);
const skillRes = await pool(skillPaths, 16, async (p) => ({ p, status: (await get(p)).status }));
const skillBad = skillRes.filter((x) => x.status !== 200);
record("all task SKILL.md files 200", skillBad.length === 0, `${skillRes.length - skillBad.length}/${skillRes.length} 200${skillBad.length ? "; bad: " + skillBad.slice(0, 5).map((x) => x.p).join(", ") : ""}`);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} proofs passed against ${BASE}`);
process.exit(failed.length ? 1 : 0);
