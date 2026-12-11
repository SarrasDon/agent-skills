// Runs in the page. Paste-able: copy(JSON.stringify((<this file>)({ root: "main" })))
({ root = "body", column = root, rows = 40 } = {}) => {
  const top = document.querySelector(root)
  const col = document.querySelector(column)
  if (!top || !col) throw new Error(`no element matches ${top ? column : root}`)
  const shown = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"
  }
  const norm = (t) => t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim()
  // Mock and live data differ, so text is compared by shape: numbers become #, "# h # min" becomes "#~".
  const shape = (t) =>
    norm(t)
      .split(" ")
      .map((w) => (/\d/.test(w) ? "#" : w))
      .join(" ")
      .replace(/(# [^\s#]{1,4}(?= |$) ?)+/g, "#~ ")
      .replace(/(#(?!~) ?)+/g, "# ")
      .trim()
  const px = (v) => String(Math.round(parseFloat(v) * 10) / 10)
  const family = (s) => (/mono|menlo|consolas|courier/i.test(s.fontFamily) ? "mono" : "sans")
  const font = (el) => {
    const s = getComputedStyle(el)
    return `${px(s.fontSize)}/${s.fontWeight}/${family(s)}/${s.color}${el.closest("a,button") ? "/link" : ""}`
  }
  const box = (el) => {
    const s = getComputedStyle(el)
    return {
      padding: `${px(s.paddingTop)} ${px(s.paddingRight)} ${px(s.paddingBottom)} ${px(s.paddingLeft)}`,
      align: s.textAlign,
      valign: s.verticalAlign,
      wrap: s.whiteSpace,
    }
  }
  const ownText = (el) =>
    norm([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" "))
  // First text in the field's <label>: later text is a hint, and option text is data.
  const labelText = (el) => {
    const walk = el.labels?.[0] && document.createTreeWalker(el.labels[0], NodeFilter.SHOW_TEXT)
    while (walk?.nextNode()) if (norm(walk.currentNode.textContent) && !walk.currentNode.parentElement.closest("select,textarea")) return norm(walk.currentNode.textContent)
    return ""
  }
  const runs = (el) => {
    const out = []
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const n = walk.currentNode
      if (norm(n.textContent) && shown(n.parentElement)) out.push({ font: font(n.parentElement), shape: shape(n.textContent) })
    }
    for (const c of el.querySelectorAll("input,select,button:empty")) if (shown(c)) out.push({ font: `[${c.type || c.tagName.toLowerCase()}]`, shape: "" })
    return out
  }

  const tables = [...top.querySelectorAll("table")].filter(shown).map((t) => {
    // A table with no <thead> uses its first row as the header, so its cells still get compared.
    const headRow = t.tHead?.rows[0] ?? t.rows[0]
    const ths = [...(headRow?.cells ?? [])]
    const heads = ths.map((th) => norm(th.textContent || th.getAttribute("aria-label") || "") || "(blank)")
    const cols = heads.map((name, i) => ({ name, head: { font: font(ths[i]), ...box(ths[i]) }, cells: [] }))
    for (const tr of [...t.tBodies].flatMap((b) => [...b.rows]).filter((r) => r !== headRow).slice(0, rows))
      [...tr.children].forEach((td, i) => {
        if (!cols[i] || td.colSpan > 1) return
        const r = runs(td)
        cols[i].cells.push({ ...box(td), layout: r.map((x) => x.font).join(" › "), shapes: r.map((x) => x.shape).filter(Boolean) })
      })
    return { heads, cols }
  })

  const kind = (el) => el.getAttribute("role") || { A: "action", BUTTON: "action", SELECT: "select", INPUT: `input:${el.type}`, TEXTAREA: "textarea", H1: "h1", H2: "h2", H3: "h3", H4: "h4", LABEL: "label" }[el.tagName] || "text"
  const controls = []
  for (const el of top.querySelectorAll("*")) {
    if (el.closest("tbody") || !shown(el)) continue
    const field = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)
    // A field's names, best first. Never its value: a selected option or typed text is data. The differ pairs fields on any shared name.
    const names = field ? [...new Set([el.getAttribute("aria-label"), labelText(el), el.placeholder, el.options?.[0]?.text].filter(Boolean).map((n) => shape(n)))] : undefined
    const text = field ? names[0] || el.type : ownText(el) || (el.matches("button,[role=switch],[role=button]") && !norm(el.textContent) ? "(empty)" : "")
    if (!text || el.tagName === "TH") continue
    const host = el.closest("button,a,[role=tab],[role=switch],label,h1,h2,h3,h4") ?? el
    const hs = getComputedStyle(host)
    controls.push({
      key: `${kind(field ? el : host)} "${shape(text)}"`,
      names,
      font: font(el).replace("/link", ""),
      box: `${box(host).padding} r${px(hs.borderTopLeftRadius)} h${Math.round(host.getBoundingClientRect().height)} bg${hs.backgroundColor} bd${px(hs.borderTopWidth)}${hs.borderTopStyle === "none" ? "" : hs.borderTopColor}${(field ? el : host).matches(":disabled,[aria-disabled=true]") ? " disabled" : ""}${hs.opacity === "1" ? "" : ` o${hs.opacity}`}`,
    })
  }

  const ts = getComputedStyle(top)
  const base = `${ts.fontFamily.split(",")[0].replace(/["']/g, "").trim()} line-height ${parseFloat(ts.lineHeight) ? px(ts.lineHeight) : ts.lineHeight}`
  return { url: location.href, viewport: `${innerWidth}x${innerHeight}`, root: { selector: column, font: base, width: Math.round(col.getBoundingClientRect().width), maxWidth: getComputedStyle(col).maxWidth }, tables, controls }
}
