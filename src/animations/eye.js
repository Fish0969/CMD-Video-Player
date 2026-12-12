// A close-up of an anime girl's eye that looks around a little and blinks.
// The eye is about 1 wide, with 0,0 in its middle and y pointing up.
// Everything is drawn with the outer corner at -x; FLIP mirrors it to the other eye.

import { between, clamp, ease, gradient, mix } from '../math.js';

const FLIP = -1;
const LEFT = -0.5;
const RIGHT = 0.47;

const IRIS = [
  [0.0, 0.72, 1.0, 0.9],
  [0.22, 0.3, 0.98, 0.98],
  [0.45, 0.14, 0.7, 1.0],
  [0.68, 0.34, 0.42, 1.0],
  [1.0, 0.5, 0.2, 0.85],
];
const HAIR = [
  [0.0, 0.16, 0.0, 0.14],
  [0.3, 0.6, 0.05, 0.36],
  [0.65, 1.0, 0.22, 0.56],
  [1.0, 1.0, 0.82, 0.92],
];
// Looking colours up in a table is much faster than blending them for every pixel.
const IRIS_TABLE = Array.from({ length: 65 }, (_, i) => gradient(IRIS, i / 64));
const LASH = [0.1, 0.03, 0.1];

const arch = (t, power) => Math.sin(Math.PI * clamp(t)) ** power;
// The outer corner sits a little higher, and the upper lid rests low over the iris.
// Together they give her a calm, confident look.
const corners = (t) => mix(0.045, -0.085, t);
const upperOpen = (t) => corners(t) + 0.135 * arch(t ** 0.9, 0.55);
const lowerOpen = (t) => corners(t) - 0.165 * arch(t ** 0.95, 0.75);
const shutLine = (t) => corners(t) - 0.125 * arch(t, 0.8);

// Soft-edged ellipse: 1 inside, 0 outside.
function ellipse(x, y, rx, ry, soft) {
  const d = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2);
  if (d > 1 + soft) return 0;
  return 1 - between(d, 1 - soft, 1 + soft);
}

function blend(out, color, amount) {
  out[0] = mix(out[0], color[0], amount);
  out[1] = mix(out[1], color[1], amount);
  out[2] = mix(out[2], color[2], amount);
}

function darken(out, r, g, b, amount) {
  out[0] *= mix(1, r, amount);
  out[1] *= mix(1, g, amount);
  out[2] *= mix(1, b, amount);
}

// A curved, tapering ribbon. `curve(t)` gives [x, y] and `width(t)` half its width.
function ribbon(canvas, view, curve, width, z, paint, steps = 18, columns = 5) {
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y] = curve(t);
    const [x2, y2] = curve(t + 0.01);
    const length = Math.hypot(x2 - x, y2 - y) || 1;
    const nx = -(y2 - y) / length;
    const ny = (x2 - x) / length;
    for (let col = 0; col < columns; col++) {
      const v = (col / (columns - 1)) * 2 - 1;
      const half = width(t) * v;
      points.push([
        view.x + FLIP * (x + nx * half) * view.size,
        view.y - (y + ny * half) * view.size,
        z,
        ...paint(t, v),
      ]);
    }
  }
  canvas.mesh(points, columns);
}

const bezier = (a, b, c, d) => (t) => {
  const s = 1 - t;
  return [0, 1].map(
    (k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k],
  );
};

// Locks of hair: where they start, bend and end, how wide they are, and their depth.
const LOCKS = [
  { from: [-0.35, 1.5], via: [-0.62, 0.95], to: [-0.86, 0.02], width: 0.2, z: 3 },
  { from: [-0.1, 1.5], via: [-0.22, 0.95], to: [-0.58, 0.24], width: 0.17, z: 4 },
  { from: [0.1, 1.5], via: [0.06, 1.0], to: [-0.24, 0.34], width: 0.16, z: 5 },
  { from: [0.35, 1.5], via: [0.4, 1.0], to: [0.12, 0.4], width: 0.15, z: 4 },
  { from: [0.55, 1.5], via: [0.75, 1.0], to: [0.6, 0.2], width: 0.17, z: 5 },
  { from: [0.85, 1.5], via: [1.1, 0.9], to: [1.12, 0.0], width: 0.2, z: 3 },
  { from: [-0.75, 1.5], via: [-1.1, 0.5], to: [-0.92, -1.0], width: 0.2, z: 6 },
  { from: [-1.1, 1.6], via: [-1.45, 0.4], to: [-1.25, -1.5], width: 0.32, z: 5 },
  { from: [1.2, 1.6], via: [1.55, 0.6], to: [1.4, -1.2], width: 0.3, z: 4 },
  { from: [0.25, 1.4], via: [0.42, 0.75], to: [0.36, 0.2], width: 0.028, z: 7 },
  { from: [-0.5, 1.4], via: [-0.72, 0.5], to: [-0.66, -0.12], width: 0.03, z: 7 },
];

// Small lights that twinkle in the lower half of the iris: x, y, size, speed.
const TWINKLES = [
  [-0.42, -0.5, 0.075, 1.9], [-0.12, -0.74, 0.06, 2.7], [0.24, -0.7, 0.07, 2.2],
  [0.56, -0.12, 0.055, 3.1], [-0.64, -0.1, 0.05, 2.4], [0.5, 0.3, 0.05, 1.6],
];

// The picture gets darker away from the eye, which pulls the attention to it.
const vignette = (x, y) => 1 / (1 + 1.5 * (x * x * 0.7 + y * y * 1.6) ** 1.3);

// The bare skin never moves, so it is painted once per window size and then reused.
function paintSkin(canvas, view) {
  const skin = new Float32Array(canvas.width * canvas.height * 3);
  const out = [0, 0, 0];
  for (let py = 0, i = 0; py < canvas.height; py++) {
    for (let px = 0; px < canvas.width; px++, i += 3) {
      const x = (FLIP * (px + 0.5 - view.x)) / view.size;
      const y = (view.y - py - 0.5) / view.size;
      const light = 0.46 * vignette(x, y);
      out[0] = light * 1.12;
      out[1] = light * 0.76;
      out[2] = light * 0.68;

      // Blush on the cheek, with the little anime lines.
      const blush = ellipse(x + 0.14, y + 0.37, 0.46, 0.15, 0.9);
      blend(out, [0.6, 0.17, 0.25], 0.65 * blush);
      const stripe = Math.abs((((x + 0.14 - y * 0.45) / 0.13 + 100.5) % 1) - 0.5);
      if (Math.abs(y + 0.36) < 0.045 && Math.abs(x + 0.14) < 0.26 && stripe < 0.1) {
        blend(out, [1, 0.3, 0.42], 0.85);
      }

      // Shading around the inner corner, where the nose begins.
      darken(out, 0.8, 0.6, 0.62, 0.6 * ellipse(x - 0.74, y - 0.1, 0.2, 0.42, 0.8));
      skin.set(out, i);
    }
  }
  return skin;
}

export function createEye() {
  let time = 0;
  let blinkAt = 4.2;
  let gaze = [0, 0];
  let gazeFrom = [0, 0];
  let gazeTo = [0, 0];
  let gazeAt = 3;
  let gazeStart = 0;
  let skin;
  let skinSize;

  // How far the eyelid is closed: 0 open, 1 shut.
  function eyelid() {
    const waking = 1 - between(time, 0.9, 2.6);
    const t = time - blinkAt;
    if (t > 0.6) {
      // Now and then she blinks twice in a row.
      blinkAt = time + (Math.random() < 0.22 ? 0.12 : 2.2 + Math.random() * 2.8);
    }
    const blink = t < 0 ? 0 : t < 0.15 ? ease(t / 0.15) : t < 0.22 ? 1 : 1 - ease(clamp((t - 0.22) / 0.34));
    return Math.max(waking, blink);
  }

  function lookAround() {
    if (time > gazeAt) {
      gazeFrom = gaze;
      const away = Math.random() < 0.6;
      gazeTo = away ? [(Math.random() - 0.5) * 0.11, (Math.random() - 0.5) * 0.05] : [0, 0];
      gazeAt = time + 1.4 + Math.random() * 2.4;
      gazeStart = time;
    }
    const k = ease(clamp((time - gazeStart) / 0.16));
    gaze = [mix(gazeFrom[0], gazeTo[0], k), mix(gazeFrom[1], gazeTo[1], k)];
  }

  function paintFace(canvas, view, shut) {
    const soft = 1.2 / view.size;
    const ix = gaze[0] - 0.015;
    const iy = gaze[1] * 0.6 - 0.01;
    const glint = 1 + 0.05 * Math.sin(time * 3.1);
    const twinkles = TWINKLES.map(([x, y, size, speed]) => [
      x, y, size, 0.35 + 0.65 * Math.sin(time * speed + x * 9) ** 2,
    ]);

    // The lid curves only depend on x, so work them out once per column.
    const columns = Array.from({ length: canvas.width }, (_, px) => {
      const x = (FLIP * (px + 0.5 - view.x)) / view.size;
      const t = (x - LEFT) / (RIGHT - LEFT);
      const inside = t > 0 && t < 1;
      if (!inside) return { x, t, inside };
      const open = upperOpen(t);
      const line = shutLine(t);
      return {
        x,
        t,
        inside,
        open,
        top: mix(open, line, shut),
        bottom: mix(lowerOpen(t), line, shut),
        crease: mix(open + 0.075 + 0.02 * arch(t, 1), open * 0.72 + 0.03, shut),
        thick: 0.009 * arch(t * 0.92 + 0.04, 0.5),
      };
    });

    canvas.fill((px, py, out) => {
      const { x, t, inside, open, top, bottom, crease, thick } = columns[px | 0];
      const y = (view.y - py) / view.size;

      if (inside && y < top && y > bottom) {
        // White of the eye.
        out[0] = 0.82;
        out[1] = 0.86;
        out[2] = 1;
        // A hint of pink in both corners.
        blend(out, [0.86, 0.5, 0.62], 0.55 * (1 - between(Math.min(t, 1 - t), 0.02, 0.14)));

        const dx = (x - ix) / 0.225;
        const dy = (y - iy) / 0.235;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 1.06) {
          const angle = Math.atan2(dy, dx);
          const color = IRIS_TABLE[Math.round(64 * clamp(0.5 + dy * 0.5))];
          const fibres = 1 + (0.15 * Math.cos(angle * 17) + 0.1 * Math.cos(angle * 31 + 1)) * between(d, 0.35, 0.6);
          // Light gathers in the lower half of the iris.
          const glow = 0.92 + 0.65 * between(-dy, 0.15, 0.75) * between(d, 0.4, 0.65);
          const ring = 1 - 0.8 * between(d, 0.8, 0.97);
          const edge = 1 - between(d, 1 - soft * 3, 1 + soft * 3);
          const bright = fibres * glow * ring;
          for (let k = 0; k < 3; k++) out[k] = mix(out[k], Math.min(1, color[k] * bright), edge);
          blend(out, [0.03, 0.02, 0.14], ellipse(dx, dy + 0.02, 0.35, 0.4, 0.14));
          // A lighter halo around the pupil and a pink reflection at the bottom.
          blend(out, [0.45, 0.9, 1], 0.45 * between(d, 0.36, 0.44) * (1 - between(d, 0.48, 0.62)));
          blend(out, [1, 0.6, 0.85], 0.6 * ellipse(dx + 0.05, dy + 0.78, 0.4, 0.1, 0.6));
          for (const [tx, ty, size, shine] of twinkles) {
            blend(out, [1, 1, 1], shine * ellipse(dx - tx, dy - ty, size, size, 0.6));
          }
        }
        // The upper lid throws a shadow on the eye.
        darken(out, 0.45, 0.42, 0.66, 1 - between(top - y, 0.012, 0.075));

        const hx = x - ix;
        const hy = y - iy;
        blend(out, [1, 1, 1], ellipse(hx + 0.095 + hy * 0.2, hy - 0.045, 0.058 * glint, 0.052 * glint, 0.14));
        blend(out, [1, 1, 1], ellipse(hx - 0.105, hy + 0.085, 0.032 / glint, 0.032 / glint, 0.25));
        blend(out, [1, 0.96, 1], 0.9 * ellipse(hx + 0.14, hy + 0.035, 0.019, 0.02, 0.4));
        // Wet shine along the lower lid.
        blend(out, [1, 0.95, 1], 0.7 * (1 - between(y - bottom, 0.004, 0.016 + soft)) * (1 - shut));
        return;
      }

      const p = ((py | 0) * canvas.width + (px | 0)) * 3;
      out[0] = skin[p];
      out[1] = skin[p + 1];
      out[2] = skin[p + 2];

      if (inside) {
        // Moving eyelid: soft pink shading, then the crease above it.
        if (y >= top && y < open + 0.12) {
          const near = 1 - between(y - top, 0, 0.16);
          darken(out, 0.95, 0.72, 0.78, 0.5 * near + 0.2 * shut);
          // Pink eyeshadow, strongest at the outer corner.
          blend(out, [0.72, 0.18, 0.36], 0.6 * near * (1 - t) ** 1.2);
        }
        const away = Math.abs(y - crease);
        if (t > 0.06 && t < 0.93) darken(out, 0.42, 0.2, 0.26, 1 - between(away, thick, thick + soft * 1.5));
        // Line of the lower lid.
        const below = Math.abs(y - bottom + 0.004);
        const strength = between(1 - t, 0.05, 0.5) * 0.85 + 0.15;
        darken(out, 0.35, 0.12, 0.2, strength * (1 - between(below, 0.006, 0.008 + soft * 1.5)));
      }
    });
  }

  function drawLashes(canvas, view, shut) {
    const lid = (t) => {
      const c = clamp(t, 0.001, 0.999);
      return [mix(LEFT, RIGHT, t), mix(upperOpen(c), shutLine(c), shut)];
    };
    const ink = () => LASH;

    // The thick line of the upper lid, heavier at the outer corner.
    const thick = (t) => mix(0.034, 0.012, t) * Math.min(1, 0.45 + 4 * Math.min(t, 1 - t)) + 0.008;
    ribbon(canvas, view, (t) => {
      const [x, y] = lid(t);
      return [x, y + thick(t) * 0.7];
    }, thick, 1, ink, 36);

    // Wing at the outer corner.
    const [ox, oy] = lid(0.02);
    ribbon(canvas, view, bezier([ox + 0.07, oy + 0.06], [ox, oy + 0.02], [ox - 0.05, oy + 0.01], [ox - 0.13, oy + mix(0.07, -0.05, shut)]),
      (t) => 0.034 * (1 - t) + 0.002, 1, ink, 10);

    // Single lashes. They point up when the eye is open and down when it is shut.
    const lashes = [
      [0.03, 2.85, 0.15], [0.075, 2.68, 0.12], [0.12, 2.5, 0.17], [0.165, 2.4, 0.125],
      [0.215, 2.25, 0.165], [0.265, 2.15, 0.115], [0.325, 2.0, 0.14], [0.385, 1.9, 0.09],
      [0.45, 1.76, 0.11], [0.53, 1.62, 0.07], [0.61, 1.48, 0.08], [0.7, 1.32, 0.05], [0.79, 1.15, 0.055],
    ];
    for (const [t, angle, length] of lashes) {
      const [x, y] = lid(t);
      const a = mix(angle, -angle * 0.82 - 0.35, shut);
      const reach = length * mix(1, 0.85, shut);
      // Lashes leave the lid at a slant and curl towards their tip.
      const curl = mix(0.5, -0.4, shut);
      const tip = [x + Math.cos(a) * reach, y + 0.02 + Math.sin(a) * reach];
      const bend = [x + Math.cos(a + curl) * reach * 0.62, y + 0.02 + Math.sin(a + curl) * reach * 0.62];
      ribbon(canvas, view, bezier([x + 0.012, y + 0.01], bend, bend, tip), (s) => 0.016 * (1 - s) ** 0.8 + 0.001, 1, ink, 8);
    }

    // A few short ones on the lower lid.
    for (const [t, dx, dy] of [[0.12, -0.05, -0.045], [0.2, -0.04, -0.055], [0.29, -0.025, -0.055]]) {
      const x = mix(LEFT, RIGHT, t);
      const y = mix(lowerOpen(t), shutLine(t), shut);
      const tip = [x + dx, y + dy * mix(1, 0.6, shut)];
      ribbon(canvas, view, bezier([x, y], [x, y], tip, tip), (s) => 0.009 * (1 - s) + 0.001, 1, ink, 6);
    }
  }

  function drawBrow(canvas, view, shut) {
    const y = 0.335 - 0.02 * shut;
    ribbon(canvas, view, bezier([0.42, y - 0.09], [0.15, y + 0.01], [-0.25, y + 0.14], [-0.56, y + 0.02]),
      (t) => 0.026 * arch(0.12 + t * 0.86, 0.7), 1, () => [0.3, 0.03, 0.16]);
  }

  function drawHair(canvas, view) {
    LOCKS.forEach((lock, n) => {
      const { from, via, to, width, z } = lock;
      const wind = 0.022 * Math.sin(time * 0.9 + n * 0.8) + 0.01 * Math.sin(time * 2.1 + n * 1.7);
      const tip = [to[0] + wind, to[1]];
      const bend = [via[0] + wind * 0.4, via[1]];
      const curve = bezier(from, [mix(from[0], bend[0], 0.6), mix(from[1], bend[1], 0.6)], bend, tip);
      const taper = (t) => width * Math.min(1, 1.25 * (1 - t) ** 0.62) + 0.002;

      // Shadow on the skin first, then the lock itself.
      ribbon(canvas, view, (t) => curve(t).map((v, k) => v + (k ? -0.035 : 0.02)), taper, 0.5, () => [0.17, 0.07, 0.09]);
      ribbon(canvas, view, curve, taper, z, (t, v) => {
        const strands = 0.13 * Math.sin(v * 8 + n * 2 + t) + 0.09 * Math.sin(v * 17 + n + t * 3);
        const [x, y] = curve(t);
        // The shiny band that runs across anime hair.
        const shine = 0.42 * Math.exp(-(((y - 0.5 - 0.04 * Math.sin(v * 5 + n)) / 0.09) ** 2));
        const tone = 0.64 - 0.6 * Math.abs(v) ** 2.2 + strands + shine - 0.12 * (z < 4);
        const light = 0.35 + 0.65 * vignette(x * 0.8, y * 0.8);
        return gradient(HAIR, clamp(tone)).map((n) => n * light);
      }, 24, 11);
    });
  }

  return {
    draw(canvas, seconds) {
      time += seconds;
      canvas.clear();

      const size = Math.min(canvas.width * 0.62, canvas.height * 0.98);
      const breath = 0.006 * Math.sin(time * 1.3);
      const view = { x: canvas.width * 0.5, y: canvas.height * 0.56, size };
      if (skinSize !== `${canvas.width}x${canvas.height}`) {
        skinSize = `${canvas.width}x${canvas.height}`;
        skin = paintSkin(canvas, view);
      }
      view.y -= breath * size;
      const shut = eyelid();
      lookAround();

      paintFace(canvas, view, shut);
      drawBrow(canvas, view, shut);
      drawLashes(canvas, view, shut);
      drawHair(canvas, view);
      canvas.toCharacters();
    },
  };
}
