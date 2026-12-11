// Local static server that mimics Workers static assets: auto-trailing-slash HTML lookup, 404.html, and _headers.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const OUT = decodeURIComponent(new URL("../site-out/", import.meta.url).pathname);
const PORT = Number(process.env.PORT ?? 8788);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

const rules = [];
let cur = null;
for (const line of readFileSync(OUT + "_headers", "utf8").split("\n")) {
  if (!line.trim()) continue;
  if (!/^\s/.test(line)) { cur = { re: new RegExp("^" + line.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/:([A-Za-z]\w*)/g, "(?<$1>[^/]+)") + "$"), headers: [] }; rules.push(cur); }
  else if (line.trim().startsWith("!")) cur.headers.push([line.trim(), ""]);
  else { const i = line.indexOf(":"); cur.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
}

const resolve = (p) => {
  const clean = normalize(decodeURIComponent(p)).replace(/^(\.\.[/\\])+/, "");
  const cands = clean === "/" ? ["index.html"] : [clean.slice(1), clean.slice(1) + ".html", join(clean.slice(1), "index.html")];
  return cands.map((c) => join(OUT, c)).find((f) => f.startsWith(OUT) && existsSync(f) && statSync(f).isFile() && !f.endsWith("_headers"));
};

createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path.endsWith(".html") && path !== "/404.html") { res.writeHead(307, { Location: path.slice(0, -5) || "/" }); return res.end(); }
  const file = resolve(path);
  const status = file ? 200 : 404;
  const f = file ?? join(OUT, "404.html");
  const headers = { "Content-Type": TYPES[extname(f)] ?? "application/octet-stream" };
  // Same as Workers static assets: rules apply in order; "! Name" detaches a header set by an earlier rule.
  if (file) for (const r of rules) { const m = r.re.exec(path); if (!m) continue;
    for (const [k, v] of r.headers) { if (k.startsWith("!")) delete headers[k.slice(1).trim()]; else headers[k] = v.replace(/:([A-Za-z]\w*)/g, (x, n) => m.groups?.[n] ?? x); } }
  res.writeHead(status, headers);
  res.end(req.method === "HEAD" ? undefined : readFileSync(f));
}).listen(PORT, () => console.log(`serving ${OUT} on http://localhost:${PORT}`));
