import type { Settings, View } from "./api";
import { calm, h } from "./dom";
import { night } from "./night";

/** Everything the tour borrows from the app. */
export interface Host {
  view: () => View;
  scenes: [string, string][];
  sounds: [string, string][];
  platform: "mac" | "windows" | "android";
  choices: (label: string, options: [string, string][], value: string, pick: (v: string) => void) => HTMLElement;
  input: (o: { label: string; placeholder?: string; submit: (v: string) => void }) => { root: HTMLElement; input: HTMLInputElement; paint: () => Promise<void> };
  preview: (scene: string) => void;
  play: (sound: string) => void;
  save: (patch: Partial<Settings>) => Promise<unknown>;
  add: (text: string) => Promise<boolean>;
  remind: () => Promise<string>;
  burst: (el: Element, count: number) => void;
  /** Shows the tour and returns a function that closes it; `closed` runs however it ends. */
  open: (el: HTMLElement, closed: () => void) => () => void;
  done: (finished: boolean) => void;
}

const STEPS = 7;

export function startTour(host: Host) {
  let step = 0, finished = false, frame = 0, before = performance.now(), busy = false;
  const choice = { ...host.view().settings };
  const canvas = h("canvas", { width: 480, height: 360, "aria-hidden": "true" });
  const ctx = canvas.getContext("2d")!;
  // Each step puts one more thing on the desk.
  const draw = night({ items: () => step });
  const dots = h("div", { class: "tour-dots", role: "img" });
  const body = h("div", { class: "tour-body" });
  const next = h("button", { class: "primary big", onclick: () => void forward() });
  const back = h("button", { class: "ghost big", onclick: () => go(step - 1) }, "Back");
  const skip = h("button", { class: "text", onclick: () => close() }, "Skip setup");
  const screen = h("div", { class: "tour", role: "dialog", "aria-modal": "true", "aria-label": "Set up Streakd" },
    h("div", { class: "tour-card" },
      h("div", { class: "tour-view" }, canvas, dots),
      h("div", { class: "tour-side" }, body, h("div", { class: "tour-nav" }, next, back, h("span"), skip))));

  let leave: () => Promise<boolean> = async () => true;

  const field = (input: HTMLInputElement, text: string) => h("button", { class: "try", onclick: () => {
    input.value = `${input.value.trimEnd()} ${text}`.trimStart();
    input.dispatchEvent(new Event("input"));
    input.focus();
  } }, text);

  const pages: (() => (Node | string)[])[] = [
    () => [
      h("h2", {}, "Hi. Let's set up your desk."),
      h("p", {}, "Streakd keeps your tasks, focus time and streak in one place. You'll try each part as we go. It takes about a minute."),
    ],
    () => {
      leave = async () => { await host.save({ scene: choice.scene }); return true; };
      return [
        h("h2", {}, "Pick a background"),
        h("p", {}, "It sits behind your list and fills the screen when you focus. Choose one to see it live."),
        host.choices("Background", host.scenes, choice.scene, (v) => { choice.scene = v; host.preview(v); }),
      ];
    },
    () => {
      leave = async () => {
        host.play("off");
        await host.save({ focusMinutes: choice.focusMinutes, sound: choice.sound });
        return true;
      };
      const lengths = [...new Set([15, 25, 50, 90, choice.focusMinutes])].sort((a, b) => a - b);
      return [
        h("h2", {}, "How do you like to focus?"),
        h("p", {}, "Press Focus on any task and the list goes away until the timer ends. You can change these each time."),
        host.choices("Minutes", lengths.map((n) => [String(n), String(n)]), String(choice.focusMinutes), (v) => { choice.focusMinutes = +v; }),
        host.choices("Sound", host.sounds, choice.sound, (v) => { choice.sound = v; host.play(v); }),
      ];
    },
    () => {
      const result = h("p", { role: "status" });
      return [
        h("h2", {}, "Want a nudge when time's up?"),
        h("p", {}, "Streakd sends one notification when a focus session or a break ends. Nothing else."),
        h("button", { class: "ghost big", onclick: async () => { result.textContent = await host.remind(); } }, "Turn on reminders"),
        result,
      ];
    },
    () => {
      const box = host.input({ label: "Your first task", placeholder: "fix login bug #api !high tomorrow", submit: () => void forward() });
      leave = async () => !box.input.value.trim() || host.add(box.input.value);
      queueMicrotask(() => box.input.focus());
      return [
        h("h2", {}, "Add your first task"),
        h("p", {}, "Type it in one line. A # adds a tag, a ! sets how urgent it is, and a day at the end makes it due then. Add $daily and it comes back every day."),
        h("div", { class: "quick" }, box.root),
        h("div", { class: "tour-chips" }, ...["#work", "!high", "tomorrow", "friday", "$daily"].map((t) => field(box.input, t))),
      ];
    },
    practice,
    () => {
      const tip = (name: string, text: string) => h("li", {}, h("b", {}, name), h("span", {}, text));
      const key = host.platform === "mac" ? "⌘" : "Ctrl ";
      return [
        h("h2", {}, "You're ready"),
        h("ul", { class: "tour-tips" },
          tip("Loops", "For habits. Press Loop, or type $daily, $repeat(monday,tuesday) or $repeat(10) for every 10 days. A new one arrives each time."),
          tip("Alerts", "Add $at(8pm), or pick a time under When, and Streakd tells you."),
          tip("Blocked", "Stuck on someone else? Mark a task as blocked and it moves into your standup."),
          tip("Standup", `Yesterday, today and blockers, written for you. ${host.platform === "android" ? "It's under Progress." : "Press s to copy it."}`),
          tip("Your desk", "Levelling up unlocks things for it, from a rubber duck to a little robot. See Your desk."),
          ...(host.platform === "android"
            ? [tip("More", "Tap ⋯ on a task to edit it, block it or make it the boss.")]
            : [tip("From any app", `${host.platform === "mac" ? "⌘ Shift" : "Ctrl Shift"} Space opens Streakd, ready to type.`), tip("Everything else", `${key}K opens the command menu. j and k move through the list, x finishes a task.`)]),
          ...(host.platform === "mac" ? [tip("Widget", "Right-click the desktop, choose Edit Widgets and search for Streakd.")] : [])),
      ];
    },
  ];

  /** A pretend task to practise on. It never touches the real list or XP. */
  function practice() {
    let boss = false, done = false;
    const note = h("p", { role: "status", class: "tour-note" }, "Start with the boss button.");
    const meta = h("span", { class: "meta" }, h("span", { class: "tag" }, "#practice"));
    const check = h("button", { class: "check", role: "checkbox", "aria-checked": "false", "aria-label": "Done: Water the plant" });
    const bossButton = h("button", { class: "ghost" }, "Make it the boss");
    const slip = h("div", { class: "row" }, check, h("div", { class: "what" }, h("span", { class: "title" }, "Water the plant"), meta), bossButton);
    bossButton.onclick = () => {
      boss = true;
      slip.classList.add("boss");
      meta.prepend(h("span", { class: "chip bosschip" }, "today's boss, 2x XP"));
      bossButton.remove();
      note.textContent = "That's today's boss: the one hard task you'd rather avoid. Beat it for double XP. Now tick it off.";
      check.focus();
    };
    check.onclick = () => {
      if (done) return;
      done = true;
      check.setAttribute("aria-checked", "true");
      bossButton.remove();
      slip.classList.add("struck");
      host.burst(check, boss ? 110 : 40);
      note.replaceChildren(h("b", {}, boss ? "+30 XP. " : "+15 XP. "), "XP takes you from Intern to 10x Engineer. (This one was practice, so it doesn't count.)");
      streak.hidden = false;
      next.focus();
    };
    const streak = h("p", { class: "tour-note" }, h("b", {}, "Your streak: "), "one finished task or 10 focused minutes keeps the day. Every 7th day earns a freeze, which covers a day you miss.");
    streak.hidden = true;
    return [h("h2", {}, "Now finish one"), h("div", { class: "tour-slip" }, slip), note, streak];
  }

  async function forward() {
    if (busy) return;
    busy = true;
    const ok = await leave().catch(() => false);
    busy = false;
    if (!ok) return;
    if (step === STEPS - 1) { finished = true; close(); } else go(step + 1);
  }

  function go(to: number) {
    step = Math.max(0, Math.min(STEPS - 1, to));
    host.play("off");
    leave = async () => true;
    body.replaceChildren(...pages[step]!());
    [...body.children].forEach((el, i) => (el as HTMLElement).style.setProperty("--i", String(i)));
    dots.setAttribute("aria-label", `Step ${step + 1} of ${STEPS}`);
    dots.replaceChildren(...Array.from({ length: STEPS }, (_, i) => h("i", { class: i <= step ? "on" : "" })));
    back.hidden = step === 0;
    skip.hidden = step === STEPS - 1;
    next.textContent = step === 0 ? "Start" : step === STEPS - 1 ? "Open my list" : "Next";
    body.scrollTop = 0;
    if (step !== 4) next.focus({ preventScroll: true });
    if (calm()) paint(performance.now());
  }

  function paint(now: number) {
    ctx.setTransform(1, 0, 0, 1, -240, -165);
    draw(ctx, 960, 540, now / 1000, Math.min(now - before, 100) / 1000);
    before = now;
  }
  const loop = (now: number) => { paint(now); frame = requestAnimationFrame(loop); };

  const close = host.open(screen, () => {
    cancelAnimationFrame(frame);
    host.play("off");
    void host.save({ onboarded: true }).then(() => host.done(finished));
  });
  go(0);
  if (!calm()) frame = requestAnimationFrame(loop);
}
