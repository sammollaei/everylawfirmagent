// Client-side filters, sort and copy buttons. No network calls. Pages are complete without it.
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
    const shown = document.getElementById("shown");
    const empty = document.querySelector("[data-empty]");
    const picked = {};
    const match = (el, key, v) => {
      if (!v) return true;
      if (key === "risk") return v === "never" ? el.dataset.never === "true" : el.dataset.risk === v && el.dataset.never !== "true";
      return el.dataset[key] === v;
    };
    const apply = () => {
      const term = (q?.value || "").trim().toLowerCase();
      visible = [];
      // Walk the list in its current (sorted) order so copied lists match what is on screen.
      for (const el of list.children) {
        const ok = (!term || el.dataset.text.includes(term)) && Object.entries(picked).every(([k, v]) => match(el, k, v));
        el.hidden = !ok;
        if (ok) visible.push(el);
      }
      if (shown) shown.textContent = visible.length;
      empty?.classList.toggle("on", visible.length === 0);
      const none = visible.length === 0;
      const filtered = !none && visible.length < total;
      if (promptEl) promptEl.textContent = none ? "No tasks match these filters, so there is nothing to hand to your agent. Clear the search or pick another filter." : filtered ? pickedPrompt.replace("{N}", visible.length).replace("{LIST}", mdLines(visible)) : basePrompt;
      if (promptBtn) promptBtn.disabled = none;
      if (listBtn) listBtn.hidden = none;
      const shownList = document.getElementById("list-md");
      if (shownList) shownList.hidden = true;
    };
    const order = {
      az: (a, b) => a.dataset.title.localeCompare(b.dataset.title),
      low: (a, b) => a.dataset.rank - b.dataset.rank || a.dataset.title.localeCompare(b.dataset.title),
      high: (a, b) => b.dataset.rank - a.dataset.rank || a.dataset.title.localeCompare(b.dataset.title),
    };
    sort?.addEventListener("change", () => {
      for (const el of [...items].sort(order[sort.value] ?? order.az)) list.appendChild(el);
      apply();
    });
    // New pressed-button groups and the older chip groups on the audit and rules pages.
    for (const group of document.querySelectorAll("[data-filter-group]")) {
      group.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        for (const b of group.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === btn));
        picked[group.dataset.filterGroup] = btn.dataset.value;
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
    q?.addEventListener("input", apply);
    apply();
  }

  const flash = (btn, text) => {
    const label = btn.dataset.label ?? (btn.dataset.label = btn.innerHTML);
    btn.textContent = text;
    setTimeout(() => (btn.innerHTML = label), 1600);
  };
  // If the browser refuses clipboard access, select the text on the page so it can be copied by hand.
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
    catch { const el = showEl(); selectText(el); flash(btn, "Text selected: copy it"); }
  };
  for (const btn of document.querySelectorAll("[data-copy]")) {
    const el = document.getElementById(btn.dataset.copy);
    btn.addEventListener("click", () => copy(btn, el.textContent, () => el));
  }
  // The Markdown list has no visible copy on the page, so the fallback shows it under the buttons.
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
})();
