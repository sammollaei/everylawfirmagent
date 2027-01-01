// Validation of data/tasks.json against live-source records. Pure: returns a list of errors.
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

export const REQUIRED_DISCLAIMER = "Every Law Firm Agent is not a law firm and does not provide legal services or legal advice. Nothing on this site creates an attorney-client relationship. It is general information for lawyers and law firm staff and may not reflect current law in your jurisdiction. AI output must be reviewed by a licensed attorney before use. Examples use fictional data. Tools are named for reference only; no endorsement, affiliate links or paid placements.";

export const ANALYTICS_LINE = "This site uses Google Analytics and Microsoft Clarity to measure visits.";

export const RISK = ["low", "medium", "high"];
export const TOUCHES = ["client_messages", "legal_advice", "filings", "fees", "trust_accounts"];
export const RECEIPT_TYPES = ["public_guide", "public_skill", "primary_source"];
export const TASK_JURISDICTIONS = ["US-General", "CA-Specific", "ABA-Model"];
export const AUDIT_GROUPS = { found: "Found", understood: "Understood", trusted: "Trusted", measured: "Measured", "lawyer-safe": "Lawyer-safe" };
export const AGENT_RUNNABLE = ["yes", "partial", "no"];
export const RULE_THEMES = {
  "source-and-instructions": "Source material and instructions",
  "sending-limits": "Sending and action limits",
  "human-review": "Human review and verification",
  "unauthorized-practice": "Legal advice and judgment",
  "court-filings-candor": "Court filings and candor",
  "confidentiality-privilege": "Confidentiality and privilege",
  "data-handling": "Data handling",
  "client-communication": "Client communication",
  supervision: "Supervision and policy",
  fees: "Fees",
  "advertising-public-content": "Advertising and public content",
};
export const APPLIES_TO = ["all-agents", "client-facing", "public-content", "filings"];
export const JURISDICTIONS = ["CA", "ABA-model", "general"];

const TOUCH_SIGNALS = [
  ["client_messages", /\b(client|caller|lead)s?\b[^.]{0,40}\b(email|text|message|letter|update|reply|replies)\b|\bsend\b[^.]{0,30}\bclient/i],
  ["legal_advice", /legal (advice|conclusion|research)|valid claim|substantive legal/i],
  ["filings", /court filing|\bfil(e|es|ing)\b[^.]{0,20}\bcourt|\bfilings?\b|discovery responses|submi(t|tted|ssion) to (a|the) court/i],
  ["fees", /time entr|invoice|pre-bill|fee agreement|referral fee|fees owed|\bbill(ed|ing|s)?\b/i],
  ["trust_accounts", /trust (account|fund)/i],
];

export const cacheName = (url) => createHash("sha1").update(url).digest("hex").slice(0, 16) + ".txt";
export const norm = (s) => s.toLowerCase().replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D]/g, '"')
  .replace(/\u00AD/g, "").replace(/-\s+(?=[a-z])/g, "-").replace(/\s+/g, " ").trim();
const normLoose = (s) => norm(s).replace(/[^a-z0-9]+/g, "");

export function makeSourceStore(root) {
  const checks = JSON.parse(readFileSync(root + "sources/checks.json", "utf8"));
  const textCache = new Map();
  const text = (url) => {
    if (!textCache.has(url)) {
      const f = root + "sources/cache/" + cacheName(url);
      textCache.set(url, existsSync(f) ? readFileSync(f, "utf8") : null);
    }
    return textCache.get(url);
  };
  return { checks, text };
}

export function validate(data, skills, store) {
  const errors = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  const live = (where, url, date) => {
    const c = store.checks[url];
    if (!c) return err(where, `no live check recorded for ${url} (run fetch-sources)`);
    if (c.status !== 200) err(where, `${url} returned ${c.status} on ${c.checked}`);
    if (date && c.checked !== date) err(where, `date_checked ${date} but last live check was ${c.checked} for ${url}`);
  };
  const contains = (where, url, phrase) => {
    const t = store.text(url);
    if (t == null) return err(where, `no cached text for ${url}`);
    const T = norm(t), P = norm(phrase);
    if (!T.includes(P) && !(P.length >= 25 && normLoose(t).includes(normLoose(phrase)))) err(where, `source ${url} does not contain "${phrase}"`);
  };

  const pub = data.site.publisher;
  if (pub.line !== `Published by ${pub.person?.name}, Esq.`) err("site.publisher", "publisher line must be 'Published by <person>, Esq.'");
  if (JSON.stringify(pub.person) !== JSON.stringify({ "@type": "Person", name: "Sam Mollaei", url: "https://ai.tovlaw.com/", sameAs: ["https://x.com/SamMollaeiEsq"] })) err("site.publisher", "person block differs from lawfirmskills.com JSON-LD");
  if (!pub.credit_source?.url) err("site.publisher", "credit source missing");
  else { live("site.publisher", pub.credit_source.url, pub.credit_source.date_checked); contains("site.publisher", pub.credit_source.url, pub.credit_source.quote); }
  if (data.site.disclaimer !== REQUIRED_DISCLAIMER) err("site.disclaimer", "disclaimer is not the exact required text");
  const ga = data.site.analytics;
  if (!ga || !/^G-[A-Z0-9]{6,}$/.test(ga.measurement_id ?? "")) err("site.analytics", "measurement_id must look like G-XXXXXXXX");
  if (ga?.html_line !== ANALYTICS_LINE) err("site.analytics", "html_line is not the exact analytics line");

  const skillByName = new Map(skills.skills.map((s) => [s.name, s]));
  for (const [id, tool] of Object.entries(data.tools)) live(`tool ${id}`, tool.url, tool.date_checked);

  const practiceAreas = data.practice_areas ?? {};
  if (!Object.keys(practiceAreas).length) err("practice_areas", "missing practice_areas registry");

  const slugs = new Set();
  for (const t of data.tasks) {
    const w = `task ${t.slug}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.slug ?? "")) err(w, "bad slug");
    if (slugs.has(t.slug)) err(w, "duplicate slug");
    slugs.add(t.slug);
    for (const f of ["task", "summary", "department", "risk_level", "human_review_checkpoint", "prompt"])
      if (typeof t[f] !== "string" || !t[f].trim()) err(w, `missing ${f}`);
    if (t.summary?.length > 200) err(w, "summary over 200 chars");
    if (!data.departments[t.department]) err(w, `unknown department ${t.department}`);
    if (!RISK.includes(t.risk_level)) err(w, `bad risk_level ${t.risk_level}`);
    if (typeof t.never_automate !== "boolean") err(w, "never_automate must be boolean");
    if (t.never_automate && !t.never_automate_note) err(w, "never_automate needs never_automate_note");
    if ((t.human_review_checkpoint ?? "").length < 20) err(w, "review checkpoint too thin");
    if (!Array.isArray(t.touches) || t.touches.some((x) => !TOUCHES.includes(x))) err(w, "bad touches");
    if (t.touches?.length && t.risk_level !== "high" && !t.never_automate)
      err(w, `touches ${t.touches.join(",")} so it must be high risk or never_automate`);
    const text = `${t.task} ${t.summary}`;
    for (const [kind, re] of TOUCH_SIGNALS)
      if (re.test(text) && !t.touches?.includes(kind)) err(w, `text suggests it touches ${kind}; add it to touches (forces high risk)`);
    if (!t.tools_needed?.length) err(w, "tools_needed empty");
    for (const id of t.tools_needed ?? []) if (!data.tools[id]) err(w, `unknown tool ${id}`);
    if (!Array.isArray(t.practice_areas) || !t.practice_areas.length) err(w, "practice_areas must be non-empty array");
    else for (const pa of t.practice_areas) if (!practiceAreas[pa]) err(w, `unknown practice_area ${pa}`);
    if (!TASK_JURISDICTIONS.includes(t.jurisdiction)) err(w, `bad jurisdiction ${t.jurisdiction}`);
    if (t.output_template !== undefined && (typeof t.output_template !== "string" || !t.output_template.trim())) err(w, "bad output_template");
    const example = t.prompt.split("\n\n").slice(1).join("\n\n");
    if (example && !/fictional|\[[A-Z ]+\]/.test(example)) err(w, "prompt's example block must be marked fictional or use [PLACEHOLDERS]");
    checkNames(w, t.prompt, data.fictional_names, err);

    const r = t.receipt ?? {};
    if (!RECEIPT_TYPES.includes(r.type)) err(w, `bad receipt.type ${r.type}`);
    if (!r.url || !r.date_checked || !r.label) err(w, "receipt needs url, date_checked and label");
    else {
      live(w, r.url, r.date_checked);
      if (!r.evidence?.length) err(w, "receipt.evidence empty");
      for (const e of r.evidence ?? []) contains(w, r.url, e);
    }
    const hasSkill = !!t.linked_skill, hasGuide = !!t.related_guide;
    if (!hasSkill && !hasGuide) err(w, "needs linked_skill or related_guide");
    if (hasSkill) {
      const s = skillByName.get(t.linked_skill.name);
      if (!s) err(w, `skill ${t.linked_skill.name} not in skills.json`);
      else if (s.page !== t.linked_skill.page) err(w, `skill page ${t.linked_skill.page} != skills.json ${s.page}`);
      else live(w, s.page);
    }
    if (hasGuide) {
      if (!t.related_guide.startsWith("https://ai.tovlaw.com/")) err(w, "related_guide must be an ai.tovlaw.com URL");
      live(w, t.related_guide);
    }
  }

  const packSlugs = new Set();
  for (const p of data.packs ?? []) {
    const w = `pack ${p.slug}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug ?? "")) err(w, "bad slug");
    if (packSlugs.has(p.slug)) err(w, "duplicate slug");
    packSlugs.add(p.slug);
    for (const f of ["title", "audience", "summary"]) if (typeof p[f] !== "string" || !p[f].trim()) err(w, `missing ${f}`);
    if (!Array.isArray(p.tasks) || !p.tasks.length) err(w, "tasks must be non-empty");
    else for (const ts of p.tasks) if (!slugs.has(ts)) err(w, `unknown task slug ${ts}`);
  }

  const checkSlugs = new Set();
  for (const c of data.audit_checks) {
    const w = `audit ${c.slug}`;
    if (checkSlugs.has(c.slug)) err(w, "duplicate slug");
    checkSlugs.add(c.slug);
    for (const f of ["title", "what", "why", "pass_when", "fail_when"]) if (!c[f]) err(w, `missing ${f}`);
    if (!AUDIT_GROUPS[c.group]) err(w, `bad group ${c.group}`);
    if (!AGENT_RUNNABLE.includes(c.agent_runnable)) err(w, "bad agent_runnable");
    if (!c.how_to_check?.length || !c.how_to_fix?.length) err(w, "needs how_to_check and how_to_fix");
    if (!c.sources?.length) err(w, "no sources");
    for (const s of c.sources ?? []) {
      live(w, s.url, s.date_checked);
      for (const e of s.evidence ?? []) contains(w, s.url, e);
      if (!s.evidence?.length) err(w, `source ${s.url} has no evidence phrase`);
    }
  }

  const ruleSlugs = new Set();
  for (const r of data.rules) {
    const w = `rule ${r.slug}`;
    if (ruleSlugs.has(r.slug)) err(w, "duplicate slug");
    ruleSlugs.add(r.slug);
    for (const f of ["rule", "why", "mistake_prevented", "rules_file_line"]) if (!r[f]) err(w, `missing ${f}`);
    if (!RULE_THEMES[r.theme]) err(w, `bad theme ${r.theme}`);
    if (!APPLIES_TO.includes(r.applies_to)) err(w, "bad applies_to");
    if (!JURISDICTIONS.includes(r.jurisdiction)) err(w, "bad jurisdiction");
    if (r.applies_to === "filings" && !r.human_review) err(w, "filings rules need human_review");
    if (!r.sources?.length) err(w, "no sources");
    for (const s of r.sources ?? []) {
      if (!s.quote) err(w, `source ${s.url} has no quote`);
      live(w, s.url, s.date_checked);
      if (s.quote) contains(w, s.url, s.quote);
    }
  }
  return errors;
}

const NOT_NAMES = new Set(["Los Angeles", "Google Business", "Business Profile", "Harbor Pine", "Northwind Supply", "Bluefield Logistics", "Example Law", "District Court", "Central District", "United States", "Latin American", "Spanish", "Morgan Fictional"]);
function checkNames(where, prompt, registry, err) {
  const allowed = new Set(registry.flatMap((n) => [n, ...n.split(" ")]));
  for (const m of prompt.matchAll(/\b([A-Z][a-z]+) ([A-Z][a-z]+(?:-[A-Z][a-z]+)?)\b/g)) {
    const [full, a, b] = m;
    if (NOT_NAMES.has(full) || allowed.has(full)) continue;
    if (FIRST_NAMES.has(a) && !allowed.has(a)) err(where, `prompt names "${full}", which is not in fictional_names`);
  }
}
const FIRST_NAMES = new Set("James John Robert Michael William David Richard Joseph Thomas Charles Mary Patricia Jennifer Linda Elizabeth Barbara Susan Jessica Sarah Karen Maria Jose Juan Carlos Luis Daniel Matthew Anthony Mark Paul Steven Andrew Kevin Brian George Edward Ronald Lisa Nancy Betty Sandra Ashley Emily Donna Michelle Carol Amanda Melissa Deborah Stephanie Rebecca Laura Sharon Cynthia Kathleen Amy Angela Anna Emma Olivia Noah Liam Sophia Isabella Mia Ava Ethan Mason Logan Lucas Jacob Jordan Riley Avery Casey Morgan Taylor Sam Alex Chris Pat Jamie".split(" "));
