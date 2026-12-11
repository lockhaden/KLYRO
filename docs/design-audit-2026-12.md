# Design audit, December 2026

A read-only audit of the web app's look, run with the Hallmark skill (`.claude/skills/hallmark`) on `main` at the time of writing (the merged `UI` redesign). Nothing in the app was changed.

How it was run:

- Static lint: `node .claude/skills/hallmark/scripts/sloplint.mjs apps/web/app apps/web/components packages/ui --scope app --genre atmospheric`. Result: 52 FAIL, 4 REFLEX, 11 WARN across 31 files. The full output is at the end.
- Judged read: from the existing screenshots of the home page and the live lobbies screen. The app was not started, so no rendered checks (contrast, overflow, states) were run.

## The read

- **What the product is for.** Players find a TFT event, sign up, play their lobby and see standings. The one action on most screens is "join" or "report".
- **What works and should stay.** The data screens. The lobbies view, placement chips (gold 1st, then 2nd to 4th, then the rest), the event header with Starts / Server / Format / Players, and the lobby leader callout are clear and useful. The Riot notice in the footer is right.
- **What reads as generated.** The same tells the reel described:
  1. Violet `#8b5cf6` (the stock Tailwind `violet-500`) as the brand colour, with a violet-to-cyan gradient on the headline, progress bars and button, and violet glows on the logo, nav underline and progress bar.
  2. Blurred colour orbs and a fixed violet radial glow plus grid behind every page.
  3. Inter for the body text.
  4. Uppercase, widely tracked small labels nearly everywhere: nav, footer, table heads, tabs, legends, badges, buttons, and an eyebrow line above almost every heading ("Teamfight Tactics · League of Legends", "How it works", "Player profile", "Organizer", "Closed beta").
  5. Glass header (`backdrop-blur` over a translucent background).
- **What is broken.** Nothing functional. Small things: one en dash in copy (`result-form.tsx:89`), a straight apostrophe in a button label (`run/page.tsx:222`), no `text-wrap: balance` on headings, and no `:active` styles.

## Findings by priority

### 1. Brand colour and gradients (biggest single tell)

- `packages/ui/src/tokens.css:6`: `--color-primary` is the stock Tailwind violet. Pick an own hue (mixed in OKLCH) that belongs to Tacticians Arena.
- `apps/web/app/globals.css:14`: violet and cyan radial glows on `body`. Drop them, or keep one faint hue.
- `globals.css:137-139` `.text-gradient` (the "BEYOND RANKED." headline): gradient text. Use solid colour, or set the whole line in the accent.
- `globals.css:96` `.btn-primary` and the progress bars in `tournament-ui.tsx:88`: gradients and glow. Use a solid fill.
- Colour literals outside the token file in `globals.css`, `beta/page.tsx:60`, `brand.tsx:26`, `site-header.tsx:14`, `tournament-ui.tsx:88`. Move them into `tokens.css` so the palette can change in one place.

### 2. Glow, blur and glass

- Blurred orbs: `page.tsx:29`, `beta/page.tsx:55`, `form.tsx:10`, `tournaments/[id]/page.tsx:152`.
- Glows: nav underline (`site-header.tsx:14`), logo hover (`brand.tsx:26`), progress bar (`tournament-ui.tsx:88`).
- Glass header: `site-header.tsx:28`. A solid header with a 1px border is enough.

### 3. Uppercase tracked labels and eyebrows

- Eyebrows before headings: `page.tsx:35, 55`, `beta/page.tsx:61, 105`, `organize/page.tsx:151`, `profile/page.tsx:65`, `tournaments/page.tsx:36`, `form.tsx:17`.
- Uppercase tracked small text: 20 places, including `layout.tsx:36, 42`, `site-header.tsx:14`, `brand.tsx:27`, `tournament-ui.tsx:9, 35, 63, 75`, `tournaments/page.tsx:49, 89`, `tournament-form.tsx:164, 253`, `globals.css:56` (table heads).
- Keep uppercase for one thing (for example the logo wordmark or the LIVE badge) and set the rest in sentence case.

### 4. Type

- Body is Inter (`layout.tsx`). Chakra Petch as the display face is a real choice and fits esports, so it can stay. Consider a less default body face.
- `font-mono` used for a label (`tournaments/page.tsx:108`). Keep mono for numbers and Riot IDs only.

### 5. Small fixes

- En dash in copy: `result-form.tsx:89`.
- Arrow glued to a label ("All events →"): `home-actions.tsx:48`.
- Straight quote: `run/page.tsx:222`.
- `text-wrap: balance` on h1 to h3, `overflow-x: clip` on `html, body`, `:active` styles on buttons.

## Suggested next step

A **restyle** (keep every layout, change colour, type, glow and label style) would remove most of these tells without touching any logic. Start with a new brand hue in `tokens.css`, then remove the gradients, glows and orbs, then the uppercase labels. Run `sloplint` again after each step.

## Full lint output

```
apps/web/app/globals.css
  FAIL 2a :14 purple-to-blue gradient on body | fix: One anchor hue; drop the gradient
  FAIL 20 :1 no Hallmark stamp on the first non-empty line of any CSS | fix: The stamp comment is line 1 of the CSS; only @charset may precede it
  FAIL 34 :1 no overflow-x: clip on html and body | fix: overflow-x: clip on both html and body
  FAIL 48 :14 colour literal rgb(139 92 246 / 0.16) outside tokens (background-image on body) | fix: Lift the value into the token block
  FAIL 48 :14 colour literal rgb(34 211 238 / 0.07) outside tokens (background-image on body)
  FAIL 48 :14 colour literal rgb(255 255 255 / 0.025) outside tokens (background-image on body)
  FAIL 48 :40 colour literal rgb(139 92 246 / 0.45) outside tokens (background on ::selection)
  FAIL 48 :69 colour literal rgb(255 255 255 / 0.025) outside tokens (background-color on tbody tr:hover)
  FAIL 48 :82 colour literal rgb(139 92 246 / 0.18) outside tokens (box-shadow on input:focus, select:focus, te…)
  FAIL 48 :96 colour literal #9d74ff outside tokens (background on .btn-primary)
  FAIL 48 :96 colour literal #6d3fe0 outside tokens (background on .btn-primary)
  FAIL 48 :97 colour literal rgb(255 255 255 / 0.2) outside tokens (box-shadow on .btn-primary)
  FAIL 48 :108 colour literal rgb(139 92 246 / 0.08) outside tokens (background-color on .btn-secondary:hover:not(:dis…)
  FAIL 48 :112 colour literal rgb(245 158 11 / 0.5) outside tokens (box-shadow on .btn-danger)
  FAIL 48 :115 colour literal rgb(245 158 11 / 0.1) outside tokens (background-color on .btn-danger:hover:not(:disabl…)
  FAIL 48 :138 colour literal #c4b5fd outside tokens (background on .text-gradient)
  FAIL 48 :159 colour literal rgb(139 92 246 / 0.6) outside tokens (text-shadow on .tab[aria-selected='true'])
  FAIL 67 :56 thead th: uppercase tracked 0.12em at 11px in a label role | fix: Labels, captions, table heads, nav links and meta are the body face (or the theme's label face), a step smaller, sentence case, untracked
  REFLEX 2b :139 gradient text on .text-gradient | fix: Solid ink; weight or a display face. Guard: a single-hue ramp from two tokens with 40 and 41 passing
  REFLEX 38iii :137 accented word inside a heading (.text-gradient) | fix: Set the whole head one way: a line break, a second line at a second size, or the whole head in the accent. Guard: the theme names the coloured word as its signature and it appears once on the page, in the hero
  WARN F3 :29 no text-wrap: balance on any display head (2 head rule(s), e.g. h1, h2, h3) | fix: Add text-wrap: balance to h1/h2-level heads
apps/web/components/result-form.tsx
  FAIL 19 :89 dash "–" in copy | fix: A comma, a colon, a full stop or parentheses; never a dash
apps/web/app/beta/page.tsx
  FAIL 48 :60 colour literal drop-shadow-[0_0_24px_rgb(139_92_246_/_0.6)] in a class on <LogoMark class="size-16 drop-shadow-[0_0_24p… | fix: Lift the value into the token block (@theme or :root) and use its utility name
  FAIL 54 :61 eyebrow "Closed beta" before <h1> | fix: Cut it; the heading already says this (craft.md § 7 has twelve other openings)
  FAIL 54 :105 eyebrow "Stay in the loop" before <h2>
  FAIL 67 :76 uppercase at 14px tracked 0.2em on <p class="font-display text-sm font-semib…"> | fix: Sentence case in the body face, a step smaller, untracked: drop uppercase and the tracking-* class
  FAIL 67 :122 uppercase at 11px tracked 0.1em on <span class="ml-auto font-display text-[11px…">
  WARN 29 :55 blurred orb: blur-3xl on a filled absolute element on <div class="pointer-events-none absolute -t…"> | fix: Solid or grained surface; elevation by lightness, shadows with offset and blur
apps/web/components/brand.tsx
  FAIL 48 :26 colour literal group-hover:drop-shadow-[0_0_10px_rgb(139_92_246_/_0.7)] in a class on <LogoMark class="size-8 transitio…
  FAIL 67 :27 "Tacticians Arena" uppercase at 15px tracked 0.18em on <span class="hidden font-display text-[15px]…">
apps/web/components/site-header.tsx
  FAIL 48 :14 colour literal after:shadow-[0_0_12px_rgb(139_92_246)] in a class on <a class="relative flex h-full items-cent…">
  FAIL 67 :14 uppercase at 13px tracked 0.1em on <a class="relative flex h-full items-cent…">
  WARN 29 :14 glow: after:shadow-[0_0_12px_rgb(139_92_246)] on <a class="relative flex h-full items-cent…">
  WARN 29 :28 glass: backdrop-blur-md over bg-background/75 on <header class="sticky top-0 z-40 border-b bord…">
apps/web/components/tournament-ui.tsx
  FAIL 48 :88 colour literal shadow-[0_0_10px_rgb(139_92_246_/_0.7)] in a class on <div class="h-full bg-gradient-to-r from-pr…">
  FAIL 67 :9 uppercase at 11px tracked 0.1em on <span class="inline-flex shrink-0 items-cent…">
  FAIL 67 :35 uppercase at 16px tracked 0.05em on <h2 class="text-base font-bold tracking-wi…">
  FAIL 67 :63 uppercase at 10px tracked 0.1em on <span class="inline-block border px-2 py-0.5…">
  FAIL 67 :75 uppercase at 11px tracked 0.2em on <span class="font-display text-[11px] font-s…">
  WARN 29 :88 glow: shadow-[0_0_10px_rgb(139_92_246_/_0.7)] on <div class="h-full bg-gradient-to-r from-pr…">
apps/web/app/organize/page.tsx
  FAIL 54 :151 eyebrow "Organizer" before <h1>
  FAIL 67 :255 "Open" uppercase at 12px tracked 0.1em on <a class="px-1 font-display text-xs font-…">
apps/web/app/page.tsx
  FAIL 54 :35 eyebrow "Teamfight Tactics · League of L…" before <h1>
  FAIL 54 :55 eyebrow "How it works" before <h2>
  WARN 29 :29 blurred orb: blur-3xl on a filled absolute element on <div class="pointer-events-none absolute -t…">
apps/web/app/profile/page.tsx
  FAIL 54 :65 eyebrow "Player profile" before <h1>
  FAIL 67 :32 uppercase at 16px tracked 0.05em on <h2 class="text-base font-bold tracking-wi…">
apps/web/app/tournaments/page.tsx
  FAIL 54 :36 eyebrow "Teamfight Tactics" before <h1>
  FAIL 67 :49 uppercase at 12px tracked 0.1em on <button class="px-4 py-2 font-display text-xs …">
  FAIL 67 :89 uppercase at 11px tracked 0.1em on <span class="font-display text-[11px] font-s…">
  REFLEX 64 :108 font-mono on "/ · checked in" at 12px (<span class="shrink-0 font-mono text-xs">) | fix: Labels in the body face at a smaller size and normal case; font-mono only for code and figures
apps/web/components/form.tsx
  FAIL 54 :17 eyebrow "Tacticians Arena" before <h1>
  FAIL 67 :41 uppercase at 12px tracked 0.1em on <span class="font-display text-xs font-semib…">
  WARN 29 :10 blurred orb: blur-3xl on a filled absolute element on <div class="pointer-events-none absolute in…">
apps/web/components/home-actions.tsx
  FAIL 63 :48 arrow glued to the label "All events →" | fix: A verb as the label; the link already says it goes somewhere
  FAIL 67 :48 "All events →" uppercase at 12px tracked 0.1em on <a class="font-display text-xs font-semib…">
apps/web/app/layout.tsx
  FAIL 67 :36 "Tacticians Arena" uppercase at 14px tracked 0.18em on <p class="font-display text-sm font-bold …">
  FAIL 67 :42 "Tournaments Privacy Ter…" uppercase at 12px tracked 0.1em on <nav class="flex gap-6 font-display text-xs…">
apps/web/app/tournaments/[id]/page.tsx
  FAIL 67 :156 "← Tournaments" uppercase at 12px tracked 0.1em on <a class="relative w-fit font-display tex…">
  FAIL 67 :520 uppercase at 12px tracked 0.1em on <span class="font-display text-xs font-semib…">
  WARN 29 :152 blurred orb: blur-3xl on a filled absolute element on <div class="pointer-events-none absolute -t…">
apps/web/components/tournament-form.tsx
  FAIL 67 :164 "Event" uppercase at 14px tracked 0.1em on <legend class="bg-background px-2 font-display…">
  FAIL 67 :253 "Format" uppercase at 14px tracked 0.1em on <legend class="bg-background px-2 font-display…">
apps/web/app/beta/countdown.tsx
  REFLEX 26b :1 no :active styling anywhere | fix: All eight states; guard: not a form control, no aria-disabled anywhere
apps/web/app/tournaments/[id]/run/page.tsx
  WARN 49 :217 long clickable label "Riot can't find it? Enter placement…" without nowrap | fix: Shorten the label or set nowrap
  WARN F1 :222 straight quote in prose x1 (first: Riot can't find it? Ent) | fix: Use typographic quotes: “ ” ’
packages/ui/src/tokens.css
  WARN 74 :6 default Tailwind palette #8b5cf6 on --color-primary | fix: Mix the colour for this page in OKLCH; a stock swatch is the AI look
sloplint: 52 FAIL, 4 REFLEX, 11 WARN across 31 file(s).
```

## Follow-up: restyle (December 2026)

A restyle at "keep the layout" depth addressed most findings. Lint after: 4 FAIL, 1 REFLEX, 2 WARN, down from 52 / 4 / 11. What remains is deliberate: the uppercase wordmark and hero headings (brand), the `first-letter:uppercase` pills (a false positive), the empty `–` option in the placement picker, and no Hallmark CSS stamp.

- One anchor hue: TFT gold (`oklch(0.82 0.13 82)`) replaces the stock violet, with neutral ink surfaces and a cool blue kept only for info badges. Errors moved to a coral red so they no longer share gold's hue.
- Barlow replaces Inter for body text; Chakra Petch stays for display.
- Gradients, glows, blurred orbs, the glass header and gradient text are gone. The logo and favicon are solid gold.
- Eyebrows were removed or turned into plain muted text. Labels, nav, tabs, buttons, table heads and badges are sentence case.
