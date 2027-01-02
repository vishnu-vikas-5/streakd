import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/instrument-sans";
import "@fontsource/jersey-10";
import "./style.css";
import { dispatch, highlight, inApp, readBackup, saveBackup, isAndroid, isMac, type Command, type DeskThing, type RoutineView, type Settings, type TaskView, type View } from "./api";
import { burst } from "./burst";
import { calm, flip, h } from "./dom";
import { night, stage } from "./night";
import { pace, scenes, setScene } from "./scenes";
import { chime, play, setVolume, sounds } from "./sound";
import * as T from "./timer";
import { startTour } from "./tour";
import * as U from "./update";
import { split, whenPicker } from "./when";

const app = document.querySelector<HTMLElement>("#app")!;
const overlay = document.querySelector<HTMLElement>("#overlay")!;
const toasts = document.querySelector<HTMLElement>("#toasts")!;
const mod = isMac ? "⌘" : "Ctrl ";
if (isAndroid) document.documentElement.classList.add("android");

let view: View;
let tab: "open" | "done" | "loops" = "open";
let pane: "tasks" | "progress" = "tasks";
let filter: string | null = null;
let selected: number | null = null;
let editing: number | null = null;
let timer: T.Timer | null = T.restore(localStorage.getItem("timer"));

// ---- talking to the engine ----

async function send(command: Command): Promise<View | null> {
  try {
    const next = await dispatch(command);
    const old = view?.stats;
    view = next;
    render();
    celebrate(old);
    return next;
  } catch (e) {
    toast(typeof e === "string" ? e : "Something went wrong. Try again.", { bad: true });
    return null;
  }
}

function celebrate(old?: View["stats"]) {
  const r = view.reward;
  if (!r) return;
  toast(`+${r.xp} XP${r.boss ? " for beating the boss" : ""}`);
  if (r.streakUp) {
    toast(`${view.stats.streak}-day streak`, { icon: "streak" });
    const n = document.querySelector("#streak-count");
    if (n && !calm()) n.animate([{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 520, easing: "ease-out" });
  }
  if (r.looped) toast(r.looped, { icon: "streak" });
  if (r.freezeEarned) toast("You earned a streak freeze", { icon: "freeze" });
  for (const a of r.achievements) toast(`Achievement: ${a}`, { icon: "star" });
  if (r.unlocked.length) toast(`Unlocked: ${r.unlocked.join(", ")}`, { icon: "star", action: ["See desk", yourDesk] });
  if (r.levelUp && old) {
    toast(`Level ${view.stats.level}: ${r.levelUp}`, { icon: "star" });
    burst(innerWidth / 2, innerHeight / 2, 120);
  }
}

function toast(text: string, o: { bad?: boolean; icon?: string; action?: [string, () => void] } = {}) {
  const el = h("div", { class: `toast${o.bad ? " bad" : ""}${o.icon ? ` ${o.icon}` : ""}` }, h("span", {}, text));
  const close = () => el.remove();
  if (o.action) {
    const [label, run] = o.action;
    el.append(h("button", { onclick: () => { close(); run(); } }, label));
  }
  toasts.append(el);
  while (toasts.children.length > 4) toasts.firstChild!.remove();
  setTimeout(close, o.action || o.bad ? 6500 : 3200);
}

// ---- quick add input, coloured by the same parser that reads it ----

function smartInput(o: { value?: string; label: string; placeholder?: string; id?: string; submit: (v: string) => void; cancel?: () => void }) {
  const ink = h("div", { class: "ink", "aria-hidden": "true" });
  const input = h("input", {
    id: o.id, type: "text", value: o.value ?? "", placeholder: o.placeholder, "aria-label": o.label,
    autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "done", maxlength: 600,
  });
  const scroll = () => { ink.scrollLeft = input.scrollLeft; };
  const paint = async () => {
    const text = input.value;
    ink.textContent = text;
    scroll();
    if (!text) return;
    const parts = await highlight(text).catch(() => []);
    if (input.value !== text || !parts.length) return;
    ink.replaceChildren(...parts.map((p) => h("span", { class: p.kind === "time" ? "at" : p.kind }, p.text)));
    scroll();
  };
  input.addEventListener("input", paint);
  input.addEventListener("scroll", scroll);
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); palette(); }
    if (e.key === "Escape" && !e.isComposing) o.cancel ? o.cancel() : input.blur();
  });
  void paint();
  // A real form, because phone keyboards submit one even halfway through a word.
  const root = h("form", { class: "smart", onsubmit: (e: Event) => { e.preventDefault(); o.submit(input.value); } },
    h("div", { class: "line-in" }, ink, input), h("button", { type: "submit", class: "send" }, o.value === undefined ? "Add" : "Save"));
  return { root, input, paint };
}

// ---- main screen ----

const list = h("div", { class: "list", role: "list" });
const notice = h("section", { class: "notice", "aria-label": "Update", hidden: true });
const head = h("header");
const filters = h("div", { class: "filters" });
const side = h("aside", { class: "side", "aria-label": "Progress" });
const nav = h("nav", { class: "tabs", "aria-label": "Sections" });
const quick = smartInput({
  id: "quick", label: "Add a task", placeholder: "fix login bug #api !high tomorrow",
  submit: async (text) => {
    if (!text.trim()) return;
    tab = "open";
    filter = null;
    const had = view.routines.length;
    if (!(await send({ type: "add", text }))) return;
    quick.input.value = "";
    void quick.paint();
    suggest();
    if (view.routines.length > had) {
      const r = view.routines.at(-1)!, here = view.tasks.some((t) => t.routine === r.id);
      toast(here ? `Loop started: ${r.label}` : `Loop started. First one ${r.next ? dueText(r.next) : "later"}, then ${r.label}`);
    }
  },
});
const whenButton = h("button", { class: "when", onclick: () => pickWhen(null) }, "When");
const loopButton = h("button", { class: "when loop", onclick: () => void editLoop(null) }, "Loop");

// Typing $ offers the loop commands, so nobody has to remember them.
const COMMANDS: [string, string][] = [
  ["$daily", "every day"], ["$weekdays", "Monday to Friday"], ["$repeat(monday,tuesday)", "those days"],
  ["$repeat(10)", "every 10 days"], ["$repeat(15th)", "monthly"], ["$at(8pm)", "alert at that time"],
];
const hints = h("div", { class: "hints", hidden: true });
function suggest() {
  const typed = quick.input.value.match(/(?:^|\s)(\$\S*)$/)?.[1]?.toLowerCase();
  const fits = typed === undefined ? [] : COMMANDS.filter(([c]) => c.startsWith(typed) && c !== typed || !typed.endsWith(")") && ["$repeat(", "$at("].some((p) => typed.startsWith(p) && c.startsWith(p)));
  hints.hidden = !fits.length;
  hints.replaceChildren(...fits.map(([command, means]) => h("button", {
    onmousedown: (e: Event) => e.preventDefault(), // keep typing where you were
    onclick: () => {
      quick.input.value = quick.input.value.replace(/\$\S*$/, command);
      void quick.paint();
      quick.input.focus();
      suggest();
    },
  }, h("code", {}, command), means)));
}
quick.input.addEventListener("input", suggest);
quick.input.addEventListener("blur", () => { hints.hidden = true; });
quick.input.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && !e.shiftKey && !hints.hidden) { e.preventDefault(); (hints.firstElementChild as HTMLElement).click(); }
});
app.append(
  head,
  h("main", {}, notice, h("div", { class: "quick" }, h("span", { class: "prompt", "aria-hidden": "true" }, "+"), quick.root, loopButton, whenButton), hints, filters, list),
  side, nav,
);

const visible = () => (tab === "open" ? view.tasks : tab === "done" ? view.done : []).filter((t) => !filter || t.tags.includes(filter));
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function dueText(due: string) {
  const days = Math.round((Date.parse(due) - Date.parse(view.today)) / 864e5);
  if (days < 0) return `${plural(-days, "day")} late`;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  const d = new Date(`${due}T12:00`);
  return days < 7 ? d.toLocaleDateString(undefined, { weekday: "long" }) : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const clockText = (at: string) => new Date(`2000-01-01T${at}`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

function row(t: TaskView, i: number) {
  const el = h("div", {
    style: `--i:${Math.min(i, 14)}`,
    class: `row ${t.priority}${t.boss ? " boss" : ""}${t.done ? " done" : ""}${t.blocked ? " blocked" : ""}${selected === t.id ? " selected" : ""}`,
    role: "listitem", "data-id": t.id, onclick: () => { selected = t.id; paintSelection(); },
  }, h("span", { class: "num", "aria-hidden": "true" }, i + 1));

  if (editing === t.id) {
    const stop = () => { editing = null; render(); };
    const edit = smartInput({
      value: t.quick, label: "Edit task", cancel: stop,
      submit: async (text) => {
        editing = null;
        if (!(await send({ type: "edit", id: t.id, text }))) { editing = t.id; render(); }
      },
    });
    el.append(edit.root, h("button", { class: "text", onclick: stop }, "Cancel"));
    queueMicrotask(() => edit.input.focus());
    return el;
  }

  const late = !t.done && t.due !== null && t.due < view.today;
  el.append(
    h("button", { class: "check", role: "checkbox", "aria-checked": String(!!t.done), "aria-label": `Done: ${t.title}`, onclick: () => toggle(t) }),
    h("div", { class: "what", ondblclick: () => !t.done && edit(t) },
      h("span", { class: "title" }, t.title),
      h("span", { class: "meta" },
        t.boss && h("span", { class: "chip bosschip" }, t.done ? "boss beaten" : "today's boss, 2x XP"),
        t.blocked && h("span", { class: "chip wait" }, "blocked"),
        ...t.tags.map((tag) => h("button", { class: "tag", onclick: () => setFilter(tag) }, `#${tag}`)),
        !t.done && t.priority !== "normal" && h("span", { class: "priority" }, `!${t.priority}`),
        !t.done && t.due && h("span", { class: late ? "date late" : "date" }, dueText(t.due) + (t.at ? `, ${clockText(t.at)}` : "")),
        t.repeats && h("button", { class: "repeat", onclick: () => pickWhen(t) }, t.repeats),
        !t.done && t.loopStreak > 1 && h("span", { class: "run" }, `${t.loopStreak} in a row`))),
    h("div", { class: "actions" },
      !t.done && h("button", { onclick: () => focusSetup(t) }, "Focus"),
      h("button", { class: "more", "aria-label": `More actions for ${t.title}`, onclick: () => taskMenu(t) }, "⋯")),
  );
  return el;
}

/** One line in the Loops list: what comes back, how often, and when next. */
const loopRow = (r: RoutineView, i: number) =>
  h("div", { class: `row ${r.priority}`, role: "listitem", "data-id": r.id, style: `--i:${Math.min(i, 14)}` },
    h("div", { class: "what", ondblclick: () => void editLoop(r) }, h("span", { class: "title" }, r.title),
      h("span", { class: "meta" }, h("span", { class: "repeat" }, r.label + (r.at ? `, ${clockText(r.at)}` : "")), r.next && h("span", { class: "date" }, `next ${dueText(r.next)}`),
        r.best > 0 && h("span", { class: "run" }, `${r.streak} in a row${r.best > r.streak ? `, best ${r.best}` : ""}`), ...r.tags.map((t) => h("span", { class: "tag" }, `#${t}`)))),
    h("div", { class: "actions shown" },
      h("button", { "aria-label": `Edit loop: ${r.title}`, onclick: () => void editLoop(r) }, "Edit"),
      h("button", { "aria-label": `End loop: ${r.title}`, onclick: () => void endLoop(r) }, "End")));

function loopList() {
  const start = h("button", { class: "primary", onclick: () => void editLoop(null) }, "New loop");
  if (!view.routines.length) return [h("div", { class: "empty" }, h("b", {}, "Nothing on a loop yet"),
    "A loop adds the same task to your list again and again: every day, on certain days, or every few days.", start)];
  return [...view.routines.map(loopRow), h("div", { class: "under" }, start)];
}

async function endLoop(r: RoutineView) {
  const { label: _l, quick: _q, next: _n, streak: _s, best: _b, ...routine } = r;
  if (await send({ type: "stopRoutine", id: r.id })) toast(`Loop ended: ${r.title.slice(0, 40)}`, { action: ["Undo", () => void send({ type: "restoreRoutine", routine })] });
}

/** The form for a new loop (null) or an existing one. */
async function editLoop(r: RoutineView | null) {
  const typed = r ? r.quick : quick.input.value;
  const { name, date, repeat, at } = await split(typed).catch(() => ({ name: typed, date: "", repeat: [], at: "" }));
  open(dialog(r ? "Edit loop" : "New loop", ...whenPicker({ date, repeat, at, today: view.today, choices, loop: { name, isNew: !r }, set: async (words, title) => {
    const had = view.routines.length;
    if (!(await send(r ? { type: "editRoutine", id: r.id, text: `${title} ${words}` } : { type: "add", text: `${title} ${words}` }))) return;
    closeOverlay?.();
    if (r) return;
    quick.input.value = "";
    void quick.paint();
    const made = view.routines[had];
    if (made) toast(`Loop started: ${made.label}`);
  } })));
}

/** Chooses a date or a repeat for a task, or for what is being typed (null). */
async function pickWhen(t: TaskView | null) {
  const text = t ? t.quick : quick.input.value;
  const { name, date, repeat, at } = await split(text).catch(() => ({ name: text, date: "", repeat: [], at: "" }));
  open(dialog("When", ...whenPicker({ date, repeat, at, today: view.today, choices, set: async (words) => {
    closeOverlay?.();
    if (t) return void send({ type: "edit", id: t.id, text: `${name} ${words}`.trimEnd() });
    quick.input.value = `${name} ${words}`.trimEnd();
    void quick.paint();
    quick.input.focus();
    // With nothing typed yet, the name goes in front of the words just added.
    const caret = name ? quick.input.value.length : 0;
    quick.input.setSelectionRange(caret, caret);
  } })));
}

/** Deals the slips out one by one: at the start, and when the list is swapped. */
let dealing = 0;
function deal(intro = false) {
  if (calm()) return;
  app.classList.remove("deal");
  void app.offsetWidth; // restarts the animation
  app.classList.add("deal");
  if (intro) app.classList.add("intro");
  clearTimeout(dealing);
  dealing = window.setTimeout(() => app.classList.remove("deal", "intro"), intro ? 2600 : 1500);
}

let touring = false;
/** The developer appears once the list is short enough not to cover him. */
function setStage() {
  stage.empty = touring || !document.body.classList.contains("focusing") && (pane === "progress" || visible().length > 1 || tab === "loops" && view.routines.length > 1);
}

function paintSelection() {
  for (const el of list.querySelectorAll<HTMLElement>(".row")) el.classList.toggle("selected", el.dataset.id === String(selected));
}

function render() {
  const s = view.stats;
  stage.desk = new Set(view.desk.filter((t) => t.on).map((t) => t.id));
  void bookAlerts();
  app.dataset.pane = pane;
  app.dataset.scene = view.settings.scene;
  setScene(view.settings.scene);

  head.replaceChildren(
    h("div", { class: `streak${s.activeToday ? " lit" : ""}` },
      h("strong", { id: "streak-count" }, s.streak),
      h("span", {}, "day streak", h("small", {}, s.activeToday ? "Safe for today" : s.streak ? "Finish one task to keep it" : "Finish one task to start"))),
    h("div", { class: "head-actions" },
      h("button", { class: "ghost", onclick: palette }, "Commands", h("kbd", {}, `${mod}K`)),
      h("button", { class: "primary", onclick: () => focusSetup(null) }, "Focus")),
  );

  const tags = tab === "loops" ? [] : [...new Set((tab === "open" ? view.tasks : view.done).flatMap((t) => t.tags))].sort();
  if (filter && !tags.includes(filter)) filter = null;
  const tabButton = (id: typeof tab, label: string) =>
    h("button", { class: "filter", "aria-pressed": String(tab === id), onclick: () => { tab = id; filter = null; selected = null; render(); deal(); } }, label);
  filters.replaceChildren(
    tabButton("open", `Open ${view.tasks.length}`), tabButton("done", `Done ${view.done.length}`),
    tabButton("loops", `Loops ${view.routines.length}`), h("i", {}),
    ...tags.map((t) => h("button", { class: "filter tag", "aria-pressed": String(filter === t), onclick: () => setFilter(t) }, `#${t}`)),
  );

  const rows = visible();
  if (!rows.some((t) => t.id === selected)) selected = null;
  flip(list, () => list.replaceChildren(...(tab === "loops" ? loopList() : rows.length ? rows.map(row) : [empty()])));

  setStage();

  const into = s.xp - s.levelStart, need = s.levelNext - s.levelStart;
  const got = view.achievements.filter((a) => a.unlocked).length;
  side.replaceChildren(
    h("section", {},
      h("div", { class: "line" }, h("h2", {}, s.rank), h("span", {}, `Level ${s.level}`)),
      h("div", { class: "bar", role: "progressbar", "aria-label": "XP to next level", "aria-valuenow": into, "aria-valuemax": need }, h("i", { style: `transform:scaleX(${into / need})` })),
      h("p", {}, `${need - into} XP to level ${s.level + 1}`)),
    h("section", {},
      h("div", { class: "line" }, h("h2", {}, "Activity"), h("span", {}, `Best streak ${s.best}`)),
      graph(),
      h("p", {}, `Today: ${plural(s.doneToday, "task")}, ${s.focusToday} min of focus`)),
    h("section", {},
      h("div", { class: "line" }, h("h2", {}, "Streak freezes"),
        h("span", { class: "freezes", "aria-label": `${s.freezes} of 3` }, ...[0, 1, 2].map((i) => h("i", { class: i < s.freezes ? "on" : "" })))),
      h("p", {}, s.freezes ? "Each one covers a day you miss." : "Every 7 streak days earns one. It covers a day you miss.")),
    h("section", {},
      h("div", { class: "line" }, h("h2", {}, "Your desk"), h("button", { class: "text", onclick: yourDesk }, "Open")),
      h("p", {}, deskNews())),
    h("section", {},
      h("div", { class: "line" }, h("h2", {}, "Standup"), h("button", { class: "text", onclick: copyStandup }, "Copy")),
      h("pre", {}, view.standup)),
    h("section", {},
      h("div", { class: "line" }, h("h2", {}, "Achievements"), h("span", {}, `${got} of ${view.achievements.length}`)),
      h("ul", { class: "awards" }, ...view.achievements.map((a) => h("li", { class: a.unlocked ? "on" : "" }, h("b", {}, a.name), h("span", {}, a.how))))),
    h("section", {},
      h("div", { class: "line" }, h("h2", {}, "Backup"), h("span", {}, h("button", { class: "text", onclick: () => void backUp() }, "Save"), h("button", { class: "text", onclick: pickBackup }, "Restore"))),
      h("p", {}, "Your tasks live only on this device. Save a copy now and then, or use it to move to another one.")),
  );
  [...side.children].forEach((el, i) => (el as HTMLElement).style.setProperty("--i", String(i)));
  const g = side.querySelector(".graph");
  if (g) g.scrollLeft = g.scrollWidth;

  const navButton = (id: typeof pane, label: string) =>
    h("button", { "aria-pressed": String(pane === id), onclick: () => { pane = id; render(); scrollTo(0, 0); } }, label);
  nav.replaceChildren(navButton("tasks", "Tasks"), h("button", { class: "go", onclick: () => focusSetup(null) }, "Focus"), navButton("progress", "Progress"));
}

function empty() {
  if (tab === "done") return h("div", { class: "empty" }, h("b", {}, "Nothing finished yet"), "Tasks you complete will show up here.");
  if (view.done.length) return h("div", { class: "empty" }, h("b", {}, "All clear"), "Everything is done. Add what's next above.");
  const tries = ["fix login bug #api !high tomorrow", "read 5 pages $daily", "plan the week $repeat(monday)"];
  return h("div", { class: "empty" }, h("b", {}, "Add your first task"), "Type it above. Use # for a tag, ! for priority, and end with a day. Add $daily to bring it back every day. Or try one of these:",
    ...tries.map((t) => h("button", { class: "try", onclick: () => { quick.input.value = t; void quick.paint(); quick.input.focus(); } }, t)));
}

function graph() {
  // Start on a Sunday so every column is one week.
  const first = new Date(`${view.graph[0]!.day}T12:00`).getDay();
  const days = view.graph.slice((7 - first) % 7);
  const total = days.reduce((n, d) => n + d.tasks, 0);
  return h("div", { class: "graph", role: "img", "aria-label": `${plural(total, "task")} finished in the past year` },
    ...days.map((d, i) => h("i", {
      style: `--col:${Math.floor(i / 7)}`,
      class: d.frozen ? "frozen" : `h${d.heat}`,
      title: `${new Date(`${d.day}T12:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}: ${d.frozen ? "saved by a freeze" : `${plural(d.tasks, "task")}${d.minutes ? `, ${d.minutes} min focus` : ""}`}`,
    })));
}

function setFilter(t: string) { filter = filter === t ? null : t; render(); deal(); }
function edit(t: TaskView) { editing = t.id; render(); }

const leaving = new Set<number>();
async function toggle(t: TaskView) {
  if (leaving.has(t.id)) return;
  const slip = list.querySelector<HTMLElement>(`[data-id="${t.id}"]`), check = slip?.querySelector(".check");
  const box = check?.getBoundingClientRect();
  if (!t.done && box) burst(box.x + box.width / 2, box.y + box.height / 2, t.boss ? 110 : 34);
  const at = visible().findIndex((x) => x.id === t.id);
  if (!t.done && slip && !calm()) {
    // Tick, strike through, slide away; then the list closes up.
    leaving.add(t.id);
    check?.setAttribute("aria-checked", "true");
    slip.classList.add("leaving");
    await new Promise((r) => setTimeout(r, 680));
    leaving.delete(t.id);
  }
  if (await send({ type: "toggle", id: t.id })) {
    if (selected === t.id || selected === null) selected = visible()[Math.min(at, visible().length - 1)]?.id ?? null;
    paintSelection();
  }
}

async function remove(t: TaskView) {
  const { boss: _b, quick: _q, loopStreak: _l, repeats, ...task } = t;
  const comesBack = repeats && !t.done;
  if (await send({ type: "delete", id: t.id })) toast(comesBack ? `Skipped this one. The loop carries on ${repeats}` : "Task deleted", { action: ["Undo", () => void send({ type: "restore", task })] });
}

async function copyStandup() {
  try {
    await navigator.clipboard.writeText(view.standup);
    toast("Standup copied");
  } catch {
    toast("Could not copy. Select the text and copy it yourself.", { bad: true });
  }
}

// ---- overlays ----

let closeOverlay: (() => void) | null = null;
/** Opens a dialog. The system back gesture closes it, as does Escape.
 *  One history entry serves every dialog and stays put when they close: stepping
 *  back in code happens late, and would shut whatever opened in the meantime. */
function open(el: HTMLElement, onclose?: () => void) {
  closeOverlay?.();
  const from = document.activeElement as HTMLElement | null;
  overlay.replaceChildren(el);
  app.inert = true;
  if (history.state !== "overlay") history.pushState("overlay", "");
  closeOverlay = () => {
    closeOverlay = null;
    overlay.replaceChildren();
    app.inert = false;
    from?.focus?.({ preventScroll: true });
    onclose?.();
  };
}
addEventListener("popstate", () => { if (history.state !== "overlay") closeOverlay?.(); });

function dialog(label: string, ...children: (Node | false)[]) {
  return h("div", { class: "shade", onclick: (e: Event) => e.target === e.currentTarget && closeOverlay?.() },
    h("div", { class: "dialog", role: "dialog", "aria-modal": "true", "aria-label": label }, ...children));
}

interface Item { label: string; keys?: string; run: () => void }
const taskItems = (t: TaskView): Item[] => [
  { label: t.done ? "Move back to open" : "Mark as done", keys: "x", run: () => void toggle(t) },
  ...(t.done ? [] : [
    { label: "Focus on this", keys: "f", run: () => focusSetup(t) },
    { label: "Edit", keys: "e", run: () => edit(t) },
    { label: "Set a date or loop", keys: "d", run: () => void pickWhen(t) },
    ...(t.repeats ? [{ label: "End this loop", run: () => { const r = view.routines.find((x) => x.id === t.routine); if (r) void endLoop(r); } }] : []),
    ...(view.bossSlain ? [] : [{ label: t.boss ? "Stop being today's boss" : "Make today's boss (2x XP)", keys: "b", run: () => void send({ type: "boss", id: t.id }) }]),
    { label: t.blocked ? "Mark as unblocked" : "Mark as blocked", keys: "w", run: () => void send({ type: "block", id: t.id }) },
  ]),
  { label: t.repeats && !t.done ? "Skip this one" : "Delete", keys: "⌫", run: () => void remove(t) },
];

function menu(title: string, all: Item[], search: boolean) {
  let at = 0, shown = all;
  const results = h("div", { class: "results", role: "listbox", id: "results" });
  const input = h("input", { type: "text", placeholder: "Type a command", "aria-label": "Search commands", "aria-controls": "results", autocomplete: "off", spellcheck: "false" });
  const paint = () => {
    results.replaceChildren(...shown.map((it, i) => h("button", { role: "option", "aria-selected": String(i === at), onclick: () => run(it) }, h("span", {}, it.label), !!it.keys && h("kbd", {}, it.keys))));
    if (!shown.length) results.append(h("p", {}, "No matching command."));
    results.children[at]?.scrollIntoView({ block: "nearest" });
  };
  const run = (it?: Item) => { if (it) { closeOverlay?.(); it.run(); } };
  input.addEventListener("input", () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    shown = all.filter((it) => words.every((w) => it.label.toLowerCase().includes(w)));
    at = 0;
    paint();
  });
  const box = dialog(title, search ? input : h("h2", {}, title), results);
  box.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && shown.length) { e.preventDefault(); at = (at + step + shown.length) % shown.length; paint(); if (!search) (results.children[at] as HTMLElement).focus(); }
    if (e.key === "Enter" && search) { e.preventDefault(); run(shown[at]); }
  });
  open(box);
  paint();
  (search ? input : (results.firstElementChild as HTMLElement)).focus();
}

const taskMenu = (t: TaskView) => menu(t.title, taskItems(t), false);

function palette() {
  if (touring) return;
  const t = [...view.tasks, ...view.done].find((x) => x.id === selected);
  const set = (patch: Partial<Settings>) => void send({ type: "settings", settings: { ...view.settings, ...patch } });
  menu("Commands", [
    { label: "Add a task", keys: "n", run: () => { pane = "tasks"; render(); quick.input.focus(); } },
    { label: "Start focusing", keys: "f", run: () => focusSetup(t && !t.done ? t : null) },
    { label: "Copy standup", keys: "s", run: () => void copyStandup() },
    { label: "Show open tasks", run: () => { tab = "open"; pane = "tasks"; render(); } },
    { label: "Show done tasks", run: () => { tab = "done"; pane = "tasks"; render(); } },
    { label: "New loop", keys: "l", run: () => void editLoop(null) },
    { label: "Your desk", run: yourDesk },
    { label: "Save a backup", run: () => void backUp() },
    { label: "Restore a backup", run: pickBackup },
    ...(view.routines.length ? [{ label: "Show loops", run: () => { tab = "loops"; pane = "tasks"; render(); } }] : []),
    ...(inApp ? [{ label: "Check for updates", run: () => void lookForUpdate(true) }] : []),
    { label: "Take the tour again", run: tour },
    ...(t ? taskItems(t).map((i) => ({ ...i, label: `${i.label}: ${t.title}` })) : []),
    ...Object.entries(scenes).map(([scene, s]) => ({ label: `Background: ${s.name}`, run: () => set({ scene }) })),
  ], true);
}

// ---- focus mode ----

function choices(label: string, options: [string, string][], value: string, pick: (v: string) => void) {
  const group = h("div", { class: "choices", role: "group", "aria-label": label });
  const paint = (now: string) => group.replaceChildren(...options.map(([id, name]) =>
    h("button", { "aria-pressed": String(id === now), onclick: () => { paint(id); pick(id); (group.children[options.findIndex((o) => o[0] === id)] as HTMLElement).focus(); } }, name)));
  paint(value);
  return h("div", { class: "field" }, h("span", {}, label), group);
}

function focusSetup(t: TaskView | null) {
  if (timer) return showTimer();
  const s = { ...view.settings };
  const tasks = h("select", { "aria-label": "Task to focus on" }, h("option", { value: "" }, "No particular task"),
    ...view.tasks.map((x) => h("option", { value: x.id }, x.title)));
  tasks.value = t ? String(t.id) : "";
  const lengths = [...new Set([15, 25, 50, 90, s.focusMinutes])].sort((a, b) => a - b);
  const go = h("button", { class: "primary big", onclick: async () => {
    const picked = view.tasks.find((x) => String(x.id) === tasks.value);
    closeOverlay?.();
    void askToNotify();
    await send({ type: "settings", settings: s });
    begin(T.start("focus", s.focusMinutes, picked?.id ?? null, picked?.title ?? "Focus session", Date.now()));
  } }, "Start focusing");
  open(dialog("Focus session",
    h("h2", {}, "Focus session"),
    h("label", { class: "field" }, h("span", {}, "Task"), tasks),
    choices("Minutes", lengths.map((n) => [String(n), String(n)]), String(s.focusMinutes), (v) => { s.focusMinutes = +v; }),
    choices("Background", Object.entries(scenes).map(([id, x]) => [id, x.name]), s.scene, (v) => { s.scene = v; setScene(v); }),
    choices("Sound", Object.entries(sounds), s.sound, (v) => { s.sound = v; play(v, s.volume); }),
    go,
  ), () => { if (!timer) { setScene(view.settings.scene); play("off", 0); } });
  go.focus();
}

function save(t: T.Timer | null) {
  timer = t;
  if (t) localStorage.setItem("timer", JSON.stringify(t));
  else localStorage.removeItem("timer");
  void scheduleAlert(t);
}

function begin(t: T.Timer) {
  save(t);
  showTimer();
}

let ticker = 0, idle = 0, wake: WakeLockSentinel | null = null;

function showTimer() {
  if (!timer) return;
  const time = h("div", { class: "time", role: "timer" });
  const bar = h("i");
  const title = h("p", { class: "ftitle" }, timer.phase === "break" ? "Break. Step away from the screen." : timer.title);
  const pauseButton = h("button", { class: "primary big", onclick: () => {
    if (!timer) return;
    save(timer.paused === null ? T.pause(timer, Date.now()) : T.resume(timer, Date.now()));
    sync();
  } });
  const cycle = (key: "scene" | "sound", all: string[]) => async () => {
    const value = all[(all.indexOf(view.settings[key]) + 1) % all.length]!;
    await send({ type: "settings", settings: { ...view.settings, [key]: value } });
    sync();
  };
  const sceneButton = h("button", { class: "ghost", onclick: cycle("scene", Object.keys(scenes)) });
  const soundButton = h("button", { class: "ghost", onclick: cycle("sound", Object.keys(sounds)) });
  const volume = h("input", { type: "range", min: 0, max: 1, step: 0.05, value: view.settings.volume, "aria-label": "Volume",
    oninput: () => setVolume(+volume.value),
    onchange: () => void send({ type: "settings", settings: { ...view.settings, volume: +volume.value } }) });
  const screen = h("div", { class: "focus", role: "dialog", "aria-modal": "true", "aria-label": "Focus timer" },
    h("div", { class: "ftop" }, sceneButton, soundButton, volume, inApp && !isAndroid && h("button", { class: "ghost", onclick: fullscreen }, "Full screen")),
    h("div", { class: "fmid" }, title, time, h("div", { class: "bar" }, bar)),
    h("div", { class: "fend" }, pauseButton,
      h("button", { class: "ghost big", onclick: () => void finish(true) }, timer.phase === "break" ? "Skip break" : "End session"),
      h("button", { class: "ghost big", onclick: () => closeOverlay?.() }, "Back to tasks")),
  );
  const tick = () => {
    if (!timer) return;
    const ms = T.left(timer, Date.now());
    const text = T.clock(ms);
    if (time.textContent !== text) time.textContent = text;
    bar.style.transform = `scaleX(${1 - ms / timer.total})`;
    document.title = `${text} Streakd`;
    if (ms <= 0) void finish(false);
  };
  const sync = () => {
    if (!timer) return;
    const paused = timer.paused !== null;
    screen.classList.toggle("paused", paused);
    pauseButton.textContent = paused ? "Resume" : "Pause";
    screen.dataset.scene = view.settings.scene;
    sceneButton.textContent = scenes[view.settings.scene]?.name ?? "Background";
    soundButton.textContent = sounds[view.settings.sound] ?? "No sound";
    volume.hidden = view.settings.sound === "off";
    play(paused || timer.phase === "break" ? "off" : view.settings.sound, view.settings.volume);
    tick();
  };
  const stir = () => {
    screen.classList.remove("idle");
    clearTimeout(idle);
    idle = window.setTimeout(() => timer?.paused === null && screen.classList.add("idle"), 4000);
  };
  for (const e of ["pointermove", "pointerdown", "keydown", "focusin"]) screen.addEventListener(e, stir);
  open(screen, () => {
    clearTimeout(idle);
    document.body.classList.remove("focusing");
    setStage();
    pace.fps = 20;
    play("off", 0);
    void wake?.release().catch(() => {});
    wake = null;
    void leaveFullscreen();
    banner();
  });
  document.body.classList.add("focusing");
  setStage();
  pace.fps = 60;
  navigator.wakeLock?.request("screen").then((w) => { wake = w; }, () => {});
  clearInterval(ticker);
  ticker = window.setInterval(tick, 250);
  sync();
  stir();
  pauseButton.focus();
  banner();
}

/** While a session runs behind the list, the Focus button shows the time left. */
function banner() {
  const show = timer && !document.body.classList.contains("focusing");
  for (const b of document.querySelectorAll<HTMLElement>("header .primary, .tabs .go")) {
    const text = show ? T.clock(T.left(timer!, Date.now())) : "Focus";
    if (b.textContent !== text) b.textContent = text;
  }
  if (!timer) document.title = "Streakd";
}

let finishing = false;
async function finish(early: boolean) {
  if (!timer || finishing) return;
  finishing = true;
  const t = timer, minutes = T.worked(t, Date.now());
  save(null);
  clearInterval(ticker);
  closeOverlay?.();
  if (!early) {
    chime();
    if (!isAndroid) void notify(t.phase === "focus" ? "Focus session done" : "Break over", t.phase === "focus" ? t.title : "Ready for another round?");
  }
  if (t.phase === "focus") {
    if (minutes > 0 && (await send({ type: "focus", taskId: t.taskId, minutes }))) burst(innerWidth / 2, innerHeight / 2, 60);
    if (minutes === 0) toast("Sessions under a minute aren't logged");
    if (!early) {
      const n = view.settings.breakMinutes;
      toast(`${plural(minutes, "minute")} of focus logged`, { action: [`Take a ${n}-minute break`, () => begin(T.start("break", n, null, "Break", Date.now()))] });
    }
  }
  banner();
  finishing = false;
}

// ---- system features ----

const plugin = () => import("@tauri-apps/plugin-notification");
async function askToNotify() {
  if (!inApp) return;
  try {
    const n = await plugin();
    if (!(await n.isPermissionGranted())) await n.requestPermission();
  } catch { /* the in-app chime still plays */ }
}
async function notify(title: string, body: string) {
  if (!inApp) return;
  try {
    const n = await plugin();
    if (await n.isPermissionGranted()) n.sendNotification({ title, body });
  } catch { /* as above */ }
}
/** On a phone, `$at(...)` alerts are booked with the system, for the next two weeks. */
let booking = false;
async function bookAlerts() {
  if (!inApp || booking) return;
  const wanted = JSON.stringify(view.upcoming);
  if (view.upcoming.length && !localStorage.getItem("asked")) {
    localStorage.setItem("asked", "1");
    await askToNotify();
    // Computers only ask for permission when something is first shown, and lose
    // that one. Better this message than the alert you were counting on.
    if (!isAndroid) {
      await notify("Alerts are on", "Streakd will tell you at the time you set.");
      toast("If your computer asks about notifications, choose Allow");
    }
  }
  if (!isAndroid || wanted === localStorage.getItem("booked")) return;
  booking = true;
  try {
    const n = await plugin();
    if (!(await n.isPermissionGranted())) return;
    const old = (await n.pending()).map((p) => p.id).filter((id) => id >= 1000);
    if (old.length) await n.cancel(old);
    view.upcoming.forEach((a, i) => n.sendNotification({ id: 1000 + i, title: a.title, body: "It's time.", schedule: n.Schedule.at(new Date(a.when), false, true) }));
    localStorage.setItem("booked", wanted);
  } catch (e) {
    console.error("could not book alerts", e);
  } finally {
    booking = false;
  }
}
/** Android pauses hidden apps, so there the alert is booked in advance. */
async function scheduleAlert(t: T.Timer | null) {
  if (!inApp || !isAndroid) return;
  try {
    const n = await plugin();
    await n.cancel([1]).catch(() => {});
    if (t && t.paused === null && (await n.isPermissionGranted()))
      n.sendNotification({ id: 1, title: t.phase === "focus" ? "Focus session done" : "Break over", body: t.title, schedule: n.Schedule.at(new Date(t.endsAt)) });
  } catch { /* as above */ }
}
async function fullscreen() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const w = getCurrentWindow();
  await w.setFullscreen(!(await w.isFullscreen()));
}
async function leaveFullscreen() {
  if (!inApp || isAndroid) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const w = getCurrentWindow();
  if (await w.isFullscreen()) await w.setFullscreen(false);
}

// ---- welcome tour ----

function tour() {
  if (timer) return toast("Finish your focus session first");
  touring = true;
  setStage();
  startTour({
    view: () => view,
    scenes: Object.entries(scenes).map(([id, x]) => [id, x.name]),
    sounds: Object.entries(sounds),
    platform: isAndroid ? "android" : isMac ? "mac" : "windows",
    choices,
    input: smartInput,
    preview: setScene,
    play: (sound) => play(sound, sound === "off" ? 0 : view.settings.volume),
    save: (patch) => send({ type: "settings", settings: { ...view.settings, ...patch } }),
    add: async (text) => (await send({ type: "add", text })) !== null,
    remind: async () => {
      await askToNotify();
      await notify("Reminders are on", "You'll hear from Streakd when a session ends.");
      return "Done. If your system asked, choose Allow. You can change this later in your system's notification settings.";
    },
    burst: (el, count) => { const b = el.getBoundingClientRect(); burst(b.x + b.width / 2, b.y + b.height / 2, count); },
    open: (el, closed) => { open(el, closed); return () => closeOverlay?.(); },
    done: (finished) => {
      touring = false;
      tab = "open";
      pane = "tasks";
      render();
      deal(true);
      if (finished) burst(innerWidth / 2, innerHeight / 2, 90);
      else toast("You can take the tour any time from Commands");
      if (!isAndroid) quick.input.focus();
    },
  });
}

// ---- your desk ----

function deskNews() {
  const next = view.desk.find((t) => !t.unlocked), have = view.desk.filter((t) => t.unlocked).length;
  return next ? `${have} of ${view.desk.length} unlocked. Next: ${next.name.toLowerCase()} at level ${view.desk.find((t) => !t.unlocked)!.level}.` : "Everything unlocked. Nice work.";
}

/** Shows the desk live while you choose what goes on it. */
function yourDesk() {
  const canvas = h("canvas", { width: 960, height: 370, class: "desk-view", role: "img", "aria-label": "Your desk" }), ctx = canvas.getContext("2d")!;
  const draw = night({ items: () => 6 }), groups = h("div");
  const wear = async (id: string) => { await send({ type: "desk", id }); paint(); };
  const button = (t: DeskThing) => h("button", { "aria-pressed": String(t.on), disabled: !t.unlocked, onclick: () => void wear(t.id) }, t.name, !t.unlocked && h("small", {}, `Level ${t.level}`));
  const paint = () => {
    const focused = (document.activeElement as HTMLElement | null)?.textContent;
    const of = (kind: DeskThing["kind"]) => view.desk.filter((t) => t.kind === kind);
    const usual = (kind: DeskThing["kind"], name: string) => {
      const on = of(kind).find((t) => t.on);
      return h("button", { "aria-pressed": String(!on), onclick: () => { if (on) void wear(on.id); } }, name);
    };
    const field = (label: string, ...buttons: HTMLElement[]) => h("div", { class: "field" }, h("span", {}, label), h("div", { class: "choices", role: "group", "aria-label": label }, ...buttons));
    groups.replaceChildren(
      field("On the desk", ...of("item").map(button)),
      field("Hoodie", usual("hoodie", "Black"), ...of("hoodie").map(button)),
      field("Headphones", usual("headphones", "Mustard"), ...of("headphones").map(button)));
    if (focused) [...groups.querySelectorAll("button")].find((b) => b.textContent === focused)?.focus();
  };
  let frame = 0, before = performance.now();
  const tick = (now: number) => {
    ctx.setTransform(1, 0, 0, 1, 0, -170); // less sky, more desk
    draw(ctx, 960, 540, now / 1000, Math.min(now - before, 100) / 1000);
    before = now;
    frame = requestAnimationFrame(tick);
  };
  open(dialog("Your desk", h("h2", {}, "Your desk"), canvas, h("p", { class: "desk-news" }, `Level ${view.stats.level}. ${deskNews()} Finish tasks and focus to level up.`), groups,
    h("button", { class: "primary big", onclick: () => closeOverlay?.() }, "Done")), () => cancelAnimationFrame(frame));
  paint();
  tick(before);
}

// ---- backup ----

async function backUp() {
  try {
    if (await saveBackup()) toast("Backup saved");
  } catch (e) {
    toast(typeof e === "string" ? e : "Could not save the backup", { bad: true });
  }
}

function pickBackup() {
  const input = h("input", { type: "file", accept: ".json,application/json" });
  input.onchange = async () => { const file = input.files?.[0]; if (file) confirmRestore(await file.text()); };
  input.click();
}

/** Says what is in the file before anything is replaced. */
function confirmRestore(text: string) {
  let what = "";
  try {
    const b = JSON.parse(text);
    if (typeof b.streakd !== "number" || !Array.isArray(b.state?.tasks)) throw 0;
    const made = new Date(b.saved).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    what = `This backup from ${made} has ${plural(b.state.tasks.length, "task")} and ${plural(b.state.routines?.length ?? 0, "loop")}.`;
  } catch {
    return toast("That file isn't a Streakd backup", { bad: true });
  }
  const go = h("button", { class: "primary big", onclick: async () => {
    closeOverlay?.();
    const before = await readBackup().catch(() => null);
    if (await send({ type: "import", text })) toast("Backup restored", before ? { action: ["Undo", () => void send({ type: "import", text: before })] } : {});
  } }, "Replace with the backup");
  open(dialog("Restore a backup", h("h2", {}, "Restore this backup?"), h("p", { class: "restore-says" }, what),
    h("p", { class: "restore-says" }, `It replaces what is in Streakd now: ${plural(view.tasks.length + view.done.length, "task")} and ${plural(view.routines.length, "loop")}, with your streak and XP.`), go,
    h("button", { class: "ghost big", onclick: () => closeOverlay?.() }, "Cancel")));
  go.focus();
}

// ---- updates ----

let offered = ""; // the version last shown, so "Later" means later
let updating = false;

/** Looks for a new version. Quiet unless there is one, or unless you asked. */
async function lookForUpdate(asked = false) {
  if (updating) return;
  try {
    const found = await U.check();
    if (found && (asked || found.version !== offered)) offer(found);
    else if (asked) toast(found ? "The update is waiting above your list" : "You have the newest Streakd");
  } catch {
    if (asked) toast("Could not check for updates. Are you online?", { bad: true });
  }
}

function offer(u: U.Available) {
  offered = u.version;
  const later = h("button", { class: "text", onclick: () => { notice.hidden = true; } }, "Later");
  const go = h("button", { class: "primary", onclick: () => void (isAndroid ? download() : apply()) }, isAndroid ? "Download" : "Update");
  const says = h("p", { role: "status" }, isAndroid ? "Android will ask you to confirm the install. Your tasks stay." : "Streakd will restart. Your tasks, streak and loops stay.");
  const bar = h("i", { style: "transform:scaleX(0)" }), meter = h("div", { class: "bar", hidden: true }, bar);
  const download = async () => { await U.openDownload().catch(() => toast("Could not open the download", { bad: true })); };
  const apply = async () => {
    if (timer) return toast("Finish your focus session first");
    updating = true;
    go.disabled = later.hidden = true;
    meter.hidden = false;
    says.textContent = "Downloading";
    try {
      await U.install((percent) => {
        bar.style.transform = `scaleX(${percent / 100})`;
        says.textContent = percent < 100 ? `Downloading, ${percent}%` : "Installing. Streakd will reopen in a moment.";
      });
    } catch (e) {
      console.error("update failed", e);
      updating = go.disabled = later.hidden = false;
      meter.hidden = true;
      says.textContent = "That didn't work, and nothing was changed. Try again, or download it from the website.";
      if (!notice.querySelector(".site")) go.after(h("button", { class: "ghost site", onclick: () => void download() }, "Open website"));
    }
  };
  notice.replaceChildren(
    h("div", {}, h("h2", {}, `Streakd ${u.version} is here`), u.notes.length > 0 && h("ul", {}, ...u.notes.map((n) => h("li", {}, n))), says, meter),
    h("div", { class: "notice-actions" }, go, later));
  notice.hidden = false;
}

// ---- keyboard ----

addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && key === "k") { e.preventDefault(); if (!timer || !closeOverlay) palette(); return; }
  if (e.key === "Escape" && closeOverlay) { e.preventDefault(); closeOverlay(); return; }
  if (closeOverlay || e.metaKey || e.ctrlKey || e.altKey || !view) return;
  const el = e.target as HTMLElement;
  if (el.closest("input, select, textarea") || ((e.key === " " || e.key === "Enter") && el.closest("button"))) return;
  const rows = visible(), at = rows.findIndex((t) => t.id === selected), t = rows[at];
  const move = (i: number) => {
    selected = rows[Math.max(0, Math.min(rows.length - 1, i))]?.id ?? null;
    paintSelection();
    list.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  };
  const keys: Record<string, (() => void) | undefined | null> = {
    n: () => quick.input.focus(), "/": () => quick.input.focus(), s: () => void copyStandup(),
    j: () => move(at + 1), arrowdown: () => move(at + 1),
    k: () => move(at < 0 ? 0 : at - 1), arrowup: () => move(at < 0 ? 0 : at - 1),
    f: () => focusSetup(t && !t.done ? t : null),
    x: t && (() => void toggle(t)), " ": t && (() => void toggle(t)),
    e: t && !t.done ? () => edit(t) : null, enter: t && !t.done ? () => edit(t) : null,
    l: () => void editLoop(null),
    d: () => void pickWhen(t && !t.done ? t : null),
    b: t && !t.done ? () => void send({ type: "boss", id: t.id }) : null,
    w: t && !t.done ? () => void send({ type: "block", id: t.id }) : null,
    backspace: t && (() => void remove(t)), delete: t && (() => void remove(t)),
  };
  const run = keys[key];
  if (run) { e.preventDefault(); run(); }
});

// ---- start ----

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
setInterval(() => {
  if (!view) return;
  if (timer && !document.body.classList.contains("focusing")) {
    if (T.left(timer, Date.now()) <= 0) void finish(false);
    else banner();
  }
  // A new day changes due dates, the boss and the streak.
  if (view.today !== localDay() && editing === null && !closeOverlay && !document.hidden) void send({ type: "load" });
}, 1000);

if (inApp) void import("@tauri-apps/api/event").then(({ listen }) => listen("quick-add", () => {
  if (touring || document.body.classList.contains("focusing")) return;
  closeOverlay?.();
  pane = "tasks";
  render();
  quick.input.focus();
}));

// Alerts and midnight are watched from outside this window; it says when the list changed.
if (inApp) void import("@tauri-apps/api/event").then(({ listen }) => listen("changed", () => { if (editing === null) void send({ type: "load" }); }));

stage.still = calm();
void send({ type: "load" }).then((ok) => {
  if (!ok) return;
  deal(true);
  // Only for newcomers: anyone with tasks or history already knows their way around.
  const fresh = !view.settings.onboarded && !view.tasks.length && !view.done.length && !view.stats.xp;
  if (timer) showTimer();
  else if (fresh) tour();
  else if (!isAndroid) quick.input.focus();
});
setTimeout(() => void lookForUpdate(), 4000);
setInterval(() => void lookForUpdate(), 6 * 3600_000);
