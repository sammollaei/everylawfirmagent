# Contributing

Keep changes focused on one task entry, one check, one rule, or one demonstrated
fix to the build. Every entry on the site must be sourced, safe for lawyers to
publish, and readable by both people and AI agents.

- Use fictional data only. Do not submit client, case, employee, financial,
  account or internal firm records, even in a prompt example or a test.
  Use names from `fictional_names` in `data/tasks.json` or [PLACEHOLDERS].
- Give every new entry a live, dated receipt: a public URL, the date you checked
  it, and the exact phrases on that page that support the entry. No source, no entry.
- Keep the copy within California Rules of Professional Conduct 7.1 to 7.5:
  no promised results, no "specialist" or "expert" claims, no hire-us calls to
  action, no time-saved claims without a sourced baseline. The build gate lists
  the banned words; see [AGENTS.md](AGENTS.md#copy-rules-hard-gate).
- Mark anything that touches client messages, legal advice, filings, fees or
  trust accounts as high risk or never-automate, and list it in `touches`.
- Name tools neutrally. No affiliate links, paid placements or endorsements.
- Edit `data/tasks.json`, `src/` or `scripts/`, never `site-out/`. Don't rename or
  remove fields in the JSON, Markdown or `llms.txt` outputs; agents depend on them.
- Validate with the commands in [AGENTS.md](AGENTS.md#setup-and-commands):
  `npm run build` must pass, and `node scripts/proofs.mjs http://localhost:8788`
  must report 23/23. Do not claim a check passed unless you ran it.

To suggest a task without code, open an issue with the task, its department,
the public source URL and the supporting phrases. To change the site, submit a
focused pull request with the problem, the resulting behavior and the checks run.

Report suspected private-data exposure to the repository owner privately through
an available private channel; do not reproduce the sensitive value in an issue.

By contributing, you agree that data contributions are licensed under
[CC BY 4.0](LICENSE-DATA) and code contributions under the [MIT License](LICENSE).
