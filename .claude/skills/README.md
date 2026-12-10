# Project skills

Vendored design skills, loaded by Claude Code for anyone working in this repo.

| Skill | Source | Commit | Licence |
| --- | --- | --- | --- |
| `hallmark` | github.com/Nutlope/hallmark (`skills/hallmark`) | 04977e1 (2026-11-11) | MIT |
| `uncodixfy` | github.com/cyxzdev/Uncodixfy (`SKILL.md`) | e0e0280 (2026-03-18) | MIT |

Changes from upstream: Hallmark's theme preview images (`*.jpg`), its tests and its Codex `agents/` folder were left out.

Network use: none by default. Hallmark's `imagegen.mjs` calls Together AI only when `TOGETHER_API_KEY` is set and image generation is asked for; `theme.mjs photos --save` downloads stock photos only when run. Do not run `scripts/install-hook.mjs`; it edits Claude Code settings.

Use: "audit apps/web with Hallmark" for a read-only report, or "polish/restyle with Hallmark" for changes. Uncodixfy applies automatically to frontend work.
