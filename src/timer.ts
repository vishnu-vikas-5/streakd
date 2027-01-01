/** A focus or break countdown. It stores when it ends, so sleeping the computer
 *  or restarting the app never makes it drift. */
export interface Timer {
  phase: "focus" | "break";
  taskId: number | null;
  title: string;
  total: number;
  endsAt: number;
  /** Milliseconds left, while paused. */
  paused: number | null;
}

const MINUTE = 60_000;
export const start = (phase: Timer["phase"], minutes: number, taskId: number | null, title: string, now: number): Timer =>
  ({ phase, taskId, title, total: minutes * MINUTE, endsAt: now + minutes * MINUTE, paused: null });
export const left = (t: Timer, now: number) => Math.min(t.total, Math.max(0, t.paused ?? t.endsAt - now));
export const pause = (t: Timer, now: number): Timer => (t.paused === null ? { ...t, paused: left(t, now) } : t);
export const resume = (t: Timer, now: number): Timer => (t.paused === null ? t : { ...t, endsAt: now + t.paused, paused: null });
/** Whole minutes of focus so far; this is what gets logged. */
export const worked = (t: Timer, now: number) => Math.floor((t.total - left(t, now)) / MINUTE);
export const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
export function restore(json: string | null): Timer | null {
  try {
    const t = JSON.parse(json ?? "null");
    return t && Number.isFinite(t.total) && Number.isFinite(t.endsAt) && (t.phase === "focus" || t.phase === "break") ? t : null;
  } catch {
    return null;
  }
}
