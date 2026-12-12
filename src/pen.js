// Draws flat cartoon shapes with dark outlines, in its own coordinates:
// x to the right, y up, moved, scaled and turned as a whole.

import { TAU } from './math.js';

export const INK = [0.015, 0.005, 0.03];

export class Pen {
  constructor(canvas, { x, y, size, angle = 0 }) {
    Object.assign(this, { canvas, x, y, size });
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
  }

  // A pen that draws relative to a point of this one.
  at(x, y, scale = 1, angle = 0) {
    const [px, py] = this.place([x, y]);
    const pen = new Pen(this.canvas, { x: px, y: py, size: this.size * scale });
    const own = Math.atan2(this.sin, this.cos) + angle;
    pen.cos = Math.cos(own);
    pen.sin = Math.sin(own);
    return pen;
  }

  place([x, y]) {
    return [
      this.x + (x * this.cos - y * this.sin) * this.size,
      this.y - (x * this.sin + y * this.cos) * this.size,
    ];
  }

  // Fills a closed outline. `smooth` rounds it off; `shade` darkens it towards the bottom.
  shape(points, color, { outline = 0, ink = INK, smooth = true, shade = 0.35 } = {}) {
    const path = (smooth ? round(points) : points).map((p) => this.place(p));
    if (outline) {
      const r = Math.max(0.55, outline * this.size);
      path.forEach((p, i) => this.canvas.capsule(p, path[(i + 1) % path.length], r, r, ink, ink));
    }
    this.canvas.polygon(path, color, shade);
  }

  // A rounded bar from a to b that can get thinner along the way.
  limb(a, b, ra, rb, color, { outline = 0, ink = INK, end = color } = {}) {
    const [pa, pb] = [this.place(a), this.place(b)];
    if (outline) {
      const o = Math.max(0.55, outline * this.size);
      this.canvas.capsule(pa, pb, ra * this.size + o, rb * this.size + o, ink, ink);
    }
    this.canvas.capsule(pa, pb, Math.max(0.5, ra * this.size), Math.max(0.5, rb * this.size), color, end);
  }

  line(points, radius, color) {
    for (let i = 1; i < points.length; i++) this.limb(points[i - 1], points[i], radius, radius, color);
  }

  oval(x, y, rx, ry, color, options = {}) {
    const points = Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * TAU;
      return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
    });
    this.shape(points, color, { smooth: false, shade: 0.2, ...options });
  }
}

// Runs a soft curve through the points of a closed outline.
function round(points, steps = 5) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [points[(i + n - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([0, 1].map((k) => 0.5 * (
        2 * b[k] + (c[k] - a[k]) * t
        + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
        + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  return out;
}
