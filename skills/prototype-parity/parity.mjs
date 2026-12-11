// Dump a page's rendered structure and computed styles, or diff two dumps. See SKILL.md.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { diff } from "./diff.mjs"

const here = fileURLToPath(new URL(".", import.meta.url))
const [mode, ...rest] = process.argv.slice(2)

if (mode === "dump") {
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
} else if (mode === "diff") {
  const [a, b] = rest.map((f) => JSON.parse(readFileSync(f, "utf8")))
  if (!a || !b) usage()
  console.log(diff(a, b).join("\n"))
} else usage()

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
