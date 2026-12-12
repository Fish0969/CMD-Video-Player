import { TAU, between, clamp, ease, gradient, mix } from '../math.js';

// A flower grows, opens its petals and then sways while petals drift past.
// Distances are relative to the window, so the flower always fills it.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (v) => {
  const length = Math.hypot(...v) || 1;
  return v.map((n) => n / length);
};

const LIGHT = normalize([-0.45, 0.7, 0.6]);

// Colours from the middle of the flower to the tip of a petal.
const PINK = [
  [0.0, 0.5, 0.0, 0.2],
  [0.35, 1.0, 0.12, 0.45],
  [0.7, 1.0, 0.42, 0.66],
  [1.0, 1.0, 0.8, 0.88],
];
const GREEN = [
  [0.0, 0.1, 0.36, 0.14],
  [0.5, 0.24, 0.62, 0.22],
  [1.0, 0.62, 0.86, 0.36],
];

// Draws a grid of 3D points with light and shadow. `paint(u, v)` gives the colour.
function surface(canvas, view, points, columns, paint) {
  const rows = points.length / columns;
  const corners = points.map((p, i) => {
    const row = Math.floor(i / columns);
    const col = i % columns;
    const up = points[Math.min(rows - 1, row + 1) * columns + col];
    const down = points[Math.max(0, row - 1) * columns + col];
    const right = points[row * columns + Math.min(columns - 1, col + 1)];
    const left = points[row * columns + Math.max(0, col - 1)];
    const normal = normalize(
      cross(
        right.map((n, k) => n - left[k]),
        up.map((n, k) => n - down[k]),
      ),
    );
    const facing = dot(normal, LIGHT);
    // Petals are thin, so some light shines through from behind.
    const shade = 0.5 + (facing > 0 ? 1.25 * facing ** 1.3 : -0.5 * facing);
    const [r, g, b] = paint(row / (rows - 1), (col / (columns - 1)) * 2 - 1);
    return [view.x + p[0] * view.size, view.y - p[1] * view.size, p[2], r * shade, g * shade, b * shade];
  });
  canvas.mesh(corners, columns);
}

// One petal (or sepal), bent from closed (open = 0) to flat (open = 1).
function petal(canvas, view, flower, options) {
  const { angle, open, length, width, layer, stops, covered = 0, notch = 0, flat = 1 } = options;
  const { base, axis, side, front, size, time } = flower;
  // Bigger pictures need finer petals, otherwise their corners show.
  const detail = clamp((size * view.size - 40) / 80);
  const rows = 13 + Math.round(9 * detail);
  const columns = 11 + 2 * Math.round(7 * detail);
  const points = [];
  const flutter = 0.035 * open * Math.sin(time * 1.7 + angle * 2 + layer);

  let out = 0.03;
  let up = 0;
  const spine = [];
  for (let row = 0; row < rows; row++) {
    const u = row / (rows - 1);
    const bend = mix(0.8 - 1.65 * u, flat * (0.95 + 0.5 * u), open) + flutter * u;
    spine.push([out, up, bend]);
    out += (Math.sin(bend) * length) / (rows - 1);
    up += (Math.cos(bend) * length) / (rows - 1);
  }

  for (let row = 0; row < rows; row++) {
    const u = row / (rows - 1);
    const half = width * Math.sin(Math.PI * Math.min(1, 0.06 + 0.82 * u ** 0.9)) ** 0.8;
    for (let col = 0; col < columns; col++) {
      const v = (col / (columns - 1)) * 2 - 1;
      // The middle of the tip is pulled in, which gives the heart shape.
      const pull = 1 - u ** 3 * (notch * Math.exp(-((v / 0.28) ** 2)) + 0.16 * v ** 4);
      const at = u * pull * (rows - 1);
      const low = Math.min(rows - 2, Math.floor(at));
      const k = at - low;
      const r = mix(spine[low][0], spine[low + 1][0], k);
      const h = mix(spine[low][1], spine[low + 1][1], k);
      const bend = mix(spine[low][2], spine[low + 1][2], k);

      const x = v * half;
      const cup = 0.32 * width * v * v + 0.025 * open * Math.sin(v * 6 + angle * 3) * u * u;
      // Closed petals wrap around the bud, open ones lie flat.
      const wrap = x / Math.max(0.16, r);
      const flatR = r - Math.cos(bend) * cup;
      const flatH = h + Math.sin(bend) * cup;
      const along = mix(r * Math.cos(wrap), flatR, open);
      const across = mix(r * Math.sin(wrap), x, open);
      const height = mix(h, flatH, open) + layer * 0.012;

      const a = along * Math.cos(angle) - across * Math.sin(angle);
      const b = along * Math.sin(angle) + across * Math.cos(angle);
      points.push(base.map((n, i) => n + size * (side[i] * a + front[i] * b + axis[i] * height)));
    }
  }

  surface(canvas, view, points, columns, (u, v) => {
    const color = gradient(stops, u);
    const vein = 1 - 0.13 * (1 - u) * Math.cos(v * 11) ** 2;
    const rim = 1 - 0.6 * Math.abs(v) ** 4;
    // The petals in front cast a shadow on the ones behind.
    const shadow = mix(1, clamp((u - covered + 0.25) / 0.35, 0.3), open);
    return color.map((n) => n * vein * rim * shadow);
  });
}

function drawFlower(canvas, view, { base, size, bloom, nod, lean, time, turn }) {
  if (size <= 0.002) return;
  const axis = [Math.sin(nod) * Math.sin(lean), Math.sin(nod) * Math.cos(lean), Math.cos(nod)];
  const side = normalize(cross([0, 1, 0.01], axis));
  const front = cross(axis, side);
  const flower = { base, axis, side, front, size, time };

  for (let i = 0; i < 5; i++) {
    const angle = turn + (i * TAU) / 5 + 0.3;
    petal(canvas, view, flower, {
      angle, open: bloom, length: mix(0.5, 0.62, bloom), width: 0.14, layer: -2, stops: GREEN, flat: 1.25,
    });
  }
  const layers = [
    { count: 5, length: 1, width: 0.46, delay: 0, flat: 1.08, covered: 0.66 },
    { count: 5, length: 0.66, width: 0.3, delay: 0.16, flat: 0.8, covered: 0.3 },
  ];
  layers.forEach((layer, n) => {
    const open = ease(clamp((bloom - layer.delay) / (1 - layer.delay)));
    for (let i = 0; i < layer.count; i++) {
      const angle = turn + ((i + n * 0.5) * TAU) / layer.count;
      petal(canvas, view, flower, { ...layer, angle, open, layer: n, stops: PINK, notch: 0.26 });
    }
  });

  // Golden stamens in the middle.
  const grown = between(bloom, 0.72, 1);
  if (grown <= 0) return;
  const count = size * view.size > 70 ? 16 : 7;
  for (let i = 0; i < count; i++) {
    const angle = turn * 1.4 + i * 2.4;
    const reach = 0.04 + 0.2 * Math.sqrt((i + 0.5) / count);
    for (let step = 0; step <= 8; step++) {
      const s = (step / 8) * grown;
      const a = Math.cos(angle) * reach * s;
      const b = Math.sin(angle) * reach * s;
      const h = 0.08 + 0.3 * s;
      const p = base.map((n, k) => n + size * (side[k] * a + front[k] * b + axis[k] * h));
      const x = view.x + p[0] * view.size;
      const y = view.y - p[1] * view.size;
      if (step === 8) {
        const r = Math.max(1, 0.028 * size * view.size);
        blob(canvas, x, y, p[2] + 0.05, r, [1, 0.82, 0.28]);
      } else if (size * view.size > 30) {
        blob(canvas, x, y, p[2] + 0.03, 0.8, [0.95, 0.6, 0.35]);
      }
    }
  }
}

function blob(canvas, x, y, z, radius, color) {
  const corner = (a) => [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z, ...color];
  const sides = radius > 2.5 ? 14 : 6;
  for (let i = 0; i < sides; i++) {
    canvas.triangle([x, y, z, ...color], corner((i * TAU) / sides), corner(((i + 1) * TAU) / sides));
  }
}

// A round-looking stem along a curve, drawn up to `grown`.
function drawStem(canvas, view, curve, grown, thickness) {
  const steps = 26;
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * grown;
    const [x, y] = curve(t);
    const [x2, y2] = curve(t + 0.01);
    const length = Math.hypot(x2 - x, y2 - y) || 1;
    const half = thickness * mix(1, 0.6, t) * Math.min(1, (grown - t) * 14 + 0.35);
    const nx = (-(y2 - y) / length) * half;
    const ny = ((x2 - x) / length) * half;
    for (const s of [-1, 0, 1]) {
      const light = s === 0 ? 0.85 : s > 0 ? 0.6 : 0.3;
      points.push([
        view.x + (x + nx * s) * view.size,
        view.y - (y + ny * s) * view.size,
        -0.6,
        0.3 * light,
        0.78 * light,
        0.3 * light,
      ]);
    }
  }
  canvas.mesh(points, 3);
}

function drawLeaf(canvas, view, [x, y], angle, size, droop) {
  if (size <= 0.004) return;
  const rows = 12;
  const columns = 7;
  const points = [];
  for (let row = 0; row < rows; row++) {
    const u = row / (rows - 1);
    const turn = angle - Math.sign(Math.cos(angle)) * droop * u * u;
    const cx = x + Math.cos(turn) * size * u;
    const cy = y + Math.sin(turn) * size * u;
    const half = size * 0.2 * Math.sin(Math.PI * u ** 0.8) ** 0.9;
    for (let col = 0; col < columns; col++) {
      const v = (col / (columns - 1)) * 2 - 1;
      points.push([
        cx - Math.sin(turn) * half * v,
        cy + Math.cos(turn) * half * v,
        -0.5 + 0.5 * half * Math.abs(v),
      ]);
    }
  }
  surface(canvas, view, points, columns, (u, v) => {
    const rib = Math.abs(v) < 0.1 ? 1.5 : 1 - 0.2 * Math.cos(u * 26 - Math.abs(v) * 5) ** 2;
    return [0.2 * rib, 0.74 * rib, 0.32 * rib];
  });
}

export function createBlossom() {
  let time = 0;

  const petals = Array.from({ length: 26 }, () => ({
    x: Math.random(),
    y: Math.random() * 1.3,
    speed: 0.045 + Math.random() * 0.05,
    spin: Math.random() * TAU,
    scale: 0.7 + Math.random() * 0.8,
    near: Math.random() < 0.25,
  }));
  const stars = Array.from({ length: 90 }, () => ({
    x: Math.random(),
    y: Math.random(),
    phase: Math.random() * TAU,
    speed: 0.6 + Math.random() * 1.6,
  }));
  const sparks = Array.from({ length: 46 }, () => ({
    angle: Math.random() * TAU,
    speed: 0.35 + Math.random() * 0.5,
    late: Math.random() * 0.35,
  }));

  function drawStars(canvas) {
    const shown = between(time, 0, 2);
    for (const star of stars) {
      const glow = shown * 0.3 * Math.max(0, Math.sin(time * star.speed + star.phase)) ** 2;
      canvas.dot(star.x * canvas.width, star.y * canvas.height, -5, glow, glow * 0.85, glow * 1.5);
    }
  }

  function drawFallingPetals(canvas, unit, wind) {
    const shown = between(time, 8.5, 11);
    if (shown <= 0) return;
    for (const p of petals) {
      const fall = time * p.speed * (p.near ? 1.4 : 1);
      const y = ((p.y + fall) % 1.3) - 0.15;
      const drift = fall * 0.7 + 0.03 * Math.sin(time * 1.3 + p.spin) + wind * 0.3;
      const x = ((((p.x + drift) % 1.2) + 1.2) % 1.2) - 0.1;
      const spin = p.spin + time * (1 + p.scale * 0.6);
      const size = Math.max(1.6, unit * 0.022 * p.scale * (p.near ? 1.25 : 1)) * shown;
      const flip = 0.35 + 0.65 * Math.abs(Math.cos(spin * 0.8));
      const cos = Math.cos(spin * 0.5);
      const sin = Math.sin(spin * 0.5);
      const light = (p.near ? 0.95 : 0.6) * (0.55 + 0.45 * flip);
      const z = p.near ? 5 : -2;
      const corner = (a, b) => [
        x * canvas.width + (a * cos - b * flip * sin) * size,
        y * canvas.height + (a * sin + b * flip * cos) * size,
        z,
        light,
        light * 0.55,
        light * 0.74,
      ];
      // A small heart: pointed at one end, notched at the other.
      const outline = [[-1.2, 0], [-0.2, 0.7], [0.8, 0.6], [1.1, 0.25], [0.8, 0], [1.1, -0.25], [0.8, -0.6], [-0.2, -0.7]];
      for (let i = 0; i < outline.length; i++) {
        canvas.triangle(corner(0, 0), corner(...outline[i]), corner(...outline[(i + 1) % outline.length]));
      }
    }
  }

  function drawSparks(canvas, x, y, unit) {
    for (const spark of sparks) {
      const age = time - 8.2 - spark.late;
      if (age <= 0 || age > 2.2) continue;
      const distance = unit * spark.speed * (1 - Math.exp(-2.2 * age));
      const glow = (1 - age / 2.2) ** 1.5;
      canvas.dot(
        x + Math.cos(spark.angle) * distance,
        y + Math.sin(spark.angle) * distance + unit * 0.05 * age * age,
        3,
        glow, glow * 0.8, glow * 0.4,
      );
    }
  }

  return {
    draw(canvas, seconds) {
      time += seconds;
      canvas.clear();

      const unit = Math.min(canvas.height, canvas.width * 0.95);
      const view = { x: canvas.width / 2, y: canvas.height, size: unit };
      const tall = canvas.height / unit;

      const gust = Math.max(0, Math.sin(time * 0.45 - 1)) ** 3;
      const wind = 0.5 * Math.sin(time * 0.9) + 0.25 * Math.sin(time * 2.1 + 1) + gust * 0.8;
      const sway = wind * 0.012 * between(time, 3, 6);

      const top = tall - 0.43;
      const stem = (t) => [0.05 * Math.sin(t * 3.4) * (1 - t) - 0.02 * (1 - t) + sway * t * t, top * t - 0.02];
      const grown = between(time, 0.3, 3.6);

      drawStars(canvas);
      drawStem(canvas, view, stem, grown, 0.016);

      const leaf = (at, angle, size, start) => {
        const open = between(time, start, start + 2);
        drawLeaf(canvas, view, stem(at), angle + wind * 0.04, size * open, mix(-0.4, 0.5, open));
      };
      leaf(0.22, 0.62, 0.34, 1.6);
      leaf(0.34, Math.PI - 0.6, 0.3, 2.1);

      const bloom = between(time, 4.6, 9.2);
      const [x, y] = stem(grown);
      const breathe = 1 + 0.012 * Math.sin(time * 1.5);
      drawFlower(canvas, view, {
        base: [x, y, 0],
        size: mix(0.26, 0.4, bloom) * between(time, 2.6, 5) * breathe,
        bloom,
        nod: mix(1.35, 0.42, between(time, 4.8, 8.8)) + 0.04 * Math.sin(time * 0.8),
        lean: wind * 0.1,
        turn: 0.3 + time * 0.07,
        time,
      });

      drawSparks(canvas, view.x + x * unit, view.y - y * unit, unit);
      drawFallingPetals(canvas, unit, gust * 0.2);
      canvas.toCharacters();

      const hint = 1 - between(time, 4, 6);
      if (hint > 0) {
        const keys = 'space pause   r replay   q quit';
        const gray = Math.round(120 * hint);
        canvas.text(Math.floor((canvas.cols - keys.length) / 2), canvas.rows - 1, keys, [gray, gray, gray]);
      }
    },
  };
}
