const assert = require("assert")
const fs = require("fs")
const path = require("path")
const Model = require("../Model.js")

const root = path.join(__dirname, "..")

// ---------------------------------------------------------------- parseStatus / get

assert.deepStrictEqual(Model.parseStatus('{"caps":{"kbd":true}}'), { caps: { kbd: true } })
assert.deepStrictEqual(Model.parseStatus(""), {})
assert.deepStrictEqual(Model.parseStatus("not json"), {})
assert.deepStrictEqual(Model.parseStatus("null"), {})
assert.deepStrictEqual(Model.parseStatus("42"), {})

const st = {
  caps: { kbd: true, rgbDevice: true, profile: true, chargeDevice: true, setupDone: false },
  rgb: { presets: ["7AA2F7", "BB9AF7", "F7768E"], modes: ["static", "breathing", "rainbow", "auto", "off"] },
  profile: { choices: ["quiet", "balanced", "performance"] },
  charge: { limits: [60, 80, 100] },
  gestures: { slots: ["swipe3", "up3"].map(key => ({ key, options: [{ value: "omarchy" }, { value: "off" }] })) }
}
assert.strictEqual(Model.get(st, "charge.limits", []).length, 3)
assert.strictEqual(Model.get(st, "charge.missing", "x"), "x")
assert.strictEqual(Model.get(st, "rgb.presets.0", "x"), "7AA2F7")
assert.strictEqual(Model.get(null, "a.b", 7), 7)
assert.strictEqual(Model.get({ a: "text" }, "a.b", 7), 7)

// ---------------------------------------------------------------- cursor model

const list = Model.sections(st)
assert.deepStrictEqual(list.map(s => s.id), ["kbd", "swatches", "effect", "profile", "charge", "copilot", "gestures", "edge", "setup"])
// Sections without the hardware capability are not walked.
assert.deepStrictEqual(Model.sections({}).map(s => s.id), ["copilot", "edge", "setup"])
assert.ok(!Model.sections({ caps: { setupDone: true } }).some(s => s.id === "setup"))

assert.deepStrictEqual(Model.moveCursor(list, "kbd", 0, 0, 1), { section: "swatches", row: 0, col: 0 })
assert.deepStrictEqual(Model.moveCursor(list, "swatches", 0, 2, -1), { section: "kbd", row: 0, col: 0 })
assert.deepStrictEqual(Model.moveCursor(list, "gestures", 0, 0, 1), { section: "gestures", row: 1, col: 0 })
assert.deepStrictEqual(Model.moveCursor(list, "edge", 0, 0, -1), { section: "gestures", row: 1, col: 0 })
// The ends of the list hold the cursor where it is.
assert.deepStrictEqual(Model.moveCursor(list, "kbd", 0, 0, -1), { section: "kbd", row: 0, col: 0 })
assert.deepStrictEqual(Model.moveCursor(list, "setup", 0, 0, 1), { section: "setup", row: 0, col: 0 })
assert.deepStrictEqual(Model.moveCursor(list, "nowhere", 3, 3, 1), { section: "kbd", row: 0, col: 0 })
assert.deepStrictEqual(Model.moveCursor([], "kbd", 0, 0, 1), { section: "", row: 0, col: 0 })

assert.strictEqual(Model.clampCol({ kind: "group", count: 3 }, 7), 2)
assert.strictEqual(Model.clampCol({ kind: "group", count: 3 }, -1), 0)
assert.strictEqual(Model.clampCol({ kind: "slider" }, 2), 0)
assert.strictEqual(Model.indexOf([60, 80, 100], "80"), 1)
assert.strictEqual(Model.indexOf(null, 1), -1)
assert.strictEqual(Model.cycle(["a", "b", "c"], "c", 1), "a")
assert.strictEqual(Model.cycle(["a", "b", "c"], "a", -1), "c")
assert.strictEqual(Model.cycle(["a", "b"], "zzz", 1), "a")
assert.strictEqual(Model.cycle([], "a", 1), "a")

// ---------------------------------------------------------------- wording

assert.strictEqual(Model.profileLabel("quiet"), "Quiet")
assert.strictEqual(Model.profileLabel(""), "—")
assert.strictEqual(Model.profileLabel("low-power"), "Low-power")
assert.strictEqual(Model.rgbModeLabel("breathing"), "Breathe")
assert.strictEqual(Model.rgbModeLabel("sparkle"), "Sparkle")
assert.strictEqual(Model.tempText(null), "—")
assert.strictEqual(Model.tempText(47.6), "48°C")
assert.strictEqual(Model.batteryText({ percent: 77, status: "Charging" }), "77% · charging")
assert.strictEqual(Model.batteryText({ percent: 77, status: "Not charging" }), "77% · not charging")
assert.strictEqual(Model.batteryText({ percent: 77, status: "Something New" }), "77% · something new")
assert.strictEqual(Model.batteryText({ percent: 77 }), "77%")
assert.strictEqual(Model.batteryText({ percent: null }), "—")
assert.strictEqual(Model.fill("%1 of %2, %1", "a", "b"), "a of b, a")

// Copilot presets keep their values; known ones are worded here, unknown ones
// keep the label the helper gave them.
assert.deepStrictEqual(
  Model.copilotOptions([{ value: "agent-pick", label: "x" }, { value: "future", label: "Future preset" }]),
  [{ value: "agent-pick", label: "Default agent (picker if none set)" }, { value: "future", label: "Future preset" }]
)
assert.deepStrictEqual(Model.copilotOptions(undefined), [])

// With a translator, every word goes through it and numbers through formatNumber.
const fakeTr = {
  t: (key, english) => "[" + key + "]",
  formatNumber: (value, decimals) => "n" + Number(value).toFixed(decimals)
}
assert.strictEqual(Model.profileLabel("balanced", fakeTr), "[profile.balanced]")
assert.strictEqual(Model.rgbModeLabel("off", fakeTr), "[rgb.mode.off]")
assert.strictEqual(Model.tempText(51, fakeTr), "n51°C")
assert.strictEqual(Model.batteryText({ percent: 80, status: "Full" }, fakeTr), "n80% · [battery.full]")

// ---------------------------------------------------------------- gestures

const slot = { key: "up3", label: "x", value: "omarchy", omarchy: "AI console", options: [{ value: "omarchy", label: "Omarchy" }, { value: "close", label: "x" }, { value: "future", label: "Future" }] }
assert.strictEqual(Model.gestureLabel(slot), "3-finger swipe ↑")
assert.strictEqual(Model.gestureLabel({ key: "future", label: "Future swipe" }), "Future swipe")
assert.deepStrictEqual(Model.gestureOptions(slot).map(o => o.label), ["Omarchy", "Close", "Future"])
assert.deepStrictEqual(Model.gestureOptions(slot, fakeTr).map(o => o.value), Model.optionValues(slot))
assert.deepStrictEqual(Model.gestureOptions(null), [])
assert.strictEqual(Model.gestureCaption(slot), "Omarchy: AI console")
assert.strictEqual(Model.gestureCaption({ ...slot, value: "close" }), "Replaces Omarchy: AI console")
assert.strictEqual(Model.gestureCaption({ ...slot, omarchy: "Something new" }), "Omarchy: Something new")
assert.strictEqual(Model.gestureCaption({ ...slot, omarchy: null }), "No Omarchy default")
assert.strictEqual(Model.gestureCaption(null), "")

// The helper's own English labels, so a renamed one is noticed here instead of
// silently losing its translation.
const helper = fs.readFileSync(path.join(root, "bin", "vivobook-ctl"), "utf8")
const block = name => helper.match(new RegExp("^" + name + " = [\\[{]\\n([\\s\\S]*?)^[\\]}]", "m"))[1]
const slots = [...block("GESTURE_SLOTS").matchAll(/"key": "(\w+)", "label": "([^"]+)"/g)]
assert.strictEqual(slots.length, 6)
for (const [, key, label] of slots) {
  assert.strictEqual(Model.gestureLabel({ key }), label)
  assert.strictEqual(Model.gestureLabel({ key }, fakeTr), "[gesture." + key + "]")
}
for (const [, value, label] of block("GESTURE_CHOICE_LABELS").matchAll(/"(\w+)": "([^"]+)"/g)) {
  assert.strictEqual(Model.gestureOptions({ options: [{ value, label }] })[0].label, label)
  if (value !== "omarchy") assert.strictEqual(Model.gestureOptions({ options: [{ value, label }] }, fakeTr)[0].label, "[gesture.choice." + value + "]")
}
for (const [, label] of block("OMARCHY_GESTURE_LABELS").matchAll(/: "([^"]+)"/g)) {
  assert.strictEqual(Model.omarchyGesture(label), label)
  assert.ok(Model.omarchyGesture(label, fakeTr).startsWith("[gesture.omarchy."), label)
}
for (const [, value, label] of block("COPILOT_PRESETS").matchAll(/"([\w-]+)": \("([^"]+)"/g)) {
  assert.strictEqual(Model.copilotOptions([{ value }])[0].label, label)
  assert.strictEqual(Model.copilotOptions([{ value }], fakeTr)[0].label, "[copilot.preset." + value + "]")
}

// ---------------------------------------------------------------- catalogs

const i18nDir = path.join(root, "i18n")
const en = JSON.parse(fs.readFileSync(path.join(i18nDir, "en.json"), "utf8"))
const sources = ["Model.js", "Panel.qml"].map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n")
const used = new Map()
for (const m of sources.matchAll(/(?:strings\.t|\bT)\((?:tr, )?"([^"]+)", "([^"]*)"/g)) used.set(m[1], m[2])
assert.ok(used.size > 40, "found the strings.t calls")
for (const [key, english] of used) {
  assert.ok(key in en, "en.json is missing " + key)
  assert.strictEqual(en[key], english, "en.json " + key + " matches the fallback in the source")
}
for (const key of Object.keys(en)) assert.ok(used.has(key), "en.json has unused key " + key)
const holes = v => (String(v).match(/%\d/g) || []).sort().join()
for (const file of fs.readdirSync(i18nDir)) {
  const catalog = JSON.parse(fs.readFileSync(path.join(i18nDir, file), "utf8"))
  for (const key of Object.keys(en)) assert.ok(key in catalog, file + " is missing " + key)
  for (const [key, value] of Object.entries(catalog)) {
    assert.ok(key in en, file + " has a key English does not: " + key)
    assert.strictEqual(typeof value, "string", file + " " + key)
    assert.ok(value.length > 0, file + " " + key + " is empty")
    assert.strictEqual(holes(value), holes(en[key]), file + " " + key + " keeps the same %N placeholders")
  }
}
assert.ok(fs.existsSync(path.join(i18nDir, "pt-BR.json")), "pt-BR ships")

// ---------------------------------------------------------------- plain text

// Every Text the plugin owns is plain text: model names, commands and status
// come from outside and must never be read as markup.
for (const file of fs.readdirSync(root).filter(f => f.endsWith(".qml"))) {
  const qml = fs.readFileSync(path.join(root, file), "utf8")
  for (const m of qml.matchAll(/(?:^|[\s:])Text\s*\{/g)) {
    let depth = 0
    let end = m.index
    for (let i = qml.indexOf("{", m.index); i < qml.length; i++) {
      if (qml[i] === "{") depth++
      else if (qml[i] === "}" && --depth === 0) { end = i; break }
    }
    const line = qml.slice(0, m.index).split("\n").length
    assert.ok(/textFormat:\s*Text\.PlainText/.test(qml.slice(m.index, end)), file + ":" + line + " Text without textFormat: Text.PlainText")
  }
}

console.log("All Model.js tests passed")
