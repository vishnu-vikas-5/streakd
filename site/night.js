// Generated from src/night.ts by `npm run site`.
/** A hooded developer working late by a rainy window. Drawn in code, lit by the laptop. */
                                    
const rnd = (a        , b        ) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

                                                                                              

function buildCity(w        , h        , desk        )       {
  const row = (min        , max        , wide        ) => {
    const out             = [];
    for (let x = -20; x < w + 20;) {
      const bw = rnd(wide * 0.6, wide * 1.4);
      out.push([x, desk - rnd(min, max) * h, bw]);
      x += bw + rnd(0, 6);
    }
    return out;
  };
  const far = row(0.3, 0.52, 62), near = row(0.14, 0.34, 88), lights             = [];
  for (const [x, y, bw] of near                              )
    for (let ly = y + 12; ly < desk - 8; ly += 17)
      for (let lx = x + 9; lx < x + bw - 10; lx += 14) if (Math.random() < 0.34) lights.push([lx, ly, rnd(0, TAU), Math.random()]);
  return { w, h, far, near, lights };
}

function shape(ctx     , fill                         , path        ) {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(path));
}

export function night() {
  let city              = null;
  const drops = Array.from({ length: 130 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(0.9, 1.7), l: rnd(9, 24) }));
  const beads = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.8, 2.3), v: Math.random() < 0.3 ? rnd(0.01, 0.05) : 0 }));
  const code = Array.from({ length: 24 }, () => [rnd(0, 7), rnd(7, 19), Math.floor(rnd(0, 4))]         );
  const ink = ["#ffb454", "#7fd1b9", "#c4a5f5", "#cfe3ff"];

  return (ctx     , w        , h        , t        , dt        ) => {
    const desk = h - Math.max(74, h * 0.13);
    if (!city || city.w !== w || city.h !== h) city = buildCity(w, h, desk);

    // Sky, moon and city through the window.
    const sky = ctx.createLinearGradient(0, 0, 0, desk);
    sky.addColorStop(0, "#070b1a");
    sky.addColorStop(0.6, "#131c3a");
    sky.addColorStop(1, "#2b2c50");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const mx = w * 0.79, my = h * (w < h ? 0.37 : 0.17), mr = Math.min(w, h) * 0.048;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 6);
    halo.addColorStop(0, "rgba(214,224,255,.34)");
    halo.addColorStop(1, "rgba(214,224,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(mx - mr * 6, my - mr * 6, mr * 12, mr * 12);
    ctx.fillStyle = "#dfe6fb";
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#161e3c";
    for (const [x, y, bw] of city.far                              ) ctx.fillRect(x, y, bw, desk - y);
    ctx.fillStyle = "#0c1226";
    for (const [x, y, bw] of city.near                              ) ctx.fillRect(x, y, bw, desk - y);
    for (const [x, y, p, kind] of city.lights                                      ) {
      // A few windows switch on and off; the rest just glow.
      if (kind > 0.85 && Math.sin(t * 0.16 + p) < 0) continue;
      ctx.fillStyle = kind > 0.6 ? "rgba(150,190,255,.45)" : "rgba(255,196,118,.55)";
      ctx.fillRect(x, y, 5, 7);
    }

    // Rain, then beads of water sliding down the glass.
    ctx.strokeStyle = "rgba(176,198,240,.24)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of drops) {
      d.y += d.v * dt;
      if (d.y > 1) { d.y = -0.05; d.x = Math.random(); }
      const x = d.x * w - d.y * 26, y = d.y * desk;
      ctx.moveTo(x, y);
      ctx.lineTo(x - d.l * 0.16, y + d.l);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(205,220,250,.32)";
    for (const b of beads) {
      b.y += b.v * dt;
      if (b.y > 1) { b.y = 0; b.x = Math.random(); }
      ctx.beginPath();
      ctx.arc(b.x * w, b.y * desk, b.r, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "#090c15";
    for (const x of [0.09, 0.91]) ctx.fillRect(w * x - 5, 0, 10, desk);

    // Everything from here on is drawn in units around the middle of the desk.
    const s = Math.min((h * 0.47) / 330, (w * 0.94) / 440);
    const keys = Math.sin(t * 17) * Math.max(0, Math.sin(t * 0.9) + 0.55); // bursts of typing
    const breath = Math.sin(t * 1.25) * 1.6;
    const glow = 0.86 + 0.06 * Math.sin(t * 2.1) + 0.05 * Math.sin(t * 7.3);
    ctx.save();
    ctx.translate(w / 2, desk);
    ctx.scale(s, s);
    const aura = ctx.createRadialGradient(0, -120, 20, 0, -120, 300);
    aura.addColorStop(0, `rgba(126,178,255,${0.34 * glow})`);
    aura.addColorStop(1, "rgba(126,178,255,0)");
    ctx.fillStyle = aura;
    ctx.fillRect(-320, -420, 640, 420);

    // Body and sleeves, lit from the front.
    ctx.save();
    ctx.translate(0, breath * 0.6);
    const cloth = ctx.createRadialGradient(0, -90, 15, 0, -110, 190);
    cloth.addColorStop(0, "#7fb8a8");
    cloth.addColorStop(0.45, "#2d5f5b");
    cloth.addColorStop(1, "#153231");
    shape(ctx, cloth, "M-172 12 C-170 -70 -142 -128 -78 -150 C-40 -164 40 -164 78 -150 C142 -128 170 -70 172 12 Z");
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(0, side * keys * 1.1);
      shape(ctx, "rgba(8,26,27,.5)", "M118 12 C122 -40 112 -74 96 -98 C104 -60 100 -26 84 12 Z");
      shape(ctx, cloth, "M176 14 C174 -20 160 -44 134 -42 C108 -38 84 -16 66 14 Z");
      ctx.restore();
    }
    ctx.restore();

    // Head: hood, face in shadow, glasses full of code.
    ctx.save();
    ctx.translate(Math.sin(t * 0.43) * 2.2, breath + Math.abs(keys) * 0.5);
    ctx.rotate(Math.sin(t * 0.31) * 0.022);
    const hood = ctx.createRadialGradient(0, -170, 24, 0, -205, 118);
    hood.addColorStop(0, "#8cc4b3");
    hood.addColorStop(0.55, "#33706a");
    hood.addColorStop(1, "#1a3f3e");
    shape(ctx, hood, "M0 -306 C-58 -304 -88 -256 -87 -208 C-86 -172 -76 -146 -54 -130 C-24 -116 24 -116 54 -130 C76 -146 86 -172 87 -208 C88 -256 58 -304 0 -306 Z");
    shape(ctx, "#0b0f1e", "M0 -280 C-43 -278 -61 -244 -60 -208 C-59 -172 -42 -138 0 -132 C42 -138 59 -172 60 -208 C61 -244 43 -278 0 -280 Z");
    const skin = ctx.createLinearGradient(0, -142, 0, -262);
    skin.addColorStop(0, "#c79a80");
    skin.addColorStop(0.5, "#8a6259");
    skin.addColorStop(1, "#2b2330");
    shape(ctx, skin, "M0 -262 C-34 -262 -46 -236 -45 -208 C-44 -176 -27 -146 0 -144 C27 -146 44 -176 45 -208 C46 -236 34 -262 0 -262 Z");
    shape(ctx, "#15121d", "M-46 -222 C-44 -254 -24 -268 4 -266 C32 -264 46 -246 46 -220 C36 -236 24 -242 10 -240 C2 -248 -28 -246 -46 -222 Z");
    ctx.strokeStyle = "rgba(64,38,38,.75)";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.stroke(new Path2D("M-9 -164 Q1 -160 10 -165"));
    ctx.stroke(new Path2D("M-3 -184 Q1 -180 5 -184"));
    const blink = t % 4.7 < 0.13;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(side * 22 - 17, -218, 34, 25, 8);
      ctx.fillStyle = `rgba(60,98,160,${0.8 * glow})`;
      ctx.fill();
      ctx.clip();
      const scroll = (t * 9) % (code.length * 5);
      for (let i = 0; i < code.length * 2; i++) {
        const y = -220 + i * 5 - scroll;
        if (y < -222 || y > -192) continue;
        const [indent, length, color] = code[i % code.length] ;
        ctx.fillStyle = ink[color] ;
        ctx.globalAlpha = 0.9 * glow;
        ctx.fillRect(side * 22 - 14 + indent, y, length, 2.1);
      }
      ctx.globalAlpha = 1;
      if (blink) { ctx.fillStyle = "rgba(70,48,52,.75)"; ctx.fillRect(side * 22 - 17, -218, 34, 25); }
      ctx.restore();
      ctx.strokeStyle = "#0a0c14";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(side * 22 - 17, -218, 34, 25, 8);
      ctx.stroke();
    }
    ctx.stroke(new Path2D("M-5 -208 Q0 -212 5 -208"));
    ctx.strokeStyle = "#d8dff0";
    ctx.lineWidth = 2.6;
    const swing = Math.sin(t * 1.25) * 1.5;
    ctx.stroke(new Path2D(`M-24 -126 Q${-27 + swing} -104 ${-24 + swing} -86`));
    ctx.stroke(new Path2D(`M24 -126 Q${27 + swing} -108 ${25 + swing} -93`));
    ctx.restore();

    // Desk, with the laptop's light spilling over it.
    ctx.fillStyle = "#10131f";
    ctx.fillRect(-w / s, 0, (2 * w) / s, h);
    const spill = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
    spill.addColorStop(0, `rgba(126,178,255,${0.3 * glow})`);
    spill.addColorStop(1, "rgba(126,178,255,0)");
    ctx.fillStyle = spill;
    ctx.fillRect(-260, 0, 520, 120);
    ctx.fillStyle = "rgba(255,255,255,.07)";
    ctx.fillRect(-w / s, 0, (2 * w) / s, 1.5);

    // Laptop, seen from behind, with Streakd's rising squares as its logo.
    const lid = ctx.createLinearGradient(0, -112, 0, 4);
    lid.addColorStop(0, "#39415a");
    lid.addColorStop(1, "#1d2335");
    ctx.fillStyle = lid;
    ctx.beginPath();
    ctx.roundRect(-96, -112, 192, 116, [9, 9, 3, 3]);
    ctx.fill();
    ctx.strokeStyle = `rgba(178,208,255,${0.75 * glow})`;
    ctx.lineWidth = 1.6;
    ctx.stroke(new Path2D("M-88 -112 L88 -112"));
    ctx.shadowColor = "#ffb454";
    ctx.shadowBlur = 14 * s;
    ctx.fillStyle = "#ffb454";
    for (const [cx, cy, a] of [[-16, 0, 0.45], [0, 0, 0.7], [16, 0, 1], [0, -16, 0.8], [16, -16, 1], [16, -32, 1]]         ) {
      ctx.globalAlpha = a * (0.85 + 0.15 * Math.sin(t * 1.6));
      ctx.beginPath();
      ctx.roundRect(cx - 6.5, -46 + cy, 13, 13, 3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#2c344b";
    ctx.beginPath();
    ctx.roundRect(-108, 2, 216, 7, 3);
    ctx.fill();

    // Mug and steam.
    ctx.strokeStyle = "#a5543f";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(174, -17, 10, -1.4, 1.4);
    ctx.stroke();
    ctx.fillStyle = "#bf6549";
    ctx.beginPath();
    ctx.roundRect(138, -37, 36, 42, [3, 3, 9, 9]);
    ctx.fill();
    ctx.fillStyle = `rgba(170,205,255,${0.3 * glow})`;
    ctx.fillRect(138, -34, 4, 32);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.24 + i / 3) % 1;
      ctx.strokeStyle = `rgba(222,230,248,${0.34 * Math.sin(k * Math.PI)})`;
      ctx.lineWidth = 2 + k * 4;
      ctx.beginPath();
      for (let j = 0; j <= 8; j++) ctx.lineTo(156 + Math.sin(t * 1.3 + j * 0.7 + i * 2) * (2 + j * 0.8), -42 - k * 42 - j * 4);
      ctx.stroke();
    }

    // The cat, keeping watch.
    ctx.save();
    ctx.translate(-164, 4);
    const tail = Math.sin(t * 1.1) * 13;
    ctx.strokeStyle = "#090b14";
    ctx.lineWidth = 8;
    ctx.stroke(new Path2D(`M-20 -5 C-46 -2 -52 -24 ${-44 + tail * 0.5} -42 Q${-40 + tail} -54 ${-34 + tail} -56`));
    shape(ctx, "#090b14", "M-26 0 C-30 -30 -18 -52 0 -54 C18 -52 28 -28 25 0 Z");
    const ear = t % 6.1 < 0.22 ? 3 : 0;
    shape(ctx, "#090b14", `M-19 -62 L${-17 - ear} -87 L-6 -77 L7 -77 L18 -87 L20 -62 C18 -46 -17 -46 -19 -62 Z`);
    if (t % 5.3 > 0.16) {
      ctx.fillStyle = "#ffcf7d";
      for (const x of [-7, 8]) { ctx.beginPath(); ctx.ellipse(x, -65, 2.9, 3.5, 0, 0, TAU); ctx.fill(); }
      ctx.fillStyle = "#090b14";
      for (const x of [-6.4, 8.6]) ctx.fillRect(x - 0.7, -68, 1.4, 6);
    }
    ctx.restore();
    ctx.restore();
  };
}
