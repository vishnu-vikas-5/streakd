import { aurora, rain, stars, synth } from "./backdrops.js";
import { night, stage } from "./night.js";

// Offer the visitor's own system first.
const ua = navigator.userAgent;
const names = { mac: "Mac", windows: "Windows", android: "Android" };
const os = /Android/.test(ua) ? "android" : /Windows/.test(ua) ? "windows" : /Mac/.test(ua) && navigator.maxTouchPoints < 2 ? "mac" : null;
if (os) {
  const mine = document.querySelector(`.steps [data-os=${os}]`), cta = document.querySelector("#cta");
  mine.classList.add("mine");
  cta.href = mine.querySelector(".cta").href;
  cta.textContent = `Download for ${names[os]}`;
  const link = document.createElement("a");
  link.href = "#install";
  link.textContent = `Also for ${Object.keys(names).filter((n) => n !== os).map((n) => names[n]).join(" and ")}`;
  document.querySelector("#also").replaceChildren("Free. ", link, ".");
}

// These are the app's own backgrounds, running live. They rest while off screen.
const makers = { night, synth, aurora, rain, stars };
const made = {};
const canvas = document.querySelector("#view"), ctx = canvas.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
stage.still = calm;
let draw = (made.night = makers.night()), seen = false, last = 0;

function paint(now) {
  const w = canvas.clientWidth, h = canvas.clientHeight, scale = Math.min(devicePixelRatio, 1.5);
  const pw = Math.round(w * scale), ph = Math.round(h * scale);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  draw(ctx, w, h, now / 1000, Math.min(now - last, 100) / 1000);
  last = now;
}
function loop(now) {
  if (!seen) return;
  paint(now);
  requestAnimationFrame(loop);
}
new IntersectionObserver(([e]) => {
  const start = e.isIntersecting && !seen;
  seen = e.isIntersecting && !calm;
  if (start) requestAnimationFrame(calm ? paint : loop);
}).observe(canvas);
addEventListener("resize", () => paint(performance.now()));

const buttons = [...document.querySelectorAll("[data-scene]")];
for (const b of buttons) b.addEventListener("click", () => {
  for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
  draw = made[b.dataset.scene] ??= makers[b.dataset.scene]();
  canvas.setAttribute("aria-label", `Animated background: ${b.textContent}`);
  paint(performance.now());
});

// Headline words, then each part of a section as it scrolls into view, arrive one after another.
const title = document.querySelector("h1");
title.setAttribute("aria-label", title.textContent);
title.replaceChildren(...title.textContent.split(" ").flatMap((word, i) => {
  const el = document.createElement("span");
  el.className = "w";
  el.ariaHidden = "true";
  el.style.setProperty("--i", i);
  el.textContent = word;
  return [el, " "];
}));
if (!calm) {
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); watch.unobserve(e.target); }
  }, { threshold: 0.12 });
  for (const section of document.querySelectorAll("main > section")) {
    section.querySelectorAll("h2, p, .window, .facts li, .phone, .both div > img, .steps > div").forEach((el, i) => {
      el.classList.add("wait");
      el.style.setProperty("--i", Math.min(i, 5));
      watch.observe(el);
    });
  }
}
