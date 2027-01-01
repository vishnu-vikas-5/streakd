import { aurora, rain, stars, synth, type Draw } from "./backdrops";
import { calm } from "./dom";
import { night } from "./night";

export const scenes: Record<string, { name: string; make: () => Draw }> = {
  night: { name: "Night shift", make: night },
  rain: { name: "Code rain", make: rain },
  stars: { name: "Starfield", make: stars },
  aurora: { name: "Aurora", make: aurora },
  synth: { name: "Synthwave", make: synth },
};

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const ctx = canvas.getContext("2d", { alpha: false })!;
let current = "", draw: Draw = () => {}, last = 0;
/** Full frame rate in focus mode, gentle on the battery behind the list. */
export const pace = { fps: 20 };

export function setScene(id: string) {
  if (id === current || !scenes[id]) return;
  current = id;
  draw = scenes[id].make();
  if (!calm()) canvas.animate([{ opacity: 0 }, {}], { duration: 700, easing: "ease-out" });
  paint(performance.now(), true);
}

function paint(now: number, force = false) {
  const gap = now - last;
  if (!force && gap < 1000 / pace.fps - 2) return;
  const scale = Math.min(devicePixelRatio, 1.5), w = innerWidth, h = innerHeight;
  const pw = Math.round(w * scale), ph = Math.round(h * scale);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  draw(ctx, w, h, now / 1000, Math.min(gap, 100) / 1000);
  last = now;
}

(function loop(now: number) {
  requestAnimationFrame(loop);
  if (!document.hidden && !calm()) paint(now);
})(0);
addEventListener("resize", () => paint(performance.now(), true));
