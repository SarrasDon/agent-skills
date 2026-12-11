import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { diff } from "./parity.mjs"

const page = (font, outcome, controls) => ({
  root: { width: 1092, maxWidth: "1180px" },
  tables: [{ heads: ["Order", "Outcome"], cols: [
    { name: "Order", head: { font: "12/700", padding: "9 12 9 12", align: "left" }, cells: [{ padding: "9 12 9 12", align: "left", valign: "middle", wrap: "normal", layout: font, shapes: ["A-#"] }] },
    { name: "Outcome", head: { font: "12/700", padding: "9 12 9 12", align: "left" }, cells: [{ padding: "9 12 9 12", align: "left", valign: "middle", wrap: "normal", layout: "13.5/400", shapes: outcome }] },
  ] }],
  controls,
})
const tab = (font) => [{ key: 'tab "Order list"', font, box: "8 12 10 12" }]

test("identical pages have no differences", () => {
  const p = page("12.5/700/mono", ["Paid #~ ago"], tab("14/400"))
  assert.equal(diff(p, structuredClone(p)).at(-1), "0 differences")
})

test("flags a font size, wrong cell content and a missing control", () => {
  const out = diff(page("12.5/700/mono", ["Paid #~ ago"], tab("14/400")), page("13.5/700/mono", ["#", "Explorer"], [])).join("\n")
  assert.match(out, /col "Order" \| run layouts \| 12\.5\/700\/mono \| 13\.5\/700\/mono/)
  assert.match(out, /col "Outcome" \| text shapes \| Paid #~ ago \| # ¦ Explorer/)
  assert.match(out, /control \| tab "Order list" \| .* \| missing/)
})

test("a repeated control that differs shows; fields pair by a shared name, then in order", () => {
  const nums = (second) => [{ key: 'text "#"', font: "13/400", box: "a" }, { key: 'text "#"', font: second, box: "a" }]
  const field = (kind, names, box) => ({ key: `${kind} "${names[0] ?? "select-one"}"`, names, font: "14/400", box })
  const out = diff(
    page("x", [], [...nums("20/700"), field("input:text", ["Min"], "h34"), field("select", [], "h35")]),
    page("x", [], [...nums("13/400"), field("select", ["Field"], "h36"), field("input:text", ["Other"], "h1"), field("input:text", ["Amount from", "Min"], "h30")]),
  ).join("\n")
  assert.match(out, /control \| text "#" font \| 20\/700 \|  \|/)
  assert.match(out, /control \| select "select-one" ↔ "Field" box \| h35 \| h36/)
  assert.match(out, /control \| input:text "Min" ↔ "Amount from" box \| h34 \| h30/)
  assert.match(out, /control \| input:text "Other" \| missing/)
})

test("runs through a symlinked skill folder, as link.sh installs it", () => {
  const dir = mkdtempSync(join(tmpdir(), "parity-"))
  symlinkSync(fileURLToPath(new URL(".", import.meta.url)), join(dir, "skill"))
  const run = spawnSync(process.execPath, [join(dir, "skill", "parity.mjs")], { encoding: "utf8" })
  assert.equal(run.status, 2)
  assert.match(run.stderr, /usage: node parity\.mjs dump/)
})

test("tables pair by headers, and an extra app table shows", () => {
  const table = (heads, font) => ({ heads, cols: heads.map((name) => ({ name, head: { font }, cells: [] })) })
  const at = (tables) => ({ root: { width: 1, maxWidth: "none" }, tables, controls: [] })
  const out = diff(at([table(["Order"], "12"), table(["Fee"], "12")]), at([table(["Fee"], "12"), table(["Order"], "14"), table(["Log"], "12")])).join("\n")
  assert.match(out, /col "Order" \| header font \| 12 \| 14/)
  assert.doesNotMatch(out, /columns/)
  assert.match(out, /table \| \(whole table\) \| missing \| Log/)
})
