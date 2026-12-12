// A girl rides her motorbike along a grassy bank by the sea at sunset, with a puppy in her backpack.
// Distances are relative to the window height: x 0 is the middle, y 0 the bottom.

import { Pen } from '../pen.js';
import { TAU, between, clamp, ease, gradient, mix } from '../math.js';

// The dirt path runs along the top of the bank, from PATH_LOW to PATH_HIGH.
const PATH_LOW = 0.068;
const PATH_HIGH = 0.138;
const HORIZON = 0.43;
const SUN = { x: 0.62, y: 0.5, r: 0.14 };
const SPEED = 1.15;

const SKY = [
  [0.0, 0.42, 0.18, 0.12],
  [0.16, 0.33, 0.1, 0.16],
  [0.45, 0.17, 0.055, 0.2],
  [1.0, 0.04, 0.025, 0.13],
];

const HAIR = [1, 0.34, 0.62];
const HAIR_LIGHT = [1, 0.68, 0.82];
const SKIN = [1, 0.8, 0.68];
const WHITE = [0.95, 0.94, 1];
const PINK = [1, 0.25, 0.5];
const RED = [0.95, 0.13, 0.17];
const PAINT = [1, 0.27, 0.27];
const PANTS = [0.3, 0.25, 0.62];
const STEEL = [0.62, 0.66, 0.78];
const BAG = [0.13, 0.66, 0.62];
const FUR = [1, 0.66, 0.26];
const FUR_DARK = [0.8, 0.4, 0.12];
const CREAM = [1, 0.93, 0.8];
const DARK = [0.06, 0.03, 0.08];
const TONGUE = [1, 0.35, 0.45];
// Warm light on the edges that face the sun.
const SUNLIT = [1, 0.82, 0.5];

const LINE = 0.0065;
const scaled = (color, k) => color.map((n) => n * k);
// The same number always gives the same random-looking result between 0 and 1.
const chance = (n) => wrap(Math.sin(n * 127.1) * 43758.5453, 1);
const wrap = (v, size) => ((v % size) + size) % size;

// The sky never changes, so it is painted once per window size.
function paintSky(canvas, view) {
  const sky = new Float32Array(canvas.width * canvas.height * 3);
  for (let py = 0, i = 0; py < canvas.height; py++) {
    const y = (view.y - py - 0.5) / view.size;
    const height = clamp((y - HORIZON) / 0.6);
    const base = gradient(SKY, height);
    for (let px = 0; px < canvas.width; px++, i += 3) {
      const x = (px + 0.5 - view.x) / view.size;
      const d = Math.hypot(x - SUN.x, y - SUN.y);
      const glow = 0.36 * Math.exp(-((d / 0.3) ** 2));
      // Thin streaks of evening cloud.
      const streak = between(Math.sin(y * 46 + Math.sin(x * 2.3) * 1.8) * Math.sin(x * 1.7 + y * 9), 0.45, 0.95)
        * 0.17 * between(height, 0.05, 0.25) * (1 - between(height, 0.5, 0.9));
      sky[i] = base[0] + glow + streak;
      sky[i + 1] = base[1] + glow * 0.5 + streak * 0.45;
      sky[i + 2] = base[2] + glow * 0.12 + streak * 0.6;
      if (d < SUN.r) {
        // The classic striped sun: the gaps get wider towards the sea.
        const low = clamp((SUN.y - y) / SUN.r);
        const gap = low > 0 && wrap(low * 5.2, 1) < low * 0.62;
        if (!gap) sky.set([1, mix(0.86, 0.45, (SUN.y + SUN.r - y) / (2 * SUN.r)), mix(0.45, 0.3, low)], i);
      }
    }
  }
  return sky;
}

export function createRide() {
  let time = 0;
  let sky;
  let skySize;

  const stars = Array.from({ length: 40 }, () => [Math.random(), Math.random() ** 1.5, Math.random() * TAU]);
  const boats = [
    { x: 0.1, size: 0.19, depth: 0.1, speed: 0.016, hull: [0.7, 0.2, 0.22], sail: [1, 0.93, 0.82] },
    { x: 1.3, size: 0.13, depth: 0.04, speed: 0.01, hull: [0.3, 0.3, 0.5], sail: [1, 0.72, 0.62] },
    { x: 2.2, size: 0.25, depth: 0.2, speed: 0.024, hull: [0.9, 0.88, 0.95], sail: [1, 0.97, 0.95] },
  ];
  const clouds = [
    { x: 0.1, y: 0.87, size: 0.18, speed: 0.012 },
    { x: 1.1, y: 0.79, size: 0.12, speed: 0.008 },
    { x: 1.9, y: 0.9, size: 0.15, speed: 0.01 },
  ];
  const petals = Array.from({ length: 9 }, () => ({
    x: Math.random() * 3, y: Math.random(), speed: 0.5 + Math.random() * 0.5, spin: Math.random() * TAU,
  }));
  const gulls = [[0.2, 0.9, 0.05], [0.28, 0.87, 0.05], [1.5, 0.82, 0.07]];

  // Dolphins jump in small groups, now on one side of the bike and then on the other.
  let pod = [];
  let podAt = 1.5;
  let side = -1;
  let drops = [];

  // What the puppy is up to.
  const dog = { look: 1, from: 1, to: 1, turnAt: 2, turned: 0, lickAt: 6, lick: 0, tongue: 0 };
  let hearts = [];

  function updateDog(seconds) {
    if (time > dog.turnAt) {
      const choices = [-1, -0.35, 0.3, 1].filter((v) => Math.abs(v - dog.to) > 0.3);
      dog.from = dog.look;
      dog.to = choices[Math.floor(Math.random() * choices.length)];
      dog.turned = time;
      dog.turnAt = time + 1 + Math.random() * 1.8;
    }
    dog.look = mix(dog.from, dog.to, ease(clamp((time - dog.turned) / 0.35)));

    const t = time - dog.lickAt;
    dog.lick = t < 0 ? 0 : between(t, 0, 0.55) * (1 - between(t, 2.5, 3.1));
    if (t > 0 && t < 3.1) {
      dog.look = mix(dog.look, 1, clamp(t * 4));
      dog.tongue = between(t, 0.5, 0.7) * (1 - between(t, 2.3, 2.5)) * (0.5 - 0.5 * Math.cos((t - 0.55) * 11));
      if (t > 0.9 && hearts.length < 3 && Math.random() < seconds * 3) {
        hearts.push({ x: 0.23 + Math.random() * 0.05, y: 0.68, born: time, phase: Math.random() * TAU });
      }
    } else {
      dog.tongue = 0;
      if (t >= 3.1) dog.lickAt = time + 6 + Math.random() * 5;
    }
    hearts = hearts.filter((h) => time - h.born < 1.8);
  }

  function updateDolphins(seconds, half) {
    if (time > podAt) {
      side = -side;
      const start = side < 0 ? mix(-half, -0.55, Math.random() * 0.6) : mix(0.42, half - 0.3, Math.random() * 0.7);
      const count = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        pod.push({ x: start - i * 0.13, y: 0.25 + 0.035 * (i % 2), born: time + i * 0.28, size: 0.95 - i * 0.12, high: 0.23 + Math.random() * 0.08 });
      }
      podAt = time + 2.8 + Math.random() * 2.6;
    }
    for (const d of pod) {
      const t = time - d.born;
      for (const [key, at, x] of [['out', 0, 0], ['in', 1.25, 0.34]]) {
        if (t > at && !d[key]) {
          d[key] = true;
          for (let i = 0; i < 14; i++) {
            drops.push({ x: d.x + x + (Math.random() - 0.5) * 0.05, y: d.y, vx: (Math.random() - 0.4) * 0.28, vy: 0.15 + Math.random() * 0.3, ground: d.y });
          }
        }
      }
    }
    pod = pod.filter((d) => time - d.born < 1.5);
    for (const d of drops) {
      d.x += d.vx * seconds;
      d.y += d.vy * seconds;
      d.vy -= 1.1 * seconds;
    }
    drops = drops.filter((d) => d.y >= d.ground - 0.01);
  }

  function drawBackground(canvas, view) {
    const { width, height } = canvas;
    const ride = time * SPEED;
    canvas.rgb.set(sky);

    stars.forEach(([x, y, phase]) => {
      const glow = 0.55 * Math.max(0, Math.sin(time * 1.2 + phase)) * (1 - y);
      if (y * height < height - (HORIZON + 0.3) * view.size) canvas.dot(x * width, y * height, 1, glow, glow, glow);
    });

    // The sea: long ripples that get bigger and faster towards the viewer.
    const first = Math.max(0, Math.floor(view.y - HORIZON * view.size));
    for (let py = first; py < height; py++) {
      const y = (view.y - py - 0.5) / view.size;
      const near = clamp((HORIZON - y) / (HORIZON - PATH_HIGH));
      const scale = mix(34, 9, near ** 0.6);
      const drift = ride * mix(0.04, 0.42, near);
      const wave = y * mix(260, 70, near);
      for (let px = 0; px < width; px++) {
        const x = (px + 0.5 - view.x) / view.size;
        const s = Math.sin((x + drift) * scale + wave + time * 1.1) + Math.sin((x + drift) * scale * 0.43 - wave * 1.7 - time * 0.8);
        const crest = s > 1.25 ? (s - 1.25) * 1.1 : 0;
        const path = Math.exp(-(((x - SUN.x) / mix(0.1, 0.3, near)) ** 2));
        const glint = path * (s > 0.45 ? 0.6 : 0.1);
        canvas.put(
          px, py,
          mix(0.22, 0.01, near ** 0.5) + crest * 0.3 + glint,
          mix(0.1, 0.11, near) + crest * 0.5 + glint * 0.55,
          mix(0.2, 0.25, near) + crest * 0.6 + glint * 0.2,
        );
      }
    }
  }

  function drawBoat(pen, { size, hull, sail, depth }, rock) {
    const p = pen.at(0, HORIZON - depth * 0.3 - 0.012, size, rock);
    p.shape([[-0.03, 0.12], [-0.03, 0.95], [0.4, 0.14]], sail, { smooth: false, shade: 0.4, outline: 0.02 });
    p.shape([[-0.08, 0.14], [-0.08, 0.8], [-0.36, 0.16]], scaled(sail, 0.82), { smooth: false, shade: 0.4, outline: 0.02 });
    p.limb([-0.05, 0.05], [-0.05, 1], 0.012, 0.008, [0.5, 0.3, 0.25]);
    p.shape([[-0.45, 0.1], [0.48, 0.1], [0.34, -0.06], [-0.34, -0.06]], hull, { smooth: false, outline: 0.02 });
  }

  function drawDolphin(pen, d) {
    const t = (time - d.born) / 1.25;
    if (t < 0 || t > 1) return;
    const y = d.y - 0.035 + d.high * 4 * t * (1 - t);
    const angle = Math.atan2(d.high * 4 * (1 - 2 * t), 0.5);
    const p = pen.at(d.x + 0.34 * t, y, 0.25 * d.size, angle);
    const bend = mix(0.1, -0.12, t);
    const back = [0.45, 0.72, 1];
    p.shape([[-0.42, bend * 0.6], [-0.62, 0.14 + bend], [-0.55, 0.0 + bend], [-0.66, -0.13 + bend]], back, { outline: 0.03 });
    p.shape([[-0.02, 0.12], [-0.14, 0.32], [0.12, 0.14]], back, { outline: 0.03 });
    p.shape([[-0.48, bend * 0.7], [-0.2, 0.12], [0.1, 0.17], [0.34, 0.11], [0.43, 0.03], [0.58, 0.0], [0.42, -0.05], [0.2, -0.11], [-0.15, -0.08]], back, { outline: 0.03 });
    p.shape([[-0.1, -0.05], [0.15, -0.02], [0.42, -0.01], [0.4, -0.045], [0.2, -0.1]], WHITE, { shade: 0.1 });
    p.shape([[0.14, -0.06], [0.02, -0.25], [0.24, -0.08]], scaled(back, 0.75));
    p.oval(0.33, 0.045, 0.02, 0.022, DARK);
  }

  function drawClouds(pen, half) {
    for (const { x, y, size, speed } of clouds) {
      const p = pen.at(wrap(x - time * speed, half * 2 + 0.8) - half - 0.4, y, size);
      const puffs = [[-0.75, 0, 0.3], [-0.35, 0.16, 0.4], [0.12, 0.22, 0.46], [0.55, 0.06, 0.36], [0.95, 0, 0.22]];
      // Lit from below by the low sun.
      for (const [cx, cy, r] of puffs) p.oval(cx, cy - 0.09, r, r * 0.62, [0.85, 0.4, 0.34], { shade: 0 });
      for (const [cx, cy, r] of puffs) p.oval(cx, cy, r * 0.97, r * 0.62, [0.4, 0.19, 0.4], { shade: 0 });
    }
  }

  function drawIsland(pen, half) {
    const p = pen.at(wrap(0.35 - time * 0.006, half * 2 + 1) - half - 0.5, HORIZON, 1);
    p.shape([[-0.26, -0.004], [-0.2, 0.03], [-0.12, 0.045], [-0.05, 0.085], [0.03, 0.06], [0.12, 0.04], [0.22, -0.004]], [0.22, 0.1, 0.24], { shade: 0 });
    // A lighthouse that flashes every few seconds.
    p.shape([[0.085, 0.04], [0.092, 0.13], [0.112, 0.13], [0.12, 0.04]], [0.9, 0.75, 0.75], { smooth: false });
    p.limb([0.09, 0.085], [0.115, 0.085], 0.007, 0.007, RED);
    const flash = Math.max(0, Math.sin(time * 1.6)) ** 6;
    p.oval(0.102, 0.142, 0.012 + 0.008 * flash, 0.012 + 0.008 * flash, [1, 0.6 + 0.4 * flash, 0.3 + 0.5 * flash], { shade: 0 });
  }

  // A tuft of grass, and now and then a flower, at a fixed spot along the road.
  function drawTuft(pen, n, x, y, height, tint) {
    const lean = -0.35 - 0.15 * Math.sin(time * 5 + n);
    for (let i = 0; i < 4; i++) {
      const h = height * (0.65 + 0.6 * chance(n * 7 + i));
      const foot = x + (i - 1.5) * 0.009;
      const tip = [foot + h * (lean + (i - 1.5) * 0.22), y + h];
      const color = [0.28 + 0.3 * chance(n + i), 0.62 + 0.3 * chance(n * 3 + i), 0.16].map((c) => c * tint);
      pen.limb([foot, y - 0.004], tip, 0.0055, 0.002, scaled(color, 0.6), { end: color });
    }
    if (chance(n * 13) < 0.3) {
      const top = [x + height * lean * 1.1, y + height * 1.25];
      pen.limb([x, y], top, 0.003, 0.003, [0.25, 0.6, 0.2]);
      const color = [[1, 0.55, 0.75], [1, 0.95, 0.95], [1, 0.82, 0.3]][Math.floor(chance(n * 5) * 3)];
      for (let i = 0; i < 5; i++) {
        pen.oval(top[0] + Math.cos((i * TAU) / 5) * 0.0085, top[1] + Math.sin((i * TAU) / 5) * 0.0085, 0.0065, 0.0065, color, { shade: 0 });
      }
      pen.oval(top[0], top[1], 0.005, 0.005, [1, 0.6, 0.15], { shade: 0 });
    }
  }

  // Calls `draw(number, x)` for everything that stands along the road every `gap`.
  function alongRoad(half, gap, speed, draw) {
    const ride = time * SPEED * speed;
    for (let n = Math.floor((ride - half) / gap) - 1; n * gap - ride < half + gap; n++) {
      draw(n, (n + 0.7 * chance(n * 3.7)) * gap - ride);
    }
  }

  function drawGround(canvas, view, pen, half) {
    alongRoad(half, 0.075, 1, (n, x) => drawTuft(pen, n, x, PATH_HIGH - 0.006, 0.035 + 0.03 * chance(n * 9), 0.75));

    const ride = time * SPEED;
    for (let py = Math.max(0, Math.floor(view.y - PATH_HIGH * view.size)); py < canvas.height; py++) {
      const y = (view.y - py - 0.5) / view.size;
      for (let px = 0; px < canvas.width; px++) {
        const x = (px + 0.5 - view.x) / view.size + ride;
        const edge = 0.005 * Math.sin(x * 23) + 0.004 * Math.sin(x * 61);
        const patch = Math.sin(x * 17 + y * 60) * Math.sin(x * 41 - y * 90);
        if (y > PATH_LOW + edge) {
          // Trodden earth with wheel ruts.
          const rut = Math.abs(y - 0.107) < 0.007 ? 0.68 : 1;
          const k = (0.82 + 0.2 * patch) * rut;
          canvas.put(px, py, 0.82 * k, 0.5 * k, 0.27 * k);
        } else {
          const blade = 0.5 + 0.5 * Math.sin(x * 210 + Math.sin(y * 75 + x * 13) * 2.4);
          const k = (0.5 + 0.5 * clamp((y + 0.02) / PATH_LOW)) * (0.5 + 0.5 * blade) * (0.85 + 0.2 * patch);
          if (patch > 0.82) canvas.put(px, py, 0.4 * k, 0.24 * k, 0.14 * k);
          else canvas.put(px, py, 0.26 * k, 0.64 * k, 0.2 * k);
        }
      }
    }
    alongRoad(half, 0.19, 1, (n, x) => {
      const size = 0.006 + 0.007 * chance(n * 11);
      pen.oval(x, PATH_LOW + 0.012 + 0.025 * chance(n * 2.3), size * 1.4, size, [0.8, 0.66, 0.56]);
    });
  }

  // Grass in front of the wheels. The closest tufts rush past fastest.
  function drawForeground(pen, half) {
    alongRoad(half, 0.06, 1.05, (n, x) => drawTuft(pen, n + 500, x, PATH_LOW - 0.016, 0.022 + 0.018 * chance(n * 9), 0.95));
    alongRoad(half, 0.17, 1.35, (n, x) => drawTuft(pen, n + 900, x, 0.004, 0.04 + 0.025 * chance(n * 9), 1.1));
  }

  function drawDust(pen) {
    for (let i = 0; i < 9; i++) {
      const age = wrap(time * 1.7 + i / 9, 1);
      const r = 0.012 + 0.03 * age;
      const k = 0.62 * (1 - age);
      if (k < 0.1) continue;
      pen.oval(-0.3 - age * 0.42, 0.02 + age * 0.07 + 0.015 * Math.sin(i * 5 + time * 3), r, r * 0.75, [k, k * 0.68, k * 0.45], { shade: 0 });
    }
  }

  // Soft light from the headlight, added on top of what is already there.
  function drawBeam(canvas, pen) {
    const [x0, y0] = pen.place([0.34, 0.325]);
    const reach = 0.75 * pen.size;
    for (let py = Math.max(0, Math.floor(y0 - reach * 0.2)); py < Math.min(canvas.height, y0 + reach * 0.5); py++) {
      for (let px = Math.max(0, Math.floor(x0)); px < Math.min(canvas.width, x0 + reach); px++) {
        const dx = (px - x0) / reach;
        const dy = (py - y0) / reach - dx * 0.22;
        const glow = 0.32 * (1 - dx) ** 1.6 * (1 - between(Math.abs(dy) / (0.02 + dx * 0.24), 0.4, 1));
        if (glow > 0.01) canvas.dot(px, py, 1, glow, glow * 0.85, glow * 0.5);
      }
    }
  }

  function drawBike(pen) {
    const spin = -(time * SPEED) / 0.125;
    const o = { outline: LINE };
    const arc = (cx, r, from, to) => Array.from({ length: 8 }, (_, i) => {
      const a = mix(from, to, i / 7);
      return [cx + Math.cos(a) * r, 0.125 + Math.sin(a) * r];
    });
    const guard = (cx, from, to, color) => {
      pen.shape([...arc(cx, 0.152, from, to), ...arc(cx, 0.133, to, from)], color, { ...o, smooth: false, shade: 0.1 });
    };

    for (const x of [-0.265, 0.29]) {
      const w = pen.at(x, 0.125);
      w.oval(0, 0, 0.126, 0.126, [0.03, 0.02, 0.06], o);
      w.oval(0, 0, 0.098, 0.098, [1, 0.72, 0.3]);
      w.oval(0, 0, 0.084, 0.084, [0.03, 0.02, 0.07]);
      for (let i = 0; i < 6; i++) {
        const a = spin + (i * TAU) / 6;
        w.limb([0, 0], [Math.cos(a) * 0.086, Math.sin(a) * 0.086], 0.009, 0.006, [1, 0.72, 0.3]);
      }
      // Brake disc.
      w.oval(0, 0, 0.044, 0.044, STEEL);
      w.oval(0, 0, 0.03, 0.03, [0.08, 0.06, 0.13]);
      w.oval(0, 0, 0.016, 0.016, WHITE);
    }

    // Suspension.
    pen.limb([-0.265, 0.125], [-0.04, 0.175], 0.013, 0.02, STEEL, o);
    pen.limb([-0.14, 0.17], [-0.1, 0.27], 0.012, 0.012, [1, 0.8, 0.25], o);
    pen.limb([0.29, 0.125], [0.245, 0.25], 0.013, 0.013, STEEL, o);
    pen.limb([0.245, 0.25], [0.205, 0.365], 0.017, 0.017, [1, 0.76, 0.3], o);
    guard(0.29, 0.45, 2.35, PAINT);
    guard(-0.265, 1.3, 2.7, [0.2, 0.17, 0.3]);

    // Engine with cooling fins.
    pen.shape([[-0.07, 0.12], [-0.08, 0.21], [0.02, 0.255], [0.16, 0.235], [0.15, 0.12], [0.04, 0.095]], [0.36, 0.36, 0.5], o);
    for (let i = 0; i < 4; i++) pen.line([[0.0 + i * 0.008, 0.165 + i * 0.019], [0.1 + i * 0.008, 0.17 + i * 0.019]], 0.004, [0.75, 0.78, 0.9]);
    pen.oval(-0.025, 0.158, 0.034, 0.034, STEEL, o);
    pen.oval(-0.025, 0.158, 0.016, 0.016, [0.2, 0.18, 0.3]);

    // Exhaust sweeping up to the back.
    pen.limb([0.14, 0.135], [0.07, 0.095], 0.012, 0.013, [1, 0.75, 0.5], o);
    pen.limb([0.07, 0.095], [-0.13, 0.11], 0.013, 0.015, [0.9, 0.7, 0.6], o);
    pen.limb([-0.13, 0.11], [-0.37, 0.215], 0.021, 0.027, WHITE, { ...o, end: STEEL });
    pen.limb([-0.17, 0.133], [-0.33, 0.203], 0.005, 0.005, PINK);
    pen.oval(-0.378, 0.218, 0.01, 0.018, DARK);

    // Tail and seat.
    pen.shape([[-0.43, 0.405], [-0.33, 0.385], [-0.2, 0.315], [-0.05, 0.28], [-0.06, 0.235], [-0.18, 0.235], [-0.31, 0.315]], PAINT, { ...o, shade: 0.28 });
    pen.line([[-0.39, 0.385], [-0.3, 0.335], [-0.19, 0.265]], 0.006, WHITE);
    pen.limb([-0.22, 0.332], [-0.04, 0.293], 0.014, 0.016, [0.2, 0.15, 0.28], o);
    pen.limb([-0.43, 0.4], [-0.405, 0.388], 0.012, 0.01, [1, 0.45, 0.3], o);

    // Fairing: belly, nose and tank.
    pen.shape([[-0.03, 0.125], [-0.02, 0.15], [0.07, 0.165], [0.13, 0.24], [0.24, 0.25], [0.255, 0.2], [0.18, 0.115], [0.06, 0.088]], PAINT, { ...o, shade: 0.28 });
    pen.shape([[0.12, 0.235], [0.15, 0.36], [0.22, 0.42], [0.29, 0.395], [0.365, 0.32], [0.33, 0.275], [0.25, 0.225]], PAINT, { ...o, shade: 0.28 });
    pen.shape([[-0.05, 0.275], [-0.015, 0.345], [0.07, 0.378], [0.15, 0.365], [0.185, 0.31], [0.15, 0.25], [0.04, 0.235]], PAINT, { ...o, shade: 0.28 });
    // Shine, stripe and a paw print for the co-pilot.
    pen.shape([[0.0, 0.335], [0.07, 0.364], [0.135, 0.352], [0.07, 0.342]], [1, 0.8, 0.78], { shade: 0 });
    pen.shape([[0.19, 0.39], [0.235, 0.406], [0.29, 0.38], [0.24, 0.378]], [1, 0.8, 0.78], { shade: 0 });
    pen.shape([[0.02, 0.112], [0.12, 0.165], [0.2, 0.265], [0.34, 0.318], [0.24, 0.25], [0.15, 0.135]], WHITE, { shade: 0.1 });
    pen.oval(0.062, 0.285, 0.017, 0.013, WHITE, { shade: 0 });
    for (const [x, y] of [[0.041, 0.301], [0.055, 0.311], [0.071, 0.311], [0.085, 0.301]]) pen.oval(x, y, 0.0062, 0.0072, WHITE, { shade: 0 });

    pen.shape([[0.205, 0.41], [0.2, 0.505], [0.235, 0.485], [0.3, 0.392]], [0.4, 0.82, 0.95], { ...o, smooth: false });
    pen.line([[0.215, 0.485], [0.275, 0.405]], 0.004, WHITE);
    pen.limb([0.21, 0.425], [0.245, 0.475], 0.005, 0.005, STEEL);
    pen.oval(0.35, 0.325, 0.018, 0.02, [1, 0.97, 0.75], { ...o, shade: 0 });
  }

  function drawHair(pen) {
    // Long hair streaming out from under the helmet.
    for (const [offset, width, length, color] of [
      [-0.02, 0.026, 0.4, scaled(HAIR, 0.55)], [0.0, 0.034, 0.54, scaled(HAIR, 0.74)], [0.032, 0.036, 0.47, HAIR],
      [0.02, 0.008, 0.45, scaled(HAIR, 0.6)], [0.047, 0.013, 0.39, HAIR_LIGHT], [0.06, 0.017, 0.33, HAIR],
    ]) {
      const top = [];
      const bottom = [];
      for (let i = 0; i <= 9; i++) {
        const t = i / 9;
        const sway = 0.035 * t * Math.sin(time * 7 - t * 5.5 + offset * 30) + 0.02 * t * Math.sin(time * 2.3 + offset * 12);
        const x = 0.0 - length * t;
        const y = 0.665 + offset + 0.1 * t ** 0.8 + sway;
        const w = width * Math.sin(Math.PI * (0.18 + 0.8 * t)) ** 0.7;
        top.push([x, y + w]);
        bottom.unshift([x, y - w]);
      }
      pen.shape([...top, ...bottom], color, { outline: width < 0.016 ? 0 : LINE, shade: 0.3 });
    }
  }

  function drawDog(pen) {
    const { look, lick, tongue } = dog;
    const pant = 0.5 + 0.5 * Math.sin(time * 17);
    const o = { outline: LINE };
    const x = mix(-0.168, 0.0, lick);
    const y = mix(0.6, 0.545, lick) + 0.004 * pant + 0.03 * Math.sin(Math.PI * clamp(lick));

    pen.limb([-0.14, 0.47], [x - 0.01, y - 0.03], 0.048, 0.05, FUR, o);
    pen.limb([x - 0.055, y - 0.07], [x + 0.03, y - 0.078], 0.016, 0.016, RED, o);

    const p = pen.at(x, y, 1.5, 0.06 * Math.sin(time * 2.2) + 0.12 * lick);
    const flap = 0.014 * Math.sin(time * 13);
    const ear = (s) => {
      const ex = s * 0.044 * (1 - 0.25 * Math.abs(look)) - look * 0.014;
      p.limb([ex, 0.036], [ex + s * 0.014 - 0.022, -0.004 + flap * s], 0.018, 0.017, FUR_DARK, o);
    };
    ear(look > 0 ? 1 : -1);
    p.oval(0, 0, 0.056, 0.052, FUR, o);
    ear(look > 0 ? -1 : 1);

    const mx = look * 0.036;
    if (lick > 0.6) {
      // Tongue out, up along her cheek.
      p.limb([mx + 0.012, -0.02], [mx + 0.04 + 0.012 * tongue, -0.018 + 0.045 * tongue], 0.011, 0.01, TONGUE, o);
    } else {
      p.limb([mx + look * 0.01, -0.03], [mx + look * 0.016 - 0.004, -0.052 - 0.014 * pant], 0.011, 0.011, TONGUE, o);
    }
    p.oval(mx, -0.016, 0.031, 0.023, CREAM);
    p.oval(look * 0.012, 0.036, 0.01, 0.018, CREAM);
    p.oval(look * 0.062, -0.004, 0.011, 0.009, DARK);
    for (const s of [-1, 1]) {
      const ex = look * 0.022 + s * 0.025 * (1 - 0.45 * Math.abs(look));
      if (lick > 0.6) {
        p.line([[ex - 0.009, 0.013], [ex, 0.019], [ex + 0.009, 0.013]], 0.003, DARK);
      } else {
        p.oval(ex, 0.013, 0.0115, 0.0145, DARK);
        p.oval(ex + 0.004, 0.018, 0.005, 0.0055, WHITE);
      }
    }
  }

  function drawBag(pen) {
    const o = { outline: LINE };
    pen.shape([[-0.215, 0.33], [-0.23, 0.43], [-0.195, 0.495], [-0.09, 0.505], [-0.055, 0.43], [-0.08, 0.33], [-0.15, 0.305]], BAG, o);
    pen.shape([[-0.205, 0.345], [-0.212, 0.41], [-0.13, 0.415], [-0.125, 0.335]], scaled(BAG, 0.68), o);
    pen.limb([-0.195, 0.49], [-0.085, 0.5], 0.009, 0.009, [0.5, 0.95, 0.85]);
    for (const x of [-0.18, -0.105]) pen.oval(x, 0.497, 0.016, 0.013, CREAM, o);
  }

  function drawGirl(pen) {
    const o = { outline: LINE };
    // Jacket.
    pen.shape([[-0.145, 0.295], [-0.13, 0.385], [-0.07, 0.49], [0.0, 0.54], [0.055, 0.525], [0.065, 0.46], [0.035, 0.375], [0.0, 0.295], [-0.07, 0.275]], WHITE, o);
    pen.shape([[-0.085, 0.4], [-0.02, 0.5], [0.0, 0.485], [-0.055, 0.39]], PINK, { shade: 0.1 });
    pen.limb([-0.135, 0.305], [-0.005, 0.3], 0.012, 0.012, PINK);
    pen.line([[0.03, 0.53], [0.043, 0.46], [-0.005, 0.39]], 0.009, BAG);

    pen.line([[0.05, 0.522], [0.061, 0.47], [0.037, 0.385]], 0.0045, SUNLIT);

    // Leg and boot.
    pen.limb([0.085, 0.275], [0.0, 0.155], 0.035, 0.026, PANTS, o);
    pen.limb([-0.085, 0.3], [0.085, 0.282], 0.052, 0.038, PANTS, o);
    pen.limb([-0.06, 0.318], [0.07, 0.3], 0.008, 0.007, PINK);
    pen.oval(0.1, 0.272, 0.021, 0.026, WHITE, o);
    pen.limb([0.004, 0.165], [-0.006, 0.12], 0.029, 0.026, WHITE, o);
    pen.limb([-0.006, 0.113], [0.06, 0.104], 0.022, 0.016, PINK, o);

    // Arm and glove.
    pen.limb([0.1, 0.4], [0.19, 0.405], 0.027, 0.02, WHITE, o);
    pen.limb([0.015, 0.485], [0.1, 0.4], 0.036, 0.028, WHITE, o);
    pen.limb([0.03, 0.488], [0.092, 0.427], 0.007, 0.006, PINK);
    pen.limb([0.18, 0.375], [0.21, 0.42], 0.008, 0.008, STEEL, o);
    pen.oval(0.196, 0.407, 0.022, 0.02, PINK, o);
  }

  function drawHead(pen) {
    const o = { outline: LINE };
    const happy = dog.lick > 0.6;
    const p = pen.at(0.085, 0.628, 1.55, 0.03 * Math.sin(time * 1.6) - 0.07 * dog.lick);

    p.limb([-0.015, -0.07], [-0.005, -0.03], 0.022, 0.022, scaled(SKIN, 0.75), o);
    p.shape([[-0.035, 0.045], [0.03, 0.055], [0.06, 0.03], [0.064, 0.0], [0.056, -0.032], [0.028, -0.058], [-0.012, -0.046], [-0.04, -0.01]], SKIN, { ...o, shade: 0.12 });

    const blink = wrap(time, 3.7) < 0.13;
    for (const [x, w] of [[0.016, 0.0135], [0.05, 0.009]]) {
      if (happy || blink) {
        p.line([[x - w, -0.006], [x, happy ? 0.003 : -0.009], [x + w, -0.006]], 0.0032, DARK);
      } else {
        p.oval(x, -0.003, w, 0.019, DARK);
        p.oval(x, -0.009, w * 0.8, 0.0115, [0.15, 0.7, 1]);
        p.oval(x + 0.003, 0.005, w * 0.5, 0.0065, WHITE);
      }
    }
    const blush = [1, happy ? 0.42 : 0.56, happy ? 0.46 : 0.55];
    p.oval(0.006, -0.027, 0.012, 0.006, blush);
    if (happy) p.oval(0.04, -0.036, 0.009, 0.008, [0.75, 0.12, 0.22]);
    else p.line([[0.03, -0.035], [0.037, -0.039], [0.046, -0.035]], 0.0028, [0.7, 0.2, 0.28]);

    // Fringe, then a helmet with cat ears.
    p.shape([[-0.035, 0.05], [0.03, 0.06], [0.066, 0.045], [0.062, 0.014], [0.048, 0.027], [0.034, 0.011], [0.018, 0.026], [0.0, 0.009], [-0.018, 0.02], [-0.03, -0.04], [-0.046, -0.01]], HAIR, { ...o, shade: 0.1 });
    for (const [a, b, c] of [[[-0.062, 0.07], [-0.052, 0.137], [-0.01, 0.098]], [[0.004, 0.1], [0.038, 0.143], [0.052, 0.078]]]) {
      p.shape([a, b, c], WHITE, { ...o, smooth: false, shade: 0.1 });
      const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
      p.shape([a, b, c].map((q) => [mix(mid[0], q[0], 0.5), mix(mid[1], q[1], 0.5)]), PINK, { smooth: false, shade: 0 });
    }
    p.shape([[0.07, 0.042], [0.056, 0.078], [0.012, 0.102], [-0.042, 0.09], [-0.078, 0.045], [-0.082, -0.012], [-0.058, -0.05], [-0.034, -0.04], [-0.036, 0.008], [-0.01, 0.034], [0.034, 0.044]], WHITE, { ...o, shade: 0.35 });
    p.shape([[-0.078, 0.034], [-0.035, 0.062], [0.02, 0.07], [0.066, 0.055], [0.06, 0.07], [0.014, 0.087], [-0.044, 0.078], [-0.078, 0.048]], PINK, { shade: 0 });
    p.line([[0.066, 0.05], [0.054, 0.074], [0.032, 0.09]], 0.004, SUNLIT);
    p.oval(-0.05, 0.03, 0.008, 0.016, [1, 1, 1], { shade: 0 });
  }

  function drawHeart(pen, heart) {
    const age = (time - heart.born) / 1.8;
    const s = 0.042 * between(age, 0, 0.2) * (1 - between(age, 0.75, 1));
    if (s < 0.004) return;
    const p = pen.at(heart.x + 0.015 * Math.sin(time * 4 + heart.phase) - age * 0.12, heart.y + age * 0.16, s);
    p.shape([[0, -0.9], [0.85, 0.05], [0.75, 0.75], [0.3, 0.8], [0, 0.4], [-0.3, 0.8], [-0.75, 0.75], [-0.85, 0.05]], PINK, { outline: 0.15, shade: 0 });
  }

  return {
    draw(canvas, seconds) {
      time += seconds;
      const size = Math.min(canvas.height, canvas.width / 1.05);
      const view = { x: canvas.width * 0.5, y: canvas.height, size };
      const half = canvas.width / 2 / size;
      if (skySize !== `${canvas.width}x${canvas.height}`) {
        skySize = `${canvas.width}x${canvas.height}`;
        canvas.depth.fill(0);
        sky = paintSky(canvas, view);
      }
      updateDog(seconds);
      updateDolphins(seconds, half);
      drawBackground(canvas, view);

      const pen = new Pen(canvas, view);
      drawClouds(pen, half);
      drawIsland(pen, half);
      for (const [x, y, speed] of gulls) {
        const gx = wrap(x - time * speed, half * 2 + 0.2) - half - 0.1;
        const beat = 0.012 * Math.sin(time * 6 + x * 9);
        pen.line([[gx - 0.026, y + beat], [gx, y - 0.004], [gx + 0.026, y + beat]], 0.0035, [0.9, 0.8, 0.85]);
      }
      for (const boat of boats) {
        const x = wrap(boat.x - time * boat.speed, half * 2 + 0.5) - half - 0.25;
        drawBoat(pen.at(x, 0), boat, 0.035 * Math.sin(time * 1.1 + boat.x * 5));
      }
      for (const dolphin of pod) drawDolphin(pen, dolphin);
      for (const d of drops) pen.limb([d.x, d.y], [d.x, d.y], 0.005, 0.005, [0.8, 0.95, 1]);
      drawGround(canvas, view, pen, half);

      const bump = 0.0035 * Math.sin(time * 19) + 0.003 * Math.sin(time * 7.3);
      const rider = new Pen(canvas, {
        x: view.x - 0.01 * size,
        y: view.y - (0.108 + bump) * size,
        size: size * 0.97,
        angle: 0.008 * Math.sin(time * 2.7),
      });
      drawBeam(canvas, rider);
      drawDust(rider);
      drawHair(rider);
      drawBike(rider);
      if (dog.lick < 0.25) drawDog(rider);
      drawBag(rider);
      drawGirl(rider);
      drawHead(rider);
      if (dog.lick >= 0.25) drawDog(rider);
      drawForeground(pen, half);
      for (const heart of hearts) drawHeart(rider, heart);
      for (const { x, y, speed, spin } of petals) {
        const px = wrap(x - time * speed, half * 2 + 0.2) - half - 0.1;
        const py = wrap(y - time * 0.05, 1) * 0.9 + 0.12 + 0.03 * Math.sin(time * 2 + spin);
        const p = pen.at(px, py, 1, time * 2 + spin);
        p.oval(0, 0, 0.013, 0.006 + 0.003 * Math.sin(time * 4 + spin), [1, 0.66, 0.8], { shade: 0 });
      }
      canvas.toCharacters();
    },
  };
}
