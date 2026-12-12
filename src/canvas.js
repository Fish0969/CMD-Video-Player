import { GLYPHS } from './glyphs.js';

// Every character cell is 2 x 4 pixels, which makes the pixels roughly square.
export const CELL_W = 2;
export const CELL_H = 4;

const SPACE = 32;
const CODES = GLYPHS.map(([char]) => char.charCodeAt(0));
// The densest characters fill about 40% of a cell, so that counts as "full" (7).
const SHAPES = Float64Array.from(GLYPHS.flatMap(([, ...ink]) => ink.map((v) => Math.min(1, v / 40) * 7)));

// Best character for each brightness pattern, worked out the first time it is needed.
const LEVELS = 8;
const glyphCache = new Uint8Array(LEVELS ** (CELL_W * CELL_H));

function closestGlyph(key) {
  let best = SPACE;
  let bestDistance = Infinity;
  for (let g = 0; g < CODES.length; g++) {
    let distance = 0;
    for (let i = g * 8, shift = 0; shift < 24 && distance < bestDistance; i++, shift += 3) {
      const d = ((key >> shift) & 7) - SHAPES[i];
      distance += d * d;
    }
    if (distance < bestDistance) {
      bestDistance = distance;
      best = CODES[g];
    }
  }
  return best;
}

// Evenly filled areas use these instead, from light to dense, so they read as text.
const FILL = [...'.:;~+<rcs/vzLTxnYuoJCtfeayk5V2Zhbd4P9w0OXqpKEUAGHDR8&NBWMQ#%$@'].map((char) => char.charCodeAt(0));

// A fixed random number per cell, so neighbouring characters differ but do not flicker.
const grain = (col, row) => {
  const n = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

function fillGlyph(brightness, col, row) {
  const at = brightness * (FILL.length - 1) + (grain(col, row) - 0.5) * 7;
  return FILL[Math.max(0, Math.min(FILL.length - 1, Math.round(at)))];
}

// Tiny letters are just dots of colour, so only the fullest ones are useful there.
const FULL = [...'@#%&8BMW$QNR'].map((char) => char.charCodeAt(0));

export class Canvas {
  constructor(cols, rows) {
    this.resize(cols, rows);
  }

  // With `tiny` every character is a single pixel. That is faster and looks the same, because
  // nobody can see the shape of letters that small.
  resize(cols, rows, tiny = false) {
    this.cols = cols;
    this.rows = rows;
    this.tiny = tiny;
    this.width = tiny ? cols : cols * CELL_W;
    this.height = tiny ? rows : rows * CELL_H;
    const pixels = this.width * this.height;
    this.rgb = new Float32Array(pixels * 3);
    this.depth = new Float32Array(pixels);
    this.chars = new Uint8Array(cols * rows);
    this.colors = new Uint8Array(cols * rows * 3);
    this.fulls = tiny ? Uint8Array.from({ length: cols * rows }, (_, i) => FULL[Math.floor(grain(i % cols, Math.floor(i / cols)) * FULL.length)]) : null;
  }

  clear() {
    this.rgb.fill(0);
    this.depth.fill(-Infinity);
  }

  // Colours every pixel. `paint(x, y, out)` writes r, g, b into out.
  fill(paint) {
    const out = [0, 0, 0];
    for (let y = 0, i = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++, i++) {
        paint(x + 0.5, y + 0.5, out);
        this.rgb[i * 3] = out[0];
        this.rgb[i * 3 + 1] = out[1];
        this.rgb[i * 3 + 2] = out[2];
        this.depth[i] = 0;
      }
    }
  }

  // Adds light to one pixel. Only shows where nothing solid is closer than z.
  dot(x, y, z, r, g, b) {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) return;
    const i = py * this.width + px;
    if (this.depth[i] > z) return;
    this.rgb[i * 3] += r;
    this.rgb[i * 3 + 1] += g;
    this.rgb[i * 3 + 2] += b;
  }

  // Corners are [x, y, z, r, g, b]. Colours run 0..1 and blend between corners.
  triangle(a, b, c) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) return;
    const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5));
    const x1 = Math.min(this.width - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5));
    const y1 = Math.min(this.height - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const wb = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area;
        const wc = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
        const wa = 1 - wb - wc;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const z = wa * a[2] + wb * b[2] + wc * c[2];
        const i = y * this.width + x;
        if (z < this.depth[i]) continue;
        this.depth[i] = z;
        this.rgb[i * 3] = wa * a[3] + wb * b[3] + wc * c[3];
        this.rgb[i * 3 + 1] = wa * a[4] + wb * b[4] + wc * c[4];
        this.rgb[i * 3 + 2] = wa * a[5] + wb * b[5] + wc * c[5];
      }
    }
  }

  // Draws a grid of corners, such as a petal, as triangles.
  mesh(points, columns) {
    for (let i = 0; i + columns < points.length; i++) {
      if (i % columns === columns - 1) continue;
      this.triangle(points[i], points[i + 1], points[i + columns]);
      this.triangle(points[i + 1], points[i + columns + 1], points[i + columns]);
    }
  }

  // For tiny letters: the colour alone carries the picture.
  toFullCharacters() {
    const { rgb, chars, colors, fulls } = this;
    for (let cell = 0, p = 0; cell < chars.length; cell++, p += 3) {
      const light = 0.45 * rgb[p] + 0.45 * rgb[p + 1] + 0.1 * rgb[p + 2];
      chars[cell] = light < 0.05 ? SPACE : fulls[cell];
      // Letters do not fill their whole cell, so make up for the gaps.
      colors[p] = Math.min(255, rgb[p] * 400);
      colors[p + 1] = Math.min(255, rgb[p + 1] * 400);
      colors[p + 2] = Math.min(255, rgb[p + 2] * 400);
    }
  }

  // Turns the pixels into characters: the shape picks the letter, the pixels pick the colour.
  toCharacters() {
    if (this.tiny) {
      this.toFullCharacters();
      return;
    }
    const { cols, rows, width, rgb, chars, colors } = this;
    const light = new Float32Array(8);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cell = row * cols + col;
        let r = 0;
        let g = 0;
        let b = 0;
        let peak = 0;
        let lowest = 1;
        let total = 0;
        for (let i = 0; i < 8; i++) {
          const p = ((row * CELL_H + (i >> 1)) * width + col * CELL_W + (i & 1)) * 3;
          r += rgb[p];
          g += rgb[p + 1];
          b += rgb[p + 2];
          light[i] = Math.min(1, 0.45 * rgb[p] + 0.45 * rgb[p + 1] + 0.1 * rgb[p + 2]);
          peak = Math.max(peak, light[i]);
          lowest = Math.min(lowest, light[i]);
          total += light[i];
        }
        if (peak < 0.03) {
          chars[cell] = SPACE;
          continue;
        }
        if (lowest > peak * 0.45) {
          chars[cell] = fillGlyph(total / 8, col, row);
        } else {
          // An outline runs through this cell: match its shape.
          let key = 0;
          for (let i = 7; i >= 0; i--) {
            const sharp = Math.sqrt(peak) * (light[i] / peak) ** 1.6;
            key = (key << 3) | Math.round(sharp * (LEVELS - 1));
          }
          if (key === 0) key = 1 << 18;
          if (glyphCache[key] === 0) glyphCache[key] = closestGlyph(key);
          chars[cell] = glyphCache[key];
        }

        const strongest = Math.max(r, g, b);
        const level = 255 * Math.min(1, 0.42 + 0.85 * peak);
        colors[cell * 3] = (r / strongest) * level;
        colors[cell * 3 + 1] = (g / strongest) * level;
        colors[cell * 3 + 2] = (b / strongest) * level;
      }
    }
  }

  // Writes plain text over the picture. Call it after toCharacters().
  text(col, row, string, [r, g, b]) {
    if (row < 0 || row >= this.rows) return;
    for (let i = 0; i < string.length; i++) {
      const x = col + i;
      if (x < 0 || x >= this.cols) continue;
      const cell = row * this.cols + x;
      this.chars[cell] = string.charCodeAt(i);
      this.colors.set([r, g, b], cell * 3);
    }
  }
}
