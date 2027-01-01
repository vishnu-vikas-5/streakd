import { night } from "./night.js";

// Put the visitor's own system first.
const ua = navigator.userAgent;
const os = /Android/.test(ua) ? "android" : /Windows/.test(ua) ? "windows" : /Mac/.test(ua) && navigator.maxTouchPoints < 2 ? "mac" : null;
if (os) document.querySelector(`.dl[data-os=${os}]`).classList.add("mine");

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const scene = document.querySelector("#scene"), canvas = document.querySelector("#night"), clock = document.querySelector("#clock");
const buttons = [...document.querySelectorAll("[data-scene]")];
for (const b of buttons) b.addEventListener("click", () => {
  for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
  const live = b.dataset.scene === "night";
  canvas.hidden = clock.hidden = !live;
  scene.hidden = live;
  if (live) return;
  scene.src = `img/${b.dataset.scene}.webp`;
  scene.alt = `The focus timer over the ${b.textContent} background`;
});

// The night scene is the app's own animation. It only runs while on screen.
const draw = night(), ctx = canvas.getContext("2d");
let seen = false, last = 0;
const started = performance.now();
function frame(now) {
  const w = canvas.clientWidth, h = canvas.clientHeight, scale = Math.min(devicePixelRatio, 2);
  if (w && h) {
    if (canvas.width !== Math.round(w * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    draw(ctx, w, h, now / 1000, Math.min(now - last, 100) / 1000);
    const left = 1500 - (Math.floor((now - started) / 1000) % 1500);
    clock.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
  }
  last = now;
  if (seen && !calm) requestAnimationFrame(frame);
}
new IntersectionObserver(([e]) => {
  const start = e.isIntersecting && !seen;
  seen = e.isIntersecting;
  if (start) requestAnimationFrame(frame);
}).observe(canvas.parentElement);

// Type the example once, coloured the way the app colours it.
const typed = document.querySelector("#typed");
if (!calm) {
  const nodes = [...typed.childNodes].map((n) => [n, n.textContent]);
  for (const [n] of nodes) n.textContent = "";
  typed.classList.add("typing");
  (async () => {
    for (const [n, text] of nodes) for (const c of text) {
      n.textContent += c;
      await new Promise((r) => setTimeout(r, 45));
    }
    typed.classList.remove("typing");
  })();
}
