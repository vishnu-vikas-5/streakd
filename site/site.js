// Put the visitor's own system first.
const ua = navigator.userAgent;
const os = /Android/.test(ua) ? "android" : /Windows/.test(ua) ? "windows" : /Mac/.test(ua) && navigator.maxTouchPoints < 2 ? "mac" : null;
if (os) document.querySelector(`.dl[data-os=${os}]`).classList.add("mine");

const scene = document.querySelector("#scene");
const buttons = [...document.querySelectorAll("[data-scene]")];
for (const b of buttons) b.addEventListener("click", () => {
  for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
  scene.src = `img/${b.dataset.scene}.webp`;
  scene.alt = `The focus timer over the ${b.textContent} background`;
});

// Type the example once, coloured the way the app colours it.
const typed = document.querySelector("#typed");
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
