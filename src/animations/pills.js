// The question before quitting: a man in a leather chair offers two pills. The blue one quits,
// the red one stays.

import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { bigWidth, drawBig } from '../font.js';

const WIDTH = 400;
const HEIGHT = 317;
const GREEN = [60, 255, 110];
const QUESTION = 'DO YOU WANT TO QUIT?';
// Where the pills are in the picture, from 0 to 1.
const CHOICES = [
  { name: 'YES', x: 0.191, y: 0.838, glow: [0.1, 0.45, 1], text: [90, 160, 255] },
  { name: 'NO', x: 0.811, y: 0.863, glow: [1, 0.08, 0.1], text: [255, 80, 80] },
];
const LABEL_Y = 0.72;

// `answer.quit` becomes true when the blue pill is taken.
export function createPills(answer) {
  const photo = inflateSync(readFileSync(new URL('../../assets/pills-400x317.bin', import.meta.url)));
  let time = 0;
  let chosen = 0;
  let man;
  let manSize;
  let view = {};

  // Brings the picture to the size of the window. Dark parts get lighter, or they would vanish.
  function scalePhoto({ width, height }, { left, top, w, h }) {
    const scaled = new Float32Array(width * height * 3);
    for (let y = Math.max(0, Math.ceil(top)); y < Math.min(height, Math.floor(top + h)); y++) {
      const y0 = Math.floor(((y - top) * HEIGHT) / h);
      const y1 = Math.min(HEIGHT, Math.max(y0 + 1, Math.floor(((y + 1 - top) * HEIGHT) / h)));
      for (let x = Math.max(0, Math.ceil(left)); x < Math.min(width, Math.floor(left + w)); x++) {
        const x0 = Math.floor(((x - left) * WIDTH) / w);
        const x1 = Math.min(WIDTH, Math.max(x0 + 1, Math.floor(((x + 1 - left) * WIDTH) / w)));
        for (let k = 0; k < 3; k++) {
          let sum = 0;
          for (let sy = y0; sy < y1; sy++) for (let sx = x0; sx < x1; sx++) sum += photo[(sy * WIDTH + sx) * 3 + k];
          scaled[(y * width + x) * 3 + k] = Math.max(0, sum / ((y1 - y0) * (x1 - x0)) / 255 - 0.025) ** 0.62;
        }
      }
    }
    return scaled;
  }

  return {
    finished: false,
    // Zooming out stops after 6 steps. From font size 12 to 6, four times as many letters fit.
    zoomOut: 3.6,

    draw(canvas, seconds) {
      time += seconds;
      const { width, height, cols, rows } = canvas;
      const dot = Math.floor(Math.min((cols * 0.9) / bigWidth(QUESTION, 1), rows / 45));
      const titleRows = dot > 0 ? 5 * dot + 2 : 2;
      // Tiny characters are one pixel each, and twice as tall as wide.
      const tall = canvas.tiny ? 2 : 1;
      const top = (titleRows * height) / rows;
      const h = Math.max(1, Math.min(height - top, (width * HEIGHT) / WIDTH / tall));
      const w = (h * tall * WIDTH) / HEIGHT;
      const place = { left: (width - w) / 2, top, w, h };
      if (manSize !== `${width}x${height}`) {
        manSize = `${width}x${height}`;
        man = scalePhoto(canvas, place);
      }
      canvas.rgb.set(man);

      // The pills are tiny in the picture, so each gets a bright spot in its colour. The chosen one
      // pulses and shines on the hand, and the other hand gets darker.
      CHOICES.forEach(({ x, y, glow }, n) => {
        const cx = place.left + x * w;
        const cy = top + y * h;
        const r = 0.16 * w;
        const pulse = 0.5 + 0.5 * Math.sin(time * 3);
        for (let py = Math.max(0, Math.floor(cy - r / tall)); py < Math.min(height, cy + r / tall); py++) {
          for (let px = Math.max(0, Math.floor(cx - r)); px < Math.min(width, cx + r); px++) {
            const dx = (px + 0.5 - cx) / r;
            const dy = ((py + 0.5 - cy) * tall) / r;
            const near = Math.max(0, 1 - Math.hypot(dx, dy));
            const pill = Math.hypot(dx / 0.25, (dy + dx * 0.25) / 0.15) < 1;
            const i = (py * width + px) * 3;
            for (let k = 0; k < 3; k++) {
              const c = canvas.rgb[i + k];
              const hand = n === chosen ? c * (1 - 0.45 * near) + glow[k] * near ** 2 * (0.15 + 0.2 * pulse) : c * (1 - 0.55 * Math.min(1, near * 3));
              canvas.rgb[i + k] = pill ? Math.min(1, glow[k] * (n === chosen ? 1 + 0.3 * pulse : 0.6) + (n === chosen ? 0.25 * pulse : 0)) : hand;
            }
          }
        }
      });
      canvas.toCharacters();

      // The question at the top and the answers above the hands, in big letters if they fit.
      const write = (text, pixel, row, color) => {
        const col = (pixel * cols) / width;
        if (dot > 0) {
          const from = Math.round(col - bigWidth(text, dot) / 2);
          const first = Math.round(row - 5 * dot);
          for (let i = 0; i < 5 * dot; i++) canvas.text(from - 1, first + i, ' '.repeat(bigWidth(text, dot) + 2), color);
          drawBig(canvas, from, first, text, dot, color);
        } else canvas.text(Math.round(col - text.length / 2), Math.round(row - 1), text, color);
      };
      write(QUESTION, width / 2, dot > 0 ? 5 * dot + 1 : 1, GREEN);
      const labelRow = ((top + LABEL_Y * h) * rows) / height;
      CHOICES.forEach(({ name, x, text }, n) => {
        write(dot > 0 || n !== chosen ? name : `> ${name} <`, place.left + x * w, labelRow, n === chosen ? text : text.map((c) => c * 0.5));
      });
      view = { middle: cols / 2, top: labelRow - 5 * dot - 1 };
    },

    key(name) {
      const choose = { left: 0, a: 0, up: 0, w: 0, right: 1, d: 1, down: 1, s: 1 }[name];
      if (choose !== undefined) chosen = choose;
      else if (name === '1' || name === 'y') this.take(0);
      else if (name === '2' || name === 'n') this.take(1);
      else if (name === '\r' || name === '\n') this.take(chosen);
      return true;
    },

    mouse({ type, col, row }) {
      if (row < view.top) return;
      if (type === 'move') chosen = col < view.middle ? 0 : 1;
      if (type === 'down') this.take(col < view.middle ? 0 : 1);
    },

    take(n) {
      answer.quit = n === 0;
      this.finished = true;
    },
  };
}
