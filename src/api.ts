import { invoke, isTauri } from "@tauri-apps/api/core";

export type Priority = "low" | "normal" | "high";
export interface Task {
  id: number; title: string; tags: string[]; priority: Priority;
  due: string | null; blocked: boolean; created: string; done: string | null; routine: number | null; at: string | null; alerted: boolean;
}
export interface TaskView extends Task { boss: boolean; quick: string; repeats: string | null; loopStreak: number }
export interface Routine { id: number; title: string; tags: string[]; priority: Priority; repeat: unknown; start: string; added: string | null; at: string | null; kept: string[] }
export interface RoutineView extends Routine { label: string; quick: string; next: string | null; streak: number; best: number }
export interface DeskThing { id: string; name: string; kind: "item" | "hoodie" | "headphones"; level: number; unlocked: boolean; on: boolean }
export interface Settings { focusMinutes: number; breakMinutes: number; scene: string; sound: string; volume: number; onboarded: boolean; desk: string[] }
export interface Reward {
  xp: number; boss: boolean; levelUp: string | null; streakUp: boolean; freezeEarned: boolean; achievements: string[];
  looped: string | null; unlocked: string[];
}
export interface View {
  today: string; tasks: TaskView[]; done: TaskView[]; routines: RoutineView[]; desk: DeskThing[]; upcoming: { title: string; when: string }[];
  stats: {
    streak: number; best: number; freezes: number; activeToday: boolean; xp: number; level: number; rank: string;
    levelStart: number; levelNext: number; doneToday: number; focusToday: number;
  };
  graph: { day: string; tasks: number; minutes: number; heat: number; frozen: boolean }[];
  achievements: { id: string; name: string; how: string; unlocked: boolean }[];
  bossSlain: boolean; standup: string; settings: Settings; reward: Reward | null;
}
export type Command =
  | { type: "load" }
  | { type: "add"; text: string }
  | { type: "edit"; id: number; text: string }
  | { type: "toggle" | "delete" | "block" | "boss"; id: number }
  | { type: "restore"; task: Task }
  | { type: "desk"; id: string }
  | { type: "import"; text: string }
  | { type: "editRoutine"; id: number; text: string }
  | { type: "stopRoutine"; id: number }
  | { type: "restoreRoutine"; routine: Routine }
  | { type: "focus"; taskId: number | null; minutes: number }
  | { type: "settings"; settings: Settings };
export interface Token { text: string; kind: "text" | "tag" | "priority" | "date" | "repeat" | "time" }

/** In a plain browser (development only) the same engine answers over HTTP. */
async function http(path: string, body: string) {
  const r = await fetch(path, { method: "POST", body });
  const text = await r.text();
  if (!r.ok) throw text;
  return JSON.parse(text);
}

export const inApp = isTauri();
export const isAndroid = /Android/.test(navigator.userAgent);
export const isMac = /Mac/.test(navigator.userAgent);
export const dispatch = (command: Command): Promise<View> =>
  inApp ? invoke("dispatch", { command }) : http("/engine", JSON.stringify(command));
export const highlight = (text: string): Promise<Token[]> =>
  inApp ? invoke("highlight", { text }) : http("/engine/tokens", text);
/** A copy of everything, as text. */
export const readBackup = (): Promise<string> =>
  inApp ? invoke("read_backup") : fetch("/engine/backup", { method: "POST" }).then((r) => r.text());
/** Asks where to save a backup. False when the person changed their mind. */
export const saveBackup = (): Promise<boolean> => invoke("save_backup");
