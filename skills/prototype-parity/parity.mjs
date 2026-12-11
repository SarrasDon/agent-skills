// Dump a page's rendered structure and computed styles, or diff two dumps. See SKILL.md.
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

const here = fileURLToPath(new URL(".", import.meta.url))
const [mode, ...rest] = process.argv.slice(2)
const cli = import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href

if (cli && mode === "dump") {
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      root: { type: "string", default: "body" },
      column: { type: "string" },
      wait: { type: "string", default: "table" },
      eval: { type: "string", multiple: true, default: [] },
      width: { type: "string", default: "1440" },
      theme: { type: "string", default: "light" },
      header: { type: "string", multiple: true, default: [] },
      setup: { type: "string" },
    },
  })
  const [target, out] = positionals
  if (!target || !out) usage()
  const { chromium } = playwright()
  const browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: Number(values.width), height: 1000 },
    colorScheme: values.theme,
    locale: "en-US",
    timezoneId: "UTC",
    extraHTTPHeaders: Object.fromEntries(values.header.map((h) => [h.slice(0, h.indexOf(":")).trim(), h.slice(h.indexOf(":") + 1).trim()])),
  })
  // --setup module: default export gets the page before navigation (page.route), and may return a function to run once loaded (clicks).
  const loaded = values.setup && (await (await import(pathToFileURL(resolve(values.setup)).href)).default(page))
  await page.goto(/^https?:/.test(target) ? target : pathToFileURL(resolve(target)).href)
  if (loaded) await loaded(page)
  for (const js of values.eval) {
    await page.waitForSelector(values.wait)
    await page.evaluate(js)
  }
  await page.waitForSelector(values.wait)
  const dump = await page.evaluate(`(${readFileSync(join(here, "dump.js"), "utf8")})(${JSON.stringify({ root: values.root, column: values.column ?? values.root })})`)
  await browser.close()
  writeFileSync(out, JSON.stringify(dump, null, 1))
  console.log(`${out}: ${dump.tables.length} tables, ${dump.controls.length} controls, root ${dump.root.width}px max ${dump.root.maxWidth}`)
} else if (cli && mode === "diff") {
  const [a, b] = rest.map((f) => JSON.parse(readFileSync(f, "utf8")))
  if (!a || !b) usage()
  console.log(diff(a, b).join("\n"))
} else if (cli) usage()

// Playwright comes from the project you run this in: the working directory or any workspace package under it.
function playwright() {
  const dirs = [process.cwd(), ...["apps", "packages", "e2e", "tests"].flatMap((d) => (existsSync(d) ? [d, ...readdirSync(d).map((x) => join(d, x))] : []))]
  for (const dir of dirs)
    for (const name of ["@playwright/test", "playwright"])
      try {
        return createRequire(resolve(dir, "package.json"))(name)
      } catch {}
  console.error("Playwright not found from this directory. Run from a project that has @playwright/test or playwright installed.")
  process.exit(2)
}

function usage() {
  console.error("usage: node parity.mjs dump <url|file.html> <out.json> [--root sel] [--column sel] [--wait sel] [--eval js]... [--width 1440] [--theme light|dark] [--header 'name: value']... [--setup module.mjs]\n       node parity.mjs diff <prototype.json> <app.json>")
  process.exit(2)
}

// Every prototype item is a checklist line: missing on the app side is a diff, never silently skipped.
export function diff(proto, app) {
  const rows = []
  const row = (area, item, p, a) => rows.push(`| ${area} | ${item} | ${p} | ${a} |`.replaceAll("\n", " "))
  const top = (list) => {
    const n = new Map()
    for (const x of list) n.set(x, (n.get(x) ?? 0) + 1)
    return [...n].sort((x, y) => y[1] - x[1]).map(([k]) => k)
  }
  const only = (xs, ys) => xs.filter((x) => !ys.includes(x))

  if (proto.root.maxWidth !== app.root.maxWidth || Math.abs(proto.root.width - app.root.width) > 4)
    row("page", "content column", `${proto.root.width}px (max ${proto.root.maxWidth})`, `${app.root.width}px (max ${app.root.maxWidth})`)
  if (proto.root.font !== app.root.font) row("page", "base font", proto.root.font, app.root.font)

  // Tables pair on the same headers, then leftovers in order. An app table left over is extra: the prototype decides what belongs.
  const key = (h) => h.toLowerCase()
  const heads = (t) => t.heads.map(key).join()
  const spare = [...app.tables]
  const pairs = proto.tables.map((pt) => {
    const i = spare.findIndex((at) => heads(at) === heads(pt))
    return [pt, i < 0 ? undefined : spare.splice(i, 1)[0]]
  })
  for (const pair of pairs) pair[1] ??= spare.shift()
  pairs.forEach(([pt, at], ti) => {
    if (!at) return row(`table ${ti + 1}`, "(whole table)", pt.heads.join(", "), "missing")
    if (pt.heads.map(key).join() !== at.heads.map(key).join()) row(`table ${ti + 1}`, "columns", pt.heads.join(", "), at.heads.join(", "))
    for (const pc of pt.cols) {
      const ac = at.cols.find((c) => key(c.name) === key(pc.name))
      const area = `col "${pc.name}"`
      if (!ac) {
        row(area, "(column)", "present", "missing")
        continue
      }
      for (const f of ["font", "padding", "align"]) if (pc.head[f] !== ac.head[f]) row(area, `header ${f}`, pc.head[f], ac.head[f])
      for (const f of ["padding", "align", "valign", "wrap"]) {
        const [p, a] = [top(pc.cells.map((c) => c[f]))[0], top(ac.cells.map((c) => c[f]))[0]]
        if (p !== a) row(area, `cell ${f}`, p, a)
      }
      const [pl, al] = [top(pc.cells.map((c) => c.layout)), top(ac.cells.map((c) => c.layout))]
      if (only(pl, al).length || only(al, pl).length) row(area, "run layouts", only(pl, al).join(" ¦ "), only(al, pl).join(" ¦ "))
      const [ps, as] = [top(pc.cells.flatMap((c) => c.shapes)), top(ac.cells.flatMap((c) => c.shapes))]
      const po = only(ps, as)
      const ao = only(as, ps)
      if (po.length || ao.length) row(area, "text shapes", po.slice(0, 6).join(" ¦ "), ao.slice(0, 6).join(" ¦ "))
    }
  })
  for (const at of spare) row("table", "(whole table)", "missing", at.heads.join(", ") || "(no headers)")

  // Controls with the same key compare as sets of variants, so a repeat that differs shows and order does not matter.
  const variants = (item, ps, as) => {
    for (const f of ["font", "box"]) {
      const [p, a] = [top(ps.map((c) => c[f])), top(as.map((c) => c[f]))]
      if (only(p, a).length || only(a, p).length) row("control", `${item} ${f}`, only(p, a).join(" ¦ "), only(a, p).join(" ¦ "))
    }
  }
  const times = (cs) => `${cs[0].font} ${cs[0].box}${cs.length > 1 ? ` ×${cs.length}` : ""}`
  // Fields pair on any shared name (label, placeholder, first option), then leftovers of one kind in document order, because often only one side labels them.
  const kind = (c) => c.key.split(" ")[0]
  const left = new Set(app.controls.filter((c) => c.names))
  const take = (pred) => {
    const a = [...left].find(pred)
    left.delete(a)
    return a
  }
  const fields = proto.controls.filter((c) => c.names).map((p) => [p, take((a) => kind(a).split(":")[0] === kind(p).split(":")[0] && a.names.some((n) => p.names.includes(n)))])
  for (const [p, named] of fields) {
    const a = named ?? take((a) => kind(a) === kind(p))
    if (a) variants(p.key === a.key ? p.key : `${p.key} ↔ ${a.key.slice(kind(a).length + 1)}`, [p], [a])
    else row("control", p.key, times([p]), "missing")
  }
  for (const a of left) row("control", a.key, "missing", times([a]))

  const byKey = (list) => Map.groupBy(list.filter((c) => !c.names), (c) => c.key)
  const [pk, ak] = [byKey(proto.controls), byKey(app.controls)]
  for (const [k, ps] of pk) ak.has(k) ? variants(k, ps, ak.get(k)) : row("control", k, times(ps), "missing")
  for (const [k, as] of ak) if (!pk.has(k)) row("control", k, "missing", times(as))

  return ["| Area | Item | Prototype | App |", "|---|---|---|---|", ...rows, "", `${rows.length} differences`]
}
