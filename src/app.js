// Client-side filters, URL state, sort, copy buttons, agent tabs and audit self-check. No network calls. Pages are complete without it.
(() => {
  document.documentElement.classList.add("js");
  const list = document.querySelector("[data-filter-list]");
  const promptEl = document.querySelector("[data-agent-prompt]");
  const basePrompt = promptEl?.textContent ?? "";
  const pickedPrompt = promptEl?.dataset.picked ?? "{LIST}";
  const listBtn = document.querySelector("[data-copy-list]");
  const promptBtn = promptEl ? document.querySelector(`[data-copy="${promptEl.id}"]`) : null;
  let visible = [];

  const mdLines = (els) => {
    const base = list?.dataset.base || location.origin;
    return els.map((el) => `- [${el.dataset.title}](${base}/tasks/${el.dataset.slug}.md) (${el.dataset.never === "true" ? "never automate" : el.dataset.risk + " risk"})`).join("\n");
  };

  if (list) {
    const items = [...list.children];
    const total = items.length;
    const q = document.getElementById("q");
    const sort = document.getElementById("sort");
    const practiceSel = document.getElementById("filter-practice");
    const jurisdictionSel = document.getElementById("filter-jurisdiction");
    const clearBtn = document.getElementById("filter-clear");
    const shown = document.getElementById("shown");
    const empty = document.querySelector("[data-empty]");
    const picked = {};
    const hasUrlSync = list.dataset.urlSync === "true";

    const match = (el, key, v) => {
      if (!v) return true;
      if (key === "risk") return v === "never" ? el.dataset.never === "true" : el.dataset.risk === v && el.dataset.never !== "true";
      if (key === "practice") return (el.dataset.practice || "").split(",").includes(v);
      return el.dataset[key] === v;
    };

    const syncUrl = () => {
      if (!hasUrlSync) return;
      const sp = new URLSearchParams();
      if (picked.dept) sp.set("dept", picked.dept);
      if (picked.risk) sp.set("risk", picked.risk);
      if (picked.practice) sp.set("practice", picked.practice);
      if (picked.jurisdiction) sp.set("jurisdiction", picked.jurisdiction);
      if (q?.value.trim()) sp.set("q", q.value.trim());
      if (sort?.value && sort.value !== "az") sp.set("sort", sort.value);
      const qs = sp.toString();
      const target = qs ? `${location.pathname}?${qs}` : location.pathname;
      try { history.replaceState(null, "", target); } catch {}
    };

    const apply = (skipUrl) => {
      const term = (q?.value || "").trim().toLowerCase();
      visible = [];
      for (const el of list.children) {
        const ok = (!term || el.dataset.text.includes(term)) && Object.entries(picked).every(([k, v]) => match(el, k, v));
        el.hidden = !ok;
        if (ok) visible.push(el);
      }
      if (shown) shown.textContent = visible.length;
      empty?.classList.toggle("on", visible.length === 0);
      const none = visible.length === 0;
      const filtered = !none && visible.length < total;
      if (clearBtn) clearBtn.hidden = !term && !Object.values(picked).some(Boolean);
      if (promptEl) promptEl.textContent = none ? "No tasks match these filters, so there is nothing to hand to your agent. Clear the search or pick another filter." : filtered ? pickedPrompt.replace("{N}", visible.length).replace("{LIST}", mdLines(visible)) : basePrompt;
      if (promptBtn) promptBtn.disabled = none;
      if (listBtn) listBtn.hidden = none;
      const shownList = document.getElementById("list-md");
      if (shownList) shownList.hidden = true;
      if (!skipUrl) syncUrl();
    };

    const order = {
      az: (a, b) => a.dataset.title.localeCompare(b.dataset.title),
      low: (a, b) => a.dataset.rank - b.dataset.rank || a.dataset.title.localeCompare(b.dataset.title),
      high: (a, b) => b.dataset.rank - a.dataset.rank || a.dataset.title.localeCompare(b.dataset.title),
    };
    const applySort = () => {
      if (!sort) return;
      for (const el of [...items].sort(order[sort.value] ?? order.az)) list.appendChild(el);
    };
    sort?.addEventListener("change", () => { applySort(); apply(); });

    const setGroup = (name, val) => {
      picked[name] = val || "";
      const grp = document.querySelector(`[data-filter-group="${name}"]`);
      if (grp) {
        for (const b of grp.querySelectorAll("button")) b.setAttribute("aria-pressed", String((b.dataset.value || "") === (val || "")));
      }
    };

    for (const group of document.querySelectorAll("[data-filter-group]")) {
      group.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        setGroup(group.dataset.filterGroup, btn.dataset.value);
        apply();
      });
    }
    for (const group of document.querySelectorAll("[data-chip-group]")) {
      group.addEventListener("click", (e) => {
        const chip = e.target.closest(".chip");
        if (!chip) return;
        for (const c of group.querySelectorAll(".chip")) c.classList.toggle("on", c === chip);
        picked[group.dataset.chipGroup] = chip.dataset.value;
        apply();
      });
    }
    practiceSel?.addEventListener("change", () => { picked.practice = practiceSel.value; apply(); });
    jurisdictionSel?.addEventListener("change", () => { picked.jurisdiction = jurisdictionSel.value; apply(); });
    q?.addEventListener("input", () => apply());
    clearBtn?.addEventListener("click", () => {
      if (q) q.value = "";
      if (practiceSel) practiceSel.value = "";
      if (jurisdictionSel) jurisdictionSel.value = "";
      if (sort) { sort.value = "az"; applySort(); }
      for (const k of Object.keys(picked)) picked[k] = "";
      for (const grp of document.querySelectorAll("[data-filter-group]")) setGroup(grp.dataset.filterGroup, "");
      apply();
    });

    // Hydrate from URL query params on load
    if (hasUrlSync && location.search) {
      const sp = new URLSearchParams(location.search);
      if (sp.get("dept")) setGroup("dept", sp.get("dept"));
      if (sp.get("risk")) setGroup("risk", sp.get("risk"));
      if (sp.get("practice") && practiceSel) { practiceSel.value = sp.get("practice"); picked.practice = practiceSel.value; }
      if (sp.get("jurisdiction") && jurisdictionSel) { jurisdictionSel.value = sp.get("jurisdiction"); picked.jurisdiction = jurisdictionSel.value; }
      if (sp.get("q") && q) q.value = sp.get("q");
      if (sp.get("sort") && sort && order[sp.get("sort")]) { sort.value = sp.get("sort"); applySort(); }
    }
    apply(true);
  }

  // Copy helpers
  const flash = (btn, text) => {
    const label = btn.dataset.label ?? (btn.dataset.label = btn.innerHTML);
    btn.textContent = text;
    setTimeout(() => (btn.innerHTML = label), 1600);
  };
  const selectText = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    el.scrollIntoView({ block: "nearest" });
  };
  const copy = async (btn, text, showEl) => {
    try { await navigator.clipboard.writeText(text); flash(btn, "Copied"); }
    catch { const el = showEl ? showEl() : null; if (el) selectText(el); flash(btn, el ? "Text selected: copy it" : "Copy blocked"); }
  };
  for (const btn of document.querySelectorAll("[data-copy]")) {
    const el = document.getElementById(btn.dataset.copy);
    if (el) btn.addEventListener("click", () => copy(btn, el.textContent, () => el));
  }
  for (const btn of document.querySelectorAll("[data-copy-text]")) {
    btn.addEventListener("click", () => copy(btn, btn.dataset.copyText));
  }
  const listOut = () => {
    let pre = document.getElementById("list-md");
    if (!pre) {
      pre = document.createElement("pre");
      pre.id = "list-md";
      pre.className = "list-md";
      listBtn.closest(".actions").after(pre);
    }
    pre.textContent = mdLines(visible);
    pre.hidden = false;
    return pre;
  };
  listBtn?.addEventListener("click", () => copy(listBtn, mdLines(visible), listOut));

  // Agent snippet tabs on task pages
  for (const wrap of document.querySelectorAll("[data-agent-tabs]")) {
    const tabs = [...wrap.querySelectorAll("[role=tab]")];
    const panels = [...wrap.querySelectorAll("[role=tabpanel]")];
    const activate = (id) => {
      for (const t of tabs) t.setAttribute("aria-selected", String(t.dataset.tab === id));
      for (const p of panels) p.hidden = p.dataset.panel !== id;
    };
    wrap.addEventListener("click", (e) => {
      const t = e.target.closest("[role=tab]");
      if (t) activate(t.dataset.tab);
    });
    if (tabs[0]) activate(tabs[0].dataset.tab);
  }

  // Interactive /audit AI-Findability Self-Check (100% client-side, localStorage optional)
  const auditBox = document.querySelector("[data-audit-selfcheck]");
  if (auditBox) {
    const KEY = "elfa_audit_v2";
    const toggles = [...document.querySelectorAll("[data-audit-check]")];
    let state = {};
    try { state = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
    const total = toggles.length;
    const scoreEl = document.getElementById("audit-score-val");
    const barEl = document.getElementById("audit-score-bar");
    const groupEls = [...document.querySelectorAll("[data-group-score]")];

    const renderAudit = () => {
      let passed = 0;
      const byGroup = {};
      for (const btn of toggles) {
        const slug = btn.dataset.auditCheck;
        const grp = btn.dataset.group;
        const on = !!state[slug];
        btn.setAttribute("aria-checked", String(on));
        btn.textContent = on ? "✓" : "";
        byGroup[grp] = byGroup[grp] || { done: 0, total: 0 };
        byGroup[grp].total++;
        if (on) { passed++; byGroup[grp].done++; }
      }
      if (scoreEl) scoreEl.textContent = `${passed} / ${total}`;
      if (barEl) barEl.style.width = `${total ? Math.round((passed / total) * 100) : 0}%`;
      for (const el of groupEls) {
        const g = el.dataset.groupScore;
        const s = byGroup[g] || { done: 0, total: 0 };
        el.textContent = `${el.dataset.groupLabel}: ${s.done}/${s.total}`;
      }
    };

    const buildAuditMd = () => {
      const done = toggles.filter((b) => state[b.dataset.auditCheck]);
      const open = toggles.filter((b) => !state[b.dataset.auditCheck]);
      const lines = [
        `# Law Firm AI-Findability Self-Check Report (${done.length}/${total} checked)`,
        "",
        "Source checklist: https://everylawfirmagent.com/audit",
        "",
        "## Checked (" + done.length + ")",
        ...done.map((b) => `- [x] ${b.dataset.title} (${b.dataset.groupLabel}) — https://everylawfirmagent.com/audit/${b.dataset.auditCheck}`),
        "",
        "## Remaining (" + open.length + ")",
        ...open.map((b) => `- [ ] ${b.dataset.title} (${b.dataset.groupLabel}) — https://everylawfirmagent.com/audit/${b.dataset.auditCheck}`),
        "",
        "Note: Passing these checks does not mean any AI tool will name a firm. Information, not legal advice."
      ];
      return lines.join("\n");
    };

    for (const btn of toggles) {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.auditCheck;
        state[slug] = !state[slug];
        save();
        renderAudit();
      });
    }
    document.getElementById("audit-reset")?.addEventListener("click", () => {
      state = {};
      save();
      renderAudit();
    });
    document.getElementById("audit-copy-report")?.addEventListener("click", (e) => {
      copy(e.currentTarget, buildAuditMd());
    });
    document.getElementById("audit-download-report")?.addEventListener("click", () => {
      const blob = new Blob([buildAuditMd()], { type: "text/markdown;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "law-firm-ai-findability-report.md";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    renderAudit();
  }
})();
