// Generated from src/night.ts by `npm run site`.
/** The late shift: a small pixel developer with headphones, a laptop and a cat.
 *  Every pixel is drawn here on a 240 by 135 grid, then enlarged without smoothing. */
const W = 240, H = 135, DESK = 118;
                                    

const C = {
  night: "#f3e7cf", dusk: "#f1dcb8", haze: "#eecf9f", far: "#dcb98c", near: "#b88a63", mist: "#fbf4e4",
  sun: "#c94f37", sunLow: "#b8412c", cloud: "#e98a66", star: "#dcc197", cream: "#fff6e6", amber: "#e2a22f", red: "#e2a22f", redDark: "#b57a1a",
  line: "#1f1714", hood: "#211e1f", hoodMid: "#322e2f", hoodLight: "#524c4b", inside: "#141112",
  skin: "#eeb68a", skinLow: "#d3926a", blush: "#e28a6c", hair: "#2b1d17", hairLight: "#4d362a", beard: "#85583f",
  lid: "#efe6d2", lidLow: "#d8cbae", lidEdge: "#8f8467", glow: "#fff6e6", desk: "#7d4d33", deskTop: "#9c6541", deskLow: "#553322", deskLine: "#68402a",
  cat: "#f0e2c8", catLow: "#d9a05f", catDark: "#2b1d17", leaf: "#7fa65e", leafDark: "#4c7442", blue: "#3f7f90", blueDark: "#2c6070",
};
const SPRITES = [
  ["..#.#..", ".#...#.", "#.....#", ".#...#.", "..#.#.."],
  [".##.##.", ".#...#.", "#.....#", ".#...#.", ".##.##."],
  ["..#..", "..#..", "#####", "..#..", "..#.."],
  [".#.#.", "#####", "#####", ".###.", "..#.."],
  ["....#", "...#.", "#.#..", ".#..."],
];

/** When the list covers the middle of the screen, leave just the skyline behind it. */
export const stage = { empty: false, still: false, desk: new Set        () };

/** What he can wear, once unlocked. */
const HOODIES                                                                               = {
  green: { hood: "#2f4a35", mid: "#3e6045", light: "#5b8262", inside: "#1a2a1e" },
  brick: { hood: "#7d2d20", mid: "#9c3b2a", light: "#c2614b", inside: "#45170f" },
  navy: { hood: "#243350", mid: "#31466b", light: "#4d6690", inside: "#141d2f" },
};
const PHONES                                                 = {
  sky: { main: "#6fb7cf", dark: "#43829a" },
  mint: { main: "#7cc0a4", dark: "#4f8f76" },
  gold: { main: "#ffd766", dark: "#c78f1c" },
};
const worn =    (all                   , usual   ) => all[Object.keys(all).find((id) => stage.desk.has(id)) ?? ""] ?? usual;

/** `items` says how much of the desk to show: 1 laptop, 2 headphones, 3 cat, 4 mug,
 *  5 plant, 6 books. Without it, everything arrives on its own. */
export function night(options                          ) {
  const [canvas, backdrop, skyline] = [0, 0, 0].map(() => document.createElement("canvas"))                                                             ;
  for (const c of [canvas, backdrop, skyline]) { c.width = W; c.height = H; }
  const art = canvas.getContext("2d") , sky = backdrop.getContext("2d") ;
  let pen = sky;
  const px = (color        , x        , y        , w = 1, h = 1) => {
    pen.fillStyle = color;
    pen.fillRect(Math.round(x), Math.round(y), w, h);
  };
  /** A filled pixel ellipse. */
  const blob = (color        , cx        , cy        , rx        , ry        , from = -ry, to = ry) => {
    for (let y = Math.ceil(from); y <= to; y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2)));
      if (half > 0) px(color, cx - half, cy + y, half * 2, 1);
    }
  };
  const stamp = (rows          , color        , x        , y        ) =>
    rows.forEach((row, j) => [...row].forEach((c, i) => c === "#" && px(color, x + i, y + j)));

  // A fixed sequence, so the city looks the same every time.
  let seed = 7;
  const rnd = (a        , b        ) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);

  px(C.night, 0, 0, W, H);
  px(C.dusk, 0, 58, W, H);
  px(C.haze, 0, 92, W, H);
  for (let x = 0; x < W; x += 2) {
    for (const [y, c] of [[56, C.dusk], [90, C.haze]]         ) { px(c, x, y); px(c, x + 1, y + 1); }
  }
  const lights                                                   = [];
  const city                                             = [];
  const build = (...b                                          ) => city.push(b);
  for (const [color, low, high, wide] of [[C.far, 14, 38, 13], [C.near, 6, 24, 17]]         )
    for (let x = -4; x < W;) {
      const w = Math.round(rnd(wide * 0.6, wide * 1.3)), top = DESK - Math.round(rnd(low, high) * (Math.abs(x - 116) < 46 ? 0.45 : 1));
      build(color, x, top, w, H);
      if (rnd(0, 1) > 0.7) build(color, x + (w >> 1), top - 4, 1, 4);
      for (let y = top + 3; y < DESK - 3; y += 4) for (let i = x + 2; i < x + w - 2; i += 3)
        if (rnd(0, 1) < (color === C.near ? 0.34 : 0.16)) lights.push({ x: i, y, c: rnd(0, 1) > 0.25 ? C.amber : C.cream, p: rnd(0, 60) });
      x += w + Math.round(rnd(0, 2));
    }
  pen = skyline.getContext("2d") ;
  for (const b of city) px(...b);
  const stars = Array.from({ length: 34 }, () => ({ x: rnd(0, W), y: rnd(2, 84), big: rnd(0, 1) > 0.72, p: rnd(0, 7) }))
    .filter((s) => Math.hypot(s.x - 120, s.y - 82) > 50);
  const clouds = [[20, 66, 1.1, 24], [92, 74, 0.7, 20], [150, 62, 0.9, 28], [214, 84, 0.6, 22]]         ;
  const pops                                                                                      = [];
  let nextPop = 0;
  pen = art;

  function cloud(x        , y        , w        , color        ) {
    px(color, x + 4, y, w - 10, 1);
    px(color, x, y + 1, w, 2);
    px(color, x + 6, y + 3, w - 9, 1);
  }

  function cat(t        ) {
    const x = 69, y = DESK;
    const flick = [0, 1, 2, 1][Math.floor(t * 2.4) % 4] , breathe = Math.sin(t * 1.7) > 0 ? 1 : 0;
    px(C.line, x - 17, y - 4, 9, 5);
    px(C.line, x - 18, y - 9 - flick, 5, 8 + flick);
    px(C.cat, x - 16, y - 3, 9, 3);
    px(C.cat, x - 17, y - 8 - flick, 3, 7 + flick);
    px(C.catLow, x - 17, y - 8 - flick, 3, 2);
    blob(C.line, x, y - 7 - breathe, 11, 9);
    blob(C.cat, x, y - 7 - breathe, 10, 8);
    px(C.cat, x - 9, y - 4, 18, 4);
    px(C.catLow, x + 5, y - 11, 4, 1);
    px(C.catLow, x + 6, y - 8, 3, 1);
    const hy = y - 20 - breathe;
    for (const [side, twitch] of [[-1, 0], [1, t % 5.3 < 0.25 ? 1 : 0]]         ) {
      const ex = side < 0 ? x - 9 : x + 4;
      px(C.line, ex, hy - 11 + twitch, 5, 6);
      px(C.cat, ex + 1, hy - 10 + twitch, 3, 6);
      px(C.blush, ex + 2, hy - 8 + twitch, 1, 3);
    }
    blob(C.line, x, hy, 11, 8);
    blob(C.cat, x, hy, 10, 7);
    px(C.catLow, x - 1, hy - 7, 2, 3);
    px(C.catLow, x - 4, hy - 7, 1, 2);
    px(C.catLow, x + 3, hy - 7, 1, 2);
    if (t % 6.2 < 0.2) { px(C.catDark, x - 6, hy, 3); px(C.catDark, x + 3, hy, 3); }
    else for (const e of [x - 5, x + 3]) { px(C.catDark, e, hy - 2, 2, 3); px(C.cream, e, hy - 2); }
    px(C.blush, x - 1, hy + 1, 2);
    px(C.catDark, x - 2, hy + 2);
    px(C.catDark, x + 1, hy + 2);
    px(C.line, x - 2, y - 2, 1, 2);
    px(C.line, x + 2, y - 2, 1, 2);
  }

  function developer(t        , typing         , age        ) {
    const cx = 120;
    const hoodie = worn(HOODIES, { hood: C.hood, mid: C.hoodMid, light: C.hoodLight, inside: C.inside }), phones = worn(PHONES, { main: C.red, dark: C.redDark });
    const beat = Math.sin(t * 5.2) > 0.1 ? 1 : 0; // nodding along to the music
    const lean = Math.sin(t * 0.35) > 0.72 ? 1 : 0;
    // Shoulders and sleeves.
    blob(C.line, cx, DESK, 36, 32, -32, 0);
    blob(hoodie.hood, cx, DESK, 35, 31, -31, 0);
    blob(hoodie.mid, cx - 2, DESK, 30, 28, -28, -14);
    blob(hoodie.hood, cx + 3, DESK, 29, 26, -26, -10);
    for (const s of [-1, 1]) {
      px(C.line, cx + s * 24 - (s < 0 ? 0 : 1), DESK - 13, 1, 12);
      px(hoodie.light, cx + s * 31, DESK - 13, 1, 5);
    }
    // Hood, lit from behind by the sun.
    const x = cx + lean, y = 73 + beat;
    px(C.line, x - 5, y - 25, 10, 4);
    px(hoodie.mid, x - 4, y - 24, 8, 4);
    blob(C.line, x, y, 25, 23);
    blob(hoodie.mid, x, y, 24, 22);
    blob(hoodie.hood, x + 2, y + 1, 22, 21);
    px(hoodie.light, x - 15, y - 15, 6, 1);
    px(hoodie.light, x - 18, y - 12, 3, 2);
    px(hoodie.light, x - 20, y - 9, 2, 3);
    blob(C.line, x, y + 3, 19, 17);
    blob(hoodie.inside, x, y + 3, 18, 16);
    // Face.
    blob(C.skin, x, y + 4, 16, 13);
    blob(C.skinLow, x, y + 4, 16, 13, 9, 13);
    px(C.skinLow, x - 15, y + 2, 1, 6);
    px(C.skinLow, x + 14, y + 2, 1, 6);
    // Short beard along the jaw.
    blob(C.beard, x, y + 4, 16, 13, 10, 13);
    px(C.beard, x - 14, y + 11, 2, 2);
    px(C.beard, x + 12, y + 11, 2, 2);
    px(C.beard, x - 12, y + 12, 3, 2);
    px(C.beard, x + 9, y + 12, 3, 2);
    // Messy fringe.
    blob(C.hair, x, y + 3, 17, 14, -14, -7);
    [[-16, 6], [-13, 8], [-10, 6], [-7, 7], [-4, 5], [-1, 6], [2, 4], [5, 6], [8, 5], [11, 8], [14, 6]].forEach(([dx, len]) => px(C.hair, x + dx , y - 6, 3, len  - 1));
    px(C.hairLight, x - 8, y - 9, 5, 1);
    px(C.hairLight, x - 10, y - 7, 2, 1);
    px(C.hairLight, x + 3, y - 8, 4, 1);
    // Eyes follow the code, glance at the cat, and blink.
    const glance = t % 17 > 14.5 ? -2 : typing ? [-1, 0, 1, 0][Math.floor(t * 1.5) % 4]  : 0;
    const closed = t % 4.1 < 0.14 || (t % 11 > 5 && t % 11 < 5.12);
    for (const e of [x - 9, x + 5]) {
      if (closed) px(C.hair, e, y + 5, 4);
      else {
        px(C.cream, e, y + 2, 4, 5);
        px(C.hair, e + 1 + Math.sign(glance), y + 2, 3 - (glance > 0 ? 1 : 0), 5);
        px(C.cream, e + 1 + Math.sign(glance), y + 3);
      }
      px(C.hair, e, y - 1, 5);
    }
    px(C.blush, x - 12, y + 8, 3, 2);
    px(C.blush, x + 9, y + 8, 3, 2);
    px(C.skinLow, x - 1, y + 7, 2);
    px(C.hair, x - 2, y + 11, 4);
    if (!typing) px(C.hair, x - 3, y + 10);
    if (stage.desk.has("glasses")) {
      for (const e of [x - 11, x + 3]) {
        px(C.line, e, y + 1, 8, 1); px(C.line, e, y + 7, 8, 1); px(C.line, e, y + 1, 1, 7); px(C.line, e + 7, y + 1, 1, 7);
        art.globalAlpha = 0.35; px(C.glow, e + 1, y + 2, 2, 2); art.globalAlpha = 1;
      }
      px(C.line, x - 3, y + 3, 6, 1);
    }
    // Headphones.
    const headphones = since(2, age, 0);
    if (headphones > 0) shifted((enter(headphones, 0, 0.5) - 1) * 46, () => {
      blob(phones.main, x, y - 1, 26, 25, -25, -23);
      for (const [dy, dx] of [[-25, 7], [-24, 9], [-23, 11], [-22, 12], [-21, 14], [-19, 17], [-17, 20], [-14, 23], [-10, 25]]         ) for (const s of [-1, 1]) px(phones.main, x + s * dx - (s > 0 ? 1 : 2), y + dy, 3, 4);
      for (const s of [-1, 1]) {
        const ex = s < 0 ? x - 29 : x + 21;
        px(C.line, ex, y - 7, 8, 17);
        px(phones.main, ex + 1, y - 6, 6, 15);
        px(phones.dark, s < 0 ? ex + 5 : ex + 1, y - 6, 2, 15);
        px(C.cream, s < 0 ? ex + 2 : ex + 5, y - 4, 1, 4);
      }
    });
    // Drawstrings.
    px(C.cream, x - 6, y + 20, 1, 5);
    px(C.cream, x + 5, y + 20, 1, 4);
  }

  function laptop(t        , typing         ) {
    const flash = typing && t % 0.9 < 0.1;
    const step = Math.floor(t * 9);
    // Hands first, so the lid sits in front.
    [91, 141].forEach((x, i) => {
      const up = typing && (step * 7 + i * 3 + (step >> 2)) % 5 < 2 ? 1 : 0;
      px(C.line, x - 1, DESK - 8 - up, 10, 8);
      px(worn(HOODIES, { hood: C.hood, mid: C.hoodMid, light: C.hoodLight, inside: C.inside }).mid, x + (i ? 5 : 0), DESK - 7 - up, 3, 6);
      px(C.skin, x + (i ? 0 : 3), DESK - 7 - up, 5, 6);
      px(C.skinLow, x + (i ? 0 : 3), DESK - 2 - up, 5, 1);
      px(C.skinLow, x + (i ? 2 : 5), DESK - 5 - up, 1, 3);
    });
    px(C.line, 96, DESK - 25, 48, 26);
    px(C.lid, 97, DESK - 24, 46, 23);
    px(C.lidLow, 97, DESK - 8, 46, 7);
    for (let x = 97; x < 143; x += 2) px(C.lidLow, x, DESK - 9);
    px(flash ? C.cream : C.glow, 98, DESK - 25, 44, 1);
    px(C.lidEdge, 94, DESK - 1, 52, 2);
    px(C.line, 94, DESK + 1, 52, 1);
    for (const [x, y, c] of [[0, 2, "#edc08f"], [1, 2, "#e09a6a"], [2, 2, "#c94f37"], [1, 1, "#d6744f"], [2, 1, "#c94f37"], [2, 0, "#a63a26"]]         )
      px(c, 114 + x * 4, DESK - 19 + y * 4, 3, 3);
  }

  function props(t        , age        ) {
    const drop = (item        , delay        , draw            ) => {
      const k = since(item, age, delay);
      if (k > 0) shifted((enter(k, 0, 0.45) - 1) * 40, draw);
    };
    drop(4, 1.75, () => mug(t));
    drop(5, 1.9, () => plant(t));
    drop(6, 2.05, books);
    // Unlocked things. They drop in when put out, or after everything else at the start.
    EXTRAS.forEach(([id, draw], i) => {
      if (!stage.desk.has(id)) return void delete placed[id];
      const first = clock - age + 2.3 + i * 0.15;
      placed[id] ??= Math.max(first, clock - 0.01);
      const k = stage.still ? 99 : clock - placed[id] ;
      if (k > 0) shifted((enter(k, 0, 0.45) - 1) * 40, () => draw(t));
    });
  }

  function duck(t        ) {
    const x = 154, y = DESK, squash = t % 7 < 0.2 ? 1 : 0;
    blob(C.line, x, y - 4 + squash, 8, 5);
    blob("#f2c230", x, y - 4 + squash, 7, 4);
    px("#d79f1e", x - 5, y - 1, 11, 1);
    px("#d79f1e", x + 1, y - 5 + squash, 4, 2);
    blob(C.line, x - 3, y - 11 + squash, 5, 5);
    blob("#f2c230", x - 3, y - 11 + squash, 4, 4);
    px(C.line, x - 10, y - 12 + squash, 4, 4);
    px("#dc6b2c", x - 9, y - 11 + squash, 3, 2);
    px(C.line, x - 4, y - 13 + squash, 1, 2);
  }

  function lamp(t        ) {
    const on = t % 31 > 0.12; // an old bulb
    if (on) for (let i = 0; i < 22; i++) { art.globalAlpha = 0.16; px("#ffe08a", 12 + i * 0.5, DESK - 29 + i, 10 + i * 0.9, 1); }
    art.globalAlpha = 1;
    px(C.line, 1, DESK - 3, 13, 4);
    px(C.blueDark, 2, DESK - 2, 11, 2);
    px(C.line, 6, DESK - 34, 3, 31);
    px(C.blue, 7, DESK - 33, 1, 30);
    px(C.line, 6, DESK - 37, 12, 3);
    px(C.line, 9, DESK - 36, 14, 8);
    px(C.blue, 10, DESK - 35, 12, 5);
    px(C.blueDark, 10, DESK - 31, 12, 1);
    px(on ? "#ffe9a8" : C.lidEdge, 11, DESK - 30, 10, 1);
  }

  function kitten(t        ) {
    const x = 29, y = DESK - 16, coat = "#2a2425", flick = Math.sin(t * 1.8) > 0.4 ? 1 : 0;
    px(C.line, x + 7, y - 3, 3, 9 + flick);
    px(coat, x + 8, y - 3, 1, 8 + flick);
    blob(C.line, x, y - 4, 9, 5);
    blob(coat, x, y - 4, 8, 4);
    for (const e of [x - 8, x - 1]) { px(C.line, e, y - 17, 4, 5); px(coat, e + 1, y - 16, 2, 4); }
    blob(C.line, x - 3, y - 10, 7, 5);
    blob(coat, x - 3, y - 10, 6, 4);
    if (t % 5.1 < 0.2) { px(C.lidEdge, x - 7, y - 10, 2); px(C.lidEdge, x - 2, y - 10, 2); }
    else for (const e of [x - 7, x - 2]) { px(C.amber, e, y - 11, 2, 2); px(C.line, e + 1, y - 11, 1, 2); }
    px(C.blush, x - 4, y - 8);
  }

  function robot(t        ) {
    const x = 182, y = DESK, hop = t % 9 < 0.3 ? 1 : 0, blink = t % 3.3 < 0.15;
    px(C.line, x + 2, y - 4, 3, 4); px(C.line, x + 8, y - 4, 3, 4);
    px(C.line, x + 1, y - 11 - hop, 11, 8);
    px("#9fb4b8", x + 2, y - 10 - hop, 9, 6);
    px(C.sun, x + 4, y - 8 - hop, 2, 2); px(C.amber, x + 7, y - 8 - hop, 2, 2);
    px(C.line, x, y - 21 - hop, 13, 11);
    px("#c9d6d6", x + 1, y - 20 - hop, 11, 9);
    px(C.line, x + 2, y - 18 - hop, 9, 5);
    if (!blink) { px("#8fe0c8", x + 3, y - 17 - hop, 2, 3); px("#8fe0c8", x + 8, y - 17 - hop, 2, 3); }
    px(C.line, x + 6, y - 25 - hop, 1, 4);
    px(Math.floor(t * 1.5) % 2 ? C.sun : C.amber, x + 5, y - 27 - hop, 3, 2);
  }

  function trophy(t        ) {
    const x = 221, y = DESK, gold = "#eab63a";
    px(C.line, x + 2, y - 5, 12, 6);
    px(C.desk, x + 3, y - 4, 10, 4);
    px(C.line, x + 6, y - 10, 4, 5); px(gold, x + 7, y - 10, 2, 5);
    px(C.line, x, y - 21, 16, 8); px(gold, x + 1, y - 20, 14, 5); px("#f6ecd6", x + 2, y - 19, 1, 3);
    px(C.line, x + 2, y - 23, 12, 14); px(gold, x + 3, y - 22, 10, 11); px(C.line, x + 2, y - 10, 2, 1); px(C.line, x + 12, y - 10, 2, 1);
    px("#c98f1f", x + 10, y - 22, 3, 11); px("#fff0bd", x + 4, y - 21, 2, 7);
    const glint = t % 4; if (glint < 0.4) { px("#ffffff", x + 11, y - 25, 1, 5); px("#ffffff", x + 9, y - 23, 5, 1); }
  }

  const EXTRAS                                  = [["duck", duck], ["lamp", lamp], ["kitten", kitten], ["trophy", trophy], ["robot", robot]];
  const placed                         = {};

  function mug(t        ) {
    px(C.line, 162, DESK - 11, 13, 13);
    px(C.line, 174, DESK - 9, 5, 8);
    px(C.blue, 174, DESK - 8, 4, 6);
    px(C.haze, 175, DESK - 6, 1, 2);
    px(C.blue, 163, DESK - 10, 11, 11);
    px(C.blueDark, 163, DESK - 2, 11, 3);
    px(C.cream, 165, DESK - 7, 1, 4);
    px("#3b2418", 164, DESK - 10, 9, 1);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.28 + i / 3) % 1;
      pen.globalAlpha = Math.round(Math.sin(k * Math.PI) * 3) / 4;
      px(C.cream, 167 + i + Math.round(Math.sin(t * 1.4 + i * 2 + k * 5) * 1.5), DESK - 13 - k * 15, 1, 2);
      pen.globalAlpha = 1;
    }
  }

  function plant(t        ) {
    for (const [x, y, s] of [[200, 20, 0], [206, 25, 1], [211, 19, 2], [203, 14, 3]]         ) {
      const sway = Math.sin(t * 0.8 + s) > 0.5 ? 1 : 0;
      px(C.leafDark, x + 2, DESK - y + 4, 1, y - 12);
      blob(C.leafDark, x + 2 + sway, DESK - y, 4, 4);
      blob(C.leaf, x + 1 + sway, DESK - y - 1, 2, 2);
    }
    px(C.line, 197, DESK - 11, 19, 13);
    px(C.cream, 198, DESK - 10, 17, 3);
    px(C.catLow, 199, DESK - 7, 15, 8);
    px(C.cream, 200, DESK - 7, 3, 7);
  }

  function books() {
    for (const [x, y, w, c] of [[16, 5, 26, C.red], [19, 10, 22, C.blue], [17, 15, 20, C.amber]]         ) {
      px(C.line, x - 1, DESK - y, w + 2, 6);
      px(c, x, DESK - y + 1, w, 4);
      px(C.cream, x + w - 4, DESK - y + 2, 3, 2);
    }
  }

  let born = -1;
  /** 0 to 1 for something that starts `delay` seconds in; overshoots a little, like a bounce. */
  const enter = (age        , delay        , time = 0.7) => {
    const k = Math.min(1, Math.max(0, (age - delay) / time)) - 1;
    return 1 + 2.2 * k ** 3 + 1.2 * k ** 2;
  };
  const arrived                         = {};
  let clock = 0;
  /** Seconds since an item showed up, or a negative number if it hasn't yet. */
  const since = (item        , age        , delay        ) => {
    if (!options) return age - delay;
    if (options.items() < item) { delete arrived[item]; return -1; }
    arrived[item] ??= clock;
    return stage.still ? 99 : clock - arrived[item]  + 0.001;
  };
  const shifted = (dy        , draw            ) => {
    art.save();
    art.translate(0, Math.round(dy));
    draw();
    art.restore();
  };

  function compose(t        , dt        ) {
    clock = t;
    const empty = stage.empty && !options;
    if (empty) born = -1;
    else if (born < 0) born = t;
    const age = stage.still ? 99 : t - born;
    art.drawImage(backdrop, 0, 0);
    for (const s of stars) {
      const k = Math.sin(t * 1.3 + s.p);
      if (k > -0.7) px(s.big && k > 0.2 ? C.amber : C.star, s.x, s.y, s.big ? 2 : 1, s.big ? 2 : 1);
    }
    if (!empty) shifted((1 - enter(age, 0, 1.5)) * 70, () => {
      blob(C.sun, 120, 82, 43, 43);
      for (let y = 18; y < 43; y += 5) blob(C.sunLow, 120, 82, 43, 43, y, y + 1);
    });
    art.drawImage(skyline, 0, 0);
    for (const l of lights) if ((t + l.p) % 60 < 47) px(l.c, l.x, l.y, 1, 2);
    const shot = (t % 23) * 70;
    if (shot < 110) for (let i = 0; i < 7; i++) { art.globalAlpha = 1 - i / 7; px(C.cream, 30 + shot - i * 2, 8 + (shot - i * 2) * 0.35, 2, 1); }
    art.globalAlpha = 1;
    for (const [x, y, v, w] of clouds) {
      const at = ((x + t * v) % (W + 40)) - 40;
      cloud(at, y, w, !empty && Math.hypot(at + w / 2 - 120, y - 82) < 46 ? C.cloud : C.mist);
    }

    if (empty) return;
    const typing = Math.sin(t * 0.7) + Math.sin(t * 1.9) * 0.6 > -0.5;
    px(C.line, 0, DESK - 1, W, 1);
    if (age > 0.5) shifted((1 - enter(age, 0.5, 0.8)) * 80, () => developer(t, typing, age));
    px(C.deskTop, 0, DESK, W, 2);
    px(C.desk, 0, DESK + 2, W, 7);
    px(C.deskLow, 0, DESK + 9, W, H);
    for (const [x, y, w] of [[8, 4, 30], [60, 6, 24], [150, 4, 36], [204, 7, 28], [104, 7, 22]]         ) px(C.deskLine, x, DESK + y, w, 1);
    px(C.deskLine, 90, DESK + 2, 60, 2);
    const open = since(1, age, 1.1), pet = since(3, age, 1.5);
    if (open > 0) shifted((enter(open, 0, 0.45) - 1) * 40, () => laptop(t, typing && open > 0.9));
    if (pet > 0) shifted((enter(pet, 0, 0.5) - 1) * 50, () => cat(t));
    props(t, age);

    // Little bits of code pop up as he types.
    if (typing && open > 1.3 && t > nextPop) {
      nextPop = t + 0.7 + Math.random() * 0.9;
      const kind = Math.floor(Math.random() * SPRITES.length);
      pops.push({ x: Math.random() < 0.5 ? 78 + Math.random() * 8 : 150 + Math.random() * 8, y: 88, age: 0, kind, color: [C.cream, C.amber, C.blue, C.cream][Math.floor(Math.random() * 4)] , drift: Math.random() * 6 });
    }
    for (const p of pops) {
      p.age += dt;
      p.y -= dt * 15;
      if (p.age > 0.35 || p.age % 0.1 < 0.05) {
        art.globalAlpha = p.age > 1.7 ? 0.5 : 1;
        stamp(SPRITES[p.kind] , p.color, Math.round(p.x + Math.sin(p.age * 3 + p.drift) * 2), Math.round(p.y));
      }
    }
    art.globalAlpha = 1;
    while (pops.length && pops[0] .age > 2.2) pops.shift();
    if (nextPop > t + 3) nextPop = t;
  }

  return (ctx     , w        , h        , t        , dt        ) => {
    compose(t, dt);
    ctx.fillStyle = C.night;
    ctx.fillRect(0, 0, w, h);
    // Fill wide windows edge to edge; on a phone, keep the desk in view and add sky.
    const scale = Math.max(w / W, Math.min(h / H, w / 138));
    const x = (w - W * scale) / 2, y = h - H * scale + Math.min(h * 0.05, 7 * scale);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, x, y, W * scale, H * scale);
    ctx.imageSmoothingEnabled = true;
    if (y > 0) for (const s of stars) {
      // The same stars, mirrored into the extra sky.
      ctx.fillStyle = C.star;
      const size = scale * (s.big ? 2 : 1);
      ctx.fillRect(x + Math.round(s.x) * scale, y - Math.round(s.y * 1.6) * scale, size, size);
    }
  };
}
