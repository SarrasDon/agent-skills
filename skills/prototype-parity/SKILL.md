---
name: prototype-parity
description: >-
  Use when asked to implement an HTML design (a Claude artifact, a designer export, a mockup) in a repository,
  to make a screen match a design, to brief another agent to do so, or before a PR that claims design parity.
  It covers reading the design, mapping it to the repo, building it, and diffing rendered text and computed styles in Chromium.
---

# Prototype parity

A design handed over as HTML is a specification you can run. Most misses come from three habits. Agents build from a summary of the design. They restyle the app's existing markup with a few lines of CSS. They check the result by eye.

This skill replaces each habit. Read the source whole, build from the design's structure, and measure both sides the same way.

The helper is `parity.mjs` in this skill's folder. It uses `dump.js` and `diff.mjs` from the same folder. It needs Node 22 or later and a project with Playwright installed.

## 1. Get the source

- Get the HTML itself as a local file. For a Claude artifact, get the raw HTML or the downloaded `.html`, never a summary. Do not build from a summary or a screenshot when the source exists.
- Read the whole file yourself, in this session. Do not delegate the read, and do not grep it area by area.

## 2. Break the design down

Write this inventory before any code. It is the scope, and it goes in the plan or brief.

- **States.** Every screen, tab, filter, drawer, dialog, empty state, error state and selection state. Note the JS that reaches each one, for example `state.view='done';render()` or `openItem('A-1')`.
- **Structure.** For each state, the regions and their contents: headers, tabs, toolbars, tables and columns, cards, forms, footers.
- **Content rules.** JS-built designs keep content, order and many sizes in template strings, not in CSS. Read every template function. Note inline `style=` values, the bold part, the joined fields and their separator, and every branch such as `${done ? outcome : reason}`.
- **Tokens.** Colours, type sizes and weights, spacing, radii, shadows and widths. Include the body and table base sizes that other elements inherit.
- **Behaviour.** What each control does, and its hover, focus, disabled and loading looks.
- **Data.** The fields in the mock data and the meaning of each.

## 3. Map it to the repository

- Find how the repo builds screens: components, design tokens, styling conventions, routing, and the place for screen-level styles. Find what CI enforces for the files you touch.
- For each inventory item, pick an existing component that matches, an existing one that needs a variant, or a new one. Check a match by computed style, not by name.
- Map each design field to a real field by meaning. List what the backend does not have.
- Find how to run the app locally with realistic data, and any sign-in bypass the repo documents.
- Before you build, ask the requester about real gaps: missing data, open behaviour, states the design does not show. Do not ask what the source already answers.

## 4. Build from the design's structure

- Start from the design's markup and templates, then express them in the repo's components. Do not restyle an existing screen's markup. That gives old markup with new colours.
- Use the repo's tokens where the values are equal. Where they differ, the design's value wins, scoped under the screen's root.
- Build every state in the inventory. You can split the work into several PRs, but only after you diff every state once.
- When you brief another agent, name this skill, attach the source file and the inventory, and make "every state has a triaged diff" the acceptance check.

## 5. Dump both sides

Run the helper from the app's repository. It loads `@playwright/test` or `playwright` from the working directory or from a package under `apps/`, `packages/`, `e2e/` or `tests/`.

```sh
P="<this skill's folder>/parity.mjs"
node "$P" dump design.html design.json --root main --column .content --eval "state.view='done';render()"
node "$P" dump "http://127.0.0.1:5173/orders?view=done" app.json --root main --column .content --wait 'main table'
node "$P" diff design.json app.json > diff.md
```

- `--root` is the region to compare. Include the page header, so the diff covers tabs and titles. `--column` is the content column, whose width and `max-width` the diff compares. A selector that matches nothing stops the dump with an error.
- `--wait` is a selector that must exist before the dump (default `table`). On a screen with no table, set it, or the dump times out.
- `--eval` runs JS in the page after `--wait` matches. You can repeat it to chain steps, for example to open a drawer and then a dialog. For drawers and dialogs, point `--root` at the dialog on both sides.
- `--header 'name: value'` adds a request header, for dev stacks that sign in by header.
- `--setup file.mjs` covers what `--eval` cannot do. Its default export gets the Playwright page before navigation, for `page.route` mocks. It can return a function, which runs after the page loads, for clicks by role.
- Use the same `--width` (default 1440) and `--theme` (`light` or `dark`) on both sides. Run at a laptop width and a wide width, and in dark mode if the design has it. For many states, loop in the shell.
- **Use the same data on both sides.** Open the same record and the same state on each side. If the design keeps its data in a JS global, set that global to the app's data before it renders, for example `--eval "ITEMS=[...];render()"`. If you do not, every mock string on a card or form becomes its own `missing` row.
- Playwright cannot reach some signed-in environments. There, open the page in the user's browser, open the DevTools console, and run `copy(JSON.stringify((<contents of dump.js>)({ root: "...", column: "..." })))`. `copy` exists only in the DevTools console. Do not commit a dump of live data.

## 6. Read the diff

| Row | What it catches |
|---|---|
| `content column`, `base font` | The column's width and `max-width`. The root's font family and line-height, once per run. Cell and control fonts only say `sans` or `mono`. |
| `columns`, `(whole table)`, `(column)` | A table or column that one side does not have, or that has other headers. Tables pair on the same headers first, then in order. An app table with no partner shows as `missing` on the prototype side. A table without a `<thead>` uses its first row as its headers. |
| `header font`, `header padding`, `header align` | The header cell of each column. |
| `cell padding`, `align`, `valign`, `wrap` | The most common value in the column's body cells. |
| `run layouts` | The text runs in each cell, in order, as size/weight/family/colour, plus `/link` inside a link or button. Catches font sizes, the bold part, the order of parts, and links that should not be there. |
| `text shapes` | Cell text with numbers as `#` and durations or amounts as `#~`. Catches wrong content, such as an id and a link where the design says "Paid #~ ago". |
| `control` | Headings, tabs, buttons, links, fields and loose text outside table bodies, keyed by kind and text. `missing` means one side does not have it: the copy differs, or the control is absent. A box ends in `disabled` or `o0.4` when the control is disabled or faded, so fill required fields before you compare button colours. A button with no text, such as a switch, has the key `"(empty)"`. |
| `control` with `↔` | A field paired across sides. Fields pair on any shared name (aria-label, label, placeholder, first option). Then the remaining fields of the same kind pair in document order. Check that each pair is correct. |

The dump cannot see the items below. Compare them on screenshots of both sides at the same width, side by side:

- Pseudo-elements (select carets, `::before` dots), icons and images.
- Hover, focus and transitions.
- Containers: a card's grid, border, radius and shadow, or the opacity of a whole row.
- The alignment of one element relative to another, sticky headers and overflow.

Known limits of the differ:

- The dump reads only the first 40 body rows of each table.
- Controls with the same kind and text compare as a set of variants. So two that swap places do not show, and a different count does not show.
- A design switch that is a plain button and an app `role=switch` get different keys. Each shows as a `missing` row. Compare the two boxes by hand.

## 7. Triage every row before the PR

Each row is one of three things:

- **Fix:** change the app until the row goes away.
- **Data:** a difference between mock and live data, such as names, a status of another colour, or id formats. Mark it in the table.
- **Deviation:** a deliberate difference. Record it once where the project records deviations, with the reason. The backend, the platform, accessibility or real data must force the reason. "The app does it this way" is not a reason. That row is a fix.

Run the diff again after each round of fixes. Put the triaged table and the screenshots in the PR body. The PR is ready when every remaining row is data or a recorded deviation.

## Real data versus mock data

- Mock data is short and uniform. Set the design's column widths and `max-width` first. Then check the widest real values: long ids, long names, amounts with many decimals, long error text.
- Map fields by meaning, not by position. Say the design's bold line is the specific reason. Then put the bold on the real field that is specific, even if its name is different. Decide once, record the decision, and quote it in later PRs. Without a record, each session decides again and the result changes.

## Where the app's own CSS causes problems

- **Same class, different look.** A design's `.tag`, `.btn` or `.tabs` rarely matches the app's class of the same name. Do not reuse an app class only because the design uses that name. Check the computed style in the dump.
- **Specificity.** Theme and design-system rules can win over a plain scoped rule. When the dump shows a value that did not apply, find the rule that won. Then beat it the way the codebase already does.
- **Inherited base.** The design sets its own body and table font sizes. In the app, an element with no font rule inherits a different size. Trust the computed value, not the CSS text.
- **Generated or vendored CSS.** Do not edit it. Scope new rules under the screen's root class.
- **Shared classes.** Before you restyle a class, search the repo for it. If another screen uses it, such as a dialog shell or a header button, diff that screen too.
