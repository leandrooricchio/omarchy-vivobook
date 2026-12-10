// Pure helpers for the Vivobook Control panel. No QML types here so the
// cursor model and status parsing stay testable with node (tests/).
//
// Anything worded takes `tr`, the panel's { t, formatNumber } bridge to
// Commons.Translations; without it the English fallback is used.

function T(tr, key, english) {
  return tr && typeof tr.t === "function" ? tr.t(key, english) : english
}

function num(tr, value) {
  return tr && typeof tr.formatNumber === "function" ? tr.formatNumber(value, 0) : String(value)
}

// "%1 of %2" with its arguments filled in, in order.
function fill(text) {
  var out = String(text)
  for (var i = 1; i < arguments.length; i++) out = out.split("%" + i).join(String(arguments[i]))
  return out
}

function parseStatus(text) {
  try {
    var st = JSON.parse(text || "{}") || {}
    return st && typeof st === "object" ? st : {}
  } catch (e) {
    return {}
  }
}

function get(obj, path, fallback) {
  var cur = obj
  var parts = path.split(".")
  for (var i = 0; i < parts.length; i++) {
    if (cur === null || cur === undefined || typeof cur !== "object") return fallback
    cur = cur[parts[i]]
  }
  return cur === undefined || cur === null ? fallback : cur
}

function profileGlyph(profile) {
  switch (String(profile || "")) {
    case "quiet": return "󰾆"
    case "performance": return "󰓅"
    default: return "󰾅"
  }
}

function capitalize(s) {
  s = String(s || "")
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""
}

// Values come from bin/vivobook-ctl; the keys are spelled out so the catalog
// test can see every one. Anything new falls back to what the helper gave.
function profileLabel(profile, tr) {
  switch (String(profile || "")) {
    case "": return "—"
    case "quiet": return T(tr, "profile.quiet", "Quiet")
    case "balanced": return T(tr, "profile.balanced", "Balanced")
    case "performance": return T(tr, "profile.performance", "Performance")
    default: return capitalize(profile)
  }
}

function rgbModeLabel(mode, tr) {
  switch (String(mode || "")) {
    case "static": return T(tr, "rgb.mode.static", "Static")
    case "breathing": return T(tr, "rgb.mode.breathing", "Breathe")
    case "rainbow": return T(tr, "rgb.mode.rainbow", "Rainbow")
    case "auto": return T(tr, "rgb.mode.auto", "Auto")
    case "off": return T(tr, "rgb.mode.off", "Off")
    default: return capitalize(mode)
  }
}

function copilotLabel(preset, tr) {
  switch (String(preset.value)) {
    case "agent-pick": return T(tr, "copilot.preset.agent-pick", "Default agent (picker if none set)")
    case "agent": return T(tr, "copilot.preset.agent", "Default agent (never show picker)")
    case "dashboard": return T(tr, "copilot.preset.dashboard", "Vivobook dashboard")
    case "menu": return T(tr, "copilot.preset.menu", "Omarchy menu")
    case "custom": return T(tr, "copilot.preset.custom", "Custom command")
    default: return String(preset.label || preset.value)
  }
}

function copilotOptions(presets, tr) {
  return (presets || []).map(function(p) { return { value: p.value, label: copilotLabel(p, tr) } })
}

function rgbModeGlyph(mode) {
  switch (String(mode || "")) {
    case "breathing": return "󰛨"
    case "rainbow": return "󰏘"
    case "auto": return "󰁪"
    case "off": return "󰛩"
    default: return "󰝤"
  }
}

function tempText(c, tr) {
  return (c === null || c === undefined) ? "—" : num(tr, Math.round(c)) + "°C"
}

function percentText(value, tr) {
  return num(tr, value) + "%"
}

// power_supply status strings, as the kernel spells them.
function batteryStatus(status, tr) {
  switch (String(status || "")) {
    case "Charging": return T(tr, "battery.charging", "charging")
    case "Discharging": return T(tr, "battery.discharging", "discharging")
    case "Full": return T(tr, "battery.full", "full")
    case "Not charging": return T(tr, "battery.notCharging", "not charging")
    case "Unknown": return T(tr, "battery.unknown", "unknown")
    default: return String(status || "").toLowerCase()
  }
}

function batteryText(charge, tr) {
  if (!charge || charge.percent === null || charge.percent === undefined) return "—"
  var status = batteryStatus(charge.status, tr)
  return percentText(charge.percent, tr) + (status ? " · " + status : "")
}

// Rows the cursor can land on. Each section is a vertical list of rows; a row
// of kind "group" is walked horizontally with h/l, "slider" adjusts with h/l,
// "toggle" flips on Enter, "dropdown" opens on Enter and cycles with h/l.
function sections(st) {
  var caps = get(st, "caps", {})
  var out = []
  if (caps.kbd) out.push({ id: "kbd", rows: [{ kind: "slider" }] })
  if (caps.rgbDevice) {
    out.push({ id: "swatches", rows: [{ kind: "group", count: get(st, "rgb.presets", []).length }] })
    out.push({ id: "effect", rows: [{ kind: "group", count: get(st, "rgb.modes", []).length }] })
  }
  if (caps.profile) out.push({ id: "profile", rows: [{ kind: "group", count: get(st, "profile.choices", []).length }] })
  if (caps.chargeDevice) out.push({ id: "charge", rows: [{ kind: "group", count: get(st, "charge.limits", []).length }] })
  out.push({ id: "copilot", rows: [{ kind: "dropdown" }] })
  var slots = get(st, "gestures.slots", [])
  if (slots.length) out.push({ id: "gestures", rows: slots.map(function(sl) {
    return { kind: "group", key: sl.key, count: (sl.options || []).length }
  }) })
  out.push({ id: "edge", rows: [{ kind: "toggle", key: "enabled" }] })
  if (!caps.setupDone) out.push({ id: "setup", rows: [{ kind: "button" }] })
  return out
}

function sectionById(list, id) {
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
  return null
}

// Move vertically by delta rows across sections. Returns { section, row, col }.
function moveCursor(list, section, row, col, delta) {
  if (!list.length) return { section: "", row: 0, col: 0 }
  var sIdx = -1
  for (var i = 0; i < list.length; i++) if (list[i].id === section) sIdx = i
  if (sIdx < 0) return { section: list[0].id, row: 0, col: 0 }
  var rows = list[sIdx].rows.length
  var next = row + delta
  if (next >= 0 && next < rows) return { section: section, row: next, col: 0 }
  var nIdx = sIdx + (delta > 0 ? 1 : -1)
  if (nIdx < 0 || nIdx >= list.length) return { section: section, row: row, col: col }
  var target = list[nIdx]
  return { section: target.id, row: delta > 0 ? 0 : target.rows.length - 1, col: 0 }
}

function clampCol(rowSpec, col) {
  if (!rowSpec || rowSpec.kind !== "group") return 0
  var max = Math.max(0, (rowSpec.count || 1) - 1)
  return Math.max(0, Math.min(max, col))
}

function indexOf(list, value) {
  if (!list) return -1
  for (var i = 0; i < list.length; i++) if (String(list[i]) === String(value)) return i
  return -1
}

function cycle(list, value, delta) {
  if (!list || !list.length) return value
  var idx = indexOf(list, value)
  idx = idx < 0 ? 0 : (idx + delta + list.length) % list.length
  return list[idx]
}

function gestureSlot(st, key) {
  var slots = get(st, "gestures.slots", [])
  for (var i = 0; i < slots.length; i++) if (slots[i].key === key) return slots[i]
  return null
}

function optionValues(slot) {
  return ((slot && slot.options) || []).map(function(o) { return o.value })
}

function gestureLabel(slot, tr) {
  switch (String(slot.key)) {
    case "swipe3": return T(tr, "gesture.swipe3", "3-finger swipe ↔")
    case "up3": return T(tr, "gesture.up3", "3-finger swipe ↑")
    case "down3": return T(tr, "gesture.down3", "3-finger swipe ↓")
    case "swipe4": return T(tr, "gesture.swipe4", "4-finger swipe ↔")
    case "down4": return T(tr, "gesture.down4", "4-finger swipe ↓")
    case "pinch3": return T(tr, "gesture.pinch3", "3-finger pinch")
    default: return String(slot.label || slot.key)
  }
}

// "Omarchy" is a name, so it stays as the helper gives it.
function gestureChoiceLabel(option, tr) {
  switch (String(option.value)) {
    case "off": return T(tr, "gesture.choice.off", "Off")
    case "workspace": return T(tr, "gesture.choice.workspace", "Swipe")
    case "move": return T(tr, "gesture.choice.move", "Move")
    case "fullscreen": return T(tr, "gesture.choice.fullscreen", "Full")
    case "maximized": return T(tr, "gesture.choice.maximized", "Max")
    case "close": return T(tr, "gesture.choice.close", "Close")
    case "float": return T(tr, "gesture.choice.float", "Float")
    default: return String(option.label || option.value)
  }
}

function gestureOptions(slot, tr) {
  return ((slot && slot.options) || []).map(function(o) { return { value: o.value, label: gestureChoiceLabel(o, tr) } })
}

// What Omarchy's own gesture does. The helper gives it in English.
function omarchyGesture(action, tr) {
  switch (String(action)) {
    case "Switch workspace": return T(tr, "gesture.omarchy.workspace", "Switch workspace")
    case "AI console": return T(tr, "gesture.omarchy.console", "AI console")
    case "Omarchy menu": return T(tr, "gesture.omarchy.menu", "Omarchy menu")
    case "Move window": return T(tr, "gesture.omarchy.move", "Move window")
    case "Fullscreen": return T(tr, "gesture.omarchy.fullscreen", "Fullscreen")
    case "Omarchy default": return T(tr, "gesture.omarchy.default", "Omarchy default")
    default: return String(action)
  }
}

// Caption under a gesture row: what Omarchy does there, and whether it is in use.
function gestureCaption(slot, tr) {
  if (!slot) return ""
  if (!slot.omarchy) return T(tr, "gesture.caption.none", "No Omarchy default")
  return fill(slot.value === "omarchy" ? T(tr, "gesture.caption.omarchy", "Omarchy: %1")
    : T(tr, "gesture.caption.replaces", "Replaces Omarchy: %1"), omarchyGesture(slot.omarchy, tr))
}

if (typeof module !== "undefined") {
  module.exports = {
    fill: fill,
    parseStatus: parseStatus,
    get: get,
    profileLabel: profileLabel,
    rgbModeLabel: rgbModeLabel,
    copilotOptions: copilotOptions,
    tempText: tempText,
    percentText: percentText,
    batteryText: batteryText,
    sections: sections,
    moveCursor: moveCursor,
    clampCol: clampCol,
    indexOf: indexOf,
    cycle: cycle,
    gestureSlot: gestureSlot,
    optionValues: optionValues,
    gestureLabel: gestureLabel,
    gestureOptions: gestureOptions,
    omarchyGesture: omarchyGesture,
    gestureCaption: gestureCaption
  }
}
