---
name: prototype-parity
description: Turn an HTML design (a Claude artifact, a designer export, a mockup) into real code in a repository so the result is near pixel-perfect. Covers the whole job: read and break down the design, map it to the repo's components and data, build it, then render the design and the app in Chromium and diff text and computed styles until nothing unexplained is left. Use when asked to "implement this artifact / design / prototype / mockup", to make a screen "match the design", when briefing another agent to do so, or before any PR that claims design parity.
---

# Prototype parity

A design handed over as HTML is a specification you can run. Most misses come from three habits: building from a summary of the design, reusing the app's existing markup with a few lines of CSS on top, and checking the result by eye. This skill replaces each one: read the source whole, build from the design's structure, and measure both sides the same way.

The helper lives beside this file, in this skill's directory: `parity.mjs` and `dump.js`. It works in any repository that has Playwright installed.

## 1. Get the source

- Get the HTML itself as a local file. For a Claude artifact, read it with no prompt, or ask for the downloaded `.html`. A read with a prompt, or a read of someone else's artifact, returns a summary. Never build from a summary or a screenshot when the source exists.
- Read the whole file once, in this session. Do not delegate the read, and do not grep it area by area.

## 2. Break the design down

Write this inventory before any code. It is the scope, and it goes in the plan or brief.

- **States.** Every screen, tab, filter, drawer, dialog, empty state, error state and selection state the design can show, with the JS that reaches each one, for example `state.view='done';render()` or `openItem('A-1')`.
- **Structure.** For each state, the regions and what is inside each: headers, tabs, toolbars, tables and their columns, cards, forms, footers.
- **Content rules.** Designs built with JS keep content, order and many sizes in template strings, not in CSS. Read every template function. Note inline `style=` values, which part is bold, which fields are joined and with what separator, and every branch such as `${done ? outcome : reason}`.
- **Tokens.** The colours, type sizes and weights, spacing, radii, shadows and widths the design uses, including body and table base sizes that other elements inherit.
- **Behaviour.** What each control does, plus hover, focus, disabled and loading looks.
- **Data.** The fields the mock data has and what each one means.

## 3. Map it to the repository

- Find how the repo builds screens: its component library, design tokens, styling conventions, routing, and where screen-level styles go. Find what CI enforces for the files you will touch.
- For each piece of the inventory, decide: an existing component that already matches, an existing one that needs a variant, or a new one. Check the match by computed style, not by name.
- Map each design field to a real field by meaning. List what the backend does not carry.
- Find how to run the app locally with realistic data: the repo's e2e or dev setup, and any sign-in bypass it documents.
- Ask the requester about real gaps before building: data that does not exist, behaviour the design leaves open, states the design does not show. Do not ask what the source already answers.

## 4. Build from the design's structure

- Start from the design's markup and templates, then express them in the repo's components. Do not start from an existing screen's markup and restyle it; that gives old markup with new colours.
- Use the repo's tokens where the values are equal. Where they differ, the design's value wins for this screen, scoped under the screen's root.
- Build every state in the inventory. Splitting the work into several PRs is fine only after every state has been diffed once, so nothing falls between them.
- When you brief another agent, name this skill, attach the source file and the inventory, and make "the diff for every state is triaged" the acceptance check.

## 5. Dump both sides

Run from the app's repository, so Playwright resolves from it (`@playwright/test` or `playwright`, in the working directory or a workspace package).

```sh
P=<this skill's directory>/parity.mjs
node $P dump design.html design.json --root main --column .content --eval "state.view='done';render()"
node $P dump "http://127.0.0.1:5173/orders?view=done" app.json --root main --column .content --wait 'main table'
node $P diff design.json app.json > diff.md
```

- `--root` is the region to compare. Include the page header, so tabs and titles are compared. `--column` names the content column, whose width and `max-width` are compared. A selector that matches nothing is an error.
- `--wait` is the selector that must exist before dumping (default `table`). Pass it on a screen with no table, or the dump waits until it times out.
- `--eval` runs in the page, in order, each after `--wait` has matched, so you can chain steps such as opening a drawer and then a dialog. For drawers and dialogs, point `--root` at the dialog on both sides.
- `--header 'name: value'` adds a request header, for dev stacks that sign in by header.
- `--setup file.mjs` is for what `--eval` cannot do. Its default export gets the Playwright page before navigation, for `page.route` mocks. It may return a function that runs once the page has loaded, for clicks by role.
- Use the same `--width` and `--theme` on both sides. Run at a laptop width and a wide one, and once in dark if the design has it. For many states, loop over them in the shell.
- **Same data on both sides.** Open the same record and the same state on each side. If the design keeps its data in a JS global, set that global to the app's data before it renders, for example `--eval "ITEMS=[...];render()"`. Otherwise every mock string on a card or form screen becomes its own `missing` row.
- For a signed-in environment Playwright cannot reach, open it in the user's browser and run `copy(JSON.stringify((<contents of dump.js>)({ root: "...", column: "..." })))` in the page. Never commit a dump of live data.

## 6. Read the diff

| Row | What it catches |
|---|---|
| `run layouts` | The text runs in each table cell, in order, as size/weight/family/colour, plus `/link` inside a link or button. Catches font sizes, which part is bold, the order of the parts, and links that should not be there. |
| `text shapes` | Cell text with numbers as `#` and durations or amounts as `#~`. Catches wrong content, such as an id and a link where the design says "Paid #~ ago". |
| `control` | Headings, tabs, buttons and links, fields, and loose text outside table bodies, keyed by kind and text. `missing` means one side lacks it: different copy, or a control that is absent. A box ends in `disabled` or `o0.4` when the control is disabled or faded, so fill required fields before you compare button colours. Buttons with no text, such as switches, are keyed `"(empty)"`. |
| `control` with `↔` | A field paired across sides. Fields pair on any shared name (aria-label, label, placeholder, first option), then leftovers of the same kind pair in document order. Check that the pair is the right one. |
| `base font` | The root's font family and line-height, once per run. Cell and control fonts only say `sans` or `mono`. |
| header/cell `padding`, `align`, `wrap`, `content column` | Spacing and width. |

What the dump cannot see, so compare it with same-width screenshots of both sides, placed side by side:

- pseudo-elements (select carets, `::before` dots), icons and images;
- hover, focus and transitions;
- containers: a card's grid, border, radius and shadow, or the opacity of a whole row;
- one element's alignment relative to another, sticky headers and overflow.

Known limits of the differ:

- Tables pair by position.
- Controls with the same kind and text compare as a set of variants, so two that swap places do not show, and a differing count does not show.
- A design switch that is a plain button and an app `role=switch` get different keys, so they show as one `missing` row on each side. Compare the two boxes by hand.

## 7. Triage every row before the PR

Each row is one of three things:

- **Fix:** change the app until the row is gone.
- **Data:** a mock and live difference, such as names, a status of another colour, or id formats. Say so in the table.
- **Deviation:** a deliberate difference, recorded once where the project records them, with the reason. The reason must be something the backend, the platform, accessibility or real data forces. "The app keeps it this way" is not a reason; that row is a fix.

Re-run after each round of fixes. Paste the triaged table in the PR body with the screenshots. The PR is ready when every remaining row is data or a recorded deviation.

## Real data versus mock data

- Mock data is short and uniform. Set the design's column widths and `max-width` first. Then check the widest real values: long ids, long names, many-decimal amounts, long error text.
- Map fields by meaning, not position. If the design's bold line is the specific reason, the bold goes on whichever real field is specific, even when it has another name. Decide once, record it, and quote it in later PRs. Without a record, each session re-derives it and the result flips.

## Where the app's own CSS bites

- **Same class, different look.** A design's `.tag`, `.btn` or `.tabs` rarely matches the app's class of the same name. Never reuse an app class because the design uses that name. Check the computed style in the dump.
- **Specificity.** Theme and design-system rules can outrank a plain scoped rule. When the dump shows a value that did not apply, find the rule that won and match the pattern the codebase already uses to beat it.
- **Inherited base.** The design sets its own body and table font sizes. An element with no font rule of its own inherits a different size in the app. Trust the computed value over the CSS text.
- **Generated or vendored CSS.** Do not edit it; scope new rules under the screen's root class.
- **Shared classes.** Before you restyle a class, grep for it. If another screen uses it, such as a dialog shell or a header button, diff that screen too.
