import { Canvas } from './canvas.js';

const ESC = '\x1b[';
const ENTER = `${ESC}?1049h${ESC}?25l${ESC}?7l${ESC}2J`;
const LEAVE = `${ESC}0m${ESC}?7h${ESC}?25h${ESC}?1049l`;
const FRAME_MS = 1000 / 30;

function screenSize() {
  // Ask Windows for the live size: the resize event can arrive late there.
  process.stdout._refreshSize?.();
  return [Math.max(1, process.stdout.columns || 80), Math.max(1, process.stdout.rows || 24)];
}

// Sends only the characters that changed since the last frame.
class Screen {
  constructor(size) {
    this.chars = new Uint8Array(size).fill(32);
    this.colors = new Uint8Array(size * 3);
  }

  diff(canvas) {
    const { cols, rows, chars, colors } = canvas;
    let out = '';
    let pen = -1;
    let cursor = -1;
    for (let cell = 0; cell < cols * rows; cell++) {
      const char = chars[cell];
      const c = cell * 3;
      // Rounding the colours a little saves a lot of output.
      const r = colors[c] & 0xf8;
      const g = colors[c + 1] & 0xf8;
      const b = colors[c + 2] & 0xf8;
      const sameColor =
        char === 32 || (this.colors[c] === r && this.colors[c + 1] === g && this.colors[c + 2] === b);
      if (char === this.chars[cell] && sameColor) continue;
      this.chars[cell] = char;
      this.colors[c] = r;
      this.colors[c + 1] = g;
      this.colors[c + 2] = b;
      if (cursor !== cell || cell % cols === 0) {
        out += `${ESC}${Math.floor(cell / cols) + 1};${(cell % cols) + 1}H`;
      }
      const color = (r << 16) | (g << 8) | b;
      if (char !== 32 && color !== pen) {
        out += `${ESC}38;2;${r};${g};${b}m`;
        pen = color;
      }
      out += String.fromCharCode(char);
      cursor = cell + 1;
    }
    return out;
  }
}

// Plays an animation until the user quits.
export function play(createAnimation) {
  const { stdin, stdout } = process;
  if (!stdout.isTTY || !stdin.isTTY) {
    console.error('Run this in a terminal window, for example cmd.');
    process.exitCode = 1;
    return;
  }

  const canvas = new Canvas(...screenSize());
  let screen = new Screen(canvas.cols * canvas.rows);
  let animation = createAnimation();
  let paused = false;
  let last = performance.now();
  let timer;

  const quit = () => {
    clearTimeout(timer);
    animation.stop?.();
    stdin.setRawMode(false);
    stdin.pause();
    stdout.write(LEAVE);
  };

  const tick = () => {
    const start = performance.now();
    const [cols, rows] = screenSize();
    let out = '';
    if (cols !== canvas.cols || rows !== canvas.rows) {
      canvas.resize(cols, rows);
      screen = new Screen(cols * rows);
      out = `${ESC}0m${ESC}2J`;
    }
    // After a hiccup, continue smoothly instead of jumping ahead.
    const seconds = paused ? 0 : Math.min(0.1, (start - last) / 1000);
    last = start;
    try {
      animation.draw(canvas, seconds);
    } catch (error) {
      quit();
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    out += screen.diff(canvas);
    if (out) stdout.write(out);
    timer = setTimeout(tick, Math.max(1, FRAME_MS - (performance.now() - start)));
  };

  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.on('data', (key) => {
    if (key === 'q' || key === 'Q' || key === '\x1b' || key === '\x03') quit();
    else if (key === ' ') paused = !paused;
    else if (key === 'r' || key === 'R') {
      animation.stop?.();
      animation = createAnimation();
    }
  });

  stdout.write(ENTER);
  tick();
}
