import { highlight } from "./api";
import { h } from "./dom";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
type Kind = "none" | "date" | "daily" | "weekdays" | "days" | "gap" | "monthly";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** "$at(8:30pm)" as a clock field wants it: "20:30". */
function clock(said: string) {
  const m = said.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (!m) return "";
  const hour = m[3] ? (+m[1]! % 12) + (m[3] === "pm" ? 12 : 0) : +m[1]!;
  return `${String(hour).padStart(2, "0")}:${m[2] ?? "00"}`;
}

/** Splits a task's text into what it says and when it says to do it. */
export async function split(text: string) {
  const parts = await highlight(text);
  const pick = (kind: string) => parts.filter((p) => p.kind === kind).map((p) => p.text.toLowerCase());
  const name = parts.filter((p) => p.kind !== "date" && p.kind !== "repeat" && p.kind !== "time").map((p) => p.text).join("").replace(/\s+/g, " ").trim();
  return { name, date: pick("date")[0] ?? "", repeat: pick("repeat"), at: pick("time")[0] ?? "" };
}

/** The date picker and, with `loop`, the form for a loop. Both write the same
 *  text you could have typed, so there is only one set of rules. */
export function whenPicker(o: {
  date: string; repeat: string[]; at: string; today: string;
  choices: (label: string, options: [string, string][], value: string, pick: (v: string) => void) => HTMLElement;
  /** Shows a name field and only the choices that repeat. */
  loop?: { name: string; isNew: boolean };
  set: (words: string, name: string) => void;
}) {
  const now = new Date(`${o.today}T12:00`);
  const after = (n: number) => { const d = new Date(now); d.setDate(d.getDate() + n); return iso(d); };
  const named: Record<string, string> = { today: o.today, tomorrow: after(1), tmrw: after(1) };
  let date = named[o.date] ?? (/^\d{4}-/.test(o.date) ? o.date : "");
  const weekday = DAYS.indexOf(o.date);
  if (weekday >= 0) date = after(((weekday + 1 - now.getDay() + 7) % 7) || 7);

  const said = o.repeat.join(" "), nth = said.match(/(\d+)(st|nd|rd|th)/), every = said.match(/(\d+)(?!\d|st|nd|rd|th)/);
  let days = /month/.test(said) ? [] : DAYS.filter((d) => new RegExp(`\\b${d.slice(0, 3)}`).test(said));
  let month = nth ? +nth[1]! : now.getDate();
  let gap = every ? +every[1]! : 10;
  let kind: Kind = !said ? (o.loop ? "daily" : date ? "date" : "none")
    : /daily|everyday|(every|each) day\b/.test(said) ? "daily"
    : /weekday/.test(said) ? "weekdays"
    : nth || /month/.test(said) ? "monthly"
    : every ? "gap" : "days";
  if (!days.length) days = [DAYS[(now.getDay() + 6) % 7]!];
  let name = o.loop?.name ?? "";
  let at = clock(o.at);

  const detail = h("div", { class: "when-detail" }), summary = h("p", { role: "status", class: "when-says" });
  const nice = (d: string) => d === o.today ? "today" : d === after(1) ? "tomorrow" : new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const list = (names: string[]) => names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

  const words = () => [when(), at && `$at(${at})`].filter(Boolean).join(" ");
  const when = () => {
    const from = kind !== "none" && kind !== "date" && date > o.today ? ` ${date}` : "";
    switch (kind) {
      case "none": return "";
      case "date": return date;
      case "daily": case "weekdays": return `$${kind}${from}`;
      case "days": return `$repeat(${days.join(",")})${from}`;
      case "gap": return `$repeat(${gap})${from}`;
      case "monthly": return `$repeat(${ordinal(month)})${from}`;
    }
  };
  const describe = () => {
    const alert = at ? ` Alert at ${new Date(`2000-01-01T${at}`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.` : "";
    const from = date > o.today ? `, starting ${nice(date)}` : "";
    summary.textContent = {
      none: at ? "Due the next time the clock says so." : "No date. It stays on your list until you finish it.",
      date: date ? `Due ${nice(date)}.` : "Choose a date.",
      daily: `Added to your list every day${from}.`,
      weekdays: `Added to your list Monday to Friday${from}.`,
      days: `Added to your list every ${list(days.map(cap))}${from}.`,
      gap: `Added to your list every ${gap} days${from}.`,
      monthly: `Added to your list on the ${ordinal(month)} of each month${from}.${month > 28 ? " In shorter months, on the last day." : ""}`,
    }[kind] + alert;
    if (o.loop) summary.append(h("code", {}, words()));
    go.disabled = (kind === "date" && !date) || (o.loop !== undefined && !name.trim());
  };

  const dateField = (label: string) => {
    const input = h("input", { type: "date", min: o.today, value: date || (kind === "date" ? "" : o.today), "aria-label": label, onchange: () => { date = input.value; describe(); } });
    return h("label", { class: "field" }, h("span", {}, label), input);
  };
  const paint = () => {
    const parts: Node[] = [];
    if (kind === "date") {
      const quick = h("div", { class: "choices" }, ...([["Today", o.today], ["Tomorrow", after(1)], ["In a week", after(7)]] as const).map(([name, d]) =>
        h("button", { "aria-pressed": String(date === d), onclick: () => { date = d; paint(); } }, name)));
      parts.push(dateField("Date"), quick);
    }
    if (kind === "days") parts.push(h("div", { class: "field wide" }, h("span", {}, "Days"), h("div", { class: "choices", role: "group", "aria-label": "Days" }, ...DAYS.map((d) => {
      const b = h("button", { "aria-pressed": String(days.includes(d)), "aria-label": cap(d), onclick: () => {
        const next = days.includes(d) ? days.filter((x) => x !== d) : DAYS.filter((x) => x === d || days.includes(x));
        if (!next.length) return; // at least one day
        days = next;
        b.setAttribute("aria-pressed", String(days.includes(d)));
        describe();
      } }, cap(d).slice(0, 3));
      return b;
    }))));
    if (kind === "gap") {
      const input = h("input", { type: "number", min: 2, max: 365, value: gap, inputmode: "numeric", "aria-label": "Days between", oninput: () => {
        const n = Math.round(+input.value);
        if (n >= 2 && n <= 365) { gap = n; describe(); }
      }, onchange: () => { input.value = String(gap); } });
      parts.push(h("label", { class: "field" }, h("span", {}, "Days between"), input));
    }
    if (kind === "monthly") {
      const select = h("select", { onchange: () => { month = +select.value; describe(); } }, ...Array.from({ length: 31 }, (_, i) => h("option", { value: i + 1 }, ordinal(i + 1))));
      select.value = String(month);
      parts.push(h("label", { class: "field" }, h("span", {}, "Day of the month"), select));
    }
    if (kind !== "none" && kind !== "date") parts.push(dateField("Starting"));
    detail.replaceChildren(...parts);
    describe();
  };
  const time = h("input", { type: "time", value: at, "aria-label": "Alert at", onchange: () => { at = time.value; describe(); }, oninput: () => { at = time.value; describe(); } });
  const alertField = h("label", { class: "field" }, h("span", {}, "Alert at (optional)"), time);
  const go = h("button", { class: "primary big", onclick: () => o.set(words(), name.trim()) }, o.loop ? (o.loop.isNew ? "Start loop" : "Save") : "Set");
  const often = o.choices("How often", [
    ...(o.loop ? [] : [["none", "Any time"], ["date", "On a date"]] as [string, string][]),
    ["daily", "Every day"], ["weekdays", "Weekdays"], ["days", "Certain days"], ["gap", "Every few days"], ["monthly", "Monthly"]], kind, (v) => { kind = v as Kind; paint(); });
  paint();
  if (!o.loop) return [h("h2", {}, "When?"), often, detail, alertField, summary, go];
  const title = h("input", { type: "text", value: name, placeholder: "Read 5 pages", maxlength: 500, autocomplete: "off", "aria-label": "What should come back?",
    oninput: () => { name = title.value; describe(); },
    onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === "Enter" && !go.disabled) { e.preventDefault(); go.click(); } } });
  queueMicrotask(() => title.focus());
  return [h("h2", {}, o.loop.isNew ? "New loop" : "Edit loop"), h("label", { class: "field" }, h("span", {}, "What should come back?"), title), often, detail, alertField, summary, go];
}
