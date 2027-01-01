type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown>;

/** Builds an element. Text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "value") (el as HTMLInputElement).value = String(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Re-renders a list and slides every surviving row from its old place to its new one. */
export function flip(root: HTMLElement, render: () => void) {
  const rows = () => [...root.querySelectorAll<HTMLElement>("[data-id]")];
  const before = new Map(rows().map((el) => [el.dataset.id, el.getBoundingClientRect().top]));
  render();
  if (calm()) return;
  for (const el of rows()) {
    const old = before.get(el.dataset.id);
    const dy = old === undefined ? 0 : old - el.getBoundingClientRect().top;
    const ease = "cubic-bezier(.2,.9,.25,1)";
    if (old === undefined && before.size) el.animate([{ opacity: 0, transform: "translateX(-14px)" }, {}], { duration: 260, easing: ease });
    else if (dy) el.animate([{ transform: `translateY(${dy}px)` }, {}], { duration: 320, easing: ease });
  }
}
