// Fetches every URL the data file cites, records status and date, and caches
// plain text so the generator can check evidence offline.
// Usage: node scripts/fetch-sources.mjs   (writes sources/checks.json + sources/cache/)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { cacheName } from "./validate.mjs";

const ROOT = decodeURIComponent(new URL("..", import.meta.url).pathname);
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36";
const data = JSON.parse(readFileSync(ROOT + "data/tasks.json", "utf8"));
const skills = JSON.parse(readFileSync(ROOT + "sources/lawfirmskills-skills.json", "utf8"));
const today = process.env.CHECK_DATE ?? new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

function collectUrls() {
  const urls = new Set();
  for (const t of data.tasks) {
    urls.add(t.receipt.url);
    if (t.related_guide) urls.add(t.related_guide);
    if (t.linked_skill) urls.add(t.linked_skill.page);
  }
  for (const tool of Object.values(data.tools)) urls.add(tool.url);
  for (const c of data.audit_checks ?? []) for (const s of c.sources) urls.add(s.url);
  for (const r of data.rules ?? []) for (const s of r.sources) urls.add(s.url);
  for (const s of skills.skills) { urls.add(s.page); urls.add(s.markdown); urls.add(s.skill_md); }
  
  urls.add(data.site.publisher.credit_source.url);
  urls.add(data.site.publisher.more_from.url);
  return [...urls].sort();
}

function toText(buf, contentType) {
  if (/pdf/.test(contentType)) {
    writeFileSync("/tmp/elfa-src.pdf", buf);
    return execFileSync("pdftotext", ["/tmp/elfa-src.pdf", "-"]).toString();
  }
  let t = buf.toString("utf8");
  if (/html/.test(contentType)) {
    t = t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;|&#x27;/g, "'").replace(/&quot;/g, '"');
  }
  return t;
}

const prev = existsSync(ROOT + "sources/checks.json") ? JSON.parse(readFileSync(ROOT + "sources/checks.json", "utf8")) : {};
mkdirSync(ROOT + "sources/cache", { recursive: true });
const out = {};
const urls = collectUrls();
for (const url of urls) {
  const tmp = "/tmp/elfa-body";
  let status = "000", type = "";
  try {
    const meta = execFileSync("curl", ["-sL", "--compressed", "-m", "40", "-A", UA, "-o", tmp, "-w", "%{http_code}\t%{content_type}", url]).toString();
    [status, type] = meta.split("\t");
  } catch { /* status stays 000 */ }
  const rec = { status: Number(status), content_type: type, checked: today };
  if (rec.status === 200) {
    writeFileSync(ROOT + "sources/cache/" + cacheName(url), toText(readFileSync(tmp), type).replace(/\s+/g, " "));
  } else if (prev[url]) rec.previous = prev[url];
  out[url] = rec;
  process.stdout.write(`${status} ${url}\n`);
}
writeFileSync(ROOT + "sources/checks.json", JSON.stringify(out, null, 2) + "\n");
const bad = Object.entries(out).filter(([, r]) => r.status !== 200);
console.log(`\n${urls.length} URLs, ${bad.length} not 200`);
process.exit(bad.length ? 1 : 0);
