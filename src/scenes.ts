import { calm } from "./dom";
import { night } from "./night";

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => void;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Snippets fall down the screen, a few columns brighter and faster than the rest. */
function rain(): Draw {
  const glyphs = [..."{}[]()<>=+-*/;:&|!?#$_fnletifmatchimpl0123456789"];
  const size = 16;
  let cols: { x: number; y: number; v: number; len: number; near: boolean; seed: number }[] = [];
  let width = 0;
  return (ctx, w, h, t, dt) => {
    if (width !== w) {
      width = w;
      cols = Array.from({ length: Math.ceil(w / 20) }, (_, i) => {
        const near = Math.random() < 0.36;
        return { x: i * 20 + 4, y: rnd(-h, h), v: near ? rnd(130, 210) : rnd(40, 90), len: near ? 16 : 11, near, seed: rnd(0, 999) | 0 };
      });
    }
    ctx.fillStyle = "#0b0e15";
    ctx.fillRect(0, 0, w, h);
    ctx.font = `${size}px "JetBrains Mono Variable", monospace`;
    for (const c of cols) {
      c.y += c.v * dt;
      if (c.y - c.len * size > h) { c.y = rnd(-300, 0); c.seed = rnd(0, 999) | 0; }
      const row = Math.floor(c.y / size);
      for (let i = 0; i < c.len; i++) {
        const y = (row - i) * size;
        if (y < -size || y > h + size) continue;
        const fade = (1 - i / c.len) ** 1.6;
        const flicker = i === 0 ? Math.floor(t * 9) : 0;
        ctx.fillStyle = i === 0 ? `rgba(255,232,196,${c.near ? 0.95 : 0.4})` : `rgba(255,180,84,${fade * (c.near ? 0.75 : 0.34)})`;
        ctx.fillText(glyphs[(c.seed + (row - i) * 7 + flicker + 7000) % glyphs.length]!, c.x, y);
      }
    }
  };
}

function stars(): Draw {
  const all = Array.from({ length: 650 }, () => ({ x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(0.05, 1), c: Math.random() }));
  return (ctx, w, h, _t, dt) => {
    ctx.fillStyle = "#07090f";
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, f = Math.max(w, h) * 0.5;
    ctx.lineCap = "round";
    for (const s of all) {
      const z0 = s.z;
      s.z -= dt * 0.055;
      if (s.z < 0.03) { s.x = rnd(-1, 1); s.y = rnd(-1, 1); s.z = 1; continue; }
      const a = Math.min(1, (1 - s.z) * 1.3);
      ctx.strokeStyle = s.c > 0.9 ? `rgba(255,190,110,${a})` : s.c > 0.75 ? `rgba(150,190,255,${a})` : `rgba(235,238,250,${a})`;
      ctx.lineWidth = (1 - s.z) * 2.3 + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + (s.x / (z0 + 0.012)) * f, cy + (s.y / (z0 + 0.012)) * f);
      ctx.lineTo(cx + (s.x / s.z) * f, cy + (s.y / s.z) * f);
      ctx.stroke();
    }
  };
}

function aurora(): Draw {
  const dots = Array.from({ length: 130 }, () => [Math.random(), Math.random() * 0.8, rnd(0.3, 1.2)] as const);
  const bands = [
    { hue: 158, y: 0.3, amp: 0.1, s: 0.13, tall: 0.44 },
    { hue: 188, y: 0.4, amp: 0.13, s: 0.09, tall: 0.5 },
    { hue: 282, y: 0.24, amp: 0.09, s: 0.07, tall: 0.36 },
  ];
  return (ctx, w, h, t) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#060a16");
    sky.addColorStop(1, "#0c1a22");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    for (const [x, y, r] of dots) {
      ctx.fillStyle = `rgba(230,240,255,${0.35 + 0.3 * Math.sin(t * r + x * 40)})`;
      ctx.fillRect(x * w, y * h, r * 1.5, r * 1.5);
    }
    ctx.globalCompositeOperation = "lighter";
    const step = 9;
    for (const b of bands) {
      for (let x = 0; x < w; x += step) {
        const u = x / w;
        const y = h * (b.y + b.amp * Math.sin(u * 5 + t * b.s * 3 + b.hue) + b.amp * 0.5 * Math.sin(u * 13 - t * b.s * 5));
        const glow = 0.17 + 0.24 * (0.5 + 0.5 * Math.sin(u * 21 + t * 0.7 + b.hue)) * (0.55 + 0.45 * Math.sin(u * 4 - t * 0.25));
        const g = ctx.createLinearGradient(0, y - h * b.tall * 0.6, 0, y + h * b.tall * 0.25);
        g.addColorStop(0, `hsla(${b.hue},85%,60%,0)`);
        g.addColorStop(0.75, `hsla(${b.hue},85%,60%,${glow})`);
        g.addColorStop(1, `hsla(${b.hue},85%,60%,0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y - h * b.tall * 0.6, step, h * b.tall * 0.85);
      }
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#05080d";
    for (const [base, amp, k] of [[0.84, 0.05, 6], [0.91, 0.035, 11]] as const) {
      ctx.fillStyle = base < 0.9 ? "#08121a" : "#04070b";
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 12; x += 12) {
        const u = x / w;
        ctx.lineTo(x, h * (base - amp * Math.abs(Math.sin(u * k)) - amp * 0.4 * Math.sin(u * k * 2.7)));
      }
      ctx.lineTo(w, h);
      ctx.fill();
    }
  };
}

function synth(): Draw {
  const dots = Array.from({ length: 90 }, () => [Math.random(), Math.random() * 0.5, rnd(0.6, 1.8)] as const);
  return (ctx, w, h, t) => {
    const horizon = h * 0.6;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#0c0a1f");
    sky.addColorStop(0.7, "#35124a");
    sky.addColorStop(1, "#8a2a5c");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);
    for (const [x, y, r] of dots) {
      ctx.fillStyle = `rgba(255,235,250,${0.35 + 0.35 * Math.sin(t * r + x * 30)})`;
      ctx.fillRect(x * w, y * h, r, r);
    }
    const r = Math.min(w, h) * 0.23, cy = horizon - r * 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, horizon);
    ctx.clip();
    const sun = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    sun.addColorStop(0, "#ffd36e");
    sun.addColorStop(0.55, "#ff7a5c");
    sun.addColorStop(1, "#e0368c");
    ctx.shadowColor = "#ff6a6a";
    ctx.shadowBlur = 60;
    ctx.fillStyle = sun;
    // The sun is drawn in slices so the sky shows through the gaps.
    for (let i = 0; i < 9; i++) {
      const top = cy - r + (r * 2 * i) / 9 + (i > 3 ? (i - 3) * 1.6 : 0);
      const bottom = cy - r + (r * 2 * (i + 1)) / 9 + (i > 3 ? 0 : 0.5);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, i ? top : 0, w, i ? bottom - top : bottom);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(w / 2, cy, r, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = "#0b0718";
    ctx.fillRect(0, horizon, w, h - horizon);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 22; i++) {
      const z = (i + 1 - ((t * 0.55) % 1)) / 22;
      const y = horizon + (h - horizon) * (0.045 / Math.max(z, 0.045));
      ctx.strokeStyle = `rgba(255,92,178,${Math.min(0.85, 0.06 / z + 0.08)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    const fade = ctx.createLinearGradient(0, horizon, 0, h);
    fade.addColorStop(0, "rgba(255,92,178,.15)");
    fade.addColorStop(1, "rgba(255,92,178,.8)");
    ctx.strokeStyle = fade;
    ctx.beginPath();
    for (let i = -24; i <= 24; i++) {
      ctx.moveTo(w / 2 + i * w * 0.022, horizon);
      ctx.lineTo(w / 2 + i * w * 0.24, h);
    }
    ctx.stroke();
  };
}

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
