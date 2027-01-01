import { calm } from "./dom";

const canvas = document.querySelector<HTMLCanvasElement>("#burst")!;
const ctx = canvas.getContext("2d")!;
const glyphs = ["{", "}", ";", "+", "<", "/>", "()", "=>", "*", "#", "1", "0"];
const colors = ["#ffb454", "#ffe0ad", "#7fd1b9", "#f58282", "#c4a5f5"];
interface P { x: number; y: number; vx: number; vy: number; r: number; vr: number; life: number; max: number; g: string; c: string; s: number }
let parts: P[] = [], running = false, last = 0;

/** Throws bits of code outward from a point. */
export function burst(x: number, y: number, count = 34) {
  if (calm()) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 400, max = 0.6 + Math.random() * 0.7;
    parts.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130, r: Math.random() * 6, vr: (Math.random() - 0.5) * 11, life: max, max,
      g: glyphs[(Math.random() * glyphs.length) | 0]!, c: colors[(Math.random() * colors.length) | 0]!, s: 11 + Math.random() * 11,
    });
  }
  if (!running) {
    running = true;
    last = performance.now();
    requestAnimationFrame(step);
  }
}

function step(now: number) {
  const dt = Math.min(0.04, (now - last) / 1000), scale = Math.min(devicePixelRatio, 2);
  last = now;
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  parts = parts.filter((p) => (p.life -= dt) > 0);
  for (const p of parts) {
    p.vx *= 1 - 2.2 * dt;
    p.vy = p.vy * (1 - 2.2 * dt) + 620 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += p.vr * dt;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.r);
    ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.8);
    ctx.fillStyle = p.c;
    ctx.font = `700 ${p.s}px "JetBrains Mono Variable", monospace`;
    ctx.fillText(p.g, 0, 0);
    ctx.restore();
  }
  if (parts.length) requestAnimationFrame(step);
  else {
    running = false;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
  }
}
