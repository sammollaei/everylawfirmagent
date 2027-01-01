// Copy gate on the built output: banned wording, CA 7.x footer, the "every" rule, no forms.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { REQUIRED_DISCLAIMER } from "./validate.mjs";

export const BANNED = [
  [/guarantee/i, "guarantee"],
  [/\bwill win\b/i, "will win"],
  [/maximi[sz]e (your )?recovery/i, "maximize recovery"],
  [/specialist/i, "specialist"],
  [/\bexpert/i, "expert"],
  [/best lawyer/i, "best lawyer"],
  [/\bget paid\b/i, "get paid"],
  [/\bcompliant\b/i, "compliant"],
  [/\bsav(e|es|ed|ing)\b[^.\n]{0,40}\b\d+(\.\d+)?\s*(hours?|hrs|minutes?)\b/i, "unsourced time-saved claim"],
  [/\b\d+(\.\d+)?\s*(hours?|hrs)\s+(saved|back)\b/i, "unsourced time-saved claim"],
  [/\bhire us\b|free consultation|call us (now|today)|contact us/i, "CTA to hire a firm"],
  [/<form\b|<input[^>]+type="(email|tel)"/i, "contact form"],
];
export const EVERY_OK = /\b[Ee]very one we found\b|Every Law Firm Agent|everylawfirmagent/g;

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

export function gate(out, { pages, site, counts }) {
  const errors = [];
  for (const file of walk(out)) {
    if (!/\.(html|md|txt|json|xml)$/.test(file)) continue;
    const rel = file.slice(out.length - 1);
    const body = readFileSync(file, "utf8");
    for (const [re, name] of BANNED) {
      const m = body.match(re);
      if (m) errors.push(`${rel}: banned "${name}" near "${context(body, m.index)}"`);
    }
    const stripped = body.replace(EVERY_OK, "");
    const ev = stripped.match(/\bevery/i);
    if (ev) errors.push(`${rel}: "every" outside "every one we found" near "${context(stripped, ev.index)}"`);
    for (const m of body.matchAll(/every one we found/gi)) {
      const win = body.slice(m.index, m.index + 400);
      if (!/(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}/.test(win)) errors.push(`${rel}: "every one we found" without a date`);
    }
  }
  // Meta descriptions on every HTML page except 404: 70 to 160 characters after decoding, unique, and not cut off with "...".
  const seenDesc = new Map();
  for (const file of walk(out)) {
    if (!file.endsWith(".html") || file.endsWith("/404.html")) continue;
    const rel = file.slice(out.length - 1);
    const m = readFileSync(file, "utf8").match(/<meta name="description" content="([^"]*)"/);
    if (!m) { errors.push(`${rel}: missing meta description`); continue; }
    const d = m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    if (d.length < 70 || d.length > 160) errors.push(`${rel}: meta description is ${d.length} characters (needs 70-160)`);
    if (/(\.\s*){2,}$|\u2026\s*$/.test(d)) errors.push(`${rel}: meta description ends with "..", "..." or an ellipsis`);
    if (seenDesc.has(d)) errors.push(`${rel}: meta description duplicates ${seenDesc.get(d)}`);
    else seenDesc.set(d, rel);
  }
  // Footer on each page and its twin; publisher line in llms.txt.
  if (site.disclaimer !== REQUIRED_DISCLAIMER) errors.push("data: disclaimer is not the exact required text");
  // Every HTML page, .md twin and machine text file must carry the exact disclaimer and the publisher line.
  for (const file of walk(out)) {
    if (!/\.(html|md|txt)$/.test(file) || file.endsWith("/robots.txt")) continue;
    const rel = file.slice(out.length - 1);
    const body = readFileSync(file, "utf8");
    // The IndexNow key file carries no disclaimer by design. Exempt only a root-level file with a 32-hex name whose body is exactly that name.
    const keyName = rel.match(/^\/([0-9a-f]{32})\.txt$/);
    if (keyName && body === keyName[1]) continue;
    // The SealKeeper domain-verification file carries no disclaimer by design. Exempt only that exact path when its body is exactly the token in src/.
    if (rel === "/.well-known/sealkeeper-claim.txt" && body === readFileSync(new URL("../src/sealkeeper-claim.txt", import.meta.url), "utf8").trim() && /^[A-Za-z0-9]{20,100}$/.test(body)) continue;
    if (!body.includes(REQUIRED_DISCLAIMER)) errors.push(`${rel}: missing the exact disclaimer`);
    if (rel !== "/robots.txt" && !body.includes(site.publisher.line)) errors.push(`${rel}: missing publisher line`);
    if (/Wilshire|90024/.test(body)) errors.push(`${rel}: contains an address`);
  }
  // Trackers: Google Analytics 4 and Microsoft Clarity only, on HTML pages only.
  // GA4 is a tag in each HTML page; Clarity is injected by /assets/analytics.js, which only HTML pages load.
  // Agent-readable files (.md, .json, .txt, .xml) must not mention either tracker, except /privacy.md and
  // llms-full.txt, which carry the privacy text (they may name the trackers but never their loader URLs or IDs).
  const ga = site.analytics.measurement_id;
  const clarityId = "1020k16ncpq";
  const privacyText = new Set(["/privacy.md", "/llms-full.txt"]);
  const gaLoader = /googletagmanager|google-analytics|\bgtag\b|\bga4\b|google analytics|analytics\.js/i;
  const gaId = /G-[A-Z0-9]{8,}|\bGA4\b/;
  const gaLoaderInPrivacy = /googletagmanager|google-analytics|\bgtag\b|G-[A-Z0-9]{8,}|uses Google Analytics|analytics\.js/;
  // "clarity" is an ordinary word in task text ("edit for clarity"); the product is named "Clarity" or "Microsoft Clarity".
  const clarityAny = /clarity\.ms|1020k16ncpq|clarity\(|\bClarity\b|microsoft clarity/i;
  const clarityProduct = (body) => clarityLoader.test(body) || /\bClarity\b/.test(body) || /microsoft clarity/i.test(body);
  const clarityLoader = /clarity\.ms|1020k16ncpq|clarity\s*\(/i;
  // analytics.js must equal the expected program byte for byte, so the hostname gate, the Clarity loader and the mirror cannot be altered or commented out.
  const expectedEvents = 'document.addEventListener("click",function(e){var el=e.target&&e.target.closest?e.target.closest("button[data-copy],a[href]"):null;if(!el)return;var n,s,m;if(el.tagName==="BUTTON"){var id=el.getAttribute("data-copy");if(id==="mcp-cmd"||id==="mcp-url")n="mcp_setup_copy";else if(/^(prompt|agent-prompt|dept-prompt|pack-prompt|audit-prompt|rules-prompt)$/.test(id)){n="copy_prompt";m=location.pathname.match(/^\\/tasks\\/([a-z0-9]+(?:-[a-z0-9]+)*)\\/?$/);s=m&&m[1]}}else{var h=el.getAttribute("href")||"";m=h.match(/^(?:https:\\/\\/everylawfirmagent\\.com)?\\/tasks\\/([a-z0-9]+(?:-[a-z0-9]+)*)\\/(template|SKILL)\\.md(?:[?#].*)?$/);if(m){n=m[2]==="template"?"template_download":"skill_download";s=m[1]}}if(!n)return;var p={};if(s)p.task_slug=s;gtag("event",n,p);clarity("event",n)},true);';
  const expectedClarity = '(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,"clarity","script","' + clarityId + '");';
  const expectedAnalytics = 'if(location.hostname==="everylawfirmagent.com"){window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config","' + ga + '");' + expectedClarity + expectedEvents + '}\n';
  const analyticsJs = readFileSync(out + "assets/analytics.js", "utf8");
  if (analyticsJs !== expectedAnalytics) errors.push("/assets/analytics.js: does not match the expected GA4 + Clarity program gated on hostname everylawfirmagent.com");
  // Parse a tag's attributes properly, so text inside another attribute's value (data-note="src=...") is never read as an attribute.
  const parseAttrs = (attrs) => { const out = {}; for (const m of attrs.matchAll(/([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g)) { const k = m[1].toLowerCase(); if (!(k in out)) out[k] = m[2] ?? m[3] ?? m[4] ?? ""; } return out; };
  for (const file of walk(out)) {
    const rel = file.slice(out.length - 1);
    if (/\.(png|ico|svg|jpg|webp)$/.test(file)) continue;
    const body = readFileSync(file, "utf8");
    if (file.endsWith(".html")) {
      const tag = "https://www.googletagmanager.com/gtag/js?id=" + ga;
      const live = body.replace(/<!--[\s\S]*?-->/g, "");
      const scripts = [...live.matchAll(/<script\b([^>]*)>/gi)].map((m) => { const a = parseAttrs(m[1]); return { attrs: a, src: "src" in a ? a.src : null }; });
      const withSrc = scripts.filter((x) => x.src !== null);
      if (body.split(tag).length !== 2) errors.push(rel + ": GA4 tag must appear exactly once");
      if (!/<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-[A-Z0-9]+"><\/script>/.test(body)) errors.push(rel + ": GA4 tag is not async");
      const analyticsTags = withSrc.filter((x) => /(^|\/)analytics\.js([?#].*)?$/.test(x.src));
      if (analyticsTags.length !== 1 || analyticsTags[0].src !== "/assets/analytics.js" || !("defer" in analyticsTags[0].attrs) || "async" in analyticsTags[0].attrs) errors.push(rel + ": analytics.js must load exactly once, with defer");
      if (!body.includes(site.analytics.html_line)) errors.push(rel + ": missing analytics footer line");
      if (clarityLoader.test(body)) errors.push(rel + ": Clarity must be loaded from analytics.js, not from the HTML");
      for (const x of withSrc) {
        if (![tag, "/assets/analytics.js", "/assets/app.js"].includes(x.src)) errors.push(rel + ": script from an unapproved source: " + x.src);
      }
      for (const x of scripts) if (x.src === null && (x.attrs.type ?? "").toLowerCase() !== "application/ld+json") errors.push(rel + ": inline script other than JSON-LD");
    } else if (rel === "/assets/analytics.js") {
      continue;
    } else if (/\.(md|txt|json|xml|js)$/.test(file) || file.endsWith("/_headers") || !/\.[a-z0-9]+$/i.test(rel)) {
      if ((privacyText.has(rel) ? gaLoaderInPrivacy : gaLoader).test(body) || (!privacyText.has(rel) && gaId.test(body))) errors.push(rel + ": analytics reference in a non-HTML file");
      if (privacyText.has(rel) ? clarityLoader.test(body) : clarityProduct(body)) errors.push(rel + ": Clarity reference in a non-HTML file");
    }
  }
  const llms = readFileSync(out + "llms.txt", "utf8");
  const n = Number(llms.match(/> (\d+) law firm tasks/)?.[1]);
  const json = JSON.parse(readFileSync(out + "tasks.json", "utf8"));
  if (n !== json.tasks.length || n !== counts.N) errors.push(`count mismatch: llms.txt ${n}, tasks.json ${json.tasks.length}`);
  if (json.license !== "CC BY 4.0") errors.push("tasks.json license key is not CC BY 4.0");
  const ruleLines = readFileSync(out + "agent-rules.md", "utf8").split("\n").filter((l) => l.startsWith("- ")).length;
  if (ruleLines !== counts.RN) errors.push(`agent-rules.md has ${ruleLines} lines, expected ${counts.RN}`);
  // Dataset rich results: the homepage is the only page that emits a Dataset. A nested
  // Dataset on a task page is a separate Search Console item; task pages point isPartOf at the WebSite.
  const datasetPages = [];
  for (const file of walk(out)) {
    if (!file.endsWith(".html")) continue;
    const rel = file.slice(out.length - 1);
    const hits = readFileSync(file, "utf8").split('"@type":"Dataset"').length - 1;
    if (hits) datasetPages.push(`${rel} (${hits})`);
  }
  if (datasetPages.length !== 1 || datasetPages[0] !== "/index.html (1)") errors.push(`Dataset JSON-LD must appear once, on /index.html only; found ${datasetPages.join(", ") || "none"}`);
  const homeBlocks = [...readFileSync(out + "index.html", "utf8").matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  const homeDataset = homeBlocks.find((b) => b["@type"] === "Dataset");
  if (!homeDataset) errors.push("/index.html: missing Dataset JSON-LD");
  else for (const k of ["name", "description", "url", "license", "creator"]) if (homeDataset[k] == null || homeDataset[k] === "") errors.push(`/index.html: Dataset missing ${k}`);
  for (const file of walk(out).filter((f) => /\/tasks\/[^/]+\.html$/.test(f))) {
    const rel = file.slice(out.length - 1);
    const blocks = [...readFileSync(file, "utf8").matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
    const work = blocks.find((b) => b["@type"] === "CreativeWork");
    const crumbs = blocks.find((b) => b["@type"] === "BreadcrumbList");
    const website = blocks.find((b) => b["@type"] === "WebSite");
    if (!website || !crumbs || !work) errors.push(`${rel}: expected WebSite, BreadcrumbList and CreativeWork JSON-LD`);
    else if (work.isPartOf?.["@type"] !== "WebSite" || !work.isPartOf.name || !work.isPartOf.url) errors.push(`${rel}: CreativeWork isPartOf must be a WebSite with name and url`);
  }
  // AI catalog and MCP Server Card: valid JSON, required members per the AI Catalog spec and the Server Card schema (SEP-2127), and the entry points at the card.
  try {
    const cat = JSON.parse(readFileSync(out + ".well-known/ai-catalog.json", "utf8"));
    const card = JSON.parse(readFileSync(out + ".well-known/mcp/server-card.json", "utf8"));
    if (cat.specVersion !== "1.0") errors.push("/.well-known/ai-catalog.json: specVersion must be \"1.0\"");
    if (!Array.isArray(cat.entries) || cat.entries.length === 0) errors.push("/.well-known/ai-catalog.json: entries must be a non-empty array");
    if (cat.host && typeof cat.host.displayName !== "string") errors.push("/.well-known/ai-catalog.json: host.displayName is required when host is present");
    const ids = new Set();
    for (const e of cat.entries ?? []) {
      for (const k of ["identifier", "type"]) if (typeof e[k] !== "string" || !e[k]) errors.push(`/.well-known/ai-catalog.json: entry missing ${k}`);
      if ((typeof e.url === "string") === (e.data !== undefined)) errors.push(`/.well-known/ai-catalog.json: entry ${e.identifier} must have exactly one of url or data`);
      if (ids.has(e.identifier)) errors.push(`/.well-known/ai-catalog.json: duplicate identifier ${e.identifier}`);
      ids.add(e.identifier);
    }
    const mcp = (cat.entries ?? []).filter((e) => e.type === "application/mcp-server-card+json");
    if (mcp.length !== 1 || mcp[0].url !== `${site.url}/.well-known/mcp/server-card.json`) errors.push("/.well-known/ai-catalog.json: expected one MCP Server Card entry pointing at /.well-known/mcp/server-card.json");
    if (card.$schema !== "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json") errors.push("/.well-known/mcp/server-card.json: wrong or missing $schema");
    if (typeof card.name !== "string" || !/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/.test(card.name)) errors.push("/.well-known/mcp/server-card.json: name must be reverse-DNS with one slash");
    if (typeof card.description !== "string" || card.description.length < 1 || card.description.length > 100) errors.push("/.well-known/mcp/server-card.json: description must be 1 to 100 characters");
    if (typeof card.version !== "string" || !card.version) errors.push("/.well-known/mcp/server-card.json: missing version");
    if (!Array.isArray(card.remotes) || !card.remotes.length || card.remotes.some((r) => !["streamable-http", "sse"].includes(r.type) || typeof r.url !== "string")) errors.push("/.well-known/mcp/server-card.json: remotes must list type (streamable-http or sse) and url");
    if (mcp.length === 1 && mcp[0].version && mcp[0].version !== card.version) errors.push("/.well-known/ai-catalog.json: entry version differs from the Server Card version");
  } catch (err) {
    errors.push(`AI catalog or Server Card missing or invalid JSON: ${err.message}`);
  }
  return errors;
}
const context = (s, i) => s.slice(Math.max(0, i - 40), i + 40).replace(/\s+/g, " ");

// Publisher credit: no firm name anywhere, and matching author/publisher metadata on every HTML page.
export function checkPublisher(out) {
  const errors = [];
  const wantPerson = { "@type": "Person", name: "Sam Mollaei", url: "https://ai.tovlaw.com/", sameAs: ["https://x.com/SamMollaeiEsq"] };
  for (const file of walk(out)) {
    if (!/\.(html|md|txt|json|xml)$/.test(file)) continue;
    const rel = file.slice(out.length - 1);
    const body = readFileSync(file, "utf8");
    if (/tov law/i.test(body)) errors.push(`${rel}: contains "Tov Law"`);
    if (/10 (law )?firms/i.test(body)) errors.push(`${rel}: firm-count byline`);
    if (file.endsWith(".html")) {
      if (!body.includes('<meta name="author" content="Sam Mollaei">')) errors.push(`${rel}: missing meta author`);
      const ld = body.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
      try {
        const j = JSON.parse(ld[1]);
        if (JSON.stringify(j.author) !== JSON.stringify(wantPerson) || JSON.stringify(j.publisher) !== JSON.stringify(wantPerson)) errors.push(`${rel}: JSON-LD author/publisher mismatch`);
      } catch { errors.push(`${rel}: JSON-LD missing or invalid`); }
    }
  }
  for (const f of ["tasks.json", "checks.json", "rules.json", "departments.json"]) {
    const j = JSON.parse(readFileSync(out + f, "utf8"));
    if (JSON.stringify(j.publisher) !== JSON.stringify(wantPerson)) errors.push(`/${f}: publisher field mismatch`);
    if (j.publisher_line !== "Published by Sam Mollaei, Esq.") errors.push(`/${f}: publisher_line wrong`);
    if (j.disclaimer !== REQUIRED_DISCLAIMER) errors.push(`/${f}: disclaimer field missing or not exact`);
    if (/Wilshire|90024|"address"/.test(JSON.stringify(j))) errors.push(`/${f}: contains an address`);
  }
  const near = (file, anchor) => { const b = readFileSync(out + file, "utf8"); const a = b.indexOf(anchor); const i = b.indexOf(REQUIRED_DISCLAIMER); return a >= 0 && i > a && i - a < 200; };
  if (!near("agent.html", "<h1>For AI agents</h1>") || !near("agent.md", "# For AI agents")) errors.push("/agent: disclaimer is not near the top");
  { const b = readFileSync(out + "agent-rules.md", "utf8"); if (b.indexOf(REQUIRED_DISCLAIMER) < 0 || b.indexOf(REQUIRED_DISCLAIMER) > 900) errors.push("agent-rules.md: disclaimer is not in the header"); }
  return errors;
}
