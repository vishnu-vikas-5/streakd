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
const made = {}, root = document.documentElement;
const canvas = document.querySelector("#view"), ctx = canvas.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
stage.still = calm;
let draw = (made.night = makers.night()), seen = false, last = 0, loading = true;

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
const watchHero = new IntersectionObserver(([e]) => {
  const start = e.isIntersecting && !seen && !loading;
  seen = e.isIntersecting && !calm && !loading;
  if (start) requestAnimationFrame(calm ? paint : loop);
});
addEventListener("resize", () => { if (!loading) paint(performance.now()); });

const buttons = [...document.querySelectorAll("[data-scene]")];
for (const b of buttons) b.addEventListener("click", () => {
  for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
  draw = made[b.dataset.scene] ??= makers[b.dataset.scene]();
  root.classList.toggle("dark-scene", b.dataset.scene !== "night");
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

// Loading screen: the developer sets up his desk while fonts and pictures arrive.
// Shown in full once per visit, and only briefly after that.
async function load() {
  const box = document.querySelector("#loader"), view = box.querySelector("canvas").getContext("2d");
  const blocks = [...Array(12)].map(() => box.querySelector(".blocks").appendChild(document.createElement("i")));
  const words = ["Opening the laptop", "Waking the cat", "Making coffee", "Watering the plant"];
  const repeat = (() => { try { const r = sessionStorage.seen; sessionStorage.seen = 1; return r; } catch { return false; } })();
  const least = calm ? 0 : repeat ? 700 : 2900, begun = performance.now();
  let ready = false;
  const shot = document.querySelector(".window");
  Promise.race([
    Promise.all([document.fonts.ready, shot.decode().catch(() => {})]),
    new Promise((r) => setTimeout(r, 5000)),
  ]).then(() => { ready = true; });
  const scene = night();
  let before = begun;
  await new Promise((done) => requestAnimationFrame(function tick(now) {
    // Four screen pixels per drawn pixel, framed on the desk.
    view.setTransform(1, 0, 0, 1, -215, -165);
    scene(view, 960, 540, now / 1000, Math.min(now - before, 100) / 1000);
    before = now;
    const part = Math.min(1, (now - begun) / Math.max(1, least));
    const count = ready ? Math.floor(part * 12) : Math.min(10, Math.floor(part * 12));
    blocks.forEach((b, i) => b.classList.toggle("on", i < count));
    const word = words[Math.min(words.length - 1, Math.floor(part * words.length))];
    const label = box.querySelector("p");
    if (label.textContent !== word) label.textContent = word;
    if (ready && part === 1) setTimeout(done, calm ? 0 : 220);
    else requestAnimationFrame(tick);
  }));
  loading = false;
  root.classList.replace("loading", "opening");
  watchHero.observe(canvas);
  setTimeout(() => root.classList.remove("opening"), 600);
}
load();

for (const button of document.querySelectorAll(".cmd button")) button.addEventListener("click", async () => {
  const code = button.previousElementSibling;
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent = "Copied";
  } catch {
    getSelection().selectAllChildren(code); // ready for Cmd or Ctrl C
    button.textContent = "Selected";
  }
  setTimeout(() => { button.textContent = "Copy"; }, 2000);
});
